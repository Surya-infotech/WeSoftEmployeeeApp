import AsyncStorage from '@react-native-async-storage/async-storage';
import { useIsFocused, useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from 'expo-linear-gradient';
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useTranslation } from '../../../context/translation';
import { showToast } from '../../Custom/Toast';
import OrderCard from '../../Custom/Card/OrderCard';
import SearchBar from '../../Custom/SearchBar/SearchBar';
import theme from '../../../styles/theme';
import { getAnyStoredEmployeeId } from '../../../utils/employeeStorageHelper';
import { registerLogoutCacheClearer } from '../../../utils/employeeAuthSession';

let cachedWaiterOrdersState = { branchId: null, ownerId: null, orders: null, scrollOffset: 0 };
registerLogoutCacheClearer(() => {
    cachedWaiterOrdersState = { branchId: null, ownerId: null, orders: null, scrollOffset: 0 };
});

const OrderList = () => {
    const { getTranslation } = useTranslation();
    const navigation = useNavigation();
    const isFocused = useIsFocused();
    const hasInitialCache = Array.isArray(cachedWaiterOrdersState.orders);
    const [orders, setOrders] = useState(hasInitialCache ? cachedWaiterOrdersState.orders : []);
    const [filteredOrders, setFilteredOrders] = useState(hasInitialCache ? cachedWaiterOrdersState.orders : []);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(!hasInitialCache);
    const [refreshing, setRefreshing] = useState(false);
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const [employeeId, setEmployeeId] = useState(null);
    const [missingRequiredData, setMissingRequiredData] = useState(false);
    const [hasNoRole, setHasNoRole] = useState(false);
    const hasLoadedOnceRef = useRef(hasInitialCache);
    const searchRef = useRef("");
    const flatListRef = useRef(null);
    const didRestoreScrollRef = useRef(false);

    useEffect(() => {
        const getEmployeeData = async () => {
            try {
                const id = await getAnyStoredEmployeeId();
                const role = await AsyncStorage.getItem("employeerole");
                setEmployeeId(id);

                if (!role || !role.trim() || role === 'null' || role === 'undefined') {
                    console.log("No employee role found in AsyncStorage");
                    setHasNoRole(true);
                    setMissingRequiredData(true);
                    setLoading(false);
                } else if (!id) {
                    console.log("No employee ID found in AsyncStorage");
                    setHasNoRole(false);
                    setMissingRequiredData(true);
                    setLoading(false);
                } else {
                    setHasNoRole(false);
                    if (!hasLoadedOnceRef.current) setLoading(true);
                }
            } catch (error) {
                console.log("Error getting employee data:", error);
                setMissingRequiredData(true);
                setLoading(false);
            }
        };
        getEmployeeData();
    }, []);

    const filterOrdersByQuery = useCallback((list, query) => {
        const searchLower = String(query || '').toLowerCase();
        if (!searchLower) return list;
        return list.filter(item => {
            const orderNo = item.orderno?.toString().toLowerCase() || '';
            const businessName = item.businessname?.toLowerCase() || '';
            const branchName = item.branchname?.toLowerCase() || '';
            const tableNo = item.tableno?.toString().toLowerCase() || '';
            const customerName = item.customername?.toLowerCase() || '';

            return orderNo.includes(searchLower) ||
                businessName.includes(searchLower) ||
                branchName.includes(searchLower) ||
                tableNo.includes(searchLower) ||
                customerName.includes(searchLower);
        });
    }, []);

    const fetchOrders = useCallback(async (isRefresh = false) => {
        try {
            const role = await AsyncStorage.getItem("employeerole");
            if (!role || !role.trim() || role === 'null' || role === 'undefined') {
                setHasNoRole(true);
                setMissingRequiredData(true);
                setOrders([]);
                setFilteredOrders([]);
                setLoading(false);
                setRefreshing(false);
                return;
            } else {
                setHasNoRole(false);
            }
        } catch (e) {
            console.log("Error checking role:", e);
        }

        try {
            const branchId = await AsyncStorage.getItem("selectedBranchid");
            const ownerId = await AsyncStorage.getItem("ownerid");

            if (!branchId || !ownerId) {
                console.log("Missing branchId or ownerId");
                setMissingRequiredData(true);
                setOrders([]);
                setFilteredOrders([]);
                setLoading(false);
                setRefreshing(false);
                return;
            }

            if (
                (cachedWaiterOrdersState.branchId && cachedWaiterOrdersState.branchId !== branchId) ||
                (cachedWaiterOrdersState.ownerId && cachedWaiterOrdersState.ownerId !== ownerId)
            ) {
                cachedWaiterOrdersState = { branchId, ownerId, orders: null, scrollOffset: 0 };
                hasLoadedOnceRef.current = false;
            }

            if (!isRefresh && !hasLoadedOnceRef.current) {
                setLoading(true);
            }

            const endpoint = `${BACKEND_URL}/Employee/Order/GetDineInOrders/${branchId}/${ownerId}`;

            const response = await fetch(endpoint, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
            });

            const result = await response.json();

            if (response.ok) {
                setMissingRequiredData(false);
                const orderData = Array.isArray(result.data) ? result.data : (Array.isArray(result) ? result : []);
                const dineInOrders = orderData.filter(order => {
                    const orderStatus = String(order.orderstatus || order.orderStatus || '').trim().toLowerCase();
                    const paymentStatus = String(order.paymentstatus || order.paymentStatus || '').trim().toLowerCase();
                    return (
                        order.ordertype === 'Dine-in' &&
                        orderStatus !== 'delivered' &&
                        orderStatus !== 'cancelled' &&
                        (orderStatus !== 'completed' || paymentStatus !== 'paid')
                    );
                });
                cachedWaiterOrdersState = {
                    branchId,
                    ownerId,
                    orders: dineInOrders,
                    scrollOffset: cachedWaiterOrdersState.scrollOffset,
                };
                hasLoadedOnceRef.current = true;
                setOrders(dineInOrders);
                setFilteredOrders(filterOrdersByQuery(dineInOrders, searchRef.current));
            } else {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                if (!hasLoadedOnceRef.current) {
                    setOrders([]);
                    setFilteredOrders([]);
                }
            }
        } catch (err) {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            console.log("Error fetching orders:", err);
            if (!hasLoadedOnceRef.current) {
                setOrders([]);
                setFilteredOrders([]);
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [BACKEND_URL, employeeId, filterOrdersByQuery, getTranslation]);

    useEffect(() => {
        if (isFocused) {
            fetchOrders(false);
        }
    }, [fetchOrders, isFocused]);

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        searchRef.current = "";
        setSearch("");
        await fetchOrders(true);
    }, [fetchOrders]);

    const handleSearch = (text) => {
        searchRef.current = text;
        setSearch(text);
        setFilteredOrders(filterOrdersByQuery(orders, text));
    };

    const renderOrderItem = useCallback(({ item }) => (
        <OrderCard
            item={item}
            onPress={() => navigation.isFocused() && navigation.navigate('OrderDetail', { orderId: item._id, orderNo: item.orderno })}
            showPaymentStatus={true}
            showDate={true}
            showTotal={true}
            showOrderType={true}
        />
    ), [navigation]);

    const renderEmptySearchResult = () => {
        if (search.length === 0) return null;

        return (
            <View style={styles.emptySearchContainer}>
                <View style={styles.emptySearchContent}>
                    <View style={styles.emptySearchIconContainer}>
                        <LinearGradient
                            colors={[theme.colors.gradientStart + '20', theme.colors.gradientEnd + '15']}
                            style={styles.emptySearchIconGradient}
                        >
                            <MaterialIcons name="search-off" size={60} color={theme.colors.primary} style={styles.emptySearchIcon} />
                        </LinearGradient>
                    </View>
                    <Text style={styles.emptySearchTitle}>{getTranslation("noorderfound")}</Text>
                    <Text style={styles.emptySearchSubtitle}>
                        {getTranslation("nosearchresultsfound")}
                    </Text>
                </View>
            </View>
        );
    };

    return (
        <View style={styles.container}>
            {!missingRequiredData && (
                <SearchBar
                    search={search}
                    onSearchChange={handleSearch}
                    placeholder="searchorders"
                    disabled={loading}
                />
            )}
            {loading && !refreshing ? (
                <FlatList
                    data={[...Array(5)]}
                    keyExtractor={(_, index) => `shimmer-${index}`}
                    renderItem={() => <OrderCard shimmer={true} />}
                    contentContainerStyle={styles.flatListContent}
                    showsVerticalScrollIndicator={false}
                />
            ) : missingRequiredData ? (
                <View style={styles.noDataContainer}>
                    <View style={styles.emptyIconContainer}>
                        <LinearGradient
                            colors={[theme.colors.gradientStart ? theme.colors.gradientStart + '20' : theme.colors.primary + '20', theme.colors.gradientEnd ? theme.colors.gradientEnd + '15' : theme.colors.primary + '15']}
                            style={styles.emptyIconGradient}
                        >
                            <MaterialIcons name={hasNoRole ? "person-off" : "error-outline"} size={72} color={theme.colors.primary} style={styles.emptyStateIcon} />
                        </LinearGradient>
                    </View>
                    <Text style={styles.noDataTitle}>
                        {hasNoRole ? getTranslation("noroleassignedtitle") : getTranslation("noCurrentJobFound")}
                    </Text>
                    <Text style={styles.noDataSubtitle}>
                        {hasNoRole ? getTranslation("noroleassignedmessage") : getTranslation("noCurrentJobMessage")}
                    </Text>
                </View>
            ) : orders.length === 0 ? (
                <View style={styles.noOrdersContainer}>
                    <View style={styles.emptyIconContainer}>
                        <LinearGradient
                            colors={[theme.colors.gradientStart ? theme.colors.gradientStart + '20' : theme.colors.primary + '20', theme.colors.gradientEnd ? theme.colors.gradientEnd + '15' : theme.colors.primary + '15']}
                            style={styles.emptyIconGradient}
                        >
                            <MaterialIcons name="receipt-long" size={60} color={theme.colors.success || 'green'} style={styles.emptyStateIcon} />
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
                    removeClippedSubviews={false}
                    onScroll={(e) => {
                        cachedWaiterOrdersState.scrollOffset = e.nativeEvent.contentOffset.y;
                    }}
                    scrollEventThrottle={16}
                    onLayout={() => {
                        if (!didRestoreScrollRef.current && cachedWaiterOrdersState.scrollOffset > 0 && filteredOrders.length > 0) {
                            didRestoreScrollRef.current = true;
                            flatListRef.current?.scrollToOffset({ offset: cachedWaiterOrdersState.scrollOffset, animated: false });
                        }
                    }}
                    contentContainerStyle={filteredOrders.length === 0 ? styles.flatListContentEmpty : styles.flatListContent}
                    ListEmptyComponent={renderEmptySearchResult}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={onRefresh}
                            {...theme.refreshControl}
                        />
                    }
                />
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    noDataContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 40,
        backgroundColor: theme.colors.backgroundLight,
    },
    noDataTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#333',
        marginTop: 20,
        marginBottom: 10,
        textAlign: 'center',
    },
    noDataSubtitle: {
        fontSize: 16,
        color: '#666',
        textAlign: 'center',
        lineHeight: 24,
        paddingHorizontal: 20,
    },
    noOrdersContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    emptySearchIcon: {
        opacity: 0.7,
    },
    emptyStateIcon: {
        opacity: 0.8,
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
        paddingTop: 16,
        paddingBottom: 20,
    },
    flatListContentEmpty: {
        flexGrow: 1,
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 20,
    },
    emptySearchContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 40,
        paddingHorizontal: 20,
        minHeight: 400,
    },
    emptySearchContent: {
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        maxWidth: 400,
    },
    emptySearchIconContainer: {
        marginBottom: 20,
    },
    emptySearchIconGradient: {
        width: 120,
        height: 120,
        borderRadius: 60,
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptySearchTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: theme.colors.textDark || '#1a1a1a',
        marginBottom: 8,
        textAlign: 'center',
    },
    emptySearchSubtitle: {
        fontSize: 16,
        color: theme.colors.textLight || '#666',
        textAlign: 'center',
        marginBottom: 8,
        lineHeight: 22,
    },
    emptyIconContainer: {
        marginBottom: 20,
    },
    emptyIconGradient: {
        width: 120,
        height: 120,
        borderRadius: 60,
        justifyContent: 'center',
        alignItems: 'center',
    },
});

export default OrderList;