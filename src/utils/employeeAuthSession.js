import AsyncStorage from '@react-native-async-storage/async-storage';
import { CommonActions } from '@react-navigation/native';
import Constants from 'expo-constants';
import { showToast } from '../Components/Custom/Toast';
import { translateForLocale } from '../context/translation';
import { resetNotificationState } from './notificationService';
import {
    EMPLOYEE_PUSH_TOKEN_KEY,
    navigationRef,
    resetEmployeePushTokenCache,
} from './pushNotifications';
import { clearEmployeeToken, getEmployeeToken } from './secureTokenStorage';

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LANGUAGE_CODE_STORAGE_KEY = 'savoryopsemployeelanguagecode';
const LANGUAGE_NAME_STORAGE_KEY = 'savoryopsemployeelangugage';

const EXCLUDED_AUTH_PATHS = [
    '/employee/general/signinphonesendotp',
    '/employee/general/signinphoneverify',
    '/employee/general/logout',
    '/employee/attendance/pinlookup',
];

let interceptorInstalled = false;
let originalFetch = null;
let activeLogoutPromise = null;
let pendingResetToSignIn = false;
const logoutCacheClearers = new Set();

const decodeBase64 = (input) => {
    const clean = String(input || '').replace(/-/g, '+').replace(/_/g, '/');
    const padded = clean.padEnd(Math.ceil(clean.length / 4) * 4, '=');

    if (typeof globalThis?.atob === 'function') {
        return globalThis.atob(padded);
    }

    let output = '';
    for (let i = 0; i < padded.length; i += 4) {
        const enc1 = BASE64_CHARS.indexOf(padded[i]);
        const enc2 = BASE64_CHARS.indexOf(padded[i + 1]);
        const enc3 = BASE64_CHARS.indexOf(padded[i + 2]);
        const enc4 = BASE64_CHARS.indexOf(padded[i + 3]);

        if (enc1 < 0 || enc2 < 0) break;

        const chr1 = (enc1 << 2) | (enc2 >> 4);
        const chr2 = ((enc2 & 15) << 4) | (enc3 >> 2);
        const chr3 = ((enc3 & 3) << 6) | enc4;

        output += String.fromCharCode(chr1);
        if (enc3 !== -1 && padded[i + 2] !== '=') {
            output += String.fromCharCode(chr2);
        }
        if (enc4 !== -1 && padded[i + 3] !== '=') {
            output += String.fromCharCode(chr3);
        }
    }
    return output;
};

const decodeJwtPayload = (token) => {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length < 2) return null;

    try {
        const decoded = decodeBase64(parts[1]);
        const utf8Json = decodeURIComponent(
            decoded
                .split('')
                .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
                .join('')
        );
        return JSON.parse(utf8Json);
    } catch {
        try {
            return JSON.parse(decodeBase64(parts[1]));
        } catch {
            return null;
        }
    }
};

const isEmployeeTokenExpired = (token) => {
    if (!token || typeof token !== 'string') return true;
    const parts = token.split('.');
    if (parts.length < 3) return true;

    const payload = decodeJwtPayload(token);
    if (!payload || typeof payload !== 'object') return true;

    // Older employee tokens may be signed without `exp` and are invalidated via DB token checks on the server.
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
        return false;
    }
    return Date.now() >= payload.exp * 1000;
};

export const registerLogoutCacheClearer = (fn) => {
    if (typeof fn !== 'function') return () => {};
    logoutCacheClearers.add(fn);
    return () => {
        logoutCacheClearers.delete(fn);
    };
};

const runLogoutCacheClearers = () => {
    logoutCacheClearers.forEach((clearFn) => {
        try {
            clearFn();
        } catch (err) {
            console.log('[Auth] Logout cache clearer error:', err?.message || err);
        }
    });
    if (global?.eventEmitter) {
        try {
            global.eventEmitter.emit('employeeSessionReset');
        } catch {
            // Ignore emitter errors
        }
    }
};

const getBackendUrl = () => {
    const raw =
        Constants.expoConfig?.extra?.BACKEND_URL ||
        Constants.manifest?.extra?.BACKEND_URL ||
        '';
    return String(raw || '').replace(/\/+$/, '');
};

const isBackendRequestUrl = (rawUrl) => {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    if (rawUrl.startsWith('/')) return true;

    const backendUrl = getBackendUrl();
    if (!backendUrl) return false;
    return rawUrl.toLowerCase().startsWith(backendUrl.toLowerCase());
};

const getPathnameFromUrl = (rawUrl) => {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    try {
        if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
            return new URL(rawUrl).pathname.toLowerCase();
        }
    } catch {
        // Fallback to manual strip below
    }
    return rawUrl.split('?')[0].split('#')[0].toLowerCase();
};

const isExcludedAuthPath = (pathname) =>
    Boolean(pathname && EXCLUDED_AUTH_PATHS.some((excluded) => pathname.includes(excluded)));

