import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import Constants from "expo-constants";
import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import SearchBar from '../../../Components/Custom/SearchBar/SearchBar';
import DeliveryOrderShimmer from '../../../Components/Custom/Shimmer/DeliveryDriver/DeliveryOrderShimmer';
import DeliveryOrderCard from '../../../Components/DeliveryDriver/DeliveryOrderCard';
import { showToast } from "../../../Components/Custom/Toast";
import { useTranslation } from "../../../context/translation";
import theme from "../../../styles/theme";
import { getStoredEmployeeNumericId } from "../../../utils/employeeStorageHelper";
import { registerLogoutCacheClearer } from "../../../utils/employeeAuthSession";

const STATUS_TABS = ['All', 'Driver Assigned', 'On the Way', 'Delivered'];

const getTabColor = (tab) => {
    switch (tab) {
        case 'Driver Assigned': return '#9C27B0';
        case 'On the Way': return '#2196F3';
        case 'Delivered': return '#4CAF50';
        default: return '#9E9E9E';
    }
};

const orderMatchesTab = (order, tab) => {
    if (tab === 'All') return true;
    return order.orderstatus === tab;
};

const getEmptyOrdersMessage = (selectedTab, ordersCount, getTranslation) => {
    if (selectedTab === 'All' || ordersCount === 0) {
        return getTranslation('nodeliveriesassigned');
    }
    return `${getTranslation('nodeliveryordersfor')} ${getTranslation(selectedTab)} ${getTranslation('status')}.`;
};

let cachedDeliveryOrdersState = { orders: null, scrollOffset: 0 };
registerLogoutCacheClearer(() => {
    cachedDeliveryOrdersState = { orders: null, scrollOffset: 0 };
});

const OrderScreen_DeliveryDriver = () => {
    const navigation = useNavigation();
    const route = useRoute();
    const { initialTab } = route.params || {};
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const hasInitialCache = Array.isArray(cachedDeliveryOrdersState.orders);
    const [orders, setOrders] = useState(hasInitialCache ? cachedDeliveryOrdersState.orders : []);
    const [loading, setLoading] = useState(!hasInitialCache);
    const [refreshing, setRefreshing] = useState(false);
    const [selectedTab, setSelectedTab] = useState(initialTab || 'All');
    const [searchQuery, setSearchQuery] = useState('');
    const hasLoadedOnceRef = useRef(hasInitialCache);
    const scrollViewRef = useRef(null);
    const didRestoreScrollRef = useRef(false);

    useEffect(() => {
        if (initialTab && STATUS_TABS.includes(initialTab)) {
            setSelectedTab(initialTab);
        }
    }, [initialTab]);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('deliveryorders'),
            headerTitleStyle: { fontWeight: '700', fontSize: 20 },
            headerTitleAlign: 'left',
        });
    }, [navigation, getTranslation]);

    const fetchOrders = useCallback(async (isRefresh = false) => {
        if (!isRefresh && !hasLoadedOnceRef.current) setLoading(true);
        try {
            const ownerId = await AsyncStorage.getItem('ownerid');
            const branchId = await AsyncStorage.getItem('selectedBranchid');
            const employeeId = await getStoredEmployeeNumericId();
            const response = await fetch(
                `${BACKEND_URL}/Employee/Order/Delivery/GetDeliveryOrders/${ownerId}/${branchId}/${employeeId}`,
                { method: 'GET', headers: { 'Content-Type': 'application/json', 'x-user': 'admin' } }
            );
            if (response.ok) {
                const data = await response.json();
                const list = Array.isArray(data?.allOrders)
                    ? data.allOrders
                    : Array.isArray(data)
                        ? data
                        : (data?.orders ?? []);
                cachedDeliveryOrdersState = {
                    orders: list,
                    scrollOffset: cachedDeliveryOrdersState.scrollOffset,
                };
                hasLoadedOnceRef.current = true;
                setOrders(list);
            } else {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                if (!hasLoadedOnceRef.current) setOrders([]);
            }
        } catch (error) {
            console.log('Error fetching delivery orders:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            if (!hasLoadedOnceRef.current) setOrders([]);
        } finally {
            setLoading(false);
        }
    }, [BACKEND_URL, getTranslation]);

    useFocusEffect(useCallback(() => { fetchOrders(false); }, [fetchOrders]));

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        await fetchOrders(true);
        setRefreshing(false);
    }, [fetchOrders]);

    const handleOrderPress = useCallback((order) => {
        if (!navigation.isFocused()) return;
        navigation.navigate('OrderDetail_Cashier', {
            orderId: order._id,
            orderNo: order.orderno,
        });
    }, [navigation]);

    const tabFilteredOrders = orders.filter((order) => orderMatchesTab(order, selectedTab));

    const filteredOrders = tabFilteredOrders.filter((order) => {
        if (!searchQuery.trim()) return true;
        const query = searchQuery.toLowerCase();
        return (
            order.orderno?.toString().toLowerCase().includes(query) ||
            (order.customername && order.customername.toLowerCase().includes(query))
        );
    });

    return (
        <View style={styles.container}>
            <SearchBar
                search={searchQuery}
                onSearchChange={setSearchQuery}
                placeholder="searchorders"
                showClearButton={true}
                disabled={loading}
            />
            <View style={styles.tabContainer}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {STATUS_TABS.map(tab => (
                        <TouchableOpacity key={tab} onPress={() => setSelectedTab(tab)}>
                            {selectedTab === tab ? (
                                <LinearGradient
                                    colors={tab === 'All' ? ['#607D8B', '#455A64'] : [getTabColor(tab), getTabColor(tab) + 'CC']}
                                    style={styles.tabButton}
                                >
                                    <Text style={[styles.tabText, styles.tabTextSelected]}>{getTranslation(tab)}</Text>
                                </LinearGradient>
                            ) : (
                                <View style={styles.tabButton}>
                                    <Text style={styles.tabText}>{getTranslation(tab)}</Text>
                                </View>
                            )}
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            </View>

            <ScrollView
                ref={scrollViewRef}
                contentContainerStyle={styles.scrollContent}
                onScroll={(e) => {
                    cachedDeliveryOrdersState.scrollOffset = e.nativeEvent.contentOffset.y;
                }}
                scrollEventThrottle={16}
                onLayout={() => {
                    if (!didRestoreScrollRef.current && cachedDeliveryOrdersState.scrollOffset > 0 && filteredOrders.length > 0) {
                        didRestoreScrollRef.current = true;
                        scrollViewRef.current?.scrollTo({ y: cachedDeliveryOrdersState.scrollOffset, animated: false });
                    }
                }}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        {...theme.refreshControl}
                    />
                }
            >
                {loading ? (
                    <DeliveryOrderShimmer count={5} />
                ) : filteredOrders.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <MaterialIcons name="delivery-dining" size={64} color="#ccc" />
                        <Text style={styles.emptyText}>
                            {searchQuery.trim()
                                ? getTranslation('noorderfound')
                                : getEmptyOrdersMessage(selectedTab, orders.length, getTranslation)}
                        </Text>
                    </View>
                ) : (
                    filteredOrders.map((order, index) => (
                        <DeliveryOrderCard
                            key={order._id || index}
                            order={order}
                            onPress={() => handleOrderPress(order)}
                        />
                    ))
                )}
            </ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    tabContainer: {
        flexDirection: 'row',
        paddingVertical: 10,
        paddingHorizontal: '2%',
    },
    tabButton: {
        paddingVertical: 10,
        paddingHorizontal: 15,
        marginHorizontal: 5,
        borderRadius: 20,
        backgroundColor: '#eee',
        overflow: 'hidden',
    },
    tabText: {
        color: '#333',
        fontWeight: 'bold',
    },
    tabTextSelected: {
        color: '#fff',
    },
    scrollContent: {
        padding: 12,
        paddingBottom: 32,
        flexGrow: 1,
    },
    emptyContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 60,
    },
    emptyText: {
        fontSize: 15,
        color: theme.colors.textLight,
        marginTop: 12,
        textAlign: 'center',
        paddingHorizontal: 20,
    },
});

export default OrderScreen_DeliveryDriver;
