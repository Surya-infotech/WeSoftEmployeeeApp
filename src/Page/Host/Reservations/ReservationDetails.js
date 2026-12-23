import { useRoute, useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import OrderStatusRBSheet from "../../../Components/Custom/RBSheet/OrderStatusRBSheet";
import LoadingModal from "../../../Components/Custom/LoadingModal";
import ReservationDetailsShimmer from "../../../Components/Custom/Shimmer/Host/ReservationDetailsShimmer";
import { showToast } from "../../../Components/Custom/Toast";
import { useTranslation } from "../../../context/translation";
import useEmployeeDetails from "../../../hooks/useEmployeeDetails";
import { useDateFormat } from "../../../hooks/useDateFormat";
import { useCurrency } from "../../../hooks/useCurrency";
import GuestInsightStrip from "../../../Components/Custom/GuestInsightStrip";
import { registerLogoutCacheClearer } from "../../../utils/employeeAuthSession";
import theme from "../../../styles/theme";
import {
    getStatusColor,
    parseReservationStatusLog,
    formatStatusLogLabel,
} from "../../../Components/Host/ReservationDetails/reservationDetailsHelpers";
import styles from "../../../Components/Host/ReservationDetails/reservationDetailsStyles";
import ReservationDepositCard from "../../../Components/Host/ReservationDetails/ReservationDepositCard";
import ReservationModals from "../../../Components/Host/ReservationDetails/ReservationModals";

const hostReservationDetailsCache = new Map();
registerLogoutCacheClearer(() => {
    hostReservationDetailsCache.clear();
});

const ReservationDetails = () => {
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const { getTranslation } = useTranslation();
    const route = useRoute();
    const navigation = useNavigation();
    const { ownerId, branchId, fetchEmployeeDetails } = useEmployeeDetails();
    const reservationId = route.params?._id ?? null;
    const initialReservation = route.params?.initialReservation ?? null;
    const initialData = (reservationId ? hostReservationDetailsCache.get(reservationId) : null) || initialReservation || null;
    const [reservation, setReservation] = useState(initialData);
    const [loading, setLoading] = useState(Boolean(reservationId) && !initialData);
    const [refreshing, setRefreshing] = useState(false);
    const [updatingStatus, setUpdatingStatus] = useState(null);
    const [rejectModalVisible, setRejectModalVisible] = useState(false);
    const [rejectionReason, setRejectionReason] = useState("");
    const [isRejecting, setIsRejecting] = useState(false);
    const [cancelModalVisible, setCancelModalVisible] = useState(false);
    const [cancellationReason, setCancellationReason] = useState("");
    const [isCancelling, setIsCancelling] = useState(false);
    const [assignModalVisible, setAssignModalVisible] = useState(false);
    const [floorLoading, setFloorLoading] = useState(false);
    const [floorAvailability, setFloorAvailability] = useState({ areas: [], tables: [] });
    const [floorError, setFloorError] = useState("");
    const [selectedTableIds, setSelectedTableIds] = useState([]);
    const [combineTables, setCombineTables] = useState(false);
    const [allowCapacityOverride, setAllowCapacityOverride] = useState(false);
    const [assigningTable, setAssigningTable] = useState(false);
    const [confirmAfterAssign, setConfirmAfterAssign] = useState(false);
    const [occupiedModalVisible, setOccupiedModalVisible] = useState(false);
    const [collectModalVisible, setCollectModalVisible] = useState(false);
    const [collectMethod, setCollectMethod] = useState("Cash");
    const [isCollectingDeposit, setIsCollectingDeposit] = useState(false);
    const [payLinkModalVisible, setPayLinkModalVisible] = useState(false);
    const [waiveModalVisible, setWaiveModalVisible] = useState(false);
    const [waiveManagerPin, setWaiveManagerPin] = useState("");
    const [waiveReason, setWaiveReason] = useState("");
    const [isWaivingDeposit, setIsWaivingDeposit] = useState(false);
    const [cancelOverrideEnabled, setCancelOverrideEnabled] = useState(false);
    const [cancelOverridePin, setCancelOverridePin] = useState("");
    const [cancelOverrideAmount, setCancelOverrideAmount] = useState("");
    const [rejectOverrideEnabled, setRejectOverrideEnabled] = useState(false);
    const [rejectOverridePin, setRejectOverridePin] = useState("");
    const [rejectOverrideAmount, setRejectOverrideAmount] = useState("");
    const [refundModalVisible, setRefundModalVisible] = useState(false);
    const [refundAmountInput, setRefundAmountInput] = useState("");
    const [refundManagerPin, setRefundManagerPin] = useState("");
    const [refundReasonInput, setRefundReasonInput] = useState("");
    const [isProcessingRefund, setIsProcessingRefund] = useState(false);
    const rbSheetRef = useRef(null);
    const { formatOrderDate } = useDateFormat();
    const { formatPrice } = useCurrency();

    const handlePresentModalPress = useCallback(() => { rbSheetRef.current?.open(); }, []);

    const fetchReservationDetails = useCallback(
        async (isRefresh = false) => {
            if (!ownerId || !branchId || !reservationId) {
                if (!reservationId) setLoading(false);
                return;
            }
            const hasCached = Boolean(hostReservationDetailsCache.get(reservationId) || initialReservation);
            if (!isRefresh && !hasCached) setLoading(true);
            if (isRefresh) setRefreshing(true);
            try {
                const response = await fetch(`${BACKEND_URL}/Employee/Reservation/GetReservationDetails/${ownerId}/${branchId}/${reservationId}`, {
                    method: "GET",
                    headers: { "Content-Type": "application/json", "x-user": "admin" },
                });
                const data = await response.json();
                if (response.ok) {
                    const resolved = data?.data ?? data?.reservation ?? data;
                    if (resolved) hostReservationDetailsCache.set(reservationId, resolved);
                    setReservation(resolved);
                } else {
                    showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
                    if (!hasCached) setReservation(null);
                }
            } catch (error) {
                console.log("Error fetching reservation details:", error);
                showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
                if (!hasCached) setReservation(null);
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        },
        [BACKEND_URL, ownerId, branchId, reservationId, initialReservation, getTranslation]
    );

    useEffect(() => {
        fetchEmployeeDetails();
    }, [fetchEmployeeDetails]);

    useEffect(() => {
        if (ownerId && branchId && reservationId) {
            fetchReservationDetails();
        } else if (!reservationId) {
            setLoading(false);
        }
    }, [ownerId, branchId, reservationId, fetchReservationDetails]);

    const openAssignModal = useCallback(async (withConfirmAfter = false) => {
        if (!ownerId || !branchId || !reservation) return;
        setConfirmAfterAssign(withConfirmAfter);
        setAssignModalVisible(true);
        setFloorLoading(true);
        setFloorError("");

        const existingIds = Array.isArray(reservation.assignedTables) && reservation.assignedTables.length > 0
            ? reservation.assignedTables.map((t) => Number(t.tableid)).filter(Boolean)
            : (reservation.tableid ? [Number(reservation.tableid)] : []);
        setSelectedTableIds(existingIds);
        setCombineTables(existingIds.length > 1);
        setAllowCapacityOverride(false);

        try {
            const params = new URLSearchParams({
                date: reservation.reservationdate || "",
                time: reservation.reservationtime || "",
                guests: String(reservation.guest || 0),
                excludeReservationId: reservation._id || "",
            });
            const response = await fetch(
                `${BACKEND_URL}/Employee/Reservation/GetFloorAvailability/${ownerId}/${branchId}?${params.toString()}`,
                {
                    method: "GET",
                    headers: { "Content-Type": "application/json", "x-user": "admin" },
                }
            );
            const data = await response.json();
            if (response.ok) {
                setFloorAvailability({
                    areas: Array.isArray(data.areas) ? data.areas : [],
                    tables: Array.isArray(data.tables) ? data.tables : [],
                });
            } else {
                setFloorAvailability({ areas: [], tables: [] });
                setFloorError(data?.message || getTranslation("somethingWentWrong"));
            }
        } catch (error) {
            console.log("Error fetching host floor availability:", error);
            setFloorAvailability({ areas: [], tables: [] });
            setFloorError(getTranslation("somethingWentWrong"));
        } finally {
            setFloorLoading(false);
        }
    }, [BACKEND_URL, ownerId, branchId, reservation, getTranslation]);

    const handleUpdateReservationStatus = useCallback(
        async (newStatus, reason, extraBody = {}) => {
            if (!ownerId || !branchId || !reservationId) return;
            setUpdatingStatus(newStatus);
            try {
                const body = {
                    status: newStatus,
                    ...(reason != null && reason.trim() !== "" ? { Reason: reason.trim() } : {}),
                    ...extraBody,
                };
                const response = await fetch(`${BACKEND_URL}/Employee/Reservation/UpdateReservationStatus/${ownerId}/${branchId}/${reservationId}`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json", "x-user": "admin" },
                    body: JSON.stringify(body),
                });
                const data = await response.json().catch(() => ({}));
                if (response.ok) {
                    setOccupiedModalVisible(false);
                    if (data?.refundFailed) {
                        showToast("error", getTranslation("error"), data?.refundError || data?.message || getTranslation("somethingWentWrong"));
                    } else {
                        showToast("success", getTranslation("success"), data?.message || getTranslation("reservationstatusupdated"));
                    }
                    await fetchReservationDetails(true);
                    return true;
                } else if (response.status === 409 && data?.code === "TABLE_CURRENTLY_OCCUPIED") {
                    setOccupiedModalVisible(true);
                } else if (response.status === 409 && data?.code === "SLOT_TABLE_CONFLICT") {
                    showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
                    openAssignModal(newStatus === "Confirmed");
                } else if (response.status === 400 && data?.code === "TABLE_REQUIRED_FOR_SEATING") {
                    showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
                    openAssignModal(false);
                } else {
                    showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
                }
                return false;
            } catch (error) {
                console.log("Error updating reservation status:", error);
                showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
                return false;
            } finally {
                setUpdatingStatus(null);
            }
        },
        [BACKEND_URL, ownerId, branchId, reservationId, getTranslation, fetchReservationDetails, openAssignModal]
    );

    const handleSubmitTableAssignment = useCallback(async () => {
        if (!selectedTableIds.length) {
            showToast("error", getTranslation("error"), getTranslation("assigntable"));
            return;
        }
        setAssigningTable(true);
        try {
            const response = await fetch(
                `${BACKEND_URL}/Employee/Reservation/AssignReservationTable/${ownerId}/${branchId}/${reservationId}`,
                {
                    method: "PUT",
                    headers: { "Content-Type": "application/json", "x-user": "admin" },
                    body: JSON.stringify({
                        tableIds: selectedTableIds,
                        allowCapacityOverride,
                    }),
                }
            );
            const data = await response.json().catch(() => ({}));
            if (response.ok) {
                setAssignModalVisible(false);
                showToast("success", getTranslation("success"), getTranslation("tableassignedsuccess"));
                await fetchReservationDetails(true);
                if (confirmAfterAssign && String(reservation?.status || "").toLowerCase() === "pending") {
                    setConfirmAfterAssign(false);
                    await handleUpdateReservationStatus("Confirmed");
                } else {
                    setConfirmAfterAssign(false);
                }
            } else {
                showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
            }
        } catch (error) {
            console.log("Error assigning host table:", error);
            showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
        } finally {
            setAssigningTable(false);
        }
    }, [BACKEND_URL, ownerId, branchId, reservationId, selectedTableIds, allowCapacityOverride, confirmAfterAssign, reservation?.status, getTranslation, fetchReservationDetails, handleUpdateReservationStatus]);

    const handleConfirmPress = useCallback(() => {
        const hasTable =
            Boolean(reservation?.tableid) ||
            (Array.isArray(reservation?.assignedTables) && reservation.assignedTables.length > 0);
        if (!hasTable) {
            openAssignModal(true);
            return;
        }
        handleUpdateReservationStatus("Confirmed");
    }, [reservation, openAssignModal, handleUpdateReservationStatus]);

    const openRejectModal = useCallback(() => {
        const dep = reservation?.deposit || {};
        const remaining = Math.max(0, Number(dep.amount || 0) - Number(dep.refundedAmount || 0));
        setRejectionReason("");
        setRejectOverrideEnabled(false);
        setRejectOverridePin("");
        setRejectOverrideAmount(remaining > 0 ? String(remaining.toFixed(2)) : "");
        setRejectModalVisible(true);
    }, [reservation?.deposit]);

    const handleRejectReservation = useCallback(async () => {
        if (!rejectionReason.trim()) {
            setRejectModalVisible(false);
            setTimeout(() => {
                showToast("info", getTranslation("info"), getTranslation("pleaseenterrejectionreason"));
            }, 100);
            return;
        }
        const extraBody = {};
        if (rejectOverrideEnabled) {
            if (!rejectOverridePin.trim()) {
                showToast("error", getTranslation("error"), getTranslation("managerpinrequired"));
                return;
            }
            extraBody.isManagerOverride = true;
            extraBody.managerPin = rejectOverridePin.trim();
            extraBody.overrideReason = rejectionReason.trim();
            if (rejectOverrideAmount !== "" && Number(rejectOverrideAmount) >= 0) {
                extraBody.overrideAmount = Number(rejectOverrideAmount);
            }
        }
        setIsRejecting(true);
        try {
            const ok = await handleUpdateReservationStatus("Rejected", rejectionReason.trim(), extraBody);
            if (ok) {
                setRejectModalVisible(false);
                setRejectionReason("");
                setRejectOverrideEnabled(false);
                setRejectOverridePin("");
                setRejectOverrideAmount("");
            }
        } finally {
            setIsRejecting(false);
        }
    }, [rejectionReason, rejectOverrideEnabled, rejectOverridePin, rejectOverrideAmount, handleUpdateReservationStatus, getTranslation]);

    const openCancelModal = useCallback(() => {
        const dep = reservation?.deposit || {};
        const remaining = Math.max(0, Number(dep.amount || 0) - Number(dep.refundedAmount || 0));
        setCancellationReason("");
        setCancelOverrideEnabled(false);
        setCancelOverridePin("");
        setCancelOverrideAmount(remaining > 0 ? String(remaining.toFixed(2)) : "");
        setCancelModalVisible(true);
    }, [reservation?.deposit]);

    const handleCancelReservation = useCallback(async () => {
        if (!cancellationReason.trim()) {
            showToast("info", getTranslation("info"), getTranslation("pleaseentercancellationreason"));
            return;
        }
        const extraBody = {};
        if (cancelOverrideEnabled) {
            if (!cancelOverridePin.trim()) {
                showToast("error", getTranslation("error"), getTranslation("managerpinrequired"));
                return;
            }
            extraBody.isManagerOverride = true;
            extraBody.managerPin = cancelOverridePin.trim();
            extraBody.overrideReason = cancellationReason.trim();
            if (cancelOverrideAmount !== "" && Number(cancelOverrideAmount) >= 0) {
                extraBody.overrideAmount = Number(cancelOverrideAmount);
            }
        }
        setIsCancelling(true);
        try {
            const ok = await handleUpdateReservationStatus("Cancelled", cancellationReason.trim(), extraBody);
            if (ok) {
                setCancelModalVisible(false);
                setCancellationReason("");
                setCancelOverrideEnabled(false);
                setCancelOverridePin("");
                setCancelOverrideAmount("");
            }
        } finally {
            setIsCancelling(false);
        }
    }, [cancellationReason, cancelOverrideEnabled, cancelOverridePin, cancelOverrideAmount, handleUpdateReservationStatus, getTranslation]);

    const handleRetryHostRefund = useCallback(async () => {
        if (!ownerId || !branchId || !reservationId) return;
        setIsProcessingRefund(true);
        try {
            const resp = await fetch(`${BACKEND_URL}/Employee/Reservation/RefundReservationDeposit/${ownerId}/${branchId}/${reservationId}`, {
                method: "POST",
                headers: { "Content-Type": "application/json", "x-user": "admin" },
                body: JSON.stringify({ isRetry: true }),
            });
            const data = await resp.json().catch(() => ({}));
            if (resp.ok) {
                showToast("success", getTranslation("success"), data?.message || getTranslation("depositrefundretried"));
                await fetchReservationDetails(true);
            } else {
                showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
                await fetchReservationDetails(true);
            }
        } catch {
            showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
        } finally {
            setIsProcessingRefund(false);
        }
    }, [BACKEND_URL, ownerId, branchId, reservationId, getTranslation, fetchReservationDetails]);

    const handleGoodwillHostRefundSubmit = useCallback(async () => {
        if (!ownerId || !branchId || !reservationId) return;
        if (!refundManagerPin.trim() || !refundReasonInput.trim()) {
            showToast("error", getTranslation("error"), getTranslation("pinandreasonrequired"));
            return;
        }
        const dep = reservation?.deposit || {};
        const remaining = Math.max(0, Number(dep.amount || 0) - Number(dep.refundedAmount || 0));
        const parsedAmount = refundAmountInput !== "" ? Number(refundAmountInput) : remaining;
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > remaining) {
            showToast("error", getTranslation("error"), getTranslation("invalidrefundamountrange", { max: remaining.toFixed(2) }));
            return;
        }
        setIsProcessingRefund(true);
        try {
            const resp = await fetch(`${BACKEND_URL}/Employee/Reservation/RefundReservationDeposit/${ownerId}/${branchId}/${reservationId}`, {
                method: "POST",
                headers: { "Content-Type": "application/json", "x-user": "admin" },
                body: JSON.stringify({
                    amount: parsedAmount,
                    managerPin: refundManagerPin.trim(),
                    reason: refundReasonInput.trim(),
                    isRetry: false,
                }),
            });
            const data = await resp.json().catch(() => ({}));
            if (resp.ok) {
                setRefundModalVisible(false);
                showToast("success", getTranslation("success"), data?.message || getTranslation("depositrefundprocessed"));
                await fetchReservationDetails(true);
            } else {
                showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
            }
        } catch {
            showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
        } finally {
            setIsProcessingRefund(false);
        }
    }, [BACKEND_URL, ownerId, branchId, reservationId, refundManagerPin, refundReasonInput, refundAmountInput, getTranslation, fetchReservationDetails, reservation?.deposit]);

    const handleCollectDeskDeposit = useCallback(async () => {
        setIsCollectingDeposit(true);
        try {
            const resp = await fetch(`${BACKEND_URL}/Employee/Reservation/CollectReservationDeposit/${ownerId}/${branchId}/${reservationId}`, {
                method: "POST",
                headers: { "Content-Type": "application/json", "x-user": "admin" },
                body: JSON.stringify({ paymentMethod: collectMethod, collectedByName: "Host" }),
            });
            const data = await resp.json().catch(() => ({}));
            if (resp.ok) {
                setCollectModalVisible(false);
                showToast("success", getTranslation("success"), data?.message || getTranslation("depositcollected"));
                await fetchReservationDetails(true);
            } else {
                showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
            }
        } catch {
            showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
        } finally {
            setIsCollectingDeposit(false);
        }
    }, [BACKEND_URL, ownerId, branchId, reservationId, collectMethod, getTranslation, fetchReservationDetails]);

    const handleWaiveDeposit = useCallback(async () => {
        if (!waiveManagerPin.trim() || !waiveReason.trim()) {
            showToast("error", getTranslation("error"), getTranslation("waivepinreasonrequired"));
            return;
        }
        setIsWaivingDeposit(true);
        try {
            const resp = await fetch(`${BACKEND_URL}/Employee/Reservation/WaiveReservationDeposit/${ownerId}/${branchId}/${reservationId}`, {
                method: "POST",
                headers: { "Content-Type": "application/json", "x-user": "admin" },
                body: JSON.stringify({
                    managerPin: waiveManagerPin.trim(),
                    waiveReason: waiveReason.trim(),
                }),
            });
            const data = await resp.json().catch(() => ({}));
            if (resp.ok) {
                setWaiveModalVisible(false);
                showToast("success", getTranslation("success"), data?.message || getTranslation("depositwaived"));
                await fetchReservationDetails(true);
            } else {
                showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
            }
        } catch {
            showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
        } finally {
            setIsWaivingDeposit(false);
        }
    }, [BACKEND_URL, ownerId, branchId, reservationId, waiveManagerPin, waiveReason, getTranslation, fetchReservationDetails]);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation("reservationDetails"),
            headerTitleAlign: "left",
            headerBackVisible: false,
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
            headerRight: reservation ? () => (
                <TouchableOpacity onPress={handlePresentModalPress} style={styles.historyIconButton}>
                    <MaterialIcons name="history" size={26} color={theme.colors.primary} />
                </TouchableOpacity>
            ) : undefined,
        });
    }, [navigation, getTranslation, reservation, handlePresentModalPress]);

    if (loading && !reservation) {
        return (
            <SafeAreaView style={styles.container} edges={["bottom"]}>
                <ReservationDetailsShimmer />
            </SafeAreaView>
        );
    }

    if (!reservation) {
        return (
            <SafeAreaView style={styles.container} edges={["bottom"]}>
                <View style={styles.emptyContainer}>
                    <MaterialIcons name="event-busy" size={64} color="#ccc" />
                    <Text style={styles.emptyText}>{getTranslation("reservationDetailsNotFound")}</Text>
                </View>
            </SafeAreaView>
        );
    }

    const statusColors = getStatusColor(reservation.status);
    const sortedStatusLogs = reservation.statusLogs
        ? [...reservation.statusLogs].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
        : [];

    return (
        <SafeAreaView style={styles.container} edges={["bottom"]}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => fetchReservationDetails(true)}
                        {...theme.refreshControl}
                    />
                }
            >
                {/* Header Card */}
                <View style={styles.headerCard}>
                    <LinearGradient
                        colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.cardTopAccent}
                    />
                    <View style={styles.headerTop}>
                        <View style={styles.guestInfo}>
                            <LinearGradient
                                colors={[theme.colors.primary + "20", theme.colors.primary + "10"]}
                                style={styles.guestIconGradient}
                            >
                                <MaterialIcons name="person" size={24} color={theme.colors.primary} />
                            </LinearGradient>
                            <View style={styles.flexOne}>
                                <Text style={styles.guestName}>{reservation.customername ?? "—"}</Text>
                                <Text style={styles.guestPhone}>{reservation.phone ?? "—"}</Text>
                            </View>
                        </View>
                        <View style={[styles.statusBadge, { backgroundColor: statusColors.bg }]}>
                            <MaterialIcons name={statusColors.icon} size={16} color={statusColors.text} />
                            <Text style={[styles.statusText, { color: statusColors.text }]}>
                                {getTranslation(reservation.status)}
                            </Text>
                        </View>
                    </View>
                    {Boolean(reservation?.membership && (reservation.membership.planname || reservation.membership.badgeText || reservation.membership.priorityReservation)) && (() => {
                        const vip = reservation.membership;
                        const accentColor = vip.badgeColor || "#0d9488";
                        return (
                            <View
                                style={[
                                    styles.membershipCard,
                                    {
                                        borderColor: `${accentColor}40`,
                                        backgroundColor: `${accentColor}10`,
                                    },
                                ]}
                            >
                                <View style={[styles.membershipIconBox, { backgroundColor: accentColor }]}>
                                    <MaterialIcons name="workspace-premium" size={18} color="#FFFFFF" />
                                </View>
                                <View style={styles.membershipInfo}>
                                    <View style={styles.membershipTitleRow}>
                                        <Text style={styles.membershipPlanName} numberOfLines={2}>
                                            {vip.planname || getTranslation("membership")}
                                        </Text>
                                        <View style={[styles.membershipVipBadge, { backgroundColor: accentColor }]}>
                                            <Text style={styles.membershipVipBadgeText}>
                                                {vip.badgeText || getTranslation("vip")}
                                            </Text>
                                        </View>
                                        {Boolean(vip.priorityReservation) && (
                                            <View style={styles.membershipPriorityBadge}>
                                                <MaterialIcons name="bolt" size={12} color="#B45309" />
                                                <Text style={styles.membershipPriorityText}>
                                                    {getTranslation("priority")}
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                </View>
                            </View>
                        );
                    })()}
                    <GuestInsightStrip
                        guestSummary={reservation.guestSummary}
                        formatPrice={formatPrice}
                        showGuestName={false}
                        showNoShow={true}
                        style={styles.guestInsightStrip}
                    />
                    <View style={styles.detailDivider} />
                    <View style={styles.bookingRefContainer}>
                        <View style={styles.bookingRefRow}>
                            <MaterialIcons name="table-restaurant" size={20} color={theme.colors.primary} />
                            <Text style={styles.bookingRefLabel}>{getTranslation("reservationNo")}</Text>
                        </View>
                        <Text style={styles.bookingRefValue}>#{reservation.reservationid ?? "—"}</Text>
                    </View>
                </View>

                {/* Reservation Details Card */}
                <View style={styles.card}>
                    <View style={styles.cardTitleRow}>
                        <MaterialIcons name="info" size={22} color={theme.colors.primary} />
                        <Text style={styles.cardTitle}>{getTranslation("reservationDetails")}</Text>
                    </View>

                    {(reservation.graceInfo?.isGraceExpired || reservation.graceInfo?.isWithinGrace) && (
                        <View
                            style={[
                                styles.graceAlertBanner,
                                reservation.graceInfo.isGraceExpired ? styles.graceAlertExpired : styles.graceAlertActive,
                            ]}
                        >
                            <MaterialIcons
                                name={reservation.graceInfo.isGraceExpired ? "person-off" : "hourglass-bottom"}
                                size={18}
                                color={reservation.graceInfo.isGraceExpired ? "#B91C1C" : "#B45309"}
                            />
                            <Text
                                style={[
                                    styles.graceAlertText,
                                    { color: reservation.graceInfo.isGraceExpired ? "#991B1B" : "#92400E" },
                                ]}
                            >
                                {reservation.graceInfo.isGraceExpired
                                    ? `${getTranslation("graceexpiredbanner")} (${reservation.graceInfo.minutesOverdue}m ${getTranslation("overdue")} · ${reservation.graceInfo.noShowGraceMinutes}m ${getTranslation("gracewindowleft")})`
                                    : `${getTranslation("graceactivebanner")} (${reservation.graceInfo.minutesRemaining}m ${getTranslation("left")} · ${reservation.graceInfo.noShowGraceMinutes}m ${getTranslation("gracewindowleft")})`}
                            </Text>
                        </View>
                    )}

                    {/* Time + Date row */}
                    <View style={styles.pairedRow}>
                        <View style={[styles.detailRow, styles.detailRowPaired]}>
                            <LinearGradient colors={["#F59E0B20", "#F59E0B10"]} style={styles.detailIconContainer}>
                                <MaterialIcons name="event" size={20} color="#F59E0B" />
                            </LinearGradient>
                            <View style={styles.flexOne}>
                                <Text style={styles.detailValue}>{reservation.reservationdate ?? "—"}</Text>
                            </View>
                        </View>
                        <View style={[styles.detailRow, styles.detailRowPaired]}>
                            <LinearGradient colors={["#10B98120", "#10B98110"]} style={styles.detailIconContainer}>
                                <MaterialIcons name="access-time" size={20} color="#10B981" />
                            </LinearGradient>
                            <View style={styles.flexOne}>
                                <Text style={styles.detailValue}>{reservation.reservationtime ?? "—"}</Text>
                            </View>
                        </View>
                    </View>

                    {/* Area + Table row */}
                    {(reservation.areaname || reservation.tableno || (Array.isArray(reservation.assignedTables) && reservation.assignedTables.length > 0)) ? (
                        <View style={styles.pairedRow}>
                            {reservation.areaname && (
                                <View style={[styles.detailRow, styles.detailRowPaired]}>
                                    <LinearGradient colors={["#FF6B6B20", "#FF6B6B10"]} style={styles.detailIconContainer}>
                                        <MaterialIcons name="location-on" size={20} color="#FF6B6B" />
                                    </LinearGradient>
                                    <View style={styles.flexOne}>
                                        <Text style={styles.detailValue}>{reservation.areaname}</Text>
                                    </View>
                                </View>
                            )}
                            {(reservation.tableno || (Array.isArray(reservation.assignedTables) && reservation.assignedTables.length > 0)) && (
                                <View style={[styles.detailRow, styles.detailRowPaired]}>
                                    <LinearGradient colors={["#4ECDC420", "#4ECDC410"]} style={styles.detailIconContainer}>
                                        <MaterialIcons name="table-restaurant" size={20} color="#4ECDC4" />
                                    </LinearGradient>
                                    <View style={styles.flexOne}>
                                        <Text style={styles.detailValue}>
                                            {reservation.tableno || reservation.assignedTables.map((t) => t.tableno).join(", ")}
                                            {reservation.tableAssignedBy ? ` (${reservation.tableAssignedBy})` : ""}
                                        </Text>
                                    </View>
                                </View>
                            )}
                        </View>
                    ) : ["pending", "confirmed"].includes(String(reservation.status || "").toLowerCase()) ? (
                        <View style={styles.unassignedBanner}>
                            <MaterialIcons name="warning-amber" size={18} color="#B45309" />
                            <Text style={styles.unassignedBannerText}>{getTranslation("unassigned")}</Text>
                        </View>
                    ) : null}

                    <GuestInsightStrip
                        guestSummary={reservation.guestSummary}
                        formatPrice={formatPrice}
                        showGuestName={false}
                        showNoShow={true}
                        style={styles.guestInsightStrip}
                    />
                    <View style={styles.detailDivider} />

                    {(reservation.guest != null && reservation.guest !== "") && (
                        <View style={styles.detailRow}>
                            <LinearGradient colors={["#3B82F620", "#3B82F610"]} style={styles.detailIconContainer}>
                                <MaterialIcons name="people" size={20} color="#3B82F6" />
                            </LinearGradient>
                            <View style={styles.flexOne}>
                                <Text style={styles.detailValue}>{reservation.guest}</Text>
                            </View>
                        </View>
                    )}

                    {reservation.linkedOrderNo != null && (
                        <View style={styles.detailRow}>
                            <LinearGradient colors={["#0D948820", "#0D948810"]} style={styles.detailIconContainer}>
                                <MaterialIcons name="receipt-long" size={20} color="#0D9488" />
                            </LinearGradient>
                            <View style={styles.flexOne}>
                                <Text style={[styles.detailValue, styles.tealBoldText]}>
                                    {getTranslation("order")} #{reservation.linkedOrderNo}
                                </Text>
                            </View>
                        </View>
                    )}
                </View>

                <ReservationDepositCard
                    reservation={reservation}
                    getTranslation={getTranslation}
                    isProcessingRefund={isProcessingRefund}
                    onOpenCollectModal={() => { setCollectMethod("Cash"); setCollectModalVisible(true); }}
                    onOpenPayLinkModal={() => setPayLinkModalVisible(true)}
                    onOpenWaiveModal={() => { setWaiveManagerPin(""); setWaiveReason(""); setWaiveModalVisible(true); }}
                    onRetryRefund={handleRetryHostRefund}
                    onOpenGoodwillRefundModal={(dep) => {
                        const remaining = Math.max(0, Number(dep.amount || 0) - Number(dep.refundedAmount || 0));
                        setRefundAmountInput(remaining > 0 ? String(remaining.toFixed(2)) : "");
                        setRefundManagerPin("");
                        setRefundReasonInput("");
                        setRefundModalVisible(true);
                    }}
                />

                {/* Special Notes Card */}
                {Boolean(reservation.specialnotes) && (
                    <View style={styles.card}>
                        <View style={styles.cardTitleRow}>
                            <MaterialIcons name="note" size={22} color={theme.colors.primary} />
                            <Text style={styles.cardTitle}>{getTranslation("specialnotes")}</Text>
                        </View>
                        <View style={styles.notesContainer}>
                            <LinearGradient colors={["#F59E0B20", "#F59E0B10"]} style={styles.notesIconContainer}>
                                <MaterialIcons name="notes" size={20} color="#F59E0B" />
                            </LinearGradient>
                            <Text style={styles.notesText}>{reservation.specialnotes}</Text>
                        </View>
                    </View>
                )}

                {/* Cancellation/Rejection Reason Card */}
                {(reservation.status?.toLowerCase() === "cancelled" || reservation.status?.toLowerCase() === "rejected") &&
                    reservation.cancelreason && (
                        <View style={styles.card}>
                            <View style={styles.cardTitleRow}>
                                <MaterialIcons name="event-busy" size={22} color="#DC2626" />
                                <Text style={[styles.cardTitle, styles.dangerText]}>
                                    {reservation.status?.toLowerCase() === "cancelled"
                                        ? getTranslation("cancellationreason")
                                        : getTranslation("rejectionreason")}
                                </Text>
                            </View>
                            <View style={styles.reasonContainer}>
                                <LinearGradient colors={["#DC262620", "#DC262610"]} style={styles.notesIconContainer}>
                                    <MaterialIcons name="info" size={20} color="#DC2626" />
                                </LinearGradient>
                                <Text style={styles.reasonText}>{reservation.cancelreason}</Text>
                            </View>
                        </View>
                    )}

                {/* Update status actions */}
                <View style={styles.statusActionsContainer}>
                    {["pending", "confirmed"].includes(String(reservation.status || "").toLowerCase()) && (
                        <TouchableOpacity
                            style={styles.assignTableBtn}
                            onPress={() => openAssignModal(false)}
                            activeOpacity={0.8}
                            disabled={updatingStatus !== null}
                        >
                            <MaterialIcons name="map" size={20} color="#FFFFFF" />
                            <Text style={styles.assignTableBtnText}>
                                {reservation.tableno ? getTranslation("changetable") : getTranslation("assigntable")}
                            </Text>
                        </TouchableOpacity>
                    )}
                    {reservation.status?.toLowerCase() === "pending" && (
                        <View style={styles.statusActionsRow}>
                            <TouchableOpacity
                                style={styles.confirmButtonMain}
                                onPress={openRejectModal}
                                activeOpacity={0.8}
                                disabled={updatingStatus !== null}
                            >
                                <LinearGradient
                                    colors={["#DC2626", "#B91C1C"]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.confirmButtonGradient}
                                >
                                    <MaterialIcons name="cancel" size={22} color="#fff" />
                                    <Text style={styles.confirmButtonText}>{getTranslation("reject")}</Text>
                                </LinearGradient>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.confirmButtonMain}
                                onPress={handleConfirmPress}
                                activeOpacity={0.8}
                                disabled={updatingStatus !== null}
                            >
                                <LinearGradient
                                    colors={[theme.colors.success || "#059669", "#047857"]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.confirmButtonGradient}
                                >
                                    <MaterialIcons name="check-circle" size={22} color="#fff" />
                                    <Text style={styles.confirmButtonText}>
                                        {updatingStatus === "Confirmed" ? getTranslation("updating") : getTranslation("confirm")}
                                    </Text>
                                </LinearGradient>
                            </TouchableOpacity>
                        </View>
                    )}
                    {reservation.status?.toLowerCase() === "confirmed" && (
                        <View style={styles.statusActionsRow}>
                            <TouchableOpacity
                                style={[styles.statusActionButton, styles.statusActionSeated]}
                                onPress={() => handleUpdateReservationStatus("Seated")}
                                disabled={updatingStatus !== null}
                            >
                                <MaterialIcons name="event-seat" size={20} color="#2563EB" />
                                <Text style={[styles.statusActionText, styles.statusActionTextSeated]}>{getTranslation("seated")}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    styles.statusActionButton,
                                    styles.statusActionNoshow,
                                    reservation.graceInfo?.isGraceExpired && styles.statusActionNoshowUrgent,
                                ]}
                                onPress={() => handleUpdateReservationStatus("No Show")}
                                disabled={updatingStatus !== null}
                            >
                                <MaterialIcons
                                    name="person-off"
                                    size={20}
                                    color={reservation.graceInfo?.isGraceExpired ? "#FFFFFF" : "#6B7280"}
                                />
                                <Text
                                    style={[
                                        styles.statusActionText,
                                        { color: reservation.graceInfo?.isGraceExpired ? "#FFFFFF" : "#6B7280" },
                                    ]}
                                >
                                    {getTranslation("No Show")}
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.statusActionButton, styles.statusActionCancel]}
                                onPress={openCancelModal}
                                disabled={updatingStatus !== null}
                            >
                                <MaterialIcons name="cancel" size={20} color="#DC2626" />
                                <Text style={[styles.statusActionText, styles.dangerText]}>{getTranslation("cancel")}</Text>
                            </TouchableOpacity>
                        </View>
                    )}
                    {["pending", "pending payment"].includes(String(reservation.status || "").toLowerCase()) && (
                        <View style={[styles.statusActionsRow, styles.pendingCancelRow]}>
                            <TouchableOpacity
                                style={[styles.statusActionButton, styles.statusActionCancel]}
                                onPress={openCancelModal}
                                disabled={updatingStatus !== null}
                            >
                                <MaterialIcons name="cancel" size={20} color="#DC2626" />
                                <Text style={[styles.statusActionText, styles.dangerText]}>{getTranslation("cancel")}</Text>
                            </TouchableOpacity>
                        </View>
                    )}
                </View>
            </ScrollView>

            <OrderStatusRBSheet ref={rbSheetRef} title={getTranslation("reservationstatushistory")}>
                <View style={styles.timelineContainer}>
                    {sortedStatusLogs.length > 0 ? (
                        sortedStatusLogs.map((log, index) => {
                            const { baseStatus } = parseReservationStatusLog(log.newStatus);
                            const statusColor = getStatusColor(baseStatus).text;
                            return (
                                <View key={index} style={styles.statusLogItem}>
                                    <View style={styles.timelineDotAndLine}>
                                        <View style={[styles.timelineDot, { backgroundColor: statusColor }]} />
                                        {index < sortedStatusLogs.length - 1 && (
                                            <View style={styles.timelineLine} />
                                        )}
                                    </View>
                                    <View style={[styles.statusLogContent, { borderLeftColor: statusColor }]}>
                                        <Text style={[styles.statusLogNewStatus, { color: statusColor }]}>
                                            {formatStatusLogLabel(log.newStatus, getTranslation)}
                                        </Text>
                                        <Text style={styles.statusLogUpdatedAt}>{formatOrderDate(log.updatedAt)}</Text>
                                    </View>
                                </View>
                            );
                        })
                    ) : (
                        <Text style={styles.noStatusLogsText}>{getTranslation("nostatushistoryfound")}</Text>
                    )}
                </View>
            </OrderStatusRBSheet>

            <LoadingModal visible={updatingStatus !== null || isRejecting || isCancelling} loadingText={getTranslation("updating")} />

            <ReservationModals
                reservation={reservation}
                branchId={branchId}
                reservationId={reservationId}
                BACKEND_URL={BACKEND_URL}
                getTranslation={getTranslation}
                rejectModalVisible={rejectModalVisible}
                setRejectModalVisible={setRejectModalVisible}
                rejectionReason={rejectionReason}
                setRejectionReason={setRejectionReason}
                rejectOverrideEnabled={rejectOverrideEnabled}
                setRejectOverrideEnabled={setRejectOverrideEnabled}
                rejectOverrideAmount={rejectOverrideAmount}
                setRejectOverrideAmount={setRejectOverrideAmount}
                rejectOverridePin={rejectOverridePin}
                setRejectOverridePin={setRejectOverridePin}
                isRejecting={isRejecting}
                handleRejectReservation={handleRejectReservation}
                cancelModalVisible={cancelModalVisible}
                setCancelModalVisible={setCancelModalVisible}
                cancellationReason={cancellationReason}
                setCancellationReason={setCancellationReason}
                cancelOverrideEnabled={cancelOverrideEnabled}
                setCancelOverrideEnabled={setCancelOverrideEnabled}
                cancelOverrideAmount={cancelOverrideAmount}
                setCancelOverrideAmount={setCancelOverrideAmount}
                cancelOverridePin={cancelOverridePin}
                setCancelOverridePin={setCancelOverridePin}
                isCancelling={isCancelling}
                handleCancelReservation={handleCancelReservation}
                assignModalVisible={assignModalVisible}
                setAssignModalVisible={setAssignModalVisible}
                setConfirmAfterAssign={setConfirmAfterAssign}
                combineTables={combineTables}
                setCombineTables={setCombineTables}
                selectedTableIds={selectedTableIds}
                setSelectedTableIds={setSelectedTableIds}
                allowCapacityOverride={allowCapacityOverride}
                setAllowCapacityOverride={setAllowCapacityOverride}
                floorAvailability={floorAvailability}
                floorLoading={floorLoading}
                floorError={floorError}
                assigningTable={assigningTable}
                handleSubmitTableAssignment={handleSubmitTableAssignment}
                occupiedModalVisible={occupiedModalVisible}
                setOccupiedModalVisible={setOccupiedModalVisible}
                openAssignModal={openAssignModal}
                handleUpdateReservationStatus={handleUpdateReservationStatus}
                collectModalVisible={collectModalVisible}
                setCollectModalVisible={setCollectModalVisible}
                collectMethod={collectMethod}
                setCollectMethod={setCollectMethod}
                isCollectingDeposit={isCollectingDeposit}
                handleCollectDeskDeposit={handleCollectDeskDeposit}
                waiveModalVisible={waiveModalVisible}
                setWaiveModalVisible={setWaiveModalVisible}
                waiveManagerPin={waiveManagerPin}
                setWaiveManagerPin={setWaiveManagerPin}
                waiveReason={waiveReason}
                setWaiveReason={setWaiveReason}
                isWaivingDeposit={isWaivingDeposit}
                handleWaiveDeposit={handleWaiveDeposit}
                payLinkModalVisible={payLinkModalVisible}
                setPayLinkModalVisible={setPayLinkModalVisible}
                onPayLinkSuccess={() => {
                    setPayLinkModalVisible(false);
                    fetchReservationDetails(true);
                }}
                refundModalVisible={refundModalVisible}
                setRefundModalVisible={setRefundModalVisible}
                refundAmountInput={refundAmountInput}
                setRefundAmountInput={setRefundAmountInput}
                refundManagerPin={refundManagerPin}
                setRefundManagerPin={setRefundManagerPin}
                refundReasonInput={refundReasonInput}
                setRefundReasonInput={setRefundReasonInput}
                isProcessingRefund={isProcessingRefund}
                handleGoodwillHostRefundSubmit={handleGoodwillHostRefundSubmit}
            />
        </SafeAreaView>
    );
};

export default ReservationDetails;