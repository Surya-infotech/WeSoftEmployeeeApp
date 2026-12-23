import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import React, { useCallback, useEffect, useState } from "react";
import { BackHandler, Image, RefreshControl, ScrollView, StyleSheet, View, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DynamicChartContainer from '../../../Components/Custom/Chart/DynamicChartContainer';
import Logo from "../../../../assets/EmployeeLogo.png";
import { showToast } from '../../../Components/Custom/Toast';
import HeaderNotificationButton, { headerIconStyles } from '../../../Components/General/HeaderNotificationButton';
import StatCard from '../../../Components/Custom/StatCard';
import { useTranslation } from '../../../context/translation';
import useEmployeeDetails from '../../../hooks/useEmployeeDetails';
import { useDateFormat } from '../../../hooks/useDateFormat';
import theme from '../../../styles/theme';

const Home_Chef = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const { ownerId, branchId, selectedBusinessName, selectedBranchName, loadingEmployeeDetails, fetchEmployeeDetails } = useEmployeeDetails();
    const { timeZone } = useDateFormat();
    const [orderCounts, setOrderCounts] = useState({ pending: 0, confirmed: 0, running: 0, pendingToServe: 0, });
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
                const employeeId = await AsyncStorage.getItem("employeeId");
                const response = await fetch(`${BACKEND_URL}/Employee/Home/Chef/GetOrderCounts/${ownerId}/${branchId}/${employeeId}`, {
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

                setOrderCounts({
                    pending: (data.itemcount.assignedItems),
                    confirmed: (data.itemcount.readyToServeItems),
                    running: (data.itemcount.preparingItems),
                    pendingToServe: (data.itemcount.completedItems),
                });
                setIsOrderCountsLoading(false);
            } catch (error) {
                console.log('Failed to fetch order counts:', error);
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                setIsOrderCountsLoading(false);
            }
        }
    }, [BACKEND_URL, ownerId, branchId, loadingEmployeeDetails]);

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
                const employeeId = await AsyncStorage.getItem("employeeId");
                const response = await fetch(`${BACKEND_URL}/Employee/Home/Chef/GetMonthlyKOTCount/${ownerId}/${branchId}/${employeeId}?timezone=${timeZone}`, {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                });

                if (!response.ok) {
                    const errorData = await response.json();
                    console.log('Error fetching area chart data:', errorData);
                    return;
                }
                const data = await response.json();

                let chartData = [];
                if (chartPeriod === 'week') {
                    if (data.weeklyData && Array.isArray(data.weeklyData) && data.weeklyData.length > 0) {
                        const currentWeek = data.weeklyData.find(week => week.isCurrentWeek === true);
                        const weekToShow = currentWeek || data.weeklyData[0];

                        const defaultDayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

                        const existingDataMap = {};
                        if (weekToShow.dailyData && Array.isArray(weekToShow.dailyData)) {
                            weekToShow.dailyData.forEach((dayData) => {
                                existingDataMap[dayData.dayName] = dayData.completedItems || 0;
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
                    if (data.weeklyData && Array.isArray(data.weeklyData)) {
                        data.weeklyData.forEach((weekData) => {
                            chartData.push({
                                value: weekData.weekCompletedKots || 0,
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
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} {...theme.refreshControl} />
                }
            >
                <View style={styles.homecontainer}>
                    <View style={styles.row}>
                        <StatCard
                            title={getTranslation("Assigned")}
                            count={orderCounts.pending}
                            onPress={() => navigation.navigate(getTranslation("myaasignments"), { initialTab: 'Assigned' })}
                            iconName="pending-actions"
                            clickable={true}
                            loading={isOrderCountsLoading}
                        />
                        <StatCard
                            title={getTranslation("Preparing")}
                            count={orderCounts.running}
                            onPress={() => navigation.navigate(getTranslation("myaasignments"), { initialTab: 'Preparing' })}
                            iconName="directions-run"
                            clickable={true}
                            loading={isOrderCountsLoading}
                        />
                    </View>
                    <View style={styles.row}>
                        <StatCard
                            title={getTranslation("Ready to Serve")}
                            count={orderCounts.confirmed}
                            onPress={() => navigation.navigate(getTranslation("myaasignments"), { initialTab: 'Ready to Serve' })}
                            iconName="assignment-turned-in"
                            clickable={true}
                            loading={isOrderCountsLoading}
                        />
                        <StatCard
                            title={getTranslation("completed")}
                            count={orderCounts.pendingToServe}
                            onPress={() => navigation.navigate(getTranslation("myaasignments"), { initialTab: 'Completed' })}
                            iconName="restaurant-menu"
                            clickable={true}
                            loading={isOrderCountsLoading}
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

export default Home_Chef;