import Constants from 'expo-constants';
import { getEmployeeToken } from './secureTokenStorage';

const MAX_LOCAL_NOTIFICATIONS = 50;
const MAX_PENDING_PUSH = 20;
const PENDING_PUSH_TTL_MS = 120000;
const DEDUPE_WINDOW_MS = 30000;

let serverNotifications = [];
let pendingPushNotifications = [];
let localNotifications = [];
let inFlightSyncPromise = null;
let serverUnreadCount = 0;
let hasServerUnreadCount = false;
let hasLoaded = false;
let activeToken = null;

const generateNotificationId = () => `notif_${Date.now()}_${Math.floor(Math.random() * 100000)}`;

const isServerNotificationId = (id) => /^[a-f\d]{24}$/i.test(String(id || ''));

const getBackendUrl = () =>
    Constants.expoConfig?.extra?.BACKEND_URL ||
    Constants.manifest?.extra?.BACKEND_URL ||
    '';

const getAuthContext = async () => {
    try {
        const token = await getEmployeeToken();
        return {
            token,
            headers: {
                'Content-Type': 'application/json',
                'x-user': 'employee',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
        };
    } catch {
        return {
            token: null,
            headers: {
                'Content-Type': 'application/json',
                'x-user': 'employee',
            },
        };
    }
};

const getMergedNotifications = (hasAuthToken = Boolean(activeToken)) => {
    const activeServerList = hasAuthToken ? serverNotifications : [];
    const seenIds = new Set();
    const combined = [];

    for (const item of activeServerList) {
        if (!item?.id || seenIds.has(item.id)) continue;
        seenIds.add(item.id);
        combined.push(item);
    }

    for (const item of pendingPushNotifications) {
        if (!item?.id || seenIds.has(item.id)) continue;
        const matchesServer = activeServerList.some(
            (srv) => srv.title === item.title && srv.message === item.message
        );
        if (matchesServer) continue;
        seenIds.add(item.id);
        combined.push(item);
    }

    for (const item of localNotifications) {
        if (!item?.id || seenIds.has(item.id)) continue;
        seenIds.add(item.id);
        combined.push(item);
    }

    combined.sort((a, b) => {
        const ta = new Date(a.createdAtRaw || a.createdAt).getTime();
        const tb = new Date(b.createdAtRaw || b.createdAt).getTime();
        return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
    });

    return combined;
};

const computeUnreadCount = (hasAuthToken = Boolean(activeToken)) => {
    const activeServerList = hasAuthToken ? serverNotifications : [];
    const merged = getMergedNotifications(hasAuthToken);
    const localUnread = merged.filter((n) => !n.isRead).length;

    if (!hasAuthToken || !hasServerUnreadCount) {
        return localUnread;
    }

    const extraPendingUnread = pendingPushNotifications.filter((pending) => {
        if (pending.isRead) return false;
        const synced = activeServerList.some(
            (srv) => srv.id === pending.id || (srv.title === pending.title && srv.message === pending.message)
        );
        return !synced;
    }).length;

    return Math.max(serverUnreadCount + extraPendingUnread, localUnread);
};

const emitUpdate = (hasAuthToken = Boolean(activeToken)) => {
    const merged = getMergedNotifications(hasAuthToken);
    const unreadCount = computeUnreadCount(hasAuthToken);
    if (global.eventEmitter && typeof global.eventEmitter.emit === 'function') {
        global.eventEmitter.emit('notificationsUpdated', {
            notifications: merged,
            unreadCount,
        });
    }
    return { notifications: merged, unreadCount };
};

const updateAllStores = (transform) => {
    serverNotifications = transform(serverNotifications);
    pendingPushNotifications = transform(pendingPushNotifications);
    localNotifications = transform(localNotifications);
};

/**
 * Normalize notification type string to a canonical category key.
 */
const normalizeNotificationCategory = (rawType = '') => {
    const normalized = String(rawType || '').toLowerCase();
    if (normalized.includes('kot') || normalized.includes('kitchen')) return 'kot';
    if (normalized.includes('delivery')) return 'delivery';
    if (normalized.includes('order')) return 'order';
    if (normalized.includes('reserv')) return 'reservation';
    if (normalized.includes('table')) return 'table';
    if (normalized.includes('shift') || normalized.includes('clock') || normalized.includes('hrms')) return 'shift';
    if (normalized.includes('offer') || normalized.includes('promo')) return 'offer';
    return 'general';
};

const extractPath = (rawUrlOrData) => {
    if (!rawUrlOrData) return '';
    if (typeof rawUrlOrData === 'string') return rawUrlOrData.trim();
    if (typeof rawUrlOrData === 'object') {
        return String(rawUrlOrData.path || rawUrlOrData.url || '').trim();
    }
    return '';
};

const normalizeNotificationItem = (item = {}) => {
    const id = String(item._id || item.id || '');
    const rawCreatedAt = item.createdAtRaw || item.createdAt || new Date().toISOString();
    const message = item.body ?? item.message ?? '';
    return {
        ...item,
        _id: id,
        id,
        title: item.title || '',
        body: item.body ?? message,
        message,
        type: normalizeNotificationCategory(
            item.type || item.data?.type || item.data?.cancelScope
        ),
        isRead: Boolean(item.isRead),
        createdAtRaw: rawCreatedAt,
        createdAt: rawCreatedAt,
        createdAtFormatted: item.createdAtFormatted || '',
    };
};

/**
 * Reset in-memory notification state (e.g., on logout, delete account, or account switch).
 */
export const resetNotificationState = () => {
    serverNotifications = [];
    pendingPushNotifications = [];
    localNotifications = [];
    inFlightSyncPromise = null;
    serverUnreadCount = 0;
    hasServerUnreadCount = false;
    hasLoaded = false;
    activeToken = null;
    emitUpdate(false);
};

/**
 * Add an incoming push notification immediately to in-memory state (matching UserApp behavior).
 */
export const addPushPreviewNotification = async ({
    id = '',
    title = '',
    message = '',
    type = 'general',
    data = null,
    url = '',
    targetScreen = null,
    targetParams = null,
} = {}) => {
    if (!title && !message) return null;

    const { token } = await getAuthContext();
    const hasAuth = Boolean(token);
    if (token) activeToken = token;

    const current = getMergedNotifications(hasAuth);
    const previewId = id ? String(id) : generateNotificationId();
    const safeTitle = title || '';
    const safeMessage = message || '';

    const isDuplicate = current.some(
        (n) =>
            n.id === previewId ||
            (n.title === safeTitle &&
                n.message === safeMessage &&
                Date.now() - new Date(n.createdAtRaw || n.createdAt).getTime() < DEDUPE_WINDOW_MS)
    );
    if (isDuplicate) return null;

    const nowIso = new Date().toISOString();
    const entry = normalizeNotificationItem({
        _id: previewId,
        id: previewId,
        title: safeTitle,
        body: safeMessage,
        message: safeMessage,
        type: normalizeNotificationCategory(type || data?.type || data?.cancelScope),
        data: data && typeof data === 'object' ? data : {},
        url: url || data?.url || '',
        targetScreen: targetScreen === 'Notifications' ? null : targetScreen,
        targetParams: targetScreen === 'Notifications' ? null : targetParams,
        isRead: false,
        createdAt: nowIso,
        createdAtRaw: nowIso,
        createdAtFormatted: '',
    });

    if (hasAuth) {
        pendingPushNotifications = [entry, ...pendingPushNotifications].slice(0, MAX_PENDING_PUSH);
        emitUpdate(true);
    } else {
        localNotifications = [entry, ...localNotifications].slice(0, MAX_LOCAL_NOTIFICATIONS);
        emitUpdate(false);
    }

    return entry;
};

/**
 * Load notification state from backend once per authenticated employee session,
 * or refresh on demand when forceRefresh is true.
 */
export const loadNotificationState = async ({ forceRefresh = false, limit = 50 } = {}) => {
    const { token, headers } = await getAuthContext();
    if (!token) {
        if (
            serverNotifications.length > 0 ||
            pendingPushNotifications.length > 0 ||
            localNotifications.length > 0 ||
            hasLoaded ||
            activeToken
        ) {
            resetNotificationState();
        }
        return [];
    }

    if (activeToken && activeToken !== token) {
        serverNotifications = [];
        pendingPushNotifications = [];
        serverUnreadCount = 0;
        hasServerUnreadCount = false;
        hasLoaded = false;
    }
    activeToken = token;

    if (hasLoaded && !forceRefresh) {
        return getMergedNotifications(true);
    }

    if (inFlightSyncPromise && !forceRefresh) {
        return inFlightSyncPromise;
    }

    const backendUrl = getBackendUrl();
    if (!backendUrl) return getMergedNotifications(true);

    const runSync = async () => {
        try {
            const response = await fetch(`${backendUrl}/General/notifications?limit=${limit}`, {
                method: 'GET',
                headers,
            });

            const data = await response.json().catch(() => null);
            if (!response.ok || !data?.success) {
                return getMergedNotifications(true);
            }

            const list = Array.isArray(data.notifications) ? data.notifications : [];
            const normalizedServer = list.map(normalizeNotificationItem).filter((n) => n.id);
            serverNotifications = normalizedServer;

            if (typeof data.unreadCount === 'number') {
                serverUnreadCount = data.unreadCount;
                hasServerUnreadCount = true;
            } else {
                serverUnreadCount = normalizedServer.filter((n) => !n.isRead).length;
                hasServerUnreadCount = true;
            }

            const now = Date.now();
            pendingPushNotifications = pendingPushNotifications.filter((pending) => {
                const syncedById = normalizedServer.some((srv) => srv.id === pending.id);
                const syncedByContent = normalizedServer.some(
                    (srv) => srv.title === pending.title && srv.message === pending.message
                );
                const ageMs = now - new Date(pending.createdAtRaw || pending.createdAt).getTime();
                return !syncedById && !syncedByContent && ageMs < PENDING_PUSH_TTL_MS;
            });

            hasLoaded = true;
            const { notifications } = emitUpdate(true);
            return notifications;
        } catch (err) {
            console.warn('[NotificationService] Error loading notifications:', err?.message || err);
            return getMergedNotifications(true);
        }
    };

    const syncPromise = runSync().finally(() => {
        if (inFlightSyncPromise === syncPromise) {
            inFlightSyncPromise = null;
        }
    });

    inFlightSyncPromise = syncPromise;
    return syncPromise;
};

/**
 * Get current notifications list (loads on first access or when forceRefresh is true).
 */
export const getNotifications = async ({ forceRefresh = false } = {}) => {
    return loadNotificationState({ forceRefresh });
};

/**
 * Get current unread notification count.
 */
export const getUnreadCount = async ({ forceRefresh = false } = {}) => {
    await loadNotificationState({ forceRefresh });
    return computeUnreadCount(Boolean(activeToken));
};

/**
 * Mark a single notification as read.
 */
export const markAsRead = async (notificationId) => {
    if (!notificationId) return false;
    const idStr = String(notificationId);

    const { token, headers } = await getAuthContext();
    const hasAuth = Boolean(token);
    if (token) activeToken = token;

    const existing = getMergedNotifications(hasAuth).find((n) => n.id === idStr || n._id === idStr);
    const wasUnread = Boolean(existing && !existing.isRead);
    const wasServerItem = serverNotifications.some((n) => (n.id === idStr || n._id === idStr) && !n.isRead);

    if (wasUnread) {
        updateAllStores(
            (list) => list.map((n) => (n.id === idStr || n._id === idStr ? { ...n, isRead: true } : n))
        );
        if (wasServerItem && hasServerUnreadCount && serverUnreadCount > 0) {
            serverUnreadCount -= 1;
        }
        emitUpdate(hasAuth);
    }

    if (!isServerNotificationId(idStr)) {
        return true;
    }

    try {
        const backendUrl = getBackendUrl();
        if (!token || !backendUrl) return false;

        const response = await fetch(`${backendUrl}/General/notifications/read/${idStr}`, {
            method: 'PUT',
            headers,
        });
        const data = await response.json().catch(() => null);

        if (!response.ok || !data?.success) {
            if (wasUnread && response.status !== 404) {
                updateAllStores(
                    (list) => list.map((n) => (n.id === idStr || n._id === idStr ? { ...n, isRead: false } : n))
                );
                if (wasServerItem && hasServerUnreadCount) {
                    serverUnreadCount += 1;
                }
                emitUpdate(hasAuth);
            }
            return false;
        }

        return true;
    } catch (err) {
        console.warn('[NotificationService] Error marking notification as read:', err?.message || err);
        return false;
    }
};

/**
 * Delete a single notification permanently.
 */
export const deleteNotification = async (notificationId) => {
    if (!notificationId) return false;
    const idStr = String(notificationId);

    const { token, headers } = await getAuthContext();
    const hasAuth = Boolean(token);
    if (token) activeToken = token;

    if (!isServerNotificationId(idStr)) {
        updateAllStores((list) => list.filter((n) => n.id !== idStr && n._id !== idStr));
        emitUpdate(hasAuth);
        return true;
    }

    try {
        const backendUrl = getBackendUrl();
        if (!token || !backendUrl) return false;

        const wasUnreadServerItem = serverNotifications.some(
            (n) => (n.id === idStr || n._id === idStr) && !n.isRead
        );

        const response = await fetch(`${backendUrl}/General/notifications/${idStr}`, {
            method: 'DELETE',
            headers,
        });
        const data = await response.json().catch(() => null);

        if (response.ok && data?.success) {
            updateAllStores((list) => list.filter((n) => n.id !== idStr && n._id !== idStr));
            if (wasUnreadServerItem && hasServerUnreadCount && serverUnreadCount > 0) {
                serverUnreadCount -= 1;
            }
            emitUpdate(true);
            return true;
        }
        return false;
    } catch (err) {
        console.warn('[NotificationService] Error deleting notification:', err?.message || err);
        return false;
    }
};

/**
 * Delete all notifications for the current employee.
 */
export const clearAllNotifications = async () => {
    try {
        const { token, headers } = await getAuthContext();
        const backendUrl = getBackendUrl();
        if (!token || !backendUrl) return false;

        const response = await fetch(`${backendUrl}/General/notifications/clear-all`, {
            method: 'DELETE',
            headers,
        });
        const data = await response.json().catch(() => null);

        if (response.ok && data?.success) {
            serverNotifications = [];
            pendingPushNotifications = [];
            localNotifications = [];
            serverUnreadCount = 0;
            hasServerUnreadCount = true;
            emitUpdate(true);
            return true;
        }
        return false;
    } catch (err) {
        console.warn('[NotificationService] Error clearing notifications:', err?.message || err);
        return false;
    }
};

/**
 * Map a notification type string to UI badge colors, icon, and translation key (matching UserApp palette).
 */
export const getCategoryInfo = (type) => {
    const category = normalizeNotificationCategory(type);

    switch (category) {
        case 'order':
            return {
                color: '#EA580C',
                bgColor: '#FFF7ED',
                labelKey: 'order',
                icon: 'restaurant-menu',
            };
        case 'table':
            return {
                color: '#059669',
                bgColor: '#ECFDF5',
                labelKey: 'table',
                icon: 'table-restaurant',
            };
        case 'offer':
            return {
                color: '#D97706',
                bgColor: '#FEF3C7',
                labelKey: 'offers',
                icon: 'local-offer',
            };
        case 'reservation':
            return {
                color: '#2563EB',
                bgColor: '#EFF6FF',
                labelKey: 'tablereservation',
                icon: 'event-available',
            };
        case 'kot':
            return {
                color: '#EA580C',
                bgColor: '#FFF7ED',
                labelKey: 'kot',
                icon: 'restaurant',
            };
        case 'delivery':
            return {
                color: '#2563EB',
                bgColor: '#EFF6FF',
                labelKey: 'deliveryorders',
                icon: 'delivery-dining',
            };
        case 'shift':
            return {
                color: '#0D9488',
                bgColor: '#F0FDFA',
                labelKey: 'myschedule',
                icon: 'schedule',
            };
        default:
            return {
                color: '#4B5563',
                bgColor: '#F3F4F6',
                labelKey: 'notification',
                icon: 'info-outline',
            };
    }
};

/**
 * Pick best raw ISO timestamp from a formatted notification record.
 */
export const getNotificationTimestamp = (item) => item?.createdAtRaw || item?.createdAt || null;

/**
 * Format notification timestamp as localized relative time (matching UserApp).
 */
export const formatRelativeTime = (dateInput, getTranslation, formattedFallback = '') => {
    if (!dateInput) return formattedFallback || '';

    try {
        const date = new Date(dateInput);
        const diffMs = Date.now() - date.getTime();
        if (Number.isNaN(diffMs)) return formattedFallback || '';

        const diffMin = Math.floor(Math.max(0, diffMs) / 60000);
        const diffHour = Math.floor(diffMin / 60);
        const diffDay = Math.floor(diffHour / 24);

        if (diffMin < 1) return getTranslation('justnow');
        if (diffMin < 60) return getTranslation('minutesago', { count: diffMin });
        if (diffHour < 24) return getTranslation('hoursago', { count: diffHour });
        if (diffDay === 1) return getTranslation('yesterday');
        if (diffDay < 7) return getTranslation('daysago', { count: diffDay });
        return formattedFallback || date.toLocaleDateString();
    } catch {
        return formattedFallback || '';
    }
};

const normalizeRoleKey = (employeeRole = '') =>
    String(employeeRole || '').trim().toLowerCase().replace(/\s+/g, '');

const buildOrderParams = (orderId, orderNo) => ({
    orderId: String(orderId),
    orderNo: orderNo != null && orderNo !== '' ? String(orderNo) : '',
});

/**
 * Resolve role-appropriate navigation destination when tapping a notification card.
 */
export const getNavigationTargetForNotification = (item, employeeRole, getTranslation = (k) => k) => {
    const data = item?.data && typeof item.data === 'object' ? item.data : {};
    const type = String(item?.type || data.type || '').toLowerCase();
    const roleKey = normalizeRoleKey(employeeRole);

    if (item?.targetScreen && item.targetScreen !== 'Notifications') {
        return {
            screen: item.targetScreen,
            params: item.targetParams || undefined,
        };
    }

    const rawPath = extractPath(item?.url) || extractPath(data);
    const cashierOrderMatch = rawPath.match(/\/OrderDetail_Cashier\/([a-zA-Z0-9_-]+)/i);
    const standardOrderMatch = !cashierOrderMatch
        ? rawPath.match(/\/(?:OrderDetail|orderdetails)\/([a-zA-Z0-9_-]+)/i)
        : null;
    const reservationMatch = rawPath.match(/\/ReservationDetails\/([a-zA-Z0-9_-]+)/i);

    const orderId = data.orderId || data.order_id || cashierOrderMatch?.[1] || standardOrderMatch?.[1] || null;
    const orderNo = data.orderNo || data.orderno || data.order_no || '';
    const reservationId =
        data.reservationId ||
        data.reservation_id ||
        reservationMatch?.[1] ||
        (type.includes('reserv') ? data._id : null) ||
        null;

    if (data.screen === 'OrderDetail' && orderId) {
        return { screen: 'OrderDetail', params: buildOrderParams(orderId, orderNo) };
    }
    if (data.screen === 'OrderDetail_Cashier' && orderId) {
        return { screen: 'OrderDetail_Cashier', params: buildOrderParams(orderId, orderNo) };
    }
    if (data.screen === 'TimeClock' || rawPath === '/HRMS/Attendance' || type.includes('missing_clock_out')) {
        return { screen: 'TimeClock' };
    }
    if (data.screen === 'MySchedule' || rawPath === '/MySchedule' || type.includes('shift_roster') || type.includes('shift_request')) {
        return { screen: 'MySchedule' };
    }
    if (data.screen === 'ReservationDetails' && reservationId) {
        return { screen: 'ReservationDetails', params: { _id: String(reservationId) } };
    }
    if (data.screen === 'Kitchen' && (roleKey === 'headchef' || !roleKey)) {
        return { screen: 'MainApp', params: { screen: getTranslation('kitchen') } };
    }
    if (data.screen === 'MyAssignments' && (roleKey === 'chef' || roleKey === 'headchef' || !roleKey)) {
        return { screen: 'MainApp', params: { screen: getTranslation('myaasignments') } };
    }
    if (data.screen === 'DeliveryOrders' && (roleKey === 'deliverydriver' || !roleKey)) {
        return { screen: 'MainApp', params: { screen: getTranslation('deliveryorders') } };
    }
    if (data.screen === 'Reservations' && (roleKey === 'host' || !roleKey)) {
        return { screen: 'MainApp', params: { screen: getTranslation('Reservations') } };
    }

    if (reservationId) {
        return { screen: 'ReservationDetails', params: { _id: String(reservationId) } };
    }

    if (orderId) {
        if (roleKey === 'cashier' || roleKey === 'deliverydriver' || cashierOrderMatch) {
            return { screen: 'OrderDetail_Cashier', params: buildOrderParams(orderId, orderNo) };
        }
        if (roleKey === 'headchef') {
            const tabName = data.assignedToEmployeeId
                ? getTranslation('myaasignments')
                : getTranslation('kitchen');
            return { screen: 'MainApp', params: { screen: tabName } };
        }
        if (roleKey === 'chef') {
            return { screen: 'MainApp', params: { screen: getTranslation('myaasignments') } };
        }
        if (roleKey === 'host') {
            return { screen: 'MainApp', params: { screen: getTranslation('Reservations') } };
        }
        return { screen: 'OrderDetail', params: buildOrderParams(orderId, orderNo) };
    }

    if (type.includes('reserv') || /\/Reservations/i.test(rawPath)) {
        if (roleKey === 'host' || !roleKey) {
            return { screen: 'MainApp', params: { screen: getTranslation('Reservations') } };
        }
    }

    if (type.includes('kot') || type.includes('kitchen') || /\/(Kitchen|MyAssignments)/i.test(rawPath)) {
        if (roleKey === 'headchef') {
            return { screen: 'MainApp', params: { screen: getTranslation('kitchen') } };
        }
        if (roleKey === 'chef') {
            return { screen: 'MainApp', params: { screen: getTranslation('myaasignments') } };
        }
    }

    if ((type.includes('delivery') || /\/DeliveryOrders/i.test(rawPath)) && roleKey === 'deliverydriver') {
        return { screen: 'MainApp', params: { screen: getTranslation('deliveryorders') } };
    }

    if (type.includes('order') || /\/Order/i.test(rawPath)) {
        if (roleKey === 'waiter' || roleKey === 'cashier') {
            return { screen: 'MainApp', params: { screen: getTranslation('orders') } };
        }
        if (roleKey === 'deliverydriver') {
            return { screen: 'MainApp', params: { screen: getTranslation('deliveryorders') } };
        }
        if (roleKey === 'chef') {
            return { screen: 'MainApp', params: { screen: getTranslation('myaasignments') } };
        }
        if (roleKey === 'headchef') {
            return { screen: 'MainApp', params: { screen: getTranslation('kitchen') } };
        }
    }

    return null;
};