const isEmployeeProtectedApiPath = (pathname) => {
    if (!pathname || isExcludedAuthPath(pathname)) return false;
    return pathname.startsWith('/employee/') || pathname.startsWith('/general/notifications');
};

const isValidAuthHeaderValue = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return false;
    const lower = raw.toLowerCase();
    if (!lower.startsWith('bearer ')) return false;
    const token = raw.slice(7).trim();
    return Boolean(
        token &&
            token !== 'null' &&
            token !== 'undefined' &&
            token !== 'cookie_session'
    );
};

const extractHeaderValue = (headers, headerName) => {
    if (!headers) return '';
    const targetLower = headerName.toLowerCase();
    if (typeof headers.get === 'function') {
        return headers.get(headerName) || headers.get(targetLower) || '';
    }
    if (Array.isArray(headers)) {
        const pair = headers.find(([k]) => String(k || '').toLowerCase() === targetLower);
        return pair ? String(pair[1] || '') : '';
    }
    if (typeof headers === 'object') {
        const matchedKey = Object.keys(headers).find((k) => k.toLowerCase() === targetLower);
        return matchedKey ? String(headers[matchedKey] || '') : '';
    }
    return '';
};

const getRequestAuthState = (input, init) => {
    const initAuth = extractHeaderValue(init?.headers, 'Authorization');
    if (isValidAuthHeaderValue(initAuth)) return true;

    if (typeof input === 'object' && input !== null && input.headers) {
        const reqAuth = extractHeaderValue(input.headers, 'Authorization');
        if (isValidAuthHeaderValue(reqAuth)) return true;
    }
    return false;
};

const cloneHeadersWithAuth = (baseHeaders, token) => {
    if (!baseHeaders) {
        return { Authorization: `Bearer ${token}` };
    }
    if (typeof Headers !== 'undefined' && baseHeaders instanceof Headers) {
        const nextHeaders = new Headers(baseHeaders);
        nextHeaders.set('Authorization', `Bearer ${token}`);
        return nextHeaders;
    }
    if (Array.isArray(baseHeaders)) {
        const filtered = baseHeaders.filter(([k]) => String(k || '').toLowerCase() !== 'authorization');
        return [...filtered, ['Authorization', `Bearer ${token}`]];
    }
    if (typeof baseHeaders === 'object') {
        return { ...baseHeaders, Authorization: `Bearer ${token}` };
    }
    return { Authorization: `Bearer ${token}` };
};

const resetToSignInScreen = (navigation) => {
    const resetAction = CommonActions.reset({
        index: 0,
        routes: [{ name: 'SignIn' }],
    });

    if (navigation && typeof navigation.dispatch === 'function') {
        pendingResetToSignIn = false;
        navigation.dispatch(resetAction);
        return;
    }

    if (navigationRef?.isReady?.()) {
        pendingResetToSignIn = false;
        navigationRef.dispatch(resetAction);
        return;
    }

    pendingResetToSignIn = true;
};

export const flushPendingLogoutNavigation = () => {
    if (!pendingResetToSignIn) return;
    if (navigationRef?.isReady?.()) {
        pendingResetToSignIn = false;
        navigationRef.dispatch(
            CommonActions.reset({
                index: 0,
                routes: [{ name: 'SignIn' }],
            })
        );
    }
};

