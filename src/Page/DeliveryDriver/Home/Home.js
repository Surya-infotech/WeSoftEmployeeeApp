import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { BackHandler, Image, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import Logo from "../../../../assets/EmployeeLogo.png";
import StatCard from "../../../Components/Custom/StatCard";
import DeliveryOrderShimmer from "../../../Components/Custom/Shimmer/DeliveryDriver/DeliveryOrderShimmer";
import DeliveryOrderCard from "../../../Components/DeliveryDriver/DeliveryOrderCard";
import { showToast } from "../../../Components/Custom/Toast";
import HeaderNotificationButton, { headerIconStyles } from "../../../Components/General/HeaderNotificationButton";
import { useTranslation } from "../../../context/translation";
import useEmployeeDetails from "../../../hooks/useEmployeeDetails";
import theme from "../../../styles/theme";
import { getStoredEmployeeNumericId } from "../../../utils/employeeStorageHelper";

const STAT_CARDS_ROW_1 = [
    { key: 'driverAssigned', labelKey: 'Driver Assigned', orderTab: 'Driver Assigned', icon: 'assignment-ind', color: '#9C27B0' },
    { key: 'onTheWay', labelKey: 'On the Way', orderTab: 'On the Way', icon: 'delivery-dining', color: '#2196F3' },
];
const STAT_CARDS_ROW_2 = [
    { key: 'delivered', labelKey: 'Delivered', orderTab: 'Delivered', icon: 'check-circle', color: '#4CAF50' },
    { key: 'total', labelKey: 'Total Orders', orderTab: 'All', icon: 'receipt-long', color: '#607D8B' },
];

const Home_DeliveryDriver = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const { selectedBusinessName, selectedBranchName, fetchEmployeeDetails, ownerId, branchId, loadingEmployeeDetails } = useEmployeeDetails();
    const [stats, setStats] = useState({ driverAssigned: 0, onTheWay: 0, delivered: 0, total: 0 });
    const [recentOrders, setRecentOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const hasLoadedOnce = useRef(false);

    useEffect(() => {
        fetchEmployeeDetails();
    }, [fetchEmployeeDetails]);

    const fetchDeliveryStats = useCallback(async (isRefresh = false) => {
        if (!ownerId || !branchId) return;
        const showFullLoading = !isRefresh && !hasLoadedOnce.current;
        if (showFullLoading) setLoading(true);
        try {
            const employeeId = await getStoredEmployeeNumericId();
            const response = await fetch(
                `${BACKEND_URL}/Employee/Home/Delivery/GetDeliveryDashboard/${ownerId}/${branchId}/${employeeId}`,
                { method: 'GET', headers: { 'Content-Type': 'application/json', 'x-user': 'admin' } }
            );
            if (response.ok) {
                const data = await response.json();
                const counts = data?.ordercount ?? {};
                setStats({
                    driverAssigned: Number(counts.driverAssigned) || 0,
                    onTheWay: Number(counts.onTheWay) || 0,
                    delivered: Number(counts.delivered) || 0,
                    total: Number(counts.totalOrders) || 0,
                });
                setRecentOrders(Array.isArray(data.recentDeliveries) ? data.recentDeliveries : []);
            } else {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                setStats({ driverAssigned: 0, onTheWay: 0, delivered: 0, total: 0 });
                setRecentOrders([]);
            }
        } catch (error) {
            console.log('Error fetching delivery stats:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            setStats({ driverAssigned: 0, onTheWay: 0, delivered: 0, total: 0 });
            setRecentOrders([]);
        } finally {
            if (showFullLoading) setLoading(false);
            hasLoadedOnce.current = true;
        }
    }, [ownerId, branchId, BACKEND_URL, getTranslation]);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: () => null,
            headerLeft: () => (
                <View style={styles.headerLeft}>
                    <Image source={Logo} style={styles.headerLogo} />
                    <View>
                        <Text style={styles.headerBusiness}>{selectedBusinessName}</Text>
                        {selectedBranchName ? <Text style={styles.headerBranch}>{selectedBranchName}</Text> : null}
                    </View>
                </View>
            ),
            headerRight: () => (
                <View style={headerIconStyles.headerRightContainer}>
                    <HeaderNotificationButton />
                </View>
            ),
        });
    }, [navigation, selectedBusinessName, selectedBranchName]);

    useFocusEffect(
        useCallback(() => {
            const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
                BackHandler.exitApp();
                return true;
            });
            if (ownerId && branchId && !loadingEmployeeDetails) {
                fetchDeliveryStats(hasLoadedOnce.current);
            } else if (!loadingEmployeeDetails) {
                setLoading(false);
            }
            return () => backHandler.remove();
        }, [ownerId, branchId, loadingEmployeeDetails, fetchDeliveryStats])
    );

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        await fetchDeliveryStats(true);
        setRefreshing(false);
    }, [fetchDeliveryStats]);

    const handleOrderPress = useCallback((order) => {
        navigation.navigate('OrderDetail_Cashier', {
            orderId: order._id,
            orderNo: order.orderno,
        });
    }, [navigation]);

    const handleStatCardPress = useCallback((orderTab) => {
        navigation.navigate(getTranslation('deliveryorders'), { initialTab: orderTab });
    }, [navigation, getTranslation]);

    return (
        <LinearGradient colors={[theme.colors.backgroundLight, '#ffffff', theme.colors.backgroundLight]} style={styles.container}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        {...theme.refreshControl}
                    />
                }
            >
                <View style={styles.homecontainer}>
                    <View style={styles.row}>
                        {STAT_CARDS_ROW_1.map(card => (
                            <StatCard
                                key={card.key}
                                title={getTranslation(card.labelKey)}
                                count={stats[card.key]}
                                onPress={() => handleStatCardPress(card.orderTab)}
                                iconName={card.icon}
                                iconColor={card.color}
                                titleColor={card.color}
                                countColor={card.color}
                                clickable
                                loading={loading}
                            />
                        ))}
                    </View>
                    <View style={styles.row}>
                        {STAT_CARDS_ROW_2.map(card => (
                            <StatCard
                                key={card.key}
                                title={getTranslation(card.labelKey)}
                                count={stats[card.key]}
                                onPress={() => handleStatCardPress(card.orderTab)}
                                iconName={card.icon}
                                iconColor={card.color}
                                titleColor={card.color}
                                countColor={card.color}
                                clickable
                                loading={loading}
                            />
                        ))}
                    </View>
                </View>

                <Text style={styles.sectionTitle}>{getTranslation('recentdeliveries')}</Text>

                {loading ? (
                    <DeliveryOrderShimmer count={3} />
                ) : recentOrders.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <MaterialIcons name="delivery-dining" size={64} color="#ccc" />
                        <Text style={styles.emptyText}>{getTranslation('nodeliveriesassigned')}</Text>
                    </View>
                ) : (
                    recentOrders.map((order, index) => (
                        <DeliveryOrderCard
                            key={order._id || index}
                            order={order}
                            onPress={() => handleOrderPress(order)}
                        />
                    ))
                )}
            </ScrollView>
        </LinearGradient>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 32,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        marginLeft: 8,
    },
    headerLogo: {
        width: 50,
        height: 50,
        resizeMode: 'contain',
        marginRight: 8,
    },
    headerBusiness: {
        fontWeight: 'bold',
        fontSize: 14,
        color: theme.colors.textDark,
    },
    headerBranch: {
        fontSize: 12,
        color: theme.colors.textLight,
    },
    homecontainer: {
        width: '98%',
        marginLeft: '1%',
        marginRight: '1%',
        marginBottom: 16,
    },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 16,
        gap: 12,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: theme.colors.textDark,
        marginBottom: 12,
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 40,
    },
    emptyText: {
        fontSize: 15,
        color: theme.colors.textLight,
        marginTop: 12,
        textAlign: 'center',
    },
});

export default Home_DeliveryDriver;