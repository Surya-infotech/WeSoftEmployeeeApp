import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useEffect, useState, useLayoutEffect } from "react";
import { BackHandler, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import ReservationsListShimmer from "../../../Components/Custom/Shimmer/Host/ReservationsListShimmer";
import { showToast } from "../../../Components/Custom/Toast";
import SearchBar from "../../../Components/Custom/SearchBar/SearchBar";
import { useTranslation } from "../../../context/translation";
import useEmployeeDetails from "../../../hooks/useEmployeeDetails";
import theme from "../../../styles/theme";

const Reservations_Host = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const { fetchEmployeeDetails, ownerId, branchId, loadingEmployeeDetails } = useEmployeeDetails();

    const [reservationDetails, setReservationDetails] = useState(null);
    const [loadingReservations, setLoadingReservations] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");

    const reservations = reservationDetails?.reservations ?? (Array.isArray(reservationDetails) ? reservationDetails : []);

    const filteredReservations = reservations.filter((item) => {
        if (!searchQuery.trim()) return true;
        const query = searchQuery.toLowerCase().trim();
        return (
            (item?.customername && item.customername.toLowerCase().includes(query)) ||
            (item?.phone && item.phone.toString().toLowerCase().includes(query)) ||
            (item?.reservationid && item.reservationid.toString().toLowerCase().includes(query)) ||
            (item?.status && item.status.toLowerCase().includes(query)) ||
            (item?.reservationdate && item.reservationdate.toString().toLowerCase().includes(query)) ||
            (item?.reservationtime && item.reservationtime.toString().toLowerCase().includes(query)) ||
            ((item?.tableno) && (item.tableno).toString().toLowerCase().includes(query)) ||
            (item?.areaname && item.areaname.toLowerCase().includes(query)) ||
            (item?.guest != null && item?.guest !== "" && item.guest.toString().toLowerCase().includes(query))
        );
    });

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation("Reservations"),
            headerTitleStyle: { fontWeight: "700", fontSize: 20 },
            headerTitleAlign: "left",
            headerRight: () => (
                <TouchableOpacity
                    onPress={() => navigation.navigate("AddReservation")}
                    style={styles.addButton}
                    activeOpacity={0.7}
                >
                    <View style={styles.addIconContainer}>
                        <MaterialIcons name="add" size={22} color={theme.colors.primary} />
                    </View>
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    useEffect(() => {
        fetchEmployeeDetails();
    }, [fetchEmployeeDetails]);

    const fetchReservationDetails = useCallback(
        async (isRefresh = false) => {
            if (!ownerId || !branchId) return;
            if (!isRefresh) setLoadingReservations(true);
            try {
                const response = await fetch(`${BACKEND_URL}/Employee/Reservation/GetReservations/${ownerId}/${branchId}`, {
                    method: "GET",
                    headers: { "Content-Type": "application/json", "x-user": "admin" },
                });
                const data = await response.json();
                if (response.ok) {
                    setReservationDetails(data);
                } else {
                    showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
                    setReservationDetails(null);
                }
            } catch (error) {
                console.log("Error fetching reservation details:", error);
                showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
                setReservationDetails(null);
            } finally {
                if (!isRefresh) setLoadingReservations(false);
            }
        },
        [ownerId, branchId, getTranslation]
    );

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        await fetchReservationDetails(true);
        setRefreshing(false);
    }, [fetchReservationDetails]);

    useEffect(() => {
        if (ownerId && branchId && !loadingEmployeeDetails) {
            fetchReservationDetails();
        } else if (!loadingEmployeeDetails && (!ownerId || !branchId)) {
            setLoadingReservations(false);
        }
    }, [ownerId, branchId, loadingEmployeeDetails, fetchReservationDetails]);

    useFocusEffect(
        useCallback(() => {
            if (ownerId && branchId) {
                fetchReservationDetails(true);
            }
            const backHandler = BackHandler.addEventListener("hardwareBackPress", () => {
                navigation.goBack();
                return true;
            });
            return () => backHandler.remove();
        }, [navigation, ownerId, branchId, fetchReservationDetails])
    );

    const getStatusColor = (status) => {
        const normalized = status?.toLowerCase()?.replace(/\s/g, "") || "";
        switch (normalized) {
            case "pending":
                return { bg: "#FEF3C7", text: "#D97706", icon: "schedule" };
            case "pendingpayment":
                return { bg: "#FEF3C7", text: "#B45309", icon: "payments" };
            case "confirmed":
                return { bg: "#D1FAE5", text: "#059669", icon: "check-circle" };
            case "rejected":
                return { bg: "#FEE2E2", text: "#DC2626", icon: "cancel" };
            case "cancelled":
                return { bg: "#FEE2E2", text: "#DC2626", icon: "cancel" };
            case "expired":
                return { bg: "#F1F5F9", text: "#64748B", icon: "timer-off" };
            case "noshow":
                return { bg: "#F3F4F6", text: "#6B7280", icon: "person-off" };
            case "seated":
                return { bg: "#DBEAFE", text: "#2563EB", icon: "event-seat" };
            default:
                return { bg: "#F3F4F6", text: "#6B7280", icon: "info" };
        }
    };

    const formatStatus = (status) => {
        const s = (status || "").trim().toLowerCase();
        if (!s) return "—";
        if (s === "noshow") return getTranslation("No Show");
        return getTranslation(status.trim());
    };

    return (
        <LinearGradient
            colors={[theme.colors.backgroundLight, "#ffffff", theme.colors.backgroundLight]}
            style={styles.container}
        >
            <SearchBar
                search={searchQuery}
                onSearchChange={setSearchQuery}
                placeholder="searchreservations"
                showClearButton={true}
                disabled={loadingReservations}
            />
            {loadingReservations ? (
                <ReservationsListShimmer />
            ) : filteredReservations.length === 0 ? (
                <View style={styles.emptyContainer}>
                    <View style={styles.emptyIconContainer}>
                        <LinearGradient
                            colors={[theme.colors.primary + "20", theme.colors.primary + "10"]}
                            style={styles.emptyIconGradient}
                        >
                            <MaterialIcons name="table-restaurant" size={56} color={theme.colors.primary} />
                        </LinearGradient>
                    </View>
                    <Text style={styles.emptyText}>
                        {searchQuery.trim() ? getTranslation("nomatchingreservations") : getTranslation("noreservationsfound")}
                    </Text>
                    {!searchQuery.trim() && (
                        <TouchableOpacity
                            style={styles.emptyAddButton}
                            onPress={() => navigation.navigate("AddReservation")}
                            activeOpacity={0.8}
                        >
                            <LinearGradient
                                colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.emptyAddButtonGradient}
                            >
                                <MaterialIcons name="add" size={20} color="#fff" />
                                <Text style={styles.emptyAddButtonText}>{getTranslation("addreservation")}</Text>
                            </LinearGradient>
                        </TouchableOpacity>
                    )}
                </View>
            ) : (
                <ScrollView
                    style={styles.list}
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={onRefresh}
                            {...theme.refreshControl}
                        />
                    }
                >
                    {filteredReservations.map((item) => (
                        <TouchableOpacity
                            key={item?._id}
                            style={styles.card}
                            delayPressIn={0}
                            activeOpacity={0.8}
                            onPress={() => navigation.isFocused() && navigation.navigate("ReservationDetails", { _id: item?._id, initialReservation: item })}
                        >
                            <View style={styles.cardHeader}>
                                <View style={styles.cardHeaderLeft}>
                                    <View style={styles.cardIconWrap}>
                                        <MaterialIcons name="person" size={24} color={theme.colors.primary} />
                                    </View>
                                    <View style={styles.cardHeaderText}>
                                        <Text style={styles.cardTitle} numberOfLines={1}>
                                            {item?.customername ?? "—"}
                                        </Text>
                                        {Boolean(item?.membership && (item.membership.planname || item.membership.badgeText || item.membership.priorityReservation)) && (
                                            <View
                                                style={[
                                                    styles.membershipBadge,
                                                    { backgroundColor: item.membership.badgeColor || '#0d9488' },
                                                ]}
                                            >
                                                <Text style={styles.membershipBadgeText}>
                                                    {item.membership.badgeText || getTranslation('vip')}
                                                    {item.membership.priorityReservation ? ` · ${getTranslation('priority')}` : ''}
                                                </Text>
                                            </View>
                                        )}
                                        <Text style={styles.cardPhone} numberOfLines={1}>
                                            {item?.phone ?? "—"}
                                        </Text>
                                    </View>
                                </View>
                                <View style={styles.cardHeaderBadges}>
                                    <LinearGradient
                                        colors={[theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd]}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 1 }}
                                        style={styles.reservationIdBadge}
                                    >
                                        <Text style={styles.reservationIdText}>
                                            #{item?.reservationid ?? "—"}
                                        </Text>
                                    </LinearGradient>
                                    <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item?.status).bg, borderColor: getStatusColor(item?.status).text }]}>
                                        <MaterialIcons name={getStatusColor(item?.status).icon} size={14} color={getStatusColor(item?.status).text} style={styles.statusBadgeIcon} />
                                        <Text style={[styles.statusText, { color: getStatusColor(item?.status).text }]}>
                                            {formatStatus(item?.status)}
                                        </Text>
                                    </View>
                                </View>
                            </View>
                            <View style={styles.dateTimeRow}>
                                <View style={styles.dateTimeChip}>
                                    <MaterialIcons name="event" size={16} color={theme.colors.primary} />
                                    <Text style={styles.dateTimeChipText}>{item?.reservationdate ?? "—"}</Text>
                                </View>
                                <View style={styles.dateTimeChip}>
                                    <MaterialIcons name="schedule" size={16} color={theme.colors.primary} />
                                    <Text style={styles.dateTimeChipText}>{item?.reservationtime ?? "—"}</Text>
                                </View>
                                {!item?.tableno &&
                                    (!Array.isArray(item?.assignedTables) || item.assignedTables.length === 0) &&
                                    ["pending", "confirmed"].includes(String(item?.status || "").toLowerCase()) && (
                                        <View style={styles.unassignedChip}>
                                            <MaterialIcons name="warning-amber" size={14} color="#B45309" />
                                            <Text style={styles.unassignedChipText}>{getTranslation("unassigned")}</Text>
                                        </View>
                                    )}
                                {item?.graceInfo?.graceStatus === "grace_expired" && (
                                    <View style={styles.graceExpiredChip}>
                                        <MaterialIcons name="person-off" size={14} color="#B91C1C" />
                                        <Text style={styles.graceExpiredChipText}>
                                            {getTranslation("graceexpired")} ({item.graceInfo.minutesOverdue}m)
                                        </Text>
                                    </View>
                                )}
                                {item?.graceInfo?.graceStatus === "in_grace" && (
                                    <View style={styles.inGraceChip}>
                                        <MaterialIcons name="hourglass-bottom" size={14} color="#B45309" />
                                        <Text style={styles.inGraceChipText}>
                                            {getTranslation("gracewindowleft")}: {item.graceInfo.minutesRemaining}m
                                        </Text>
                                    </View>
                                )}
                                {item?.deposit?.required && (() => {
                                    const dep = item.deposit;
                                    const sym = dep.currencySymbol || (dep.currency ? `${dep.currency} ` : "$");
                                    const dec = Number.isInteger(dep.decimal) ? dep.decimal : 2;
                                    const amt = Number(dep.amount || 0).toFixed(dec);
                                    if (dep.status === "paid" || dep.status === "applied_to_bill") {
                                        return (
                                            <View style={[styles.inGraceChip, styles.depositPaidChip]}>
                                                <Text style={[styles.depositChipTextBase, styles.depositPaidText]}>
                                                    {dep.status === "applied_to_bill" ? getTranslation("appliedtobill") : getTranslation("depositpaid")} · {sym}{amt}
                                                </Text>
                                            </View>
                                        );
                                    }
                                    if (dep.status === "pending_payment") {
                                        return (
                                            <View style={styles.inGraceChip}>
                                                <Text style={styles.inGraceChipText}>
                                                    {getTranslation("depositdue")} · {sym}{amt}
                                                </Text>
                                            </View>
                                        );
                                    }
                                    if (dep.status === "partially_refunded" || dep.status === "refunded") {
                                        const refAmt = Number(dep.refundedAmount || dep.amount || 0).toFixed(dec);
                                        return (
                                            <View style={[styles.inGraceChip, styles.depositRefundedChip]}>
                                                <Text style={[styles.depositChipTextBase, styles.depositRefundedText]}>
                                                    {dep.status === "partially_refunded" ? getTranslation("partiallyrefunded") : getTranslation("refunded")} · {sym}{refAmt}
                                                </Text>
                                            </View>
                                        );
                                    }
                                    if (dep.status === "forfeited") {
                                        return (
                                            <View style={[styles.inGraceChip, styles.depositForfeitedChip]}>
                                                <Text style={[styles.depositChipTextBase, styles.depositForfeitedText]}>
                                                    {getTranslation("forfeited")} · {sym}{amt}
                                                </Text>
                                            </View>
                                        );
                                    }
                                    if (Number(dep.amount) === 0 && dep.refundReason) {
                                        return (
                                            <View style={[styles.inGraceChip, styles.depositWaivedChip]}>
                                                <Text style={[styles.depositChipTextBase, styles.depositWaivedText]}>
                                                    {getTranslation("depositwaived")}
                                                </Text>
                                            </View>
                                        );
                                    }
                                    return null;
                                })()}
                            </View>
                            {((item?.tableno) || item?.areaname || (item?.guest != null && item?.guest !== "")) ? (
                                <>
                                    <View style={styles.cardDivider} />
                                    <View style={styles.cardDetails}>
                                        {(item?.guest != null && item?.guest !== "") && (
                                            <View style={[styles.cardRow, !(item?.tableno) && !item?.areaname && styles.cardRowLast]}>
                                                <View style={styles.cardRowIcon}>
                                                    <MaterialIcons name="group" size={18} color={theme.colors.primary} />
                                                </View>
                                                <Text style={styles.cardValue}>
                                                    {item?.guest} {getTranslation("guests")}
                                                </Text>
                                            </View>
                                        )}
                                        {(item?.tableno) && (
                                            <View style={[styles.cardRow, !item?.areaname && styles.cardRowLast]}>
                                                <View style={styles.cardRowIcon}>
                                                    <MaterialIcons name="table-restaurant" size={18} color={theme.colors.primary} />
                                                </View>
                                                <Text style={styles.cardValue}>{item?.tableno ?? "—"}</Text>
                                            </View>
                                        )}
                                        {(item?.areaname) && (
                                            <View style={[styles.cardRow, styles.cardRowLast]}>
                                                <View style={styles.cardRowIcon}>
                                                    <MaterialIcons name="place" size={18} color={theme.colors.primary} />
                                                </View>
                                                <Text style={styles.cardValue}>{item?.areaname ?? "—"}</Text>
                                            </View>
                                        )}
                                    </View>
                                </>
                            ) : null}
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            )}
        </LinearGradient>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    membershipBadge: {
        alignSelf: 'flex-start',
        marginTop: 2,
        marginBottom: 2,
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 999,
    },
    membershipBadgeText: {
        color: '#fff',
        fontSize: 10,
        fontWeight: '700',
    },
    statusBadgeIcon: {
        marginRight: 4,
    },
    depositChipTextBase: {
        fontSize: 11.5,
        fontWeight: "700",
    },
    depositPaidChip: {
        backgroundColor: "#DCFCE7",
        borderColor: "#86EFAC",
    },
    depositPaidText: {
        color: "#15803D",
    },
    depositRefundedChip: {
        backgroundColor: "#E0E7FF",
        borderColor: "#A5B4FC",
    },
    depositRefundedText: {
        color: "#4338CA",
    },
    depositForfeitedChip: {
        backgroundColor: "#FEE2E2",
        borderColor: "#FCA5A5",
    },
    depositForfeitedText: {
        color: "#B91C1C",
    },
    depositWaivedChip: {
        backgroundColor: "#E0F2FE",
        borderColor: "#7DD3FC",
    },
    depositWaivedText: {
        color: "#0369A1",
    },
    addButton: {
        marginRight: 12,
    },
    addIconContainer: {
        backgroundColor: `${theme.colors.primary}15`,
        padding: 8,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
    },
    emptyContainer: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: 32,
    },
    emptyIconContainer: {
        marginBottom: theme.spacing.lg,
    },
    emptyIconGradient: {
        width: 100,
        height: 100,
        borderRadius: 50,
        alignItems: "center",
        justifyContent: "center",
    },
    emptyText: {
        fontSize: theme.fontSizes.xl,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        textAlign: "center",
        marginBottom: theme.spacing.lg,
    },
    emptyAddButton: {
        borderRadius: theme.borderRadius.lg,
        overflow: "hidden",
        shadowColor: theme.colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 5,
    },
    emptyAddButtonGradient: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.xl,
        gap: theme.spacing.sm,
    },
    emptyAddButtonText: {
        color: "#fff",
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
    },
    list: {
        flex: 1,
        padding: 12,
    },
    listContent: {
        paddingBottom: 24,
    },
    card: {
        backgroundColor: "#ffffff",
        borderRadius: 18,
        padding: 0,
        marginBottom: 16,
        borderWidth: 1,
        borderLeftWidth: 5,
        borderLeftColor: theme.colors.primary,
        borderColor: theme.colors.borderLight,
        overflow: "hidden",
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 5,
    },
    cardHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 18,
        paddingTop: 16,
        paddingBottom: 14,
    },
    cardHeaderLeft: {
        flexDirection: "row",
        alignItems: "center",
        flex: 1,
        marginRight: 10,
    },
    cardIconWrap: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: (theme.colors.primary) + "1A",
        alignItems: "center",
        justifyContent: "center",
        marginRight: 14,
    },
    cardHeaderText: {
        flex: 1,
    },
    cardTitle: {
        fontSize: 19,
        fontWeight: "800",
        color: theme.colors.textDark,
        letterSpacing: 0.2,
    },
    cardPhone: {
        fontSize: 14,
        color: theme.colors.textLight,
        marginTop: 3,
    },
    cardHeaderBadges: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    reservationIdBadge: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 10,
        overflow: "hidden",
    },
    reservationIdText: {
        fontSize: 13,
        fontWeight: "700",
        color: "#fff",
    },
    statusBadge: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 10,
        borderWidth: 1.5,
    },
    statusText: {
        fontSize: 12,
        fontWeight: "600",
    },
    dateTimeRow: {
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 10,
        paddingHorizontal: 18,
        paddingVertical: 12,
    },
    dateTimeChip: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 12,
        backgroundColor: (theme.colors.primary) + "14",
        borderWidth: 1,
        borderColor: (theme.colors.primary) + "30",
    },
    dateTimeChipText: {
        fontSize: 14,
        fontWeight: "700",
        color: theme.colors.textDark,
    },
    cardDivider: {
        height: 1,
        backgroundColor: theme.colors.borderLight,
        marginHorizontal: 18,
    },
    cardDetails: {
        paddingHorizontal: 18,
        paddingTop: 12,
        paddingBottom: 16,
    },
    cardRow: {
        flexDirection: "row",
        alignItems: "center",
        marginBottom: 10,
    },
    cardRowLast: {
        marginBottom: 0,
    },
    cardRowIcon: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: (theme.colors.primary) + "12",
        alignItems: "center",
        justifyContent: "center",
        marginRight: 12,
    },
    cardValue: {
        fontSize: 14,
        fontWeight: "500",
        color: theme.colors.textDark,
        flex: 1,
    },
    unassignedChip: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingVertical: 5,
        paddingHorizontal: 10,
        borderRadius: 999,
        backgroundColor: "#FEF3C7",
        borderWidth: 1,
        borderColor: "#F59E0B",
    },
    unassignedChipText: {
        fontSize: 12,
        fontWeight: "700",
        color: "#B45309",
    },
    graceExpiredChip: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingVertical: 5,
        paddingHorizontal: 10,
        borderRadius: 999,
        backgroundColor: "#FEE2E2",
        borderWidth: 1,
        borderColor: "#F87171",
    },
    graceExpiredChipText: {
        fontSize: 12,
        fontWeight: "700",
        color: "#B91C1C",
    },
    inGraceChip: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingVertical: 5,
        paddingHorizontal: 10,
        borderRadius: 999,
        backgroundColor: "#FFFBEB",
        borderWidth: 1,
        borderColor: "#FBBF24",
    },
    inGraceChipText: {
        fontSize: 12,
        fontWeight: "700",
        color: "#B45309",
    },
});

export default Reservations_Host;