export const performEmployeeLogout = async ({
    reason = 'expired',
    navigation = null,
    showFeedbackToast = true,
    revokeOnServer = true,
} = {}) => {
    if (activeLogoutPromise) {
        return activeLogoutPromise;
    }

    activeLogoutPromise = (async () => {
        let locale = 'en';
        let savedLanguageName = null;

        try {
            const [storedLocale, storedLangName, employeeid, legacyEmployeeId, employeeToken, fcmToken] =
                await Promise.all([
                    AsyncStorage.getItem(LANGUAGE_CODE_STORAGE_KEY).catch(() => null),
                    AsyncStorage.getItem(LANGUAGE_NAME_STORAGE_KEY).catch(() => null),
                    AsyncStorage.getItem('employeeid').catch(() => null),
                    AsyncStorage.getItem('employeeId').catch(() => null),
                    getEmployeeToken().catch(() => null),
                    AsyncStorage.getItem(EMPLOYEE_PUSH_TOKEN_KEY).catch(() => null),
                ]);

            if (storedLocale) locale = storedLocale;
            if (storedLangName) savedLanguageName = storedLangName;

            const activeEmployeeId = employeeid || legacyEmployeeId;
            const backendUrl = getBackendUrl();

            if (revokeOnServer && reason === 'manual' && backendUrl && employeeToken) {
                const fetchFn = originalFetch || globalThis.fetch;
                try {
                    const controller = new AbortController();
                    const timeoutId = setTimeout(() => controller.abort(), 6000);
                    await fetchFn(`${backendUrl}/Employee/General/Logout`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'x-user': 'employee',
                            Authorization: `Bearer ${employeeToken}`,
                        },
                        body: JSON.stringify({
                            token: employeeToken,
                            employeeId: activeEmployeeId,
                            ...(fcmToken ? { fcmToken } : {}),
                        }),
                        signal: controller.signal,
                    });
                    clearTimeout(timeoutId);
                } catch (apiErr) {
                    console.log('[Auth] Logout API call error:', apiErr?.message || apiErr);
                }
            }

            const hadSessionData = Boolean(employeeToken || activeEmployeeId);

            await AsyncStorage.clear();
            await clearEmployeeToken();
            await resetEmployeePushTokenCache();
            resetNotificationState();
            runLogoutCacheClearers();

            if (storedLocale) {
                await AsyncStorage.setItem(LANGUAGE_CODE_STORAGE_KEY, storedLocale).catch(() => {});
            }
            if (savedLanguageName) {
                await AsyncStorage.setItem(LANGUAGE_NAME_STORAGE_KEY, savedLanguageName).catch(() => {});
            }

            if (showFeedbackToast) {
                if (reason === 'expired' && hadSessionData) {
                    showToast(
                        'error',
                        translateForLocale(locale, 'error'),
                        translateForLocale(locale, 'gcsessionexpired')
                    );
                } else if (reason === 'manual') {
                    showToast(
                        'success',
                        translateForLocale(locale, 'loggedout'),
                        translateForLocale(locale, 'youhavebeenloggedoutsuccessfully')
                    );
                }
            }

            resetToSignInScreen(navigation);
        } catch (err) {
            console.log('[Auth] Error during employee logout cleanup:', err?.message || err);
        } finally {
            activeLogoutPromise = null;
        }
    })();

    return activeLogoutPromise;
};

export const validateEmployeeSessionOrLogout = async () => {
    try {
        const [token, employeeid, legacyEmployeeId] = await Promise.all([
            getEmployeeToken(),
            AsyncStorage.getItem('employeeid'),
            AsyncStorage.getItem('employeeId'),
        ]);
        const hasEmployeeId = Boolean(employeeid || legacyEmployeeId);

        if (!token) {
            if (hasEmployeeId) {
                await performEmployeeLogout({
                    reason: 'expired',
                    revokeOnServer: false,
                    showFeedbackToast: true,
                });
            }
            return false;
        }

        if (isEmployeeTokenExpired(token)) {
            await performEmployeeLogout({
                reason: 'expired',
                revokeOnServer: false,
                showFeedbackToast: true,
            });
            return false;
        }

        return true;
    } catch {
        return false;
    }
};

const createLocalUnauthorizedResponse = () => {
    const payload = JSON.stringify({
        message: 'Unauthorized employee session.',
        authExpired: true,
    });
    if (typeof Response !== 'undefined') {
        return new Response(payload, {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
        });
    }
    return {
        ok: false,
        status: 401,
        json: async () => JSON.parse(payload),
        text: async () => payload,
    };
};

export const installGlobalEmployeeAuthInterceptor = () => {
    if (interceptorInstalled || typeof globalThis?.fetch !== 'function') {
        return;
    }

    originalFetch = globalThis.fetch.bind(globalThis);
    interceptorInstalled = true;

    globalThis.fetch = async (input, init = {}) => {
        const rawUrl = typeof input === 'string' ? input : input?.url || '';
        if (!isBackendRequestUrl(rawUrl)) {
            return originalFetch(input, init);
        }

        const pathname = getPathnameFromUrl(rawUrl);
        if (isExcludedAuthPath(pathname)) {
            return originalFetch(input, init);
        }

        const isProtectedPath = isEmployeeProtectedApiPath(pathname);
        let nextInput = input;
        let nextInit = init;

        if (isProtectedPath) {
            const storedToken = await getEmployeeToken();
            if (!storedToken || isEmployeeTokenExpired(storedToken)) {
                await performEmployeeLogout({
                    reason: 'expired',
                    revokeOnServer: false,
                    showFeedbackToast: true,
                });
                return createLocalUnauthorizedResponse();
            }

            if (!getRequestAuthState(nextInput, nextInit)) {
                const existingHeaders =
                    nextInit?.headers ||
                    (typeof nextInput === 'object' && nextInput !== null ? nextInput.headers : undefined);
                nextInit = {
                    ...(nextInit || {}),
                    headers: cloneHeadersWithAuth(existingHeaders, storedToken),
                };
            }
        }

        const response = await originalFetch(nextInput, nextInit);

        if (response && response.status === 401 && isProtectedPath) {
            await performEmployeeLogout({
                reason: 'expired',
                revokeOnServer: false,
                showFeedbackToast: true,
            });
        }

        return response;
    };
};
