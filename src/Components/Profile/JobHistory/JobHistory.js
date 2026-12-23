import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import Constants from "expo-constants";
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import JobHistoryShimmer from '../../Custom/Shimmer/JobHistory/JobHistoryShimmer';
import { showToast } from "../../Custom/Toast";
import { useDateFormat } from '../../../hooks/useDateFormat';

const getStatusBadgeStyle = (isActive) =>
    isActive
        ? { bg: '#E8F5E9', border: '#A5D6A7', text: '#2E7D32', dot: '#2E7D32' }
        : { bg: '#FFF3E0', border: '#FFCC80', text: '#E65100', dot: '#F57C00' };

const JobHistory = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL;
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [jobHistoryData, setJobHistoryData] = useState([]);
    const { formatOrderDate } = useDateFormat();

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation("jobhistory"),
            headerTitleStyle: { fontWeight: '700', fontSize: 20 },
            headerTitleAlign: "left",
            headerBackVisible: false,
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    const fetchJobHistory = useCallback(async (isPullRefresh = false) => {
        if (isPullRefresh) setRefreshing(true);
        else setLoading(true);
        try {
            const employeeid = await AsyncStorage.getItem("employeeid");
            if (!employeeid) {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                return;
            }

            const response = await fetch(`${BACKEND_URL}/Employee/Profile/GetJobHistory/${employeeid}`, {
                method: "GET",
                headers: { "Content-Type": "application/json", "x-user": "employee" },
            });
            const data = await response.json();
            if (response.ok) {
                setJobHistoryData(Array.isArray(data) ? data : []);
            } else {
                showToast('error', getTranslation('error'), getTranslation('failedtoloadjobhistory'));
            }
        } catch (error) {
            console.log("Fetch Error:", error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [BACKEND_URL, getTranslation]);

    useEffect(() => {
        fetchJobHistory(false);
    }, [fetchJobHistory]);

    const renderJobItem = (item, index) => {
        const rawStatus = item.availabilitystatus || (item.status === false ? 'Inactive' : 'Active');
        const isActive = String(rawStatus).trim().toLowerCase() === 'active';
        const badge = getStatusBadgeStyle(isActive);

        return (
            <View key={item._id || `${item.businessid}-${item.branchid}-${index}`} style={styles.jobCard}>
                <LinearGradient
                    colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.cardTopAccent}
                />
                <View style={styles.cardBody}>
                    <View style={styles.cardHeader}>
                        <View style={[styles.iconBox, !isActive && styles.iconBoxInactive]}>
                            <MaterialIcons
                                name="badge"
                                size={22}
                                color={isActive ? theme.colors.primary : '#6B7280'}
                            />
                        </View>
                        <View style={styles.headerContent}>
                            <Text style={styles.roleName} numberOfLines={1}>
                                {item.role ? getTranslation(item.role) : '-'}
                            </Text>
                        </View>
                        <View style={[styles.statusBadge, { backgroundColor: badge.bg, borderColor: badge.border }]}>
                            <View style={[styles.statusDot, { backgroundColor: badge.dot }]} />
                            <Text style={[styles.statusText, { color: badge.text }]}>
                                {getTranslation(rawStatus)}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.businessInfoRow}>
                        <LinearGradient
                            colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                            style={styles.detailIconContainer}
                        >
                            <MaterialIcons name="store" size={18} color={theme.colors.primary} />
                        </LinearGradient>
                        <View style={styles.businessTextCol}>
                            <Text style={styles.businessName} numberOfLines={1} ellipsizeMode="tail">
                                {item.businessname || '-'}
                            </Text>
                            <View style={styles.branchRow}>
                                <MaterialIcons name="location-pin" size={14} color="#FF6B6B" />
                                <Text style={styles.branchName} numberOfLines={2} ellipsizeMode="tail">
                                    {item.branchname || '-'}
                                </Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.dateFooter}>
                        <MaterialIcons name="event" size={15} color={theme.colors.primary} />
                        <Text style={styles.dateValue} numberOfLines={1}>
                            {item.joiningdate ? formatOrderDate(item.joiningdate) : '-'}
                        </Text>
                    </View>
                </View>
            </View>
        );
    };

    if (loading) {
        return (
            <SafeAreaView style={styles.safeArea} edges={['bottom']}>
                <JobHistoryShimmer />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.safeArea} edges={['bottom']}>
            <ScrollView
                style={styles.container}
                contentContainerStyle={jobHistoryData.length === 0 ? styles.emptyScrollContent : styles.listContentContainer}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => fetchJobHistory(true)}
                        {...theme.refreshControl}
                    />
                }
            >
                {jobHistoryData.length > 0 ? (
                    jobHistoryData.map(renderJobItem)
                ) : (
                    <View style={styles.emptyStateContainer}>
                        <View style={styles.emptyStateIconContainer}>
                            <MaterialIcons name="work-outline" size={52} color="#9CA3AF" />
                        </View>
                        <Text style={styles.emptyStateTitle}>{getTranslation("nojobhistoryfound")}</Text>
                    </View>
                )}
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    backButton: { marginRight: 8 },
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    listContentContainer: {
        paddingHorizontal: 16,
        paddingTop: 20,
        paddingBottom: 24,
    },
    emptyScrollContent: {
        flexGrow: 1,
        justifyContent: 'center',
        paddingHorizontal: 24,
        paddingVertical: 40,
    },
    jobCard: {
        backgroundColor: theme.colors.card,
        marginBottom: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#F3F4F6',
        overflow: 'hidden',
        ...theme.shadows.medium,
    },
    cardTopAccent: {
        height: 4,
        width: '100%',
    },
    cardBody: {
        padding: 20,
        gap: 14,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    iconBox: {
        width: 42,
        height: 42,
        borderRadius: 12,
        backgroundColor: `${theme.colors.primary}15`,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    iconBoxInactive: {
        backgroundColor: '#F3F4F6',
    },
    headerContent: {
        flex: 1,
        marginRight: 8,
    },
    roleName: {
        fontSize: 17,
        fontWeight: '700',
        color: '#1F2937',
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        borderWidth: 1,
        borderRadius: 20,
        paddingHorizontal: 12,
        paddingVertical: 5,
    },
    statusDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    statusText: {
        fontSize: 12,
        fontWeight: '600',
    },
    businessInfoRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    detailIconContainer: {
        width: 38,
        height: 38,
        borderRadius: theme.borderRadius.base,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: theme.spacing.sm + 2,
    },
    businessTextCol: {
        flex: 1,
    },
    businessName: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        marginBottom: 3,
    },
    branchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    branchName: {
        flex: 1,
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textTertiary,
        fontWeight: theme.fontWeights.medium,
    },
    dateFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#F3F4F6',
    },
    dateValue: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textTertiary,
        fontWeight: theme.fontWeights.medium,
        flex: 1,
    },
    emptyStateContainer: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyStateIconContainer: {
        width: 108,
        height: 108,
        borderRadius: 54,
        backgroundColor: '#F9FAFB',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
    },
    emptyStateTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1F2937',
        textAlign: 'center',
    },
});

export default JobHistory;