import { useIsFocused, useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from 'expo-linear-gradient';
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import theme from '../../../styles/theme';
import { useTranslation } from '../../../context/translation';
import { showToast } from "../../Custom/Toast";
import useEmployeeDetails from '../../../hooks/useEmployeeDetails';
import SearchBar from '../../Custom/SearchBar/SearchBar';
import OrderCard from '../../Custom/Card/OrderCard';
import { registerLogoutCacheClearer } from '../../../utils/employeeAuthSession';

let cachedCashierOrdersState = { branchId: null, ownerId: null, orders: null, scrollOffset: 0 };
registerLogoutCacheClearer(() => {
    cachedCashierOrdersState = { branchId: null, ownerId: null, orders: null, scrollOffset: 0 };
});

const OrderList_Cashier = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const isFocused = useIsFocused();
    const hasInitialCache = Array.isArray(cachedCashierOrdersState.orders);
    const [orders, setOrders] = useState(hasInitialCache ? cachedCashierOrdersState.orders : []);
    const [loading, setLoading] = useState(!hasInitialCache);
    const [refreshing, setRefreshing] = useState(false);
    const [isInitialLoad, setIsInitialLoad] = useState(!hasInitialCache);
    const [searchQuery, setSearchQuery] = useState('');
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const { ownerId, branchId, loadingEmployeeDetails, fetchEmployeeDetails } = useEmployeeDetails();
    const hasLoadedOnceRef = useRef(hasInitialCache);
    const flatListRef = useRef(null);
    const didRestoreScrollRef = useRef(false);

    const filteredOrders = orders.filter(order => {
        if (!searchQuery.trim()) return true;
        const query = searchQuery.toLowerCase();
        return (
            order.orderno?.toString().toLowerCase().includes(query) ||
            order.businessname?.toLowerCase().includes(query) ||
            order.branchname?.toLowerCase().includes(query) ||
            order.tableno?.toString().toLowerCase().includes(query) ||
            order.areaname?.toLowerCase().includes(query) ||
            order.orderstatus?.toLowerCase().includes(query) ||
            order.paymentstatus?.toLowerCase().includes(query) ||
            order.customername?.toLowerCase().includes(query)
        );
    });

    const fetchOrders = useCallback(async (isRefresh = false) => {
        if (loadingEmployeeDetails || !branchId || !ownerId) {
            return;
        }

        if (
            (cachedCashierOrdersState.branchId && cachedCashierOrdersState.branchId !== branchId) ||
            (cachedCashierOrdersState.ownerId && cachedCashierOrdersState.ownerId !== ownerId)
        ) {
            cachedCashierOrdersState = { branchId, ownerId, orders: null, scrollOffset: 0 };
            hasLoadedOnceRef.current = false;
        }

        if (!isRefresh && !hasLoadedOnceRef.current) {
            setLoading(true);
        }
        try {
            const response = await fetch(`${BACKEND_URL}/Employee/Order/Cashier/GetAllOrders/${branchId}/${ownerId}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
            });

            const result = await response.json();

            if (response.ok) {
                const nextOrders = Array.isArray(result.data) ? result.data : (Array.isArray(result) ? result : []);
                cachedCashierOrdersState = {
                    branchId,
                    ownerId,
                    orders: nextOrders,
                    scrollOffset: cachedCashierOrdersState.scrollOffset,
                };
                hasLoadedOnceRef.current = true;
                setOrders(nextOrders);
            } else {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                if (!hasLoadedOnceRef.current) setOrders([]);
            }
        } catch (err) {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            console.log("Error fetching orders:", err);
            if (!hasLoadedOnceRef.current) setOrders([]);
        } finally {
            setLoading(false);
            setRefreshing(false);
            setIsInitialLoad(false);
        }
    }, [BACKEND_URL, branchId, ownerId, loadingEmployeeDetails, getTranslation]);

    useEffect(() => {
        if (isFocused) {
            if (ownerId && branchId) {
                fetchOrders(false);
            } else {
                fetchEmployeeDetails().then((result) => {
                    if (result?.success) {
                        fetchOrders(false);
                    }
                });
            }
        }
    }, [isFocused, ownerId, branchId, fetchOrders]);

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        if (!ownerId || !branchId) {
            const result = await fetchEmployeeDetails();
            if (result?.success) {
                await fetchOrders(true);
            }
        } else {
            await fetchOrders(true);
        }
    }, [ownerId, branchId, fetchEmployeeDetails, fetchOrders]);

    const renderOrderItem = useCallback(({ item }) => (
        <OrderCard
            item={item}
            onPress={() => navigation.isFocused() && navigation.navigate('OrderDetail_Cashier', { orderId: item._id, orderNo: item.orderno })}
            showPaymentStatus={true}
            showDate={true}
            showTotal={true}
            showOrderType={true}
        />
    ), [navigation]);

    const renderShimmerPlaceholders = () => (
        <OrderCard shimmer={true} />
    );

    return (
        <View style={styles.container}>
            <SearchBar
                search={searchQuery}
                onSearchChange={setSearchQuery}
                placeholder="searchorders"
                showClearButton={true}
                disabled={loading}
            />

            {(loading && isInitialLoad && orders.length === 0) ? (
                <FlatList
                    data={[...Array(5)]}
                    keyExtractor={(_, index) => `shimmer-${index}`}
                    renderItem={renderShimmerPlaceholders}
                    contentContainerStyle={styles.flatListContent}
                    showsVerticalScrollIndicator={false}
                />
            ) : filteredOrders.length === 0 ? (
                <View style={styles.noOrdersContainer}>
                    <View style={styles.emptyIconContainer}>
                        <LinearGradient
                            colors={[theme.colors.gradientStart ? theme.colors.gradientStart + '20' : theme.colors.primary + '20', theme.colors.gradientEnd ? theme.colors.gradientEnd + '15' : theme.colors.primary + '15']}
                            style={styles.emptyIconGradient}
                        >
                            <MaterialIcons name="receipt-long" size={60} color={theme.colors.success || 'green'} style={styles.emptyIcon} />
                        </LinearGradient>
                    </View>
                    <Text style={styles.noOrdersText}>
                        {getTranslation("noorderfound")}
                    </Text>
                </View>
            ) : (
                <FlatList
                    ref={flatListRef}
                    data={filteredOrders}
                    keyExtractor={(item) => item._id}
                    renderItem={renderOrderItem}
                    initialNumToRender={8}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews={false}
                    onScroll={(e) => {
                        cachedCashierOrdersState.scrollOffset = e.nativeEvent.contentOffset.y;
                    }}
                    scrollEventThrottle={16}
                    onLayout={() => {
                        if (!didRestoreScrollRef.current && cachedCashierOrdersState.scrollOffset > 0 && filteredOrders.length > 0) {
                            didRestoreScrollRef.current = true;
                            flatListRef.current?.scrollToOffset({ offset: cachedCashierOrdersState.scrollOffset, animated: false });
                        }
                    }}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={onRefresh}
                            {...theme.refreshControl}
                        />
                    }
                    contentContainerStyle={styles.flatListContent}
                />
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    noOrdersContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    emptyIconContainer: {
        marginBottom: 20,
    },
    emptyIcon: {
        opacity: 0.8,
    },
    emptyIconGradient: {
        width: 120,
        height: 120,
        borderRadius: 60,
        justifyContent: 'center',
        alignItems: 'center',
    },
    noOrdersText: {
        fontSize: 18,
        color: '#888',
        marginTop: 10,
        textAlign: 'center',
    },
    flatListContent: {
        flexGrow: 1,
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
});

export default OrderList_Cashier;