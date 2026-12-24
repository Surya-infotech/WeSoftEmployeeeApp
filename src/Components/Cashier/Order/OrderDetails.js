import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNavigation, useRoute } from "@react-navigation/native";
import Constants from "expo-constants";
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import OrderStatusModal from '../../Custom/Modal/OrderStatusModal';
import OrderStatusRBSheet from '../../Custom/RBSheet/OrderStatusRBSheet';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTranslation } from "../../../context/translation";
import theme from '../../../styles/theme';
import { showToast } from '../../Custom/Toast';
import { useDateFormat } from '../../../hooks/useDateFormat';
import { formatPrice } from '../../../utils/currencyFormatter';
import { getOrderStatusColor, getOrderStatusIcon, getItemStatusColor, getPaymentStatusColor, getPaymentStatusIcon, getOrderTypeIcon, getOrderTypeBackgroundColor } from '../../../utils/statusUtils';
import OrderDetailsShimmer from '../../Custom/Shimmer/Order/OrderDetailsShimmer';
import LoadingModal from '../../Custom/LoadingModal';
import OrderBillDetails from '../../Custom/Order/OrderBillDetails';
import PayByQrLinkModal from '../../Custom/Order/PayByQrLinkModal';
import { formatOrderItemQtyLabel, getOrderItemBaseLineAmount, isWeightedOrderItem } from '../../../utils/scaleBarcodeParser';
import { useShift } from '../../../context/ShiftContext';
import { getStoredEmployeeNumericId } from '../../../utils/employeeStorageHelper';
import { registerLogoutCacheClearer } from '../../../utils/employeeAuthSession';

const cashierOrderDetailsCache = new Map();
registerLogoutCacheClearer(() => {
    cashierOrderDetailsCache.clear();
});
const PAYMENT_CASH = 'Cash';
const PAYMENT_QR = 'PayByQr';

const OrderDetail_Cashier = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const route = useRoute();
    const { orderId, orderNo } = route.params;
    const { formatOrderDate, refreshFormatSettings } = useDateFormat();
    const { activeShift, openModal, fetchActiveShift } = useShift();
    const cachedDetail = cashierOrderDetailsCache.get(orderId) || null;
    const [order, setOrder] = useState(cachedDetail);
    const [loading, setLoading] = useState(!cachedDetail);
    const [refreshing, setRefreshing] = useState(false);
    const loadedOrderIdRef = useRef(cachedDetail ? orderId : null);
    const [isConfirmingPayment, setIsConfirmingPayment] = useState(false);
    const [paymentMethod, setPaymentMethod] = useState(PAYMENT_CASH);
    const [qrModalVisible, setQrModalVisible] = useState(false);
    const [isUpdatingOrder, setIsUpdatingOrder] = useState(false);
    const [canCloseOrder, setCanCloseOrder] = useState(false);
    const [canAssignDriver, setCanAssignDriver] = useState(false);
    const [isUpdatingDeliveryStatus, setIsUpdatingDeliveryStatus] = useState(false);
    const [isDeliveryDriver, setIsDeliveryDriver] = useState(false);
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const rbSheetRef = useRef(null);
    const closeOrderModalRef = useRef(null);
    const excessDepositModalRef = useRef(null);
    const [excessDepositInfo, setExcessDepositInfo] = useState(null);

    const itemStatusRBSheetRef = useRef(null);
    const [selectedItemStatusLogs, setSelectedItemStatusLogs] = useState([]);
    const [selectedItemName, setSelectedItemName] = useState('');

    const assignDriverRBSheetRef = useRef(null);
    const [deliveryDrivers, setDeliveryDrivers] = useState([]);
    const [selectedDriverId, setSelectedDriverId] = useState(null);
    const [selectedDriverName, setSelectedDriverName] = useState('');
    const [isLoadingDrivers, setIsLoadingDrivers] = useState(false);
    const [isAssigningDriver, setIsAssigningDriver] = useState(false);

    const handlePresentModalPress = useCallback(() => { rbSheetRef.current?.open(); }, []);

    const handlePresentItemStatusModalPress = useCallback((itemLogs, itemName) => {
        setSelectedItemStatusLogs(itemLogs);
        setSelectedItemName(itemName);
        itemStatusRBSheetRef.current?.open();
    }, []);

    const handleOpenAssignDriver = useCallback(async () => {
        setSelectedDriverId(null);
        setSelectedDriverName('');
        setDeliveryDrivers([]);
        assignDriverRBSheetRef.current?.open();
        setIsLoadingDrivers(true);
        try {
            const ownerId = await AsyncStorage.getItem('ownerid');
            const branchId = await AsyncStorage.getItem('selectedBranchid');
            const response = await fetch(
                `${BACKEND_URL}/Employee/Order/Cashier/GetDeliveryDrivers/${ownerId}/${branchId}`,
                { method: 'GET', headers: { 'Content-Type': 'application/json', 'x-user': 'admin' } }
            );
            if (response.ok) {
                const data = await response.json();
                const raw = Array.isArray(data) ? data : (data.drivers ?? []);
                const normalized = raw.map(d => ({
                    employeeid: d.employeeid,
                    employeeName: `${d.employeefirstname || ''} ${d.employeelastname || ''}`.trim() || d.employeename || '',
                    mobileNumber: d.phone || d.phonenumber || '',
                }));
                setDeliveryDrivers(normalized);
            } else {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            }
        } catch (error) {
            console.log('Error fetching drivers:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setIsLoadingDrivers(false);
        }
    }, [BACKEND_URL, getTranslation]);

    const handleAssignDriver = useCallback(async () => {
        if (!selectedDriverId) {
            showToast('error', getTranslation('error'), getTranslation('pleaseselectadriver'));
            return;
        }
        setIsAssigningDriver(true);
        try {
            const ownerId = await AsyncStorage.getItem('ownerid');
            const branchId = await AsyncStorage.getItem('selectedBranchid');
            const response = await fetch(
                `${BACKEND_URL}/Employee/Order/Cashier/AssignDriverToOrder/${orderId}/${ownerId}/${branchId}`,
                {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                    body: JSON.stringify({ employeeId: selectedDriverId }),
                }
            );

            if (response.ok) {
                showToast('success', getTranslation('success'), getTranslation('driverassignedsuccessfully'));
                assignDriverRBSheetRef.current?.close();
                fetchOrderDetail();
            } else {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            }
        } catch (error) {
            console.log('Error assigning driver:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setIsAssigningDriver(false);
        }
    }, [BACKEND_URL, orderId, selectedDriverId, selectedDriverName, getTranslation, fetchOrderDetail]);

    const fetchOrderDetail = useCallback(async ({ silent = false } = {}) => {
        const hasCached = cashierOrderDetailsCache.has(orderId);
        if (!silent && loadedOrderIdRef.current !== orderId && !hasCached) {
            setLoading(true);
        }
        try {
            const ownerId = await AsyncStorage.getItem("ownerid");
            const response = await fetch(`${BACKEND_URL}/Employee/Order/GetOrderByOrderNo/${orderId}/${ownerId}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
            });

            const data = await response.json();
            if (response.ok) {
                let calculatedTaxes = [];
                let totalCalculatedTax = 0;

                let subtotalPrice = data.subtotalprice !== undefined ? parseFloat(data.subtotalprice) : 0;
                const isOrderCancelled = String(data.orderstatus || data.orderStatus || '').toLowerCase() === 'cancelled';
                if (isOrderCancelled && (!subtotalPrice || Number(subtotalPrice) === 0)) {
                    let sub = 0;
                    (data.kotDetails || []).forEach(k => {
                        (k.kotItems || []).forEach(i => {
                            const itemQty = Number(i.qty ?? i.quantity) || 1;
                            const itemPrice = parseFloat(i.price || 0);
                            const selectedAddons = (i.addons || []).filter(a => a.selected === true || a.selected === undefined);
                            const addonsTotal = selectedAddons.reduce((sum, a) => sum + (parseFloat(a.addonprice ?? a.price ?? 0) * itemQty), 0);
                            sub += (itemPrice * itemQty + addonsTotal);
                        });
                    });
                    if (sub > 0) {
                        subtotalPrice = parseFloat(sub.toFixed(data.decimal || 2));
                    }
                }

                if (data.taxes && data.taxes.length > 0 && subtotalPrice !== undefined) {
                    calculatedTaxes = data.taxes.map(tax => {
                        let taxAmount = 0;
                        if (tax.taxtype === 'percentage') {
                            taxAmount = (parseFloat(subtotalPrice) * parseFloat(tax.price)) / 100;
                        } else if (tax.taxtype === 'fixed') {
                            taxAmount = parseFloat(tax.price);
                        }
                        totalCalculatedTax += taxAmount;
                        return { ...tax, amount: taxAmount };
                    });
                }

                const finalTotalTax = data.totaltax !== undefined ? parseFloat(data.totaltax) : totalCalculatedTax;
                const finalTotalPrice = data.totalprice !== undefined && parseFloat(data.totalprice) >= 0 ? parseFloat(data.totalprice) : (subtotalPrice + finalTotalTax);

                const formattedOrder = {
                    ...data,
                    subtotalprice: subtotalPrice,
                    taxes: calculatedTaxes.length > 0 ? calculatedTaxes : data.taxes,
                    totaltax: finalTotalTax,
                    totalprice: finalTotalPrice,
                };
                cashierOrderDetailsCache.set(orderId, formattedOrder);
                loadedOrderIdRef.current = orderId;
                setOrder(formattedOrder);
            } else {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                if (!silent || loadedOrderIdRef.current !== orderId) {
                    setOrder(null);
                }
            }
        } catch (err) {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            console.log("Error fetching order details:", err);
            if (!silent || loadedOrderIdRef.current !== orderId) {
                setOrder(null);
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [BACKEND_URL, orderId]);

    const handleConfirmPayment = useCallback(async () => {
        if (!paymentMethod) {
            showToast('error', getTranslation('error'), getTranslation('pleaseselectpaymentmethod'));
            return;
        }

        if (!activeShift || String(activeShift.status || '').toLowerCase() !== 'open') {
            showToast(
                'error',
                getTranslation('shiftrequired'),
                getTranslation('pleaseopenshiftbeforecheckout')
            );
            openModal('OPEN');
            return;
        }

        setIsConfirmingPayment(true);
        try {
            const ownerId = await AsyncStorage.getItem("ownerid");
            const employeeId = await getStoredEmployeeNumericId();
            const response = await fetch(`${BACKEND_URL}/Employee/Order/Cashier/ConfirmPayment/${orderId}/${ownerId}/${employeeId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                body: JSON.stringify({ paymentmethod: paymentMethod }),
            });

            const data = await response.json().catch(() => ({}));
            if (response.ok) {
                showToast('success', getTranslation('success'), getTranslation('paymentconfirmedsuccessfully'));
                fetchActiveShift();
                if (data?.depositExcessRefundPrompt) {
                    const p = data.depositExcessRefundPrompt;
                    setExcessDepositInfo({
                        id: p.reservationNo ?? p.reservationid ?? "",
                        amount: Number(p.excessAmount || 0).toFixed(2),
                    });
                    excessDepositModalRef.current?.open();
                }
                fetchOrderDetail();
            } else {
                showToast('error', getTranslation('error'), data?.message || getTranslation('failedtoconfirmpayment'));
            }
        } catch (error) {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            console.log("Error confirming payment:", error);
        } finally {
            setIsConfirmingPayment(false);
        }
    }, [BACKEND_URL, activeShift, fetchActiveShift, orderId, fetchOrderDetail, getTranslation, openModal, paymentMethod]);

    const updateOrderStatusToCompleted = useCallback(async () => {
        try {
            const ownerId = await AsyncStorage.getItem("ownerid");
            const response = await fetch(`${BACKEND_URL}/Employee/Order/UpdateOrderStatus/${orderId}/${ownerId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                body: JSON.stringify({}),
            });

            if (response.ok) {
                showToast('success', getTranslation('success'), getTranslation('ordermarkedascompleted'));
                fetchOrderDetail();
            } else {
                showToast('error', getTranslation('error'), getTranslation('failedtomarkorderascompleted'));
            }
        } catch (error) {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            console.log("Error marking order as completed:", error);
        } finally {
            setIsUpdatingOrder(false);
        }
    }, [BACKEND_URL, orderId, fetchOrderDetail, getTranslation]);

    const getDeliveryStatusSuccessMessage = useCallback((orderStatus) => {
        switch (orderStatus) {
            case 'On the Way':
                return getTranslation('orderonthewaysuccessfully');
            case 'Delivered':
                return getTranslation('orderdeliveredsuccessfully');
            default:
                return getTranslation('orderstatusupdatedsuccessfully');
        }
    }, [getTranslation]);

    const updateDeliveryOrderStatus = useCallback(async (orderStatus) => {
        setIsUpdatingDeliveryStatus(true);
        try {
            const ownerId = await AsyncStorage.getItem('ownerid');
            const branchId = await AsyncStorage.getItem('selectedBranchid');
            const employeeId = await getStoredEmployeeNumericId();
            const response = await fetch(
                `${BACKEND_URL}/Employee/Order/Delivery/UpdateDeliveryOrderStatus/${orderId}/${ownerId}/${branchId}/${employeeId}`,
                {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                    body: JSON.stringify({ orderStatus }),
                }
            );
            if (response.ok) {
                showToast('success', getTranslation('success'), getDeliveryStatusSuccessMessage(orderStatus));
                fetchOrderDetail();
            } else {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            }
        } catch (error) {
            console.log('Error updating delivery order status:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setIsUpdatingDeliveryStatus(false);
        }
    }, [BACKEND_URL, orderId, getTranslation, fetchOrderDetail, getDeliveryStatusSuccessMessage]);

    const handleMarkOnTheWay = useCallback(() => {
        updateDeliveryOrderStatus('On the Way');
    }, [updateDeliveryOrderStatus]);

    const handleMarkDelivered = useCallback(() => {
        updateDeliveryOrderStatus('Delivered');
    }, [updateDeliveryOrderStatus]);

    const handleCloseOrderModalOpen = useCallback(() => {
        closeOrderModalRef.current?.open();
    }, []);

    const handleCloseOrderConfirm = useCallback(() => {
        setIsUpdatingOrder(true);
        updateOrderStatusToCompleted();
    }, [updateOrderStatusToCompleted]);

    useEffect(() => {
        fetchOrderDetail();
    }, [fetchOrderDetail]);

    useEffect(() => {
        const loadEmployeeRole = async () => {
            try {
                const role = await AsyncStorage.getItem('employeerole');
                setIsDeliveryDriver(role === 'Delivery Driver');
            } catch {
                setIsDeliveryDriver(false);
            }
        };
        loadEmployeeRole();
    }, []);

    useEffect(() => {
        setPaymentMethod(PAYMENT_CASH);
    }, [order?._id]);

    useEffect(() => {
        if (order) {
            const orderStatusLower = String(order?.orderstatus || '').trim().toLowerCase();
            const orderNotAlreadyCompleted = orderStatusLower !== 'completed';
            const orderNotCancelled = orderStatusLower !== 'cancelled';
            const orderNotDelivered = orderStatusLower !== 'delivered';
            const isDelivery = String(order?.ordertype || '').trim().toLowerCase() === 'delivery';

            const kots = order.kotDetails || [];
            const activeKots = kots.filter(
                (kot) => String(kot?.kotStatus || '').trim().toLowerCase() !== 'cancelled'
            );

            const isReadyOrCompletedStatus = (status) => {
                const s = String(status || '').trim().toLowerCase();
                return s === 'ready to serve' || s === 'completed' || s === 'complete';
            };

            const allActiveKotsCompleted =
                activeKots.length > 0 &&
                activeKots.every((kot) => {
                    const s = String(kot?.kotStatus || '').trim().toLowerCase();
                    return s === 'completed' || s === 'complete';
                });

            const allActiveKotsReadyOrCompleted =
                activeKots.length > 0 &&
                activeKots.every((kot) => isReadyOrCompletedStatus(kot?.kotStatus));

            const activeOrderItems = [];
            activeKots.forEach((kot) => {
                if (kot.kotItems?.length) {
                    activeOrderItems.push(
                        ...kot.kotItems.filter(
                            (item) => String(item?.itemStatus || '').trim().toLowerCase() !== 'cancelled'
                        )
                    );
                }
            });

            const allItemsReadyOrCompleted =
                activeOrderItems.length > 0 &&
                activeOrderItems.every((item) => isReadyOrCompletedStatus(item?.itemStatus));

            const isKotsOrItemsReady = allActiveKotsReadyOrCompleted || allItemsReadyOrCompleted;

            setCanCloseOrder(
                !isDelivery &&
                orderNotAlreadyCompleted &&
                orderNotCancelled &&
                (allActiveKotsCompleted || isKotsOrItemsReady)
            );
            setCanAssignDriver(
                !isDeliveryDriver &&
                isDelivery &&
                orderNotCancelled &&
                orderNotDelivered &&
                (isKotsOrItemsReady || activeKots.length === 0)
            );
        } else {
            setCanCloseOrder(false);
            setCanAssignDriver(false);
        }
    }, [order, isDeliveryDriver]);

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        refreshFormatSettings();
        fetchOrderDetail({ silent: true });
    }, [refreshFormatSettings, fetchOrderDetail]);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: `${getTranslation("orderNo")} #${order?.orderno || orderNo}`,
            headerTitleAlign: 'left',
            headerBackVisible: false,
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
            headerRight: order ? () => (
                <TouchableOpacity onPress={handlePresentModalPress} style={styles.historyIconButton}>
                    <MaterialIcons name="history" size={26} color="#6200EA" />
                </TouchableOpacity>
            ) : null,
        });
    }, [navigation, order, orderNo, handlePresentModalPress]);

    const hasTableDetails = useMemo(() => {
        const areas = order?.areatabledetails;
        if (!Array.isArray(areas) || areas.length === 0) return false;
        return areas.some(
            (area) => Array.isArray(area?.tables) && area.tables.length > 0
        );
    }, [order]);

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.flexOne} edges={['bottom']}>
                <ScrollView >
                    <OrderDetailsShimmer />
                </ScrollView>
            </SafeAreaView>
        );
    }

    if (!order && !refreshing) {
        return (
            <SafeAreaView style={styles.flexOne} edges={['bottom']}>
                <View style={styles.noOrdersContainer}>
                    <MaterialIcons name="receipt-long" size={80} color="#999" />
                    <Text style={styles.noOrdersTitle}>{getTranslation("ordernotfound")}</Text>
                    <Text style={styles.noOrdersText}>{getTranslation("theorderdetailsyourlookinforcouldnotbefound")}</Text>
                    <TouchableOpacity style={styles.retryButton} onPress={onRefresh}>
                        <MaterialIcons name="refresh" size={20} color="#fff" style={styles.buttonIconSpacing} />
                        <Text style={styles.retryButtonText}>{getTranslation("taptoretry")}</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    const sortedStatusLogs = order?.statusLogs ? [...order.statusLogs].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)) : [];
    const sortItemStatusLogs = (logs) => { return Array.isArray(logs) ? [...logs].filter(Boolean).sort((a, b) => new Date(b?.updatedAt || 0) - new Date(a?.updatedAt || 0)) : []; };

    const currentOrderStatus = order?.orderstatus || order?.orderStatus;
    const orderPaymentStatusVal = order?.paymentstatus || order?.paymentStatus;
    const displayPaymentStatus = currentOrderStatus === "Cancelled"
        ? (orderPaymentStatusVal === "Paid" ? "Refunded" : (orderPaymentStatusVal === "UnPaid" ? "Void" : (orderPaymentStatusVal || "Void")))
        : orderPaymentStatusVal;

    const isPaymentPaid = order?.paymentstatus === 'Paid';
    const showPaymentConfirmSection =
        order?.orderstatus === 'Completed' && order?.paymentstatus !== 'Paid';

    const showOnTheWayButton =
        isDeliveryDriver && order?.orderstatus === 'Driver Assigned';

    const showDeliveredButton =
        isDeliveryDriver && order?.orderstatus === 'On the Way';

    const paymentTabIconColor = (selected) =>
        selected ? theme.colors.primary : theme.colors.textMuted;

    const itemsMatch = (item1, item2) => {
        if (!item1 || !item2) return false;
        if (isWeightedOrderItem(item1) || isWeightedOrderItem(item2)) return false;
        const name1 = typeof item1.itemname === 'object' ? JSON.stringify(item1.itemname) : String(item1.itemname || '');
        const name2 = typeof item2.itemname === 'object' ? JSON.stringify(item2.itemname) : String(item2.itemname || '');
        if (name1 !== name2) return false;
        if (item1.specialInstructions !== item2.specialInstructions) return false;
        if ((item1.itemStatus || '') !== (item2.itemStatus || '')) return false;

        const addons1 = Array.isArray(item1.addons) ? item1.addons : [];
        const addons2 = Array.isArray(item2.addons) ? item2.addons : [];
        if (addons1.length !== addons2.length) return false;

        for (let i = 0; i < addons1.length; i++) {
            const a1 = addons1[i];
            const a2 = addons2[i];
            const aName1 = typeof a1 === 'string' ? a1 : (a1?.addonname || a1?.name || '');
            const aName2 = typeof a2 === 'string' ? a2 : (a2?.addonname || a2?.name || '');
            const aPrice1 = Number(a1?.addonprice ?? a1?.price) || 0;
            const aPrice2 = Number(a2?.addonprice ?? a2?.price) || 0;
            if (aName1 !== aName2 || aPrice1 !== aPrice2) {
                return false;
            }
        }

        return true;
    };

    const mergeItems = (items) => {
        if (!Array.isArray(items)) return [];
        const mergedItems = [];

        items.forEach(item => {
            if (!item) return;
            const existingIndex = mergedItems.findIndex(mergedItem => itemsMatch(item, mergedItem));

            if (existingIndex !== -1) {
                mergedItems[existingIndex].qty = (Number(mergedItems[existingIndex].qty) || 0) + (Number(item.qty) || 1);
                if (!mergedItems[existingIndex].cancelreason && item.cancelreason) {
                    mergedItems[existingIndex].cancelreason = item.cancelreason;
                }
                if (!mergedItems[existingIndex].cancelledby && item.cancelledby) {
                    mergedItems[existingIndex].cancelledby = item.cancelledby;
                }
                if (!mergedItems[existingIndex].cancelledat && item.cancelledat) {
                    mergedItems[existingIndex].cancelledat = item.cancelledat;
                }
            } else {
                mergedItems.push({ ...item });
            }
        });

        return mergedItems;
    };

    const isDealItem = (item) => {
        if (!item) return false;
        const rawBundleItems = Array.isArray(item?.bundleItems) && item.bundleItems.length > 0
            ? item.bundleItems
            : (Array.isArray(item?.bundleitems) && item.bundleitems.length > 0
                ? item.bundleitems
                : (Array.isArray(item?.items) && item.items.length > 0 ? item.items : []));
        return Boolean(
            item?.isDeal ||
            item?.isdeal ||
            item?.bundletype ||
            item?.bundleType ||
            item?.dealsbundlesid ||
            item?.dealsBundlesId ||
            rawBundleItems.length > 0
        );
    };

    const getDealBundleItems = (item) => {
        if (!item) return [];
        return Array.isArray(item?.bundleItems) && item.bundleItems.length > 0
            ? item.bundleItems
            : (Array.isArray(item?.bundleitems) && item.bundleitems.length > 0
                ? item.bundleitems
                : (Array.isArray(item?.items) && item.items.length > 0 ? item.items : []));
    };

    const consolidateDealItems = (items) => {
        if (!Array.isArray(items) || items.length === 0) return [];

        const result = [];
        const dealPrimaries = [];

        items.forEach((item) => {
            if (!item) return;

            if (!isDealItem(item)) {
                result.push({ ...item });
                return;
            }

            const itemPrice = Number(item?.price) || 0;
            const itemAddons = Array.isArray(item?.addons) ? item.addons : [];
            const itemDealId = item?.dealsbundlesid != null ? Number(item.dealsbundlesid) : (item?.dealsBundlesId != null ? Number(item.dealsBundlesId) : null);
            const itemName = (typeof item?.itemname === 'object' ? (item?.itemname?.en || item?.itemname?.name || JSON.stringify(item.itemname)) : String(item?.itemname || '')).trim().toLowerCase();
            const itemGroupId = item?.dealGroupId || item?.parentDealItemId || null;
            const itemBundleItems = getDealBundleItems(item);

            const isPotentialSecondary = itemPrice === 0 && itemAddons.length === 0;

            let matchedPrimaryEntry = null;

            if (isPotentialSecondary) {
                matchedPrimaryEntry = dealPrimaries.find(entry => {
                    const p = entry.primaryItem;
                    if (itemGroupId && (p.dealGroupId || p.parentDealItemId)) {
                        return (p.dealGroupId === itemGroupId || p.parentDealItemId === itemGroupId || String(p._id) === itemGroupId);
                    }
                    const pDealId = p?.dealsbundlesid != null ? Number(p.dealsbundlesid) : (p?.dealsBundlesId != null ? Number(p.dealsBundlesId) : null);
                    const pName = (typeof p?.itemname === 'object' ? (p?.itemname?.en || p?.itemname?.name || JSON.stringify(p.itemname)) : String(p?.itemname || '')).trim().toLowerCase();

                    const idMatches = (itemDealId != null && pDealId != null && itemDealId === pDealId);
                    const nameMatches = Boolean(itemName && pName && itemName === pName);

                    if (!idMatches && !nameMatches) return false;

                    const pQty = Number(p.qty ?? p.quantity ?? 1);
                    const itQty = Number(item.qty ?? item.quantity ?? 1);
                    if (pQty !== itQty) return false;

                    const pBundleType = String(p.bundletype || p.bundleType || '').toLowerCase();
                    const itBundleType = String(item.bundletype || item.bundleType || '').toLowerCase();
                    if (pBundleType && itBundleType && pBundleType !== itBundleType) return false;

                    return true;
                });
            } else {
                const zeroPricePrimary = dealPrimaries.find(entry => {
                    const p = entry.primaryItem;
                    if (Number(p.price || 0) !== 0) return false;
                    const pDealId = p?.dealsbundlesid != null ? Number(p.dealsbundlesid) : (p?.dealsBundlesId != null ? Number(p.dealsBundlesId) : null);
                    const pName = (typeof p?.itemname === 'object' ? (p?.itemname?.en || p?.itemname?.name || JSON.stringify(p.itemname)) : String(p?.itemname || '')).trim().toLowerCase();
                    const idMatches = (itemDealId != null && pDealId != null && itemDealId === pDealId);
                    const nameMatches = Boolean(itemName && pName && itemName === pName);
                    return (idMatches || nameMatches);
                });

                if (zeroPricePrimary) {
                    const primary = zeroPricePrimary.primaryItem;
                    primary.price = itemPrice;
                    primary.amount = item.amount || (itemPrice * (Number(primary.qty) || 1));
                    primary.addons = itemAddons;
                    const existingBI = getDealBundleItems(primary);
                    const mergedBI = [...existingBI];
                    itemBundleItems.forEach(sBi => {
                        const sId = sBi?.itemid != null ? Number(sBi.itemid) : (sBi?._id != null ? String(sBi._id) : null);
                        const sName = (typeof sBi === 'string' ? sBi : (sBi?.itemname || sBi?.name || '')).trim().toLowerCase();
                        const exists = mergedBI.some(pBi => {
                            const pId = pBi?.itemid != null ? Number(pBi.itemid) : (pBi?._id != null ? String(pBi._id) : null);
                            const pName = (typeof pBi === 'string' ? pBi : (pBi?.itemname || pBi?.name || '')).trim().toLowerCase();
                            if (sId != null && pId != null && sId === pId) return true;
                            if (sName && pName && sName === pName) return true;
                            return false;
                        });
                        if (!exists) mergedBI.push(sBi);
                    });
                    primary.bundleItems = mergedBI;
                    primary.bundleitems = mergedBI;
                    return;
                }
            }

            if (matchedPrimaryEntry) {
                const primary = matchedPrimaryEntry.primaryItem;
                const existingBI = getDealBundleItems(primary);
                const mergedBI = [...existingBI];

                itemBundleItems.forEach(sBi => {
                    const sId = sBi?.itemid != null ? Number(sBi.itemid) : (sBi?._id != null ? String(sBi._id) : null);
                    const sName = (typeof sBi === 'string' ? sBi : (sBi?.itemname || sBi?.name || '')).trim().toLowerCase();

                    const exists = mergedBI.some(pBi => {
                        const pId = pBi?.itemid != null ? Number(pBi.itemid) : (pBi?._id != null ? String(pBi._id) : null);
                        const pName = (typeof pBi === 'string' ? pBi : (pBi?.itemname || pBi?.name || '')).trim().toLowerCase();
                        if (sId != null && pId != null && sId === pId) return true;
                        if (sName && pName && sName === pName) return true;
                        return false;
                    });

                    if (!exists) {
                        mergedBI.push(sBi);
                    }
                });

                primary.bundleItems = mergedBI;
                primary.bundleitems = mergedBI;

                if (!primary.cancelreason && item.cancelreason) primary.cancelreason = item.cancelreason;
                if (!primary.cancelledby && item.cancelledby) primary.cancelledby = item.cancelledby;
                if (!primary.cancelledat && item.cancelledat) primary.cancelledat = item.cancelledat;

                if (!primary.specialInstructions && item.specialInstructions) {
                    primary.specialInstructions = item.specialInstructions;
                }
            } else {
                const newPrimary = {
                    ...item,
                    isDeal: true,
                    bundleItems: [...itemBundleItems],
                    bundleitems: [...itemBundleItems],
                };
                dealPrimaries.push({ primaryItem: newPrimary });
                result.push(newPrimary);
            }
        });

        return result;
    };

    const getAllItemsFromKOTs = () => {
        if (!order?.kotDetails || !Array.isArray(order.kotDetails) || order.kotDetails.length === 0) return [];

        const allItems = [];
        order.kotDetails.forEach(kot => {
            if (kot?.kotItems && Array.isArray(kot.kotItems) && kot.kotItems.length > 0) {
                kot.kotItems.forEach(item => {
                    if (!item) return;
                    const isCancelled = String(item?.itemStatus || item?.status || '').trim().toLowerCase() === 'cancelled';
                    const cancelReason = item?.cancelreason || item?.reason || (isCancelled ? (kot?.cancelreason || kot?.reason || order?.cancelreason || order?.reason || '') : '') || '';
                    const cancelledBy = item?.cancelledby || (isCancelled ? (kot?.cancelledby || order?.cancelledby || '') : '') || '';
                    const cancelledAt = item?.cancelledat || item?.cancelledtime || item?.cancelledTime || item?.cancelledAt || (isCancelled ? (kot?.cancelledat || kot?.cancelledtime || kot?.cancelledTime || kot?.cancelledAt || order?.cancelledat || order?.cancelledtime || order?.cancelledTime || order?.cancelledAt) : null);

                    allItems.push({
                        ...item,
                        cancelreason: cancelReason,
                        cancelledby: cancelledBy,
                        cancelledat: cancelledAt,
                    });
                });
            }
        });

        const consolidatedItems = consolidateDealItems(allItems);

        if (order?.orderstatus === 'Completed') {
            return mergeItems(consolidatedItems);
        }

        return consolidatedItems;
    };

    return (
        <SafeAreaView style={styles.flexOne} edges={['bottom']}>
            <LoadingModal visible={isConfirmingPayment} loadingText={getTranslation("confirmingpayment")} />
            <LoadingModal visible={isUpdatingDeliveryStatus} loadingText={getTranslation("updatingorderstatus")} />
            <ScrollView contentContainerStyle={styles.container}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} {...theme.refreshControl} />
                }
            >
                <View style={styles.sectionContainer}>
                    <LinearGradient colors={[theme.colors.gradientStart, theme.colors.gradientEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cardTopAccent} />

                    <View style={styles.statusPaymentRow}>
                        <View style={[styles.statusBadge, { backgroundColor: getOrderStatusColor(order?.orderstatus) }]}>
                            <MaterialIcons name={getOrderStatusIcon(order?.orderstatus)} size={15} color="#fff" />
                            <Text style={styles.statusBadgeText}>{getTranslation(order?.orderstatus)}</Text>
                        </View>

                        <View style={[styles.paymentBadge, { backgroundColor: getPaymentStatusColor(displayPaymentStatus) }]}>
                            <MaterialIcons name={getPaymentStatusIcon(displayPaymentStatus)} size={16} color="#fff" />
                            <Text style={styles.paymentBadgeText}>{getTranslation(displayPaymentStatus)}</Text>
                        </View>
                    </View>

                    <View style={styles.detailDivider} />

                    {order?.customername && (
                        <View style={styles.infoRow}>
                            <LinearGradient colors={['#FF980020', '#FF980010']} style={styles.infoIconContainer}>
                                <MaterialIcons name="person" size={20} color="#FF9800" />
                            </LinearGradient>
                            <Text style={styles.infoText} numberOfLines={2}>{order.customername}</Text>
                        </View>
                    )}

                    {order?.employeename && (
                        <View style={styles.infoRow}>
                            <LinearGradient colors={['#9C27B020', '#9C27B010']} style={styles.infoIconContainer}>
                                <MaterialIcons name="badge" size={20} color="#9C27B0" />
                            </LinearGradient>
                            <Text style={styles.infoText} numberOfLines={2}>{order.employeename}</Text>
                        </View>
                    )}

                    {order?.ordertype && (
                        <View style={styles.infoRow}>
                            <LinearGradient colors={[getOrderTypeBackgroundColor(order.ordertype) + '20', getOrderTypeBackgroundColor(order.ordertype) + '10']} style={styles.infoIconContainer}>
                                <MaterialIcons name={getOrderTypeIcon(order.ordertype)} size={20} color={getOrderTypeBackgroundColor(order.ordertype)} />
                            </LinearGradient>
                            <Text style={styles.infoText}>{getTranslation(order.ordertype)}</Text>
                        </View>
                    )}

                    {order?.assignedDriverName && (
                        <View style={styles.infoRow}>
                            <LinearGradient colors={['#2196F320', '#2196F310']} style={styles.infoIconContainer}>
                                <MaterialIcons name="delivery-dining" size={20} color="#2196F3" />
                            </LinearGradient>
                            <Text style={styles.infoText} numberOfLines={2}>
                                {getTranslation('driver')}: {order.assignedDriverName}
                            </Text>
                        </View>
                    )}

                    <View style={styles.detailDivider} />

                    <View style={styles.dateRow}>
                        <MaterialIcons name="event" size={18} color={theme.colors.primary} />
                        <Text style={styles.dateText}>{formatOrderDate(order?.createdAt)}</Text>
                    </View>
                </View>

                {hasTableDetails && (
                    <>
                        <Text style={styles.sectionTitle}>{getTranslation("tabledetails")}</Text>
                        <View style={styles.sectionContainer}>
                            <LinearGradient
                                colors={['#6200EA20', '#6200EA10']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.cardTopAccent}
                            />
                            {order.areatabledetails
                                .filter((area) => Array.isArray(area?.tables) && area.tables.length > 0)
                                .map((area, areaIndex, filtered) => {
                                    const tableNos = area.tables.map((t) => t.tableno).join(', ');
                                    return (
                                        <View
                                            key={area._id || area.areaid || areaIndex}
                                            style={[
                                                styles.tableDetailRow,
                                                areaIndex === filtered.length - 1 && styles.tableDetailRowLast,
                                            ]}
                                        >
                                            <LinearGradient
                                                colors={['#6200EA20', '#6200EA10']}
                                                style={styles.tableDetailIconContainer}
                                            >
                                                <MaterialIcons name="table-bar" size={20} color="#6200EA" />
                                            </LinearGradient>
                                            <View style={styles.flexOne}>
                                                <Text style={styles.tableDetailArea}>{area.areaname || (getTranslation("area"))}</Text>
                                                <Text style={styles.tableDetailTables}>
                                                    {tableNos}
                                                </Text>
                                            </View>
                                        </View>
                                    );
                                })}
                        </View>
                    </>
                )}

                {order?.ordertype === 'Delivery' && order?.locationdetails && (
                    <>
                        <Text style={styles.sectionTitle}>{getTranslation("deliveryaddress")}</Text>
                        <View style={styles.sectionContainer}>
                            <LinearGradient
                                colors={['#FF980020', '#FF980010']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.cardTopAccent}
                            />
                            <View style={styles.locationRow}>
                                <LinearGradient colors={['#FF980020', '#FF980010']} style={styles.locationIconContainer}>
                                    <MaterialIcons name="location-on" size={20} color="#FF9800" />
                                </LinearGradient>
                                <Text style={styles.locationValue} numberOfLines={3}>
                                    {[
                                        order.locationdetails.address,
                                        order.locationdetails.city,
                                        order.locationdetails.state,
                                        order.locationdetails.country,
                                    ].filter(Boolean).join(', ')}
                                    {order.locationdetails.postalcode
                                        ? ` - ${order.locationdetails.postalcode}`
                                        : ''}
                                </Text>
                            </View>
                        </View>
                    </>
                )}

                {order?.kotDetails && order.kotDetails.length > 0 && getAllItemsFromKOTs().length > 0 && (
                    <>
                        <Text style={styles.sectionTitle}>{getTranslation("itemdetails")}</Text>
                        <View style={styles.sectionContainer}>
                            <LinearGradient colors={[theme.colors.gradientStart, theme.colors.gradientEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cardTopAccent} />
                            <View style={styles.productsListContainer}>
                                {getAllItemsFromKOTs().map((item, itemIndex) => {
                                    if (!item) return null;
                                    const isItemCancelled = String(item?.itemStatus || item?.status || '').trim().toLowerCase() === 'cancelled';

                                    const rawBundleItems = Array.isArray(item?.bundleItems) && item.bundleItems.length > 0
                                        ? item.bundleItems
                                        : (Array.isArray(item?.bundleitems) && item.bundleitems.length > 0
                                            ? item.bundleitems
                                            : (Array.isArray(item?.items) && item.items.length > 0 ? item.items : []));

                                    const isDeal = Boolean(
                                        item?.isDeal ||
                                        item?.isdeal ||
                                        item?.bundletype ||
                                        item?.bundleType ||
                                        rawBundleItems.length > 0
                                    );

                                    const bundletype = item?.bundletype || item?.bundleType || (isDeal ? (rawBundleItems.length > 0 ? 'Combo' : 'Deal') : null);

                                    const dealTypeLabel = bundletype
                                        ? getTranslation(String(bundletype).toLowerCase())
                                        : getTranslation("deal");

                                    const bundleItems = rawBundleItems.map((bi, biIdx) => ({
                                        itemid: bi?.itemid || bi?._id || biIdx,
                                        itemname: typeof bi === 'string' ? bi : (bi?.itemname || bi?.name || ''),
                                        qty: bi?.qty || bi?.quantity || 1,
                                        isunlimited: Boolean(bi?.isunlimited ?? bi?.isUnlimited),
                                    }));

                                    const isOrderCancelled = String(order?.orderstatus || order?.orderStatus || '').toLowerCase() === 'cancelled';
                                    const itemQty = Number(item?.qty) || 1;
                                    const addonMultiplier = isWeightedOrderItem(item) ? 1 : itemQty;
                                    const regularItemTotal = getOrderItemBaseLineAmount(item) + (Array.isArray(item?.addons) ? item.addons.reduce((acc, a) => acc + ((Number(a?.addonprice || a?.price) || 0) * addonMultiplier), 0) : 0);
                                    const itemTotal = isOrderCancelled
                                        ? (item?.amount !== undefined && item?.amount !== null && Number(item.amount) > 0 ? Number(item.amount) : regularItemTotal)
                                        : (isItemCancelled ? 0 : (item?.amount !== undefined && item?.amount !== null ? Number(item.amount) : regularItemTotal));

                                    return (
                                        <View key={item._id || itemIndex} style={[styles.productContainer, isItemCancelled && styles.cancelledProductContainer]}>
                                            <View style={styles.itemStatusRow}>
                                                <View style={styles.itemTypeWrapper}>
                                                    {Boolean(item.itemtype || item.itemType) && (
                                                        <View style={[
                                                            styles.itemTypeBadge,
                                                            String(item.itemtype || item.itemType).toLowerCase() === 'veg' ? styles.vegBadge : styles.nonVegBadge
                                                        ]}>
                                                            <View style={[
                                                                styles.itemTypeDot,
                                                                String(item.itemtype || item.itemType).toLowerCase() === 'veg' ? styles.vegDot : styles.nonVegDot
                                                            ]} />
                                                        </View>
                                                    )}
                                                </View>
                                                {(!isDeliveryDriver && (!isPaymentPaid && order?.orderstatus !== 'Completed' || isItemCancelled)) && (
                                                    <View style={styles.itemActionButtons}>
                                                        <Text style={[styles.itemStatusText, { backgroundColor: getItemStatusColor(item.itemStatus) }]}>
                                                            {getTranslation(item.itemStatus)}
                                                        </Text>
                                                        {item.itemstatusLogs && item.itemstatusLogs.length > 0 && (
                                                            <TouchableOpacity
                                                                onPress={() => handlePresentItemStatusModalPress(sortItemStatusLogs(item.itemstatusLogs), item.itemname)}
                                                                style={styles.itemHistoryIconButton}
                                                            >
                                                                <MaterialIcons name="history" size={26} color="#6200EA" />
                                                            </TouchableOpacity>
                                                        )}
                                                    </View>
                                                )}
                                            </View>

                                            <View style={styles.productHeader}>
                                                <View style={styles.productNameRow}>
                                                    <Text style={[styles.productName, isItemCancelled && styles.cancelledProductName]}>{typeof item?.itemname === 'object' ? (item?.itemname?.en || item?.itemname?.name || JSON.stringify(item.itemname)) : String(item?.itemname || '')}</Text>
                                                    {isDeal && (
                                                        <View style={styles.itemDealTag}>
                                                            <Text style={styles.itemDealTagText}>
                                                                {String(dealTypeLabel || getTranslation('deal')).toUpperCase()}
                                                            </Text>
                                                        </View>
                                                    )}
                                                </View>
                                                <Text style={[styles.productUnitPrice, isItemCancelled && styles.cancelledProductUnitPrice]}>
                                                    {formatPrice(Number(item?.price) || 0, order.currencysymbol, order.currencyposition, order.thousandseparator, order.decimalseparator, order.decimal)}{isWeightedOrderItem(item) ? `/${item?.weightUnit || 'kg'}` : ''}
                                                </Text>
                                            </View>

                                            <View style={styles.productFooter}>
                                                <View style={[styles.quantityBadge, isItemCancelled && styles.cancelledQuantityBadge]}>
                                                    <MaterialIcons name="shopping-basket" size={14} color={isItemCancelled ? theme.colors.textLight : theme.colors.primary} />
                                                    <Text style={[styles.productQuantity, isItemCancelled && styles.cancelledProductQuantity]}>{isWeightedOrderItem(item) ? formatOrderItemQtyLabel(item) : `${getTranslation("qty")}: ${item.qty}`}</Text>
                                                </View>
                                                <Text style={[styles.productPrice, isItemCancelled && styles.cancelledProductPrice]}>
                                                    {formatPrice(getOrderItemBaseLineAmount(item), order.currencysymbol, order.currencyposition, order.thousandseparator, order.decimalseparator, order.decimal)}
                                                </Text>
                                            </View>

                                            {bundleItems && bundleItems.length > 0 && (
                                                <View style={styles.itemBundleBox}>
                                                    <View style={styles.bundleBoxHeading}>
                                                        <View style={styles.bundleBoxDot} />
                                                        <Text style={styles.bundleBoxHeadingText}>
                                                            {getTranslation("includeditems").toUpperCase()}
                                                        </Text>
                                                        <View style={styles.bundleCountPill}>
                                                            <Text style={styles.bundleCountPillText}>
                                                                {bundleItems.length}
                                                            </Text>
                                                        </View>
                                                    </View>
                                                    <View style={styles.bundleItemsFlow}>
                                                        {bundleItems.map((bi, biIdx) => {
                                                            const isUnlimDeal = String(bundletype || '').toLowerCase() === 'unlimited';
                                                            const isItemUnlim = isUnlimDeal && Boolean(bi?.isunlimited);
                                                            return (
                                                                <View key={bi?.itemid || bi?._id || biIdx} style={styles.bundleItemRow}>
                                                                    <View style={[styles.bundlePillQty, isItemUnlim && styles.bundlePillUnlimited]}>
                                                                        {isItemUnlim ? (
                                                                            <MaterialIcons name="all-inclusive" size={13} color="#7E22CE" />
                                                                        ) : (
                                                                            <Text style={[styles.bundlePillQtyText, isItemUnlim && styles.bundlePillUnlimitedText]}>
                                                                                {`${bi?.qty || 1}x`}
                                                                            </Text>
                                                                        )}
                                                                    </View>
                                                                    <Text style={styles.bundleItemName}>
                                                                        {typeof bi?.itemname === 'object' ? (bi?.itemname?.en || bi?.itemname?.name || JSON.stringify(bi.itemname)) : String(bi?.itemname || '')}
                                                                    </Text>
                                                                </View>
                                                            );
                                                        })}
                                                    </View>
                                                </View>
                                            )}

                                            {Array.isArray(item?.addons) && item.addons.length > 0 && (
                                                <View style={styles.addonsContainer}>
                                                    <View style={styles.addonsHeader}>
                                                        <MaterialIcons name="add-circle-outline" size={14} color={theme.colors.textLight} />
                                                        <Text style={styles.addonsHeaderText}>{getTranslation("addons")}</Text>
                                                    </View>
                                                    {item.addons.map((addon, addonIndex) => {
                                                        const aName = typeof addon === 'string' ? addon : (addon?.addonname || addon?.name || '');
                                                        const aPrice = Number(addon?.addonprice ?? addon?.price) || 0;
                                                        const aQty = isWeightedOrderItem(item) ? 1 : (Number(item?.qty) || 1);
                                                        return (
                                                            <View key={addon?.addonid || addon?._id || addonIndex} style={styles.addonItem}>
                                                                <View style={styles.addonNameRow}>
                                                                    <Text style={styles.addonBullet}>•</Text>
                                                                    <Text style={styles.addonName}>{String(aName)}</Text>
                                                                    <Text style={styles.addonUnitPrice}>
                                                                        ({formatPrice(aPrice, order?.currencysymbol, order?.currencyposition, order?.thousandseparator, order?.decimalseparator, order?.decimal)} x {aQty})
                                                                    </Text>
                                                                </View>
                                                                <Text style={styles.addonPrice}>
                                                                    +{formatPrice(aPrice * aQty, order?.currencysymbol, order?.currencyposition, order?.thousandseparator, order?.decimalseparator, order?.decimal)}
                                                                </Text>
                                                            </View>
                                                        );
                                                    })}
                                                </View>
                                            )}

                                            {Boolean(item?.specialInstructions || item?.specialinstructions || item?.instruction || item?.notes) && (
                                                <View style={styles.specialInstructionsContainer}>
                                                    <View style={styles.specialInstructionsHeaderRow}>
                                                        <MaterialIcons name="speaker-notes" size={14} color="#D97706" />
                                                        <Text style={styles.specialInstructionsLabel}>
                                                            {getTranslation("specialinstructions")}:
                                                        </Text>
                                                    </View>
                                                    <Text style={styles.specialInstructionsText}>
                                                        {item?.specialInstructions || item?.specialinstructions || item?.instruction || item?.notes}
                                                    </Text>
                                                </View>
                                            )}

                                            <View style={styles.itemTotalFooter}>
                                                <Text style={styles.itemTotalFooterLabel}>{getTranslation("total").toUpperCase()}</Text>
                                                <Text style={[styles.itemTotalFooterAmount, isItemCancelled && styles.cancelledProductPrice]}>
                                                    {formatPrice(itemTotal, order?.currencysymbol, order?.currencyposition, order?.thousandseparator, order?.decimalseparator, order?.decimal)}
                                                </Text>
                                            </View>

                                            {isItemCancelled && (
                                                <View style={styles.cancellationCard}>
                                                    <View style={styles.cancellationHeader}>
                                                        <View style={styles.cancellationTitleGroup}>
                                                            <View style={styles.cancellationIconBadge}>
                                                                <MaterialIcons name="cancel" size={14} color="#EF4444" />
                                                            </View>
                                                            <Text style={styles.cancellationHeaderTitle}>
                                                                {getTranslation("cancellationdetails")}
                                                            </Text>
                                                        </View>
                                                    </View>

                                                    {(Boolean(item.cancelledby) || Boolean(item.cancelledat)) && (
                                                        <View style={styles.cancellationMetaContainer}>
                                                            {Boolean(item.cancelledby) && (
                                                                <View style={styles.cancellationMetaBadge}>
                                                                    <MaterialIcons name="person" size={13} color="#EF4444" />
                                                                    <Text style={styles.cancellationMetaLabel}>{getTranslation("cancelledby")}:</Text>
                                                                    <Text style={styles.cancellationMetaValue}>{item.cancelledby}</Text>
                                                                </View>
                                                            )}
                                                            {Boolean(item.cancelledat) && (
                                                                <View style={styles.cancellationMetaBadge}>
                                                                    <MaterialIcons name="schedule" size={13} color="#EF4444" />
                                                                    <Text style={styles.cancellationMetaLabel}>{getTranslation("cancelledtime")}:</Text>
                                                                    <Text style={styles.cancellationMetaValue}>
                                                                        {formatOrderDate(item.cancelledat)}
                                                                    </Text>
                                                                </View>
                                                            )}
                                                        </View>
                                                    )}

                                                    <View style={styles.cancellationReasonContainer}>
                                                        <MaterialIcons name="format-quote" size={16} color="#EF4444" style={styles.cancellationQuoteIcon} />
                                                        <View style={styles.flexOne}>
                                                            <Text style={styles.cancellationReasonLabel}>
                                                                {getTranslation("cancellationreason")}
                                                            </Text>
                                                            <Text style={styles.cancellationReasonText}>
                                                                {item.cancelreason || getTranslation("notspecified")}
                                                            </Text>
                                                        </View>
                                                    </View>
                                                </View>
                                            )}
                                        </View>
                                    );
                                })}
                            </View>
                        </View>
                    </>
                )}

                <OrderBillDetails order={order} displayPaymentStatus={displayPaymentStatus} showLoyaltyBalance={!isDeliveryDriver} />

                {showOnTheWayButton && (
                    <TouchableOpacity
                        style={[styles.onTheWayButton, isUpdatingDeliveryStatus && styles.onTheWayButtonDisabled]}
                        onPress={handleMarkOnTheWay}
                        disabled={isUpdatingDeliveryStatus}
                        activeOpacity={0.85}
                    >
                        <MaterialIcons name="delivery-dining" size={20} color="#fff" style={styles.buttonIconSpacing} />
                        <Text style={styles.onTheWayButtonText}>{getTranslation('On the Way')}</Text>
                    </TouchableOpacity>
                )}

                {showDeliveredButton && (
                    <TouchableOpacity
                        style={[styles.deliveredButton, isUpdatingDeliveryStatus && styles.deliveredButtonDisabled]}
                        onPress={handleMarkDelivered}
                        disabled={isUpdatingDeliveryStatus}
                        activeOpacity={0.85}
                    >
                        <MaterialIcons name="check-circle" size={20} color="#fff" style={styles.buttonIconSpacing} />
                        <Text style={styles.deliveredButtonText}>{getTranslation('Delivered')}</Text>
                    </TouchableOpacity>
                )}

                {canCloseOrder && (
                    <TouchableOpacity style={styles.closeOrderButton} onPress={handleCloseOrderModalOpen}>
                        <Text style={styles.closeOrderButtonText}>{getTranslation("closeorder")}</Text>
                    </TouchableOpacity>
                )}

                {canAssignDriver && (
                    <TouchableOpacity style={styles.assignDriverButton} onPress={handleOpenAssignDriver}>
                        <MaterialIcons name="delivery-dining" size={20} color="#fff" style={styles.buttonIconSpacing} />
                        <Text style={styles.assignDriverButtonText}>
                            {order?.assignedDriverName
                                ? getTranslation('reassigndriver')
                                : getTranslation('assigndeliverydriver')}
                        </Text>
                    </TouchableOpacity>
                )}

                {showPaymentConfirmSection && (
                    <View style={styles.paymentMethodSection}>
                        <Text style={styles.paymentMethodLabel}>
                            {getTranslation('paymentmethod')}
                        </Text>
                        <View style={styles.paymentMethodTabs}>
                            <TouchableOpacity
                                activeOpacity={0.85}
                                onPress={() => setPaymentMethod(PAYMENT_CASH)}
                                style={[
                                    styles.paymentMethodTab,
                                    styles.paymentMethodTabWithIcon,
                                    paymentMethod === PAYMENT_CASH && styles.paymentMethodTabSelected,
                                ]}
                            >
                                <MaterialIcons
                                    name="payments"
                                    size={20}
                                    color={paymentTabIconColor(paymentMethod === PAYMENT_CASH)}
                                />
                                <Text
                                    style={[
                                        styles.paymentMethodTabText,
                                        paymentMethod === PAYMENT_CASH && styles.paymentMethodTabTextSelected,
                                    ]}
                                    numberOfLines={1}
                                >
                                    {getTranslation('cash')}
                                </Text>
                            </TouchableOpacity>

                            {!isDeliveryDriver &&
                                Number(order?.balanceDue ?? order?.totalprice ?? 0) > 0 && (
                                    <TouchableOpacity
                                        activeOpacity={0.85}
                                        onPress={() => setPaymentMethod(PAYMENT_QR)}
                                        style={[
                                            styles.paymentMethodTab,
                                            styles.paymentMethodTabWithIcon,
                                            paymentMethod === PAYMENT_QR && styles.payByQrTabSelected,
                                        ]}
                                    >
                                        <MaterialIcons
                                            name="qr-code-2"
                                            size={20}
                                            color={paymentMethod === PAYMENT_QR ? '#FFFFFF' : '#6200EA'}
                                        />
                                        <Text
                                            style={[
                                                styles.paymentMethodTabText,
                                                paymentMethod === PAYMENT_QR && styles.payByQrTabTextSelected,
                                            ]}
                                            numberOfLines={1}
                                        >
                                            {getTranslation('paybyqrlink')}
                                        </Text>
                                    </TouchableOpacity>
                                )}
                        </View>

                        <TouchableOpacity
                            style={[
                                styles.paymentConfirmButton,
                                paymentMethod === PAYMENT_QR && styles.payByQrConfirmButton,
                                isConfirmingPayment && styles.paymentConfirmButtonDisabled,
                            ]}
                            onPress={() => {
                                if (paymentMethod === PAYMENT_QR) {
                                    setQrModalVisible(true);
                                } else {
                                    handleConfirmPayment();
                                }
                            }}
                            disabled={isConfirmingPayment}
                            activeOpacity={isConfirmingPayment ? 1 : 0.85}
                        >
                            <MaterialIcons
                                name={paymentMethod === PAYMENT_QR ? 'qr-code-2' : 'check-circle'}
                                size={20}
                                color={paymentMethod === PAYMENT_QR ? '#FFFFFF' : theme.colors.text}
                                style={styles.buttonIconSpacing}
                            />
                            <Text
                                style={[
                                    styles.paymentConfirmButtonText,
                                    paymentMethod === PAYMENT_QR && styles.payByQrConfirmButtonText,
                                ]}
                            >
                                {paymentMethod === PAYMENT_QR
                                    ? getTranslation('paybyqrlink')
                                    : getTranslation('confirmpayment')}
                            </Text>
                        </TouchableOpacity>
                    </View>
                )}
            </ScrollView>

            <OrderStatusRBSheet ref={rbSheetRef} title={getTranslation("orderstatushistory")}>
                <View style={styles.timelineContainer}>
                    {sortedStatusLogs.length > 0 ? (
                        sortedStatusLogs.map((log, index) => (
                            <View key={index} style={styles.statusLogItem}>
                                <View style={styles.timelineDotAndLine}>
                                    <View style={[styles.timelineDot, { backgroundColor: getOrderStatusColor(log.newStatus) }]} />
                                    {index < sortedStatusLogs.length - 1 && (
                                        <View style={styles.timelineLine} />
                                    )}
                                </View>
                                <View style={[styles.statusLogContent, { borderLeftColor: getOrderStatusColor(log.newStatus) }]}>
                                    <Text style={[styles.statusLogNewStatus, { color: getOrderStatusColor(log.newStatus) }]}>
                                        {getTranslation(log.newStatus)}
                                    </Text>
                                    <Text style={styles.statusLogUpdatedAt}>{formatOrderDate(log.updatedAt)}</Text>
                                </View>
                            </View>
                        ))
                    ) : (
                        <Text style={styles.noStatusLogsText}>{getTranslation("noorderstatushistoryavailable")}</Text>
                    )}
                </View>
            </OrderStatusRBSheet>

            <OrderStatusRBSheet ref={itemStatusRBSheetRef} title={`${selectedItemName} ${getTranslation("statushistory")}`}>
                <View style={styles.timelineContainer}>
                    {selectedItemStatusLogs.length > 0 ? (
                        selectedItemStatusLogs.map((log, index) => (
                            <View key={index} style={styles.statusLogItem}>
                                <View style={styles.timelineDotAndLine}>
                                    <View style={[styles.timelineDot, { backgroundColor: getItemStatusColor(log.newitemStatus) }]} />
                                    {index < selectedItemStatusLogs.length - 1 && (
                                        <View style={styles.timelineLine} />
                                    )}
                                </View>
                                <View style={[styles.statusLogContent, { borderLeftColor: getItemStatusColor(log.newitemStatus) }]}>
                                    <Text style={[styles.statusLogNewStatus, { color: getItemStatusColor(log.newitemStatus) }]}>
                                        {getTranslation(log.newitemStatus)}
                                    </Text>
                                    <Text style={styles.statusLogUpdatedAt}>{formatOrderDate(log.updatedAt)}</Text>
                                </View>
                            </View>
                        ))
                    ) : (
                        <Text style={styles.noStatusLogsText}>{getTranslation("nostatushistoryavailableforthisitem")}</Text>
                    )}
                </View>
            </OrderStatusRBSheet>

            <OrderStatusRBSheet
                ref={assignDriverRBSheetRef}
                title={getTranslation('assigndeliverydriver')}
                height={480}
            >
                {isLoadingDrivers ? (
                    <View style={styles.driverLoadingContainer}>
                        <MaterialIcons name="delivery-dining" size={48} color="#ccc" />
                        <Text style={styles.driverLoadingText}>{getTranslation('loadingdrivers')}</Text>
                    </View>
                ) : deliveryDrivers.length === 0 ? (
                    <View style={styles.driverLoadingContainer}>
                        <MaterialIcons name="person-off" size={48} color="#ccc" />
                        <Text style={styles.driverLoadingText}>{getTranslation('nodriveravailable')}</Text>
                    </View>
                ) : (
                    <>
                        <View style={styles.driverList}>
                            {deliveryDrivers.map((driver) => {
                                const isSelected = selectedDriverId === driver.employeeid;
                                return (
                                    <TouchableOpacity
                                        key={driver.employeeid}
                                        style={[styles.driverCard, isSelected && styles.driverCardSelected]}
                                        onPress={() => {
                                            setSelectedDriverId(driver.employeeid);
                                            setSelectedDriverName(driver.employeeName);
                                        }}
                                        activeOpacity={0.8}
                                    >
                                        <View style={[styles.driverAvatarWrap, isSelected && styles.driverAvatarWrapSelected]}>
                                            <MaterialIcons name="person" size={22} color={isSelected ? '#fff' : theme.colors.primary} />
                                        </View>
                                        <View style={styles.flexOne}>
                                            <Text style={[styles.driverName, isSelected && styles.driverNameSelected]}>
                                                {driver.employeeName}
                                            </Text>
                                            {driver.mobileNumber ? (
                                                <Text style={styles.driverPhone}>{driver.mobileNumber}</Text>
                                            ) : null}
                                        </View>
                                        {isSelected && (
                                            <MaterialIcons name="check-circle" size={22} color={theme.colors.primary} />
                                        )}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                        <TouchableOpacity
                            style={[styles.assignConfirmButton, (!selectedDriverId || isAssigningDriver) && styles.assignConfirmButtonDisabled]}
                            onPress={handleAssignDriver}
                            disabled={!selectedDriverId || isAssigningDriver}
                            activeOpacity={0.85}
                        >
                            <MaterialIcons name="delivery-dining" size={20} color="#fff" style={styles.buttonIconSpacing} />
                            <Text style={styles.assignConfirmButtonText}>
                                {isAssigningDriver ? getTranslation('assigning') : getTranslation('assigndriver')}
                            </Text>
                        </TouchableOpacity>
                    </>
                )}
            </OrderStatusRBSheet>

            <OrderStatusModal
                ref={closeOrderModalRef}
                title={`${getTranslation("areyousureyouwanttocloseorder")} #${order?.orderno}?`}
                iconName="check-circle"
                iconColor={theme.colors.primary}
                confirmText="closeorder"
                cancelText="cancel"
                onConfirm={handleCloseOrderConfirm}
            />

            <OrderStatusModal
                ref={excessDepositModalRef}
                title={getTranslation("excessdepositremaining")}
                message={excessDepositInfo ? getTranslation("excessdepositremainingmsg", excessDepositInfo) : ""}
                iconName="info-outline"
                iconColor="#D97706"
                showCancelButton={false}
                confirmText="close"
            />

            <LoadingModal visible={isUpdatingOrder} loadingText={getTranslation("updatingorderstatus")} />

            <PayByQrLinkModal
                visible={qrModalVisible}
                onClose={() => setQrModalVisible(false)}
                order={order}
                orderId={orderId}
                backendUrl={BACKEND_URL}
                routePrefix="/Employee/Order/Cashier"
                onPaymentSuccess={() => {
                    setQrModalVisible(false);
                    fetchOrderDetail();
                }}
            />
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    flexOne: {
        flex: 1,
    },
    buttonIconSpacing: {
        marginRight: 8,
    },
    container: {
        flexGrow: 1,
        paddingHorizontal: theme.spacing.base,
        paddingVertical: theme.spacing.md,
        backgroundColor: theme.colors.backgroundLight,
    },
    backButton: { marginRight: 8 },
    noOrdersContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.xl,
        backgroundColor: theme.colors.backgroundLight,
    },
    noOrdersTitle: {
        fontSize: theme.fontSizes.xl + 4,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        marginTop: theme.spacing.lg,
        marginBottom: theme.spacing.sm,
        textAlign: 'center',
    },
    noOrdersText: {
        fontSize: theme.fontSizes.md,
        color: theme.colors.textLight,
        marginTop: theme.spacing.sm,
        textAlign: 'center',
        lineHeight: 24,
        paddingHorizontal: theme.spacing.md,
    },
    retryButton: {
        marginTop: theme.spacing.xl,
        backgroundColor: theme.colors.primary,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
        borderRadius: theme.borderRadius.lg,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        ...theme.shadows.medium,
    },
    retryButtonText: {
        color: '#fff',
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
    },
    sectionContainer: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        marginBottom: theme.spacing.base,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        ...theme.shadows.large,
    },
    cardTopAccent: {
        height: 4,
        width: '100%',
    },
    statusPaymentRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.base,
        paddingTop: theme.spacing.base,
        gap: theme.spacing.sm,
        flexWrap: 'wrap',
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.md + 2,
        paddingVertical: theme.spacing.sm + 2,
        borderRadius: theme.borderRadius.xxl,
        gap: theme.spacing.xs + 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 3,
        elevation: 3,
    },
    statusBadgeText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.extrabold,
        letterSpacing: 0.6,
        textTransform: 'uppercase',
        color: '#FFFFFF',
    },
    paymentBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm + 1,
        borderRadius: theme.borderRadius.xxl,
        gap: theme.spacing.xs + 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 3,
        elevation: 3,
    },
    paymentBadgeText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.extrabold,
        color: '#FFFFFF',
        letterSpacing: 0.6,
        textTransform: 'uppercase',
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        paddingHorizontal: theme.spacing.base,
        marginBottom: theme.spacing.sm,
    },
    infoIconContainer: {
        width: 40,
        height: 40,
        borderRadius: theme.borderRadius.base,
        justifyContent: 'center',
        alignItems: 'center',
    },
    infoText: {
        flex: 1,
        fontSize: theme.fontSizes.md,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.semibold,
        lineHeight: 22,
    },
    dateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        paddingHorizontal: theme.spacing.base,
        paddingTop: theme.spacing.sm,
        paddingBottom: theme.spacing.base,
    },
    dateText: {
        fontSize: theme.fontSizes.md,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.semibold,
    },
    detailDivider: {
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.borderLight,
        marginVertical: theme.spacing.sm,
        marginHorizontal: theme.spacing.base,
    },
    sectionTitle: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        marginBottom: theme.spacing.sm,
        paddingHorizontal: theme.spacing.xs,
    },
    tableDetailRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        paddingHorizontal: theme.spacing.base,
        paddingVertical: theme.spacing.sm + 2,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.borderLight || '#f0f0f0',
    },
    tableDetailRowLast: {
        borderBottomWidth: 0,
    },
    tableDetailIconContainer: {
        width: 40,
        height: 40,
        borderRadius: theme.borderRadius.base,
        justifyContent: 'center',
        alignItems: 'center',
    },
    tableDetailArea: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textDark,
    },
    tableDetailTables: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textLight || '#666',
        marginTop: 2,
    },
    productsListContainer: {
        paddingHorizontal: theme.spacing.base,
        paddingTop: theme.spacing.base,
        paddingBottom: theme.spacing.sm,
    },
    productContainer: {
        marginBottom: theme.spacing.md + 2,
        backgroundColor: theme.colors.backgroundLight,
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.md,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    cancelledProductContainer: {
        backgroundColor: '#FAFAFA',
        borderColor: '#FFCDD2',
    },
    productHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: theme.spacing.sm,
    },
    productNameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: theme.spacing.xs + 2,
        flex: 1,
        marginRight: theme.spacing.sm,
    },
    itemTypeBadge: {
        width: 17,
        height: 17,
        borderRadius: 3.5,
        borderWidth: 1.5,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
    },
    vegBadge: {
        borderColor: '#2E7D32',
    },
    nonVegBadge: {
        borderColor: '#C62828',
    },
    itemTypeDot: {
        width: 7.5,
        height: 7.5,
        borderRadius: 3.75,
    },
    itemDealTag: {
        backgroundColor: '#FEF3C7',
        borderWidth: 1,
        borderColor: '#FCD34D',
        borderRadius: 6,
        paddingHorizontal: 7,
        paddingVertical: 2,
        alignSelf: 'center',
    },
    itemDealTagText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#D97706',
        textTransform: 'uppercase',
        letterSpacing: 0.4,
    },
    itemBundleBox: {
        marginTop: theme.spacing.sm,
        backgroundColor: '#EDE5FF',
        borderWidth: 1,
        borderColor: '#C8B6FF',
        borderRadius: 9,
        padding: 10,
    },
    bundleBoxHeading: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 8,
        gap: 6,
    },
    bundleBoxDot: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
        backgroundColor: '#6200EA',
    },
    bundleBoxHeadingText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#100B29',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    bundleCountPill: {
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: 10,
        backgroundColor: '#FFFFFF',
        marginLeft: 2,
    },
    bundleCountPillText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#6200EA',
    },
    bundleItemsFlow: {
        flexDirection: 'column',
        gap: 6,
    },
    bundleItemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 6,
    },
    bundlePillQty: {
        backgroundColor: '#EDE5FF',
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: 4,
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 20,
    },
    bundlePillQtyText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#4B00B5',
    },
    bundlePillUnlimited: {
        backgroundColor: '#F3E8FF',
        borderWidth: 1,
        borderColor: '#D8B4FE',
    },
    bundlePillUnlimitedText: {
        fontSize: 12,
        fontWeight: '800',
        color: '#7E22CE',
    },
    bundleItemName: {
        flex: 1,
        fontSize: 12,
        fontWeight: '500',
        color: '#1F2937',
    },
    itemTotalFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 8,
        marginTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#E5E7EB',
    },
    itemTotalFooterLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#6B7280',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    itemTotalFooterAmount: {
        fontSize: 13,
        fontWeight: '700',
        color: '#111827',
    },
    vegDot: {
        backgroundColor: '#2E7D32',
    },
    nonVegDot: {
        backgroundColor: '#C62828',
    },
    productName: {
        fontSize: theme.fontSizes.md + 1,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.bold,
        flexShrink: 1,
        lineHeight: 20,
    },
    cancelledProductName: {
        color: theme.colors.textLight,
        textDecorationLine: 'line-through',
    },
    productUnitPrice: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textLight,
        fontWeight: theme.fontWeights.medium,
    },
    cancelledProductUnitPrice: {
        color: theme.colors.textLight,
        textDecorationLine: 'line-through',
    },
    productFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: theme.spacing.sm,
        borderTopWidth: 1,
        borderTopColor: theme.colors.borderLight + '60',
    },
    quantityBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.xs,
        backgroundColor: theme.colors.primary + '10',
        paddingHorizontal: theme.spacing.sm + 2,
        paddingVertical: theme.spacing.xs + 1,
        borderRadius: theme.borderRadius.base,
    },
    cancelledQuantityBadge: {
        backgroundColor: '#EEEEEE',
    },
    productQuantity: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.primary,
        fontWeight: theme.fontWeights.semibold,
    },
    cancelledProductQuantity: {
        color: theme.colors.textLight,
    },
    productPrice: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.primary,
    },
    cancelledProductPrice: {
        color: theme.colors.textLight,
        textDecorationLine: 'line-through',
    },
    addonsContainer: {
        marginTop: theme.spacing.sm,
        paddingTop: theme.spacing.sm,
        borderTopWidth: 1,
        borderTopColor: theme.colors.borderLight + '60',
    },
    addonsHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.xs,
        marginBottom: theme.spacing.xs + 2,
    },
    addonsHeaderText: {
        fontSize: theme.fontSizes.xs + 1,
        color: theme.colors.textLight,
        fontWeight: theme.fontWeights.semibold,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    addonItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: theme.spacing.xs,
        paddingLeft: theme.spacing.sm,
    },
    addonNameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.xs,
        flex: 1,
        marginRight: theme.spacing.sm,
    },
    addonBullet: {
        fontSize: theme.fontSizes.md,
        color: theme.colors.textLight,
        fontWeight: theme.fontWeights.bold,
    },
    addonName: {
        fontSize: theme.fontSizes.sm + 1,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.medium,
        flex: 1,
    },
    addonUnitPrice: {
        fontSize: theme.fontSizes.xs + 1,
        color: theme.colors.textLight,
    },
    addonPrice: {
        fontSize: theme.fontSizes.sm + 1,
        color: theme.colors.primary,
        fontWeight: theme.fontWeights.semibold,
    },
    specialInstructionsContainer: {
        marginTop: theme.spacing.sm,
        paddingHorizontal: 10,
        paddingVertical: 8,
        backgroundColor: '#FFFBEB',
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#FDE68A',
        borderLeftWidth: 3,
        borderLeftColor: '#F59E0B',
    },
    specialInstructionsHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginBottom: 3,
    },
    specialInstructionsLabel: {
        fontSize: 12,
        color: '#B45309',
        fontWeight: '700',
    },
    specialInstructionsText: {
        fontSize: 12.5,
        color: '#78350F',
        fontStyle: 'italic',
        lineHeight: 18,
    },
    cancellationCard: {
        marginTop: theme.spacing.sm,
        padding: 10,
        backgroundColor: '#FFF5F5',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#FECACA',
    },
    cancellationHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    cancellationTitleGroup: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    cancellationIconBadge: {
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: '#FEE2E2',
        alignItems: 'center',
        justifyContent: 'center',
    },
    cancellationHeaderTitle: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.bold,
        color: '#DC2626',
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    cancellationMetaContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 8,
    },
    cancellationMetaBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 8,
        paddingVertical: 5,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#FFCDD2',
    },
    cancellationMetaLabel: {
        fontSize: theme.fontSizes.xs,
        color: '#616161',
        fontWeight: theme.fontWeights.medium,
    },
    cancellationMetaValue: {
        fontSize: theme.fontSizes.xs,
        color: '#D32F2F',
        fontWeight: theme.fontWeights.semibold,
    },
    cancellationReasonContainer: {
        backgroundColor: '#FFFFFF',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderLeftWidth: 3,
        borderLeftColor: '#EF4444',
        borderWidth: 1,
        borderColor: '#FFCDD2',
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 6,
    },
    cancellationQuoteIcon: {
        marginTop: 1,
    },
    cancellationReasonLabel: {
        fontSize: theme.fontSizes.xs,
        color: '#616161',
        fontWeight: theme.fontWeights.medium,
        marginBottom: 2,
    },
    cancellationReasonText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.semibold,
        color: '#212121',
        lineHeight: 18,
    },
    itemStatusRow: {
        marginBottom: theme.spacing.sm,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    itemTypeWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    itemStatusText: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.bold,
        color: '#FFFFFF',
        letterSpacing: 0.5,
        textTransform: 'uppercase',
        alignSelf: 'flex-start',
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: theme.spacing.xs + 1,
        borderRadius: theme.borderRadius.xl,
    },
    historyIconButton: {
        marginRight: theme.spacing.md,
        padding: theme.spacing.xs,
    },

    timelineContainer: {
        paddingHorizontal: 10,
    },
    statusLogItem: {
        flexDirection: 'row',
        marginBottom: 15,
    },
    timelineDotAndLine: {
        alignItems: 'center',
        marginRight: 15,
    },
    timelineDot: {
        width: 15,
        height: 15,
        borderRadius: 7.5,
        zIndex: 1,
    },
    timelineLine: {
        width: 2,
        flex: 1,
        backgroundColor: '#ccc',
        position: 'absolute',
        top: 15,
        bottom: -15,
        zIndex: 0,
    },
    statusLogContent: {
        flex: 1,
        backgroundColor: '#f9f9f9',
        padding: 12,
        borderRadius: 10,
        borderLeftWidth: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 2,
    },
    statusLogNewStatus: {
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 4,
    },
    statusLogUpdatedAt: {
        fontSize: 14,
        color: '#777',
    },
    noStatusLogsText: {
        fontSize: 16,
        color: '#888',
        textAlign: 'center',
        marginTop: 20,
    },
    itemActionButtons: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.xs,
    },
    itemHistoryIconButton: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    locationRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        paddingHorizontal: theme.spacing.base,
        paddingVertical: theme.spacing.md,
    },
    locationIconContainer: {
        width: 40,
        height: 40,
        borderRadius: theme.borderRadius.base,
        justifyContent: 'center',
        alignItems: 'center',
        flexShrink: 0,
    },
    locationValue: {
        flex: 1,
        fontSize: theme.fontSizes.md,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.semibold,
        lineHeight: 22,
    },
    closeOrderButton: {
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#6200EA',
        paddingVertical: 10,
        paddingHorizontal: 20,
        borderRadius: 8,
        alignSelf: 'center',
        width: '100%',
        marginBottom: theme.spacing.md,
    },
    closeOrderButtonText: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 18,
    },
    assignDriverButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#2196F3',
        paddingVertical: 12,
        paddingHorizontal: 20,
        borderRadius: 8,
        width: '100%',
        marginBottom: theme.spacing.md,
    },
    assignDriverButtonText: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 16,
    },
    onTheWayButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#2196F3',
        paddingVertical: 12,
        paddingHorizontal: 20,
        borderRadius: 8,
        width: '100%',
        marginBottom: theme.spacing.md,
    },
    onTheWayButtonDisabled: {
        opacity: 0.55,
    },
    onTheWayButtonText: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 16,
    },
    deliveredButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#4CAF50',
        paddingVertical: 12,
        paddingHorizontal: 20,
        borderRadius: 8,
        width: '100%',
        marginBottom: theme.spacing.md,
    },
    deliveredButtonDisabled: {
        opacity: 0.55,
    },
    deliveredButtonText: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 16,
    },
    driverLoadingContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 40,
    },
    driverLoadingText: {
        fontSize: 15,
        color: theme.colors.textLight,
        marginTop: 12,
        textAlign: 'center',
    },
    driverList: {
        marginBottom: 16,
    },
    driverCard: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 14,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: theme.colors.borderLight,
        backgroundColor: '#fff',
        marginBottom: 10,
        gap: 12,
    },
    driverCardSelected: {
        borderColor: theme.colors.primary,
        backgroundColor: theme.colors.primary + '10',
    },
    driverAvatarWrap: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: theme.colors.primary + '15',
        alignItems: 'center',
        justifyContent: 'center',
    },
    driverAvatarWrapSelected: {
        backgroundColor: theme.colors.primary,
    },
    driverName: {
        fontSize: 15,
        fontWeight: '600',
        color: theme.colors.textDark,
    },
    driverNameSelected: {
        color: theme.colors.primary,
        fontWeight: '700',
    },
    driverPhone: {
        fontSize: 12,
        color: theme.colors.textLight,
        marginTop: 2,
    },
    assignConfirmButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.primary,
        paddingVertical: 14,
        borderRadius: 10,
        marginTop: 4,
    },
    assignConfirmButtonDisabled: {
        opacity: 0.5,
    },
    assignConfirmButtonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: 'bold',
    },
    paymentMethodSection: {
        width: '100%',
        marginBottom: theme.spacing.md,
    },
    paymentMethodLabel: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textDark,
        marginBottom: theme.spacing.sm,
    },
    paymentMethodTabs: {
        flexDirection: 'row',
        gap: theme.spacing.sm,
        marginBottom: theme.spacing.md,
    },
    paymentMethodTab: {
        flex: 1,
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.sm,
        borderRadius: theme.borderRadius.lg,
        backgroundColor: theme.colors.card,
        borderWidth: 1.5,
        borderColor: theme.colors.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    paymentMethodTabWithIcon: {
        flexDirection: 'row',
        gap: theme.spacing.xs,
    },
    paymentMethodTabSelected: {
        borderColor: theme.colors.primary,
        backgroundColor: `${theme.colors.primary}12`,
    },
    paymentMethodTabText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textMuted,
        flexShrink: 1,
    },
    paymentMethodTabTextSelected: {
        color: theme.colors.primary,
        fontWeight: theme.fontWeights.bold,
    },
    payByQrTabSelected: {
        borderColor: '#6200EA',
        backgroundColor: '#6200EA',
    },
    payByQrTabTextSelected: {
        color: '#FFFFFF',
        fontWeight: theme.fontWeights.bold,
    },
    paymentConfirmButton: {
        backgroundColor: theme.colors.success,
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.lg,
        borderRadius: theme.borderRadius.lg,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        ...theme.shadows.medium,
    },
    payByQrConfirmButton: {
        backgroundColor: '#6200EA',
    },
    paymentConfirmButtonDisabled: {
        opacity: 0.55,
    },
    paymentConfirmButtonText: {
        color: theme.colors.text,
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
    },
    payByQrConfirmButtonText: {
        color: '#FFFFFF',
    },
});

export default OrderDetail_Cashier;