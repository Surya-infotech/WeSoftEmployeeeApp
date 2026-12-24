import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNavigation, useFocusEffect, useRoute } from "@react-navigation/native";
import Constants from "expo-constants";
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTranslation } from "../../../context/translation";
import { useDateFormat } from '../../../hooks/useDateFormat';
import { formatPrice } from '../../../utils/currencyFormatter';
import { getOrderStatusColor, getOrderStatusIcon, getItemStatusColor, getKotStatusColor, getPaymentStatusColor, getPaymentStatusIcon } from '../../../utils/statusUtils';
import theme from '../../../styles/theme';
import { showToast } from '../Toast';
import OrderStatusModal from "../Modal/OrderStatusModal";
import OrderStatusRBSheet from "../RBSheet/OrderStatusRBSheet";
import OrderDetailsShimmer from "../Shimmer/Order/OrderDetailsShimmer";
import LoadingModal from "../LoadingModal";
import TableSelectionModal from "../../Waiter/Cart/TableSelectionModal";
import OrderBillDetails from "./OrderBillDetails";
import PayByQrLinkModal from "./PayByQrLinkModal";
import { formatOrderItemQtyLabel, getOrderItemBaseLineAmount, isWeightedOrderItem } from '../../../utils/scaleBarcodeParser';
import { registerLogoutCacheClearer } from '../../../utils/employeeAuthSession';

const waiterOrderDetailsCache = new Map();
registerLogoutCacheClearer(() => {
    waiterOrderDetailsCache.clear();
});

const OrderDetail = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const route = useRoute();
    const { orderId, orderNo } = route.params;
    const { formatOrderDate, refreshFormatSettings } = useDateFormat();
    const cachedDetail = waiterOrderDetailsCache.get(orderId) || null;
    const [order, setOrder] = useState(cachedDetail);
    const [loading, setLoading] = useState(!cachedDetail);
    const [refreshing, setRefreshing] = useState(false);
    const loadedOrderIdRef = useRef(cachedDetail ? orderId : null);
    const [isUpdatingItem, setIsUpdatingItem] = useState(false);
    const [isUpdatingKot, setIsUpdatingKot] = useState(false);
    const [isUpdatingOrder, setIsUpdatingOrder] = useState(false);
    const [tableModalVisible, setTableModalVisible] = useState(false);
    const [isAddingTable, setIsAddingTable] = useState(false);
    const [employeeRole, setEmployeeRole] = useState("");
    const [qrModalVisible, setQrModalVisible] = useState(false);
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const rbSheetRef = useRef(null);
    const [canCloseOrder, setCanCloseOrder] = useState(false);

    const kotStatusRBSheetRef = useRef(null);
    const [selectedKotStatusLogs, setSelectedKotStatusLogs] = useState([]);
    const [selectedKotNo, setSelectedKotNo] = useState('');

    const itemStatusRBSheetRef = useRef(null);
    const [selectedItemStatusLogs, setSelectedItemStatusLogs] = useState([]);
    const [selectedItemName, setSelectedItemName] = useState('');

    // Modal refs
    const itemServedModalRef = useRef(null);
    const kotCompleteModalRef = useRef(null);
    const closeOrderModalRef = useRef(null);

    // Modal data states
    const [selectedItemForServed, setSelectedItemForServed] = useState(null);
    const [selectedKotForComplete, setSelectedKotForComplete] = useState(null);

    const handlePresentModalPress = useCallback(() => { rbSheetRef.current?.open(); }, []);

    const handlePresentItemStatusModalPress = useCallback((itemLogs, itemName) => {
        setSelectedItemStatusLogs(itemLogs);
        setSelectedItemName(itemName);
        itemStatusRBSheetRef.current?.open();
    }, []);

    const handlePresentKotStatusModalPress = useCallback((kotLogs, kotNum) => {
        setSelectedKotStatusLogs(kotLogs);
        setSelectedKotNo(kotNum);
        kotStatusRBSheetRef.current?.open();
    }, []);

    const handleItemServedModalOpen = useCallback((item, kotNo) => {
        setSelectedItemForServed({ item, kotNo });
        itemServedModalRef.current?.open();
    }, []);

    const handleItemServedConfirm = useCallback(() => {
        if (selectedItemForServed) {
            setIsUpdatingItem(true);
            updateItemStatus(selectedItemForServed.kotNo, selectedItemForServed.item._id, 'Completed');
            setSelectedItemForServed(null);
        }
    }, [selectedItemForServed, updateItemStatus]);

    const handleKotCompleteModalOpen = useCallback((kotNo) => {
        setSelectedKotForComplete(kotNo);
        kotCompleteModalRef.current?.open();
    }, []);

    const handleKotCompleteConfirm = useCallback(() => {
        if (selectedKotForComplete) {
            setIsUpdatingKot(true);
            updateKotStatus(selectedKotForComplete, 'Completed');
            setSelectedKotForComplete(null);
        }
    }, [selectedKotForComplete, updateKotStatus]);

    const handleCloseOrderModalOpen = useCallback(() => {
        closeOrderModalRef.current?.open();
    }, []);

    const handleCloseOrderConfirm = useCallback(() => {
        setIsUpdatingOrder(true);
        updateOrderStatusToCompleted();
    }, [updateOrderStatusToCompleted]);

    const handleAddTable = useCallback(() => {
        if (String(order?.orderstatus || order?.orderStatus || '').trim().toLowerCase() === 'cancelled') return;
        setTableModalVisible(true);
    }, [order?.orderstatus, order?.orderStatus]);

    const handleScanQR = useCallback(() => {
        setTableModalVisible(false);
        navigation.navigate('QRScanner', { addTableToOrder: true, orderId: order?._id || orderId });
    }, [navigation, order?._id, orderId]);

    const handleTableSelected = useCallback(async (selectedTable) => {
        setIsAddingTable(true);
        try {
            const ownerId = await AsyncStorage.getItem("ownerid");
            const branchId = order?.branchid || (await AsyncStorage.getItem("selectedBranchid"));
            const currentOrderId = order?._id || orderId;
            const tableId = selectedTable._id || selectedTable.tableid;

            const response = await fetch(
                `${BACKEND_URL}/Employee/Order/AddTableToOrder/${ownerId}/${branchId}/${tableId}/${currentOrderId}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                },
            );

            const responseData = await response.json();

            if (response.ok) {
                showToast('success', getTranslation('success'), getTranslation('tableaddedtoorder'));
                fetchOrderDetail();
            } else {
                const errorMessages = {
                    'Branch does not match order. Cannot add table to this order': getTranslation(
                        'branchdoesnotmatchordercannotaddtabletothisorder',
                    ),
                    'Table does not belong to the same branch as the order. Cannot add table':
                        getTranslation('tabledoesnotbelongtothesamebranchastheordercannotaddtable'),
                    'Branch not found': getTranslation('branchnotfound'),
                    'Order not found': getTranslation('ordernotfound'),
                    'Table not found': getTranslation('tablenotfound'),
                    'This table is already added to the order': getTranslation(
                        'thistableisalreadyaddedtotheorder',
                    ),
                    'Table is not available for ordering. Please select another table': getTranslation(
                        'tableisnotavailablefororderingpleaseselectanothertable',
                    ),
                };
                showToast(
                    'error',
                    getTranslation('error'),
                    errorMessages[responseData.message] || responseData.message || getTranslation('somethingWentWrong'),
                );
            }
        } catch (error) {
            console.log("Failed to add table to order:", error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setIsAddingTable(false);
        }
    }, [BACKEND_URL, order?.branchid, order?._id, orderId, fetchOrderDetail, getTranslation]);

    const handleAddMoreItems = useCallback(async () => {
        if (String(order?.orderstatus || order?.orderStatus || '').trim().toLowerCase() === 'cancelled') return;
        if (order && (order._id || orderId)) {
            try {
                const targetOrderId = order._id || orderId;
                const targetOrderNo = (order.orderno || orderNo).toString();
                await AsyncStorage.setItem('currentOrderId', String(targetOrderId));
                await AsyncStorage.setItem('currentOrderNo', targetOrderNo);

                if (order.ordertype) {
                    await AsyncStorage.setItem('orderType', order.ordertype);
                    await AsyncStorage.setItem('selectedOrderType', JSON.stringify({ ordertypename: order.ordertype }));
                }

                if (Array.isArray(order.areatabledetails)) {
                    for (const area of order.areatabledetails) {
                        if (Array.isArray(area?.tables) && area.tables.length > 0) {
                            const firstTable = area.tables[0];
                            if (firstTable.tableno) {
                                await AsyncStorage.setItem('selectedTableNo', String(firstTable.tableno));
                            }
                            if (firstTable._id || firstTable.tableid) {
                                await AsyncStorage.setItem('selectedTableId', String(firstTable._id || firstTable.tableid));
                            }
                            break;
                        }
                    }
                }

                if (order.customerid) {
                    await AsyncStorage.setItem('currentOrderCustomerId', String(order.customerid));
                }
                if (order.customername) {
                    await AsyncStorage.setItem('currentOrderCustomerName', String(order.customername));
                }
                if (order.customermobile || order.phone || order.customerphone) {
                    await AsyncStorage.setItem('currentOrderCustomerPhone', String(order.customermobile || order.phone || order.customerphone));
                }

                if (order.taxApplicationMode) {
                    await AsyncStorage.setItem('taxApplicationMode', String(order.taxApplicationMode));
                }
                if (typeof order.itemTaxOverridesBranch === 'boolean') {
                    await AsyncStorage.setItem('itemTaxOverridesBranch', order.itemTaxOverridesBranch ? 'true' : 'false');
                }
                if (typeof order.itemTaxOverridesOrderType === 'boolean') {
                    await AsyncStorage.setItem('itemTaxOverridesOrderType', order.itemTaxOverridesOrderType ? 'true' : 'false');
                }
                if (typeof order.orderTypeTaxOverridesBranch === 'boolean') {
                    await AsyncStorage.setItem('orderTypeTaxOverridesBranch', order.orderTypeTaxOverridesBranch ? 'true' : 'false');
                }

                navigation.navigate('MainApp');
            } catch (error) {
                console.log("Failed to save order ID to AsyncStorage:", error);
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            }
        } else {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        }
    }, [navigation, order, orderId, orderNo, getTranslation]);

    const fetchOrderDetail = useCallback(async ({ silent = false } = {}) => {
        const hasCached = waiterOrderDetailsCache.has(orderId);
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

                const finalTotalTax = data.totaltax !== undefined ? parseFloat(data.totaltax) : 0;
                const finalTotalPrice = data.totalprice !== undefined && parseFloat(data.totalprice) >= 0 ? parseFloat(data.totalprice) : (subtotalPrice + finalTotalTax);

                const formattedOrder = {
                    ...data,
                    subtotalprice: subtotalPrice,
                    taxes: Array.isArray(data.taxes) ? data.taxes : [],
                    totaltax: finalTotalTax,
                    totalprice: finalTotalPrice,
                };
                waiterOrderDetailsCache.set(orderId, formattedOrder);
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

    const updateItemStatus = useCallback(async (kotNo, itemId, newStatus) => {
        try {
            const ownerId = await AsyncStorage.getItem("ownerid");
            const response = await fetch(`${BACKEND_URL}/Employee/Order/UpdateOrderItemStatus/${ownerId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                body: JSON.stringify({ orderId, kotNo, itemId, newStatus }),
            });

            if (response.ok) {
                showToast('success', getTranslation('success'), getTranslation('itemstatusupdatedsuccessfully'));
                fetchOrderDetail();
            } else showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } catch (error) {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            console.log("Error updating item status:", error);
        } finally {
            setIsUpdatingItem(false);
        }
    }, [BACKEND_URL, orderId, fetchOrderDetail]);

    const updateKotStatus = useCallback(async (kotNo, newStatus) => {
        try {
            const ownerId = await AsyncStorage.getItem("ownerid");

            const response = await fetch(`${BACKEND_URL}/Employee/Order/UpdateKotStatus/${ownerId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                body: JSON.stringify({ kotNo, newStatus, orderId }),
            });

            if (response.ok) {
                showToast('success', getTranslation('success'), getTranslation('kotstatusupdatedsuccessfully'));
                fetchOrderDetail();
            } else showToast('error', getTranslation('error'), getTranslation('failedtoupdatekotstatus'));
        } catch (error) {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            console.log("Error updating KOT status:", error);
        } finally {
            setIsUpdatingKot(false);
        }
    }, [BACKEND_URL, orderId, fetchOrderDetail]);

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
            } else showToast('error', getTranslation('error'), getTranslation('failedtomarkorderascompleted'));
        } catch (error) {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            console.log("Error marking order as completed:", error);
        } finally {
            setIsUpdatingOrder(false);
        }
    }, [BACKEND_URL, orderId, fetchOrderDetail]);

    useFocusEffect(
        useCallback(() => {
            AsyncStorage.getItem("employeerole")
                .then((r) => setEmployeeRole(String(r || "")))
                .catch(() => { });
            fetchOrderDetail({ silent: waiterOrderDetailsCache.has(orderId) || loadedOrderIdRef.current === orderId });
            return () => { };
        }, [fetchOrderDetail, orderId])
    );

    useEffect(() => {
        if (order) {
            const activeKots = Array.isArray(order?.kotDetails)
                ? order.kotDetails.filter((kot) => String(kot?.kotStatus || '').trim().toLowerCase() !== 'cancelled')
                : [];
            const allKotsCompleted = activeKots.length > 0 ? activeKots.every(kot => kot?.kotStatus === 'Completed') : false;
            const isCancelled = String(order?.orderstatus || order?.orderStatus || '').trim().toLowerCase() === 'cancelled';
            const orderNotAlreadyCompleted = order.orderstatus !== 'Completed' && !isCancelled;
            setCanCloseOrder(allKotsCompleted && orderNotAlreadyCompleted);
        } else setCanCloseOrder(false);
    }, [order]);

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
            headerRight: () => (
                <TouchableOpacity onPress={handlePresentModalPress} style={styles.headerhistoryIconButton}>
                    <MaterialIcons name="history" size={26} color="#6200EA" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, order, orderNo, handlePresentModalPress]);

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.flexOne} edges={['bottom']}>
                <OrderDetailsShimmer />
            </SafeAreaView>
        );
    }

    if (!order) {
        return (
            <SafeAreaView style={styles.flexOne} edges={['bottom']}>
                <View style={styles.noOrdersContainer}>
                    <MaterialIcons name="receipt-long" size={80} color="#999" />
                    <Text style={styles.noOrdersTitle}>{getTranslation("ordernotfound")}</Text>
                    <Text style={styles.noOrdersText}>{getTranslation("theorderdetailsyourlookinforcouldnotbefound")}</Text>
                    <TouchableOpacity style={styles.retryButton} onPress={onRefresh}>
                        <MaterialIcons name="refresh" size={20} color="#fff" style={styles.retryIcon} />
                        <Text style={styles.retryButtonText}>{getTranslation("taptoretry")}</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    const sortedStatusLogs = order.statusLogs ? [...order.statusLogs].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)) : [];
    const sortItemStatusLogs = (logs) => { return Array.isArray(logs) ? [...logs].filter(Boolean).sort((a, b) => new Date(b?.updatedAt || 0) - new Date(a?.updatedAt || 0)) : []; };
    const sortKotStatusLogs = (logs) => { return Array.isArray(logs) ? [...logs].filter(Boolean).sort((a, b) => new Date(b?.updatedAt || 0) - new Date(a?.updatedAt || 0)) : []; };

    const isOrderCancelled = String(order?.orderstatus || order?.orderStatus || '').trim().toLowerCase() === 'cancelled';
    const currentOrderStatus = order?.orderstatus || order?.orderStatus;
    const orderPaymentStatusVal = order?.paymentstatus || order?.paymentStatus;
    const displayPaymentStatus = currentOrderStatus === "Cancelled"
        ? (orderPaymentStatusVal === "Paid" ? "Refunded" : (orderPaymentStatusVal === "UnPaid" ? "Void" : (orderPaymentStatusVal || "Void")))
        : orderPaymentStatusVal;
    const isPaymentPaid = order.paymentstatus === 'Paid';

    return (
        <SafeAreaView style={styles.flexOne} edges={['bottom']}>
            <ScrollView
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        {...theme.refreshControl}
                    />
                }
            >
                <View style={styles.container}>
                    <View style={styles.sectionContainer}>
                        <LinearGradient
                            colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.cardTopAccent}
                        />

                        <View style={styles.statusPaymentRow}>
                            <View style={[styles.statusBadge, {
                                backgroundColor: getOrderStatusColor(order.orderstatus),
                            }]}>
                                <MaterialIcons name={getOrderStatusIcon(order.orderstatus)} size={15} color="#fff" />
                                <Text style={styles.statusBadgeText}>
                                    {getTranslation(order.orderstatus)}
                                </Text>
                            </View>

                            <View style={[styles.paymentBadge, {
                                backgroundColor: getPaymentStatusColor(displayPaymentStatus)
                            }]}>
                                <MaterialIcons name={getPaymentStatusIcon(displayPaymentStatus)} size={16} color="#fff" />
                                <Text style={styles.paymentBadgeText}>
                                    {getTranslation(displayPaymentStatus)}
                                </Text>
                            </View>
                        </View>

                        <View style={styles.detailDivider} />

                        <View style={styles.infoRow}>
                            <LinearGradient
                                colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                                style={styles.infoIconContainer}
                            >
                                <MaterialIcons name="store" size={20} color={theme.colors.primary} />
                            </LinearGradient>
                            <Text style={styles.infoText} numberOfLines={2}>{order.businessname}</Text>
                        </View>

                        <View style={styles.infoRow}>
                            <LinearGradient
                                colors={['#FF6B6B20', '#FF6B6B10']}
                                style={styles.infoIconContainer}
                            >
                                <MaterialIcons name="location-pin" size={20} color="#FF6B6B" />
                            </LinearGradient>
                            <Text style={styles.infoText} numberOfLines={2}>{order.branchname}</Text>
                        </View>

                        {order.customername && (
                            <View style={styles.infoRow}>
                                <LinearGradient
                                    colors={['#FF9F4320', '#FF9F4310']}
                                    style={styles.infoIconContainer}
                                >
                                    <MaterialIcons name="person" size={20} color="#FF9F43" />
                                </LinearGradient>
                                <Text style={styles.infoText}>{order.customername}</Text>
                            </View>
                        )}

                        <View style={styles.detailDivider} />

                        <View style={styles.dateRow}>
                            <MaterialIcons name="event" size={18} color={theme.colors.primary} />
                            <Text style={styles.dateText}>{formatOrderDate(order.createdAt)}</Text>
                        </View>
                    </View>

                    <View style={styles.kotDetailsHeader}>
                        <Text style={styles.sectionTitle}>{getTranslation("tabledetails")}</Text>
                        {!isOrderCancelled && order.orderstatus !== 'Completed' && (
                            <TouchableOpacity
                                onPress={handleAddTable}
                                style={styles.inlineAddMoreButton}
                                activeOpacity={0.7}
                            >
                                <MaterialIcons name="add" size={20} color="#fff" />
                            </TouchableOpacity>
                        )}
                    </View>
                    <View style={styles.sectionContainer}>
                        <LinearGradient
                            colors={['#6200EA20', '#6200EA10']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.cardTopAccent}
                        />
                        {order.areatabledetails && order.areatabledetails.length > 0 ? (
                            order.areatabledetails.map((area, areaIndex) => {
                                const tableNos = (area.tables && area.tables.length)
                                    ? area.tables.map((t) => t.tableno).join(', ')
                                    : '';
                                return (
                                    <TouchableOpacity
                                        key={area._id || area.areaid || areaIndex}
                                        style={[
                                            styles.tableDetailRow,
                                            areaIndex === order.areatabledetails.length - 1 && styles.tableDetailRowLast,
                                        ]}
                                        activeOpacity={!isOrderCancelled && order.orderstatus !== 'Completed' ? 0.7 : 1}
                                        onPress={!isOrderCancelled && order.orderstatus !== 'Completed' ? handleAddTable : undefined}
                                    >
                                        <LinearGradient
                                            colors={['#6200EA20', '#6200EA10']}
                                            style={styles.tableDetailIconContainer}
                                        >
                                            <MaterialIcons name="table-bar" size={20} color="#6200EA" />
                                        </LinearGradient>
                                        <View style={styles.flexOne}>
                                            <Text style={styles.tableDetailArea}>{area.areaname}</Text>
                                            <Text style={styles.tableDetailTables}>
                                                {tableNos ? `${tableNos}` : ''}
                                            </Text>
                                        </View>
                                        {!isOrderCancelled && order.orderstatus !== 'Completed' && (
                                            <MaterialIcons name="edit" size={16} color={theme.colors.textLight} />
                                        )}
                                    </TouchableOpacity>
                                );
                            })
                        ) : (
                            <TouchableOpacity
                                style={styles.tableDetailEmpty}
                                activeOpacity={!isOrderCancelled && order.orderstatus !== 'Completed' ? 0.7 : 1}
                                onPress={!isOrderCancelled && order.orderstatus !== 'Completed' ? handleAddTable : undefined}
                            >
                                <MaterialIcons name="table-bar" size={32} color="#ccc" />
                                <Text style={styles.tableDetailEmptyText}>{getTranslation("notablesfounds")}</Text>
                                {!isOrderCancelled && order.orderstatus !== 'Completed' && (
                                    <Text style={styles.tableDetailEmptySubtext}>
                                        {getTranslation("taptochoosetable")}
                                    </Text>
                                )}
                            </TouchableOpacity>
                        )}
                    </View>

                    {order.kotDetails && order.kotDetails.length > 0 && (
                        <>
                            <View style={styles.kotDetailsHeader}>
                                <Text style={styles.sectionTitle}>{getTranslation("kotdetails")}</Text>
                                {!isOrderCancelled &&
                                    order.orderstatus !== 'Completed' &&
                                    order.paymentstatus !== 'Paid' && (
                                        <TouchableOpacity
                                            onPress={handleAddMoreItems}
                                            style={styles.inlineAddMoreButton}
                                            activeOpacity={0.7}
                                        >
                                            <MaterialIcons name="add" size={20} color="#fff" />
                                        </TouchableOpacity>
                                    )}
                            </View>
                            {order.kotDetails.map((kot, kotIndex) => {
                                const isKotCancelled = String(kot?.kotStatus || kot?.status || '').trim().toLowerCase() === 'cancelled' || isOrderCancelled;
                                const kotCancelReason = kot.cancelreason || kot.reason || (isKotCancelled ? (order?.cancelreason || order?.reason || '') : '') || '';
                                const kotCancelledBy = kot.cancelledby || (isKotCancelled ? (order?.cancelledby || '') : '') || '';
                                const kotCancelledAt = kot.cancelledat || kot.cancelledtime || kot.cancelledTime || kot.cancelledAt || (isKotCancelled ? (order?.cancelledat || order?.cancelledtime || order?.cancelledTime || order?.cancelledAt) : null);
                                const hasKotCancellationDetails = isKotCancelled && Boolean(kotCancelReason || kotCancelledBy || kotCancelledAt);

                                return (
                                    <View key={kot._id || kotIndex} style={styles.sectionContainer}>
                                        <LinearGradient
                                            colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={styles.cardTopAccent}
                                        />

                                        <View style={styles.kotHeader}>
                                            <View style={styles.kotTitleWrapper}>
                                                <Text style={styles.kotTitle} numberOfLines={1}>
                                                    {getTranslation("kotno")}: {kot.kotNo}
                                                </Text>
                                                {Boolean(kot.kotStationName) && (
                                                    <View style={styles.kotStationBadge}>
                                                        <MaterialIcons name="soup-kitchen" size={12} color="#4338CA" />
                                                        <Text style={styles.kotStationBadgeText} numberOfLines={1}>
                                                            {kot.kotStationName}
                                                        </Text>
                                                    </View>
                                                )}
                                            </View>
                                            <View style={styles.statusContentWrapper}>
                                                <View style={[styles.kotStatusBadge, { backgroundColor: getKotStatusColor(kot.kotStatus) }]}>
                                                    <Text style={styles.kotStatusBadgeText} numberOfLines={1}>
                                                        {getTranslation(kot.kotStatus)}
                                                    </Text>
                                                </View>
                                                {kot.kotstatusLogs && kot.kotstatusLogs.length > 0 && (
                                                    <TouchableOpacity
                                                        onPress={() => handlePresentKotStatusModalPress(sortKotStatusLogs(kot.kotstatusLogs), kot.kotNo)}
                                                        style={styles.historyIconButton}
                                                    >
                                                        <MaterialIcons name="history" size={26} color="#6200EA" />
                                                    </TouchableOpacity>
                                                )}
                                            </View>
                                        </View>

                                        {isKotCancelled && (
                                            <View style={styles.kotCancellationWrapper}>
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

                                                    {(Boolean(kotCancelledBy) || Boolean(kotCancelledAt)) && (
                                                        <View style={styles.cancellationMetaContainer}>
                                                            {Boolean(kotCancelledBy) && (
                                                                <View style={styles.cancellationMetaBadge}>
                                                                    <MaterialIcons name="person" size={13} color="#EF4444" />
                                                                    <Text style={styles.cancellationMetaLabel}>{getTranslation("cancelledby")}:</Text>
                                                                    <Text style={styles.cancellationMetaValue}>{kotCancelledBy}</Text>
                                                                </View>
                                                            )}
                                                            {Boolean(kotCancelledAt) && (
                                                                <View style={styles.cancellationMetaBadge}>
                                                                    <MaterialIcons name="schedule" size={13} color="#EF4444" />
                                                                    <Text style={styles.cancellationMetaLabel}>{getTranslation("cancelledtime")}:</Text>
                                                                    <Text style={styles.cancellationMetaValue}>
                                                                        {formatOrderDate(kotCancelledAt)}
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
                                                                {kotCancelReason || getTranslation("notspecified")}
                                                            </Text>
                                                        </View>
                                                    </View>
                                                </View>
                                            </View>
                                        )}

                                        <View style={styles.detailDivider} />

                                        <View style={styles.productsListContainer}>
                                            {kot.kotItems && kot.kotItems.length > 0 ? (
                                                kot.kotItems.map((item, itemIndex) => {
                                                    if (!item) return null;
                                                    const isItemCancelled = String(item?.itemStatus || item?.status || '').trim().toLowerCase() === 'cancelled' || isKotCancelled;
                                                    const itemCancelReason = item?.cancelreason || item?.reason || (isItemCancelled ? (kot?.cancelreason || kot?.reason || order?.cancelreason || order?.reason || '') : '') || '';
                                                    const itemCancelledBy = item?.cancelledby || (isItemCancelled ? (kot?.cancelledby || order?.cancelledby || '') : '') || '';
                                                    const itemCancelledAt = item?.cancelledat || item?.cancelledtime || item?.cancelledTime || item?.cancelledAt || (isItemCancelled ? (kot?.cancelledat || kot?.cancelledtime || kot?.cancelledTime || kot?.cancelledAt || order?.cancelledat || order?.cancelledtime || order?.cancelledTime || order?.cancelledAt) : null);
                                                    const showItemCancellationCard = isItemCancelled && !hasKotCancellationDetails;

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
                                                            </View>

                                                            <View style={styles.productHeader}>
                                                                <View style={styles.productNameRow}>
                                                                    <Text style={[styles.productName, isItemCancelled && styles.cancelledProductName]}>
                                                                        {typeof item?.itemname === 'object' ? (item?.itemname?.en || item?.itemname?.name || JSON.stringify(item.itemname)) : String(item?.itemname || '')}
                                                                    </Text>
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
                                                                    <Text style={[styles.productQuantity, isItemCancelled && styles.cancelledProductQuantity]}>
                                                                        {isWeightedOrderItem(item) ? formatOrderItemQtyLabel(item) : `${getTranslation("qty")}: ${item.qty}`}
                                                                    </Text>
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

                                                            {showItemCancellationCard && (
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

                                                                    {(Boolean(itemCancelledBy) || Boolean(itemCancelledAt)) && (
                                                                        <View style={styles.cancellationMetaContainer}>
                                                                            {Boolean(itemCancelledBy) && (
                                                                                <View style={styles.cancellationMetaBadge}>
                                                                                    <MaterialIcons name="person" size={13} color="#EF4444" />
                                                                                    <Text style={styles.cancellationMetaLabel}>{getTranslation("cancelledby")}:</Text>
                                                                                    <Text style={styles.cancellationMetaValue}>{itemCancelledBy}</Text>
                                                                                </View>
                                                                            )}
                                                                            {Boolean(itemCancelledAt) && (
                                                                                <View style={styles.cancellationMetaBadge}>
                                                                                    <MaterialIcons name="schedule" size={13} color="#EF4444" />
                                                                                    <Text style={styles.cancellationMetaLabel}>{getTranslation("cancelledtime")}:</Text>
                                                                                    <Text style={styles.cancellationMetaValue}>
                                                                                        {formatOrderDate(itemCancelledAt)}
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
                                                                                {itemCancelReason || getTranslation("notspecified")}
                                                                            </Text>
                                                                        </View>
                                                                    </View>
                                                                </View>
                                                            )}

                                                            {!isPaymentPaid && !isItemCancelled && item.itemStatus === 'Ready to Serve' && (
                                                                <TouchableOpacity
                                                                    onPress={() => handleItemServedModalOpen(item, kot.kotNo)}
                                                                    style={[styles.actionButton, styles.itemServedButton]}
                                                                >
                                                                    <Text style={styles.actionButtonText}>{getTranslation("served")}</Text>
                                                                </TouchableOpacity>
                                                            )}
                                                        </View>
                                                    );
                                                })
                                            ) : (
                                                <Text style={styles.noItemsText}>{getTranslation("notiteminthiskot")}</Text>
                                            )}
                                        </View>

                                        {!isKotCancelled && kot.kotStatus === 'Ready to Serve' && (
                                            <TouchableOpacity
                                                onPress={() => handleKotCompleteModalOpen(kot.kotNo)}
                                                style={[styles.actionButton, styles.kotCompleteButton]}
                                            >
                                                <Text style={styles.actionButtonText}>{getTranslation("completekot")}</Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                );
                            })}
                        </>
                    )}

                    <OrderBillDetails order={order} displayPaymentStatus={displayPaymentStatus} />

                    {String(employeeRole || "").trim().toLowerCase() === "waiter" &&
                        order.paymentstatus !== "Paid" &&
                        String(currentOrderStatus || "").trim().toLowerCase() === "completed" &&
                        Number(order?.balanceDue ?? order?.totalprice ?? 0) > 0 && (
                            <TouchableOpacity
                                style={styles.payByQrButton}
                                onPress={() => setQrModalVisible(true)}
                                activeOpacity={0.85}
                            >
                                <MaterialIcons name="qr-code-2" size={20} color="#fff" />
                                <Text style={styles.payByQrButtonText}>{getTranslation("paybyqrlink")}</Text>
                            </TouchableOpacity>
                        )}

                    {canCloseOrder && (
                        <TouchableOpacity style={[styles.closeOrderButton]} onPress={handleCloseOrderModalOpen} >
                            <Text style={styles.closeOrderButtonText}>{getTranslation("closeorder")}</Text>
                        </TouchableOpacity>
                    )}
                </View>
            </ScrollView>

            <OrderStatusRBSheet ref={rbSheetRef} title={getTranslation("orderstatushistory")} height={400} >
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

            <OrderStatusRBSheet ref={itemStatusRBSheetRef} title={`${selectedItemName} ${getTranslation("statushistory")}`} height={400} >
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

            <OrderStatusRBSheet ref={kotStatusRBSheetRef} title={`${getTranslation("kot")} #${selectedKotNo} ${getTranslation("statushistory")}`} height={400}  >
                <View style={styles.timelineContainer}>
                    {selectedKotStatusLogs.length > 0 ? (
                        selectedKotStatusLogs.map((log, index) => (
                            <View key={index} style={styles.statusLogItem}>
                                <View style={styles.timelineDotAndLine}>
                                    <View style={[styles.timelineDot, { backgroundColor: getKotStatusColor(log.newkotStatus) }]} />
                                    {index < selectedKotStatusLogs.length - 1 && (
                                        <View style={styles.timelineLine} />
                                    )}
                                </View>
                                <View style={[styles.statusLogContent, { borderLeftColor: getKotStatusColor(log.newkotStatus) }]}>
                                    <Text style={[styles.statusLogNewStatus, { color: getKotStatusColor(log.newkotStatus) }]}>
                                        {getTranslation(log.newkotStatus)}
                                    </Text>
                                    <Text style={styles.statusLogUpdatedAt}>{formatOrderDate(log.updatedAt)}</Text>
                                </View>
                            </View>
                        ))
                    ) : (
                        <Text style={styles.noStatusLogsText}>{getTranslation("nostatushistoryavailableforthiskot")}</Text>
                    )}
                </View>
            </OrderStatusRBSheet>

            <OrderStatusModal
                ref={itemServedModalRef}
                title={`${getTranslation("areyousureyouwanttomark")} "${selectedItemForServed?.item?.itemname}" ${getTranslation("asserved")}?`}
                iconName="check-circle"
                iconColor={theme.colors.primary}
                confirmText="served"
                cancelText="cancel"
                onConfirm={handleItemServedConfirm}
            />

            <OrderStatusModal
                ref={kotCompleteModalRef}
                title={`${getTranslation("areyousureyouwanttomarkkot")} #${selectedKotForComplete} ${getTranslation("ascomplete")}?`}
                iconName="check-circle"
                iconColor={theme.colors.primary}
                confirmText="complete"
                cancelText="cancel"
                onConfirm={handleKotCompleteConfirm}
            />

            <OrderStatusModal
                ref={closeOrderModalRef}
                title={`${getTranslation("areyousureyouwanttocloseorder")} #${order?.orderno}?`}
                iconName="check-circle"
                iconColor={theme.colors.primary}
                confirmText="closeorder"
                cancelText="cancel"
                onConfirm={handleCloseOrderConfirm}
            />

            <LoadingModal visible={isUpdatingItem} loadingText={getTranslation("updatingitemstatus")} />
            <LoadingModal visible={isUpdatingKot} loadingText={getTranslation("updatingkotstatus")} />
            <LoadingModal visible={isUpdatingOrder} loadingText={getTranslation("updatingorderstatus")} />

            <TableSelectionModal
                visible={tableModalVisible}
                onClose={() => setTableModalVisible(false)}
                onScanQR={handleScanQR}
                onTableSelected={handleTableSelected}
                currentTableNo={(order?.areatabledetails || []).flatMap(area => (area.tables || []).map(t => t.tableno).filter(Boolean))}
                branchId={order?.branchid}
                title={(order?.areatabledetails || []).some(area => (area.tables || []).length > 0) ? getTranslation("selecttable") : getTranslation("notableselected")}
                subtitle={(order?.areatabledetails || []).some(area => (area.tables || []).length > 0) ? getTranslation("selecttableprompt") : getTranslation("pleaseselecttabletoorder")}
                autoSaveToStorage={false}
            />

            <LoadingModal visible={isAddingTable} loadingText={getTranslation("loading")} />

            <PayByQrLinkModal
                visible={qrModalVisible}
                onClose={() => setQrModalVisible(false)}
                order={order}
                orderId={order?._id || orderId}
                backendUrl={BACKEND_URL}
                routePrefix="/Employee/Order"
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
    retryIcon: {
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
    tableDetailEmpty: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: theme.spacing.lg,
        paddingHorizontal: theme.spacing.base,
    },
    tableDetailEmptyText: {
        fontSize: theme.fontSizes.md,
        color: theme.colors.textLight || '#999',
        marginTop: theme.spacing.sm,
    },
    tableDetailEmptySubtext: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.primary,
        fontWeight: theme.fontWeights.semibold,
        marginTop: 4,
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
        borderBottomColor: '#eee',
        marginVertical: 10,
    },
    sectionTitle: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        marginBottom: theme.spacing.sm,
        paddingHorizontal: theme.spacing.xs,
    },
    kotDetailsHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 5,
    },
    inlineAddMoreButton: {
        backgroundColor: theme.colors.primary,
        width: 32,
        height: 32,
        borderRadius: theme.borderRadius.md,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: theme.spacing.sm,
        ...theme.shadows.small,
    },
    kotHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: theme.spacing.base,
        paddingTop: theme.spacing.base,
    },
    kotTitle: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.primary,
    },
    kotTitleWrapper: {
        flex: 1,
        minWidth: 0,
        gap: 6,
    },
    kotStationBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 4,
        backgroundColor: '#EEF2FF',
        borderWidth: 1,
        borderColor: '#C7D2FE',
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 3,
        maxWidth: '100%',
    },
    kotStationBadgeText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#4338CA',
        flexShrink: 1,
    },
    kotStatusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.bold,
        color: '#fff',
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: theme.spacing.xs,
        borderRadius: theme.borderRadius.xxl,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.2,
        shadowRadius: 2,
        elevation: 2,
        gap: theme.spacing.xs,
    },
    kotStatusBadgeText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.bold,
        color: '#fff',
    },
    productsListContainer: {
        paddingHorizontal: theme.spacing.base,
        paddingTop: 0,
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
    productName: {
        fontSize: theme.fontSizes.md + 1,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.bold,
        flexShrink: 1,
        lineHeight: 20,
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
    cancelledProductName: {
        color: theme.colors.textLight,
        textDecorationLine: 'line-through',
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
    vegDot: {
        backgroundColor: '#2E7D32',
    },
    nonVegDot: {
        backgroundColor: '#C62828',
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
    kotCancellationWrapper: {
        paddingHorizontal: theme.spacing.base,
        marginTop: theme.spacing.xs,
        marginBottom: theme.spacing.xs,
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
    statusContentWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        flexShrink: 0,
        gap: 6,
    },
    itemHistoryIconButton: {
        justifyContent: 'center',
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
    itemStatusRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: theme.spacing.sm,
    },
    itemTypeWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    historyIconButton: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerhistoryIconButton: {
        marginRight: theme.spacing.md,
        padding: theme.spacing.xs,
        borderRadius: theme.borderRadius.base,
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
    noItemsText: {
        fontSize: 16,
        color: '#888',
        textAlign: 'center',
        paddingVertical: 10,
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
    actionButton: {
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.borderRadius.base,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 3,
        elevation: 3,
    },
    actionButtonText: {
        color: '#fff',
        fontWeight: theme.fontWeights.bold,
        fontSize: theme.fontSizes.sm,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    itemServedButton: {
        backgroundColor: '#4CAF50',
        marginTop: theme.spacing.base,
        marginHorizontal: theme.spacing.base,
        width: '50%',
        alignSelf: 'center',
        paddingVertical: theme.spacing.md,
        marginBottom: theme.spacing.sm,
    },
    kotCompleteButton: {
        backgroundColor: '#2E7D32',
        marginTop: theme.spacing.sm,
        marginHorizontal: theme.spacing.base,
        width: '90%',
        alignSelf: 'center',
        paddingVertical: theme.spacing.md,
        marginBottom: theme.spacing.lg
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
        marginBottom: 30,
    },
    closeOrderButtonText: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 18,
    },
    payByQrButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#6200EA',
        paddingVertical: 12,
        paddingHorizontal: 20,
        borderRadius: 10,
        alignSelf: 'center',
        width: '100%',
        marginTop: 8,
        marginBottom: 14,
        gap: 8,
    },
    payByQrButtonText: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 16,
    },
});

export default OrderDetail;