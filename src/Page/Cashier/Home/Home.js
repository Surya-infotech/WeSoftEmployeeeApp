import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import React, { useCallback, useEffect, useState } from "react";
import { BackHandler, Image, RefreshControl, ScrollView, StyleSheet, View, Text } from 'react-native';
import DynamicChartContainer from '../../../Components/Custom/Chart/DynamicChartContainer';
import Logo from "../../../../assets/EmployeeLogo.png";
import { showToast } from '../../../Components/Custom/Toast';
import HeaderNotificationButton, { headerIconStyles } from '../../../Components/General/HeaderNotificationButton';
import StatCard from '../../../Components/Custom/StatCard';
import { useTranslation } from '../../../context/translation';
import useEmployeeDetails from '../../../hooks/useEmployeeDetails';
import { useDateFormat } from '../../../hooks/useDateFormat';
import { formatPrice } from '../../../utils/currencyFormatter';
import theme from '../../../styles/theme';
import CashierShiftBar from '../../../Components/Cashier/Shift/CashierShiftBar';

/** Maps API `currency` from GetOrderCounts to arguments for `formatPrice`. */
const normalizeCashierOrderCurrency = (api) => {
    if (!api || typeof api !== 'object') return null;
    return {
        symbol: api.symbol ?? '',
        position: api.position ?? 'left',
        thousand: api.thousand ?? ',',
        decimalSep: api.decimal ?? '.',
        decimalPlaces: api.decimalplace ?? api.decimalPlace ?? 2,
    };
};

const Home_Cashier = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const { ownerId, branchId, selectedBusinessName, selectedBranchName, loadingEmployeeDetails, fetchEmployeeDetails } = useEmployeeDetails();
    const { timeZone } = useDateFormat();
    const [orderCounts, setOrderCounts] = useState({ pending: 0, preparing: 0, completed: 0, unpaid: 0, confirmed: 0, running: 0, pendingToServe: 0, pendingAmount: 0, paidAmount: 0 });
    const [orderCurrency, setOrderCurrency] = useState(null);
    const [isOrderCountsLoading, setIsOrderCountsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [areaChartData, setAreaChartData] = useState([]);
    const [isChartLoading, setIsChartLoading] = useState(true);
    const [chartPeriod, setChartPeriod] = useState('week');

    useFocusEffect(
        useCallback(() => {
            const backHandler = BackHandler.addEventListener(
                'hardwareBackPress',
                () => {
                    BackHandler.exitApp();
                    return true;
                }
            );

            return () => backHandler.remove();
        }, [])
    );

    const fetchOrderCounts = useCallback(async () => {
        if (ownerId && branchId && !loadingEmployeeDetails) {
            setIsOrderCountsLoading(true);
            try {
                const response = await fetch(`${BACKEND_URL}/Employee/Home/Cashier/GetOrderCounts/${ownerId}/${branchId}`, {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                });

                if (!response.ok) {
                    const errorData = await response.json();
                    console.log('Error fetching order counts:', errorData);
                    showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                    return;
                }
                const data = await response.json();

                setOrderCurrency(normalizeCashierOrderCurrency(data.currency));
                setOrderCounts({
                    pending: Number(data.ordercount?.pendingOrders ?? 0),
                    preparing: Number(data.ordercount?.preparingOrders ?? 0),
                    completed: Number(data.ordercount?.completedOrders ?? 0),
                    unpaid: Number(data.ordercount?.unpaidOrders ?? 0),
                    pendingAmount: Number(data.ordercount?.pendingAmount ?? 0),
                    paidAmount: Number(data.ordercount?.paidAmount ?? 0),
                });
                setIsOrderCountsLoading(false);
            } catch (error) {
                console.log('Failed to fetch order counts:', error);
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                setIsOrderCountsLoading(false);
            }
        }
    }, [BACKEND_URL, ownerId, branchId, loadingEmployeeDetails]);

    const formatOrderAmount = useCallback(
        (amount) => {
            const c = orderCurrency;
            return formatPrice(
                amount,
                c?.symbol ?? '',
                c?.position ?? 'left',
                c?.thousand ?? ',',
                c?.decimalSep ?? '.',
                c?.decimalPlaces ?? 2
            );
        },
        [orderCurrency]
    );

    const generateDefaultChartData = useCallback(() => {
        let defaultData = [];
        if (chartPeriod === 'week') {
            const defaultDayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
            defaultData = defaultDayNames.map((dayName) => ({
                value: 0,
                label: getTranslation(dayName.toLowerCase()),
                frontColor: '#2E7D32',
                gradientColor: '#E8F5E9',
                dataPointText: '0',
                hideDataPoint: true,
            }));
        } else if (chartPeriod === 'month') {
            defaultData = [
                { value: 0, label: `${getTranslation('week')} 1`, frontColor: '#2E7D32', gradientColor: '#E8F5E9', dataPointText: '0', hideDataPoint: true },
                { value: 0, label: `${getTranslation('week')} 2`, frontColor: '#2E7D32', gradientColor: '#E8F5E9', dataPointText: '0', hideDataPoint: true },
                { value: 0, label: `${getTranslation('week')} 3`, frontColor: '#2E7D32', gradientColor: '#E8F5E9', dataPointText: '0', hideDataPoint: true },
                { value: 0, label: `${getTranslation('week')} 4`, frontColor: '#2E7D32', gradientColor: '#E8F5E9', dataPointText: '0', hideDataPoint: true },
                { value: 0, label: `${getTranslation('week')} 5`, frontColor: '#2E7D32', gradientColor: '#E8F5E9', dataPointText: '0', hideDataPoint: true },
            ];
        }
        return defaultData;
    }, [chartPeriod, getTranslation]);

    const fetchAreaChartData = useCallback(async () => {
        if (ownerId && branchId && !loadingEmployeeDetails) {
            setIsChartLoading(true);
            setAreaChartData(generateDefaultChartData());
            try {
                const response = await fetch(`${BACKEND_URL}/Employee/Home/Cashier/GetMonthlyOrderCount/${ownerId}/${branchId}?timezone=${timeZone}`, {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                });

                if (!response.ok) {
                    const errorData = await response.json();
                    console.log('Error fetching area chart data:', errorData);
                    return;
                }
                const data = await response.json();
                const counts = data?.counts ?? data;

                let chartData = [];
                if (chartPeriod === 'week') {
                    if (counts.weeklyData && Array.isArray(counts.weeklyData) && counts.weeklyData.length > 0) {
                        const currentWeek = counts.weeklyData.find(week => week.isCurrentWeek === true);
                        const weekToShow = currentWeek || counts.weeklyData[0];

                        const defaultDayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

                        const existingDataMap = {};
                        if (weekToShow.dailyData && Array.isArray(weekToShow.dailyData)) {
                            weekToShow.dailyData.forEach((dayData) => {
                                const dayName = dayData?.dayName;
                                const value = Number(
                                    dayData?.totalOrders ??
                                    dayData?.orders ??
                                    dayData?.completedItems ??
                                    0
                                );
                                if (dayName) existingDataMap[dayName] = value;
                            });
                        }

                        defaultDayNames.forEach((dayName) => {
                            const value = existingDataMap[dayName] || 0;
                            chartData.push({
                                value: value === 0 ? 0 : value,
                                label: getTranslation(dayName.toLowerCase()),
                                frontColor: '#2E7D32',
                                gradientColor: '#E8F5E9',
                                dataPointText: value.toString(),
                                hideDataPoint: value === 0,
                            });
                        });
                    }
                } else if (chartPeriod === 'month') {
                    if (counts.weeklyData && Array.isArray(counts.weeklyData)) {
                        counts.weeklyData.forEach((weekData) => {
                            chartData.push({
                                value: Number(weekData?.weekTotalOrders ?? 0),
                                label: `${getTranslation('week')} ${weekData.week}`,
                                frontColor: '#2E7D32',
                                gradientColor: '#E8F5E9',
                            });
                        });
                    }
                }

                setAreaChartData(chartData);
                setIsChartLoading(false);
            } catch (error) {
                console.log('Failed to fetch area chart data:', error);
                setIsChartLoading(false);
            }
        }
    }, [BACKEND_URL, ownerId, branchId, loadingEmployeeDetails, timeZone, chartPeriod, generateDefaultChartData, getTranslation]);

    useEffect(() => {
        fetchEmployeeDetails();
    }, [fetchEmployeeDetails]);

    useEffect(() => {
        setAreaChartData(generateDefaultChartData());
    }, [generateDefaultChartData]);

    useEffect(() => {
        if (ownerId && branchId && !loadingEmployeeDetails) {
            fetchAreaChartData();
        }
    }, [chartPeriod, fetchAreaChartData]);

    useFocusEffect(
        useCallback(() => {
            fetchOrderCounts();
            fetchAreaChartData();
        }, [fetchOrderCounts, fetchAreaChartData])
    );

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        await fetchEmployeeDetails();
        await fetchOrderCounts();
        await fetchAreaChartData();
        setRefreshing(false);
    }, [fetchEmployeeDetails, fetchOrderCounts, fetchAreaChartData]);

    React.useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: () => null,
            headerLeft: () => (
                <View style={styles.headerBrandRow}>
                    <Image
                        source={Logo}
                        style={styles.headerLogo}
                    />
                    <View style={styles.headerBrandTextWrap}>
                        <View>
                            <View style={styles.headerTitleRow}>
                                <Text style={styles.headerBusinessName}>{selectedBusinessName}</Text>
                            </View>
                            {selectedBranchName && (
                                <Text>{selectedBranchName}</Text>
                            )}
                        </View>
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

    return (
        <View style={styles.root}>
            <CashierShiftBar />
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                nestedScrollEnabled
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} {...theme.refreshControl} />
                }
            >
                <View style={styles.homecontainer}>
                    <View style={styles.row}>
                        <StatCard
                            title={getTranslation("pending")}
                            count={orderCounts.pending}
                            iconName="pending-actions"
                            clickable={false}
                            loading={isOrderCountsLoading}
                        />
                        <StatCard
                            title={getTranslation("Preparing")}
                            count={orderCounts.preparing}
                            iconName="soup-kitchen"
                            clickable={false}
                            loading={isOrderCountsLoading}
                        />
                    </View>
                    <View style={styles.row}>
                        <StatCard
                            title={getTranslation("completed")}
                            count={orderCounts.completed}
                            iconName="assignment-turned-in"
                            clickable={false}
                            loading={isOrderCountsLoading}
                        />
                        <StatCard
                            title={getTranslation("UnPaid")}
                            count={orderCounts.unpaid}
                            iconName="restaurant-menu"
                            clickable={false}
                            loading={isOrderCountsLoading}
                        />
                    </View>
                    <View style={styles.row}>
                        <StatCard
                            title={getTranslation("pendingamount")}
                            count={formatOrderAmount(orderCounts.pendingAmount)}
                            iconName="account-balance-wallet"
                            clickable={false}
                            loading={isOrderCountsLoading}
                            scrollableCount
                        />
                        <StatCard
                            title={getTranslation("paidamount")}
                            count={formatOrderAmount(orderCounts.paidAmount)}
                            iconName="paid"
                            clickable={false}
                            loading={isOrderCountsLoading}
                            scrollableCount
                        />
                    </View>
                    <DynamicChartContainer
                        title={getTranslation("Performance Overview")}
                        data={areaChartData}
                        isLoading={isChartLoading}
                        chartPeriod={chartPeriod}
                        onChartPeriodChange={setChartPeriod}
                        height={180}
                        width={320}
                    />
                </View>
            </ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        padding: 10,
        backgroundColor: theme.colors.backgroundLight,
    },
    scrollContent: {
        paddingBottom: 20,
    },
    homecontainer: {
        width: "98%",
        marginLeft: "1%",
        marginRight: "1%",
        marginBottom: 16,
    },
    row: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 16,
        gap: 12,
    },
    root: {
        flex: 1,
    },
    headerBrandRow: {
        flexDirection: "row",
        alignItems: "center",
        marginLeft: 8,
    },
    headerLogo: {
        width: 50,
        height: 50,
        resizeMode: "contain",
        marginRight: 2,
    },
    headerBrandTextWrap: {
        marginRight: 5,
    },
    headerTitleRow: {
        flexDirection: "row",
        alignItems: "center",
    },
    headerBusinessName: {
        fontWeight: "bold",
    },
});

export default Home_Cashier;