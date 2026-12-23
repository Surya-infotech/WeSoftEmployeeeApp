import AsyncStorage from "@react-native-async-storage/async-storage";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { BlurView } from "expo-blur";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Image, Modal, Share, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useTranslation } from "../../../context/translation";
import theme from "../../../styles/theme";
import { formatPrice } from "../../../utils/currencyFormatter";
import AppToast from "../AppToast";
import { showToast } from "../Toast";
import { getStoredEmployeeNumericId } from "../../../utils/employeeStorageHelper";

/**
 * Reusable Pay-by-QR / Payment Link modal for Employee App (Cashier & Waiter).
 * Generates a Business Gateway checkout link + QR image and polls until settled.
 */
const PayByQrLinkModal = ({
    visible,
    onClose,
    order,
    orderId,
    backendUrl,
    routePrefix = "/Employee/Order",
    onPaymentSuccess,
    mode = "order",
    branchId = null,
    reservationNo = null,
    preGeneratedLinkData = null,
}) => {
    const { getTranslation } = useTranslation();
    const isReservationDeposit = mode === "reservation_deposit";
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [qrData, setQrData] = useState(null);
    const [provider, setProvider] = useState("auto");

    const generateLink = useCallback(
        async (requestedProvider = "auto") => {
            if (!orderId || !backendUrl) return;
            setLoading(true);
            setError("");
            try {
                const ownerId = await AsyncStorage.getItem("ownerid");
                const resolvedBranchId = branchId || (await AsyncStorage.getItem("selectedBranchid"));
                const employeeId = (await getStoredEmployeeNumericId()) || "0";
                const endpoint = isReservationDeposit
                    ? `${backendUrl}/Employee/Reservation/CreateReservationDepositLink/${ownerId}/${resolvedBranchId}/${orderId}`
                    : `${backendUrl}${routePrefix}/CreatePaymentLink/${orderId}/${ownerId}/${employeeId}`;
                const response = await fetch(endpoint, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", "x-user": "admin" },
                    body: JSON.stringify({
                        provider: requestedProvider,
                        channel: "employee_app",
                    }),
                });
                const data = await response.json().catch(() => ({}));
                if (!response.ok) {
                    setError(data?.message || getTranslation("somethingWentWrong"));
                    setQrData(null);
                    return;
                }
                setQrData(data);
                setProvider(data.provider || requestedProvider);
            } catch {
                setError(getTranslation("somethingWentWrong"));
                setQrData(null);
            } finally {
                setLoading(false);
            }
        },
        [orderId, backendUrl, routePrefix, isReservationDeposit, branchId, getTranslation]
    );

    useEffect(() => {
        if (!visible) {
            setQrData(null);
            setError("");
            setProvider("auto");
            return;
        }
        if (isReservationDeposit && preGeneratedLinkData?.transactionRef) {
            setQrData(preGeneratedLinkData);
            setProvider(preGeneratedLinkData.provider || "auto");
            setError("");
            return;
        }
        generateLink("auto");
    }, [visible, isReservationDeposit, preGeneratedLinkData, generateLink]);

    useEffect(() => {
        if (!visible || !qrData?.transactionRef || !orderId || !backendUrl) return undefined;
        let active = true;
        const intervalId = setInterval(async () => {
            try {
                const ownerId = await AsyncStorage.getItem("ownerid");
                const resolvedBranchId = branchId || (await AsyncStorage.getItem("selectedBranchid"));
                const statusUrl = isReservationDeposit
                    ? `${backendUrl}/Employee/Reservation/ReservationDepositLinkStatus/${ownerId}/${resolvedBranchId}/${orderId}/${qrData.transactionRef}`
                    : `${backendUrl}${routePrefix}/OrderPaymentLinkStatus/${orderId}/${ownerId}/${qrData.transactionRef}`;
                const res = await fetch(statusUrl, {
                    method: "GET",
                    headers: { "Content-Type": "application/json", "x-user": "admin" },
                });
                if (!res.ok || !active) return;
                const statusRes = await res.json().catch(() => ({}));
                if (!active) return;
                if (
                    statusRes?.isPaid ||
                    statusRes?.depositStatus === "paid" ||
                    statusRes?.status === "paid" ||
                    statusRes?.orderPaymentStatus === "Paid"
                ) {
                    clearInterval(intervalId);
                    active = false;
                    showToast("success", getTranslation("success"), getTranslation("paymentreceived"));
                    if (onPaymentSuccess) onPaymentSuccess(statusRes);
                    return;
                }
                const pollState = String(statusRes?.status || statusRes?.depositStatus || "").toLowerCase();
                if (["failed", "expired", "cancelled", "canceled"].includes(pollState)) {
                    clearInterval(intervalId);
                    active = false;
                    const pollMsgKey =
                        pollState === "expired"
                            ? "paymentexpired"
                            : ["cancelled", "canceled"].includes(pollState)
                                ? "paymentcancelled"
                                : "paymentfailed";
                    const errMsg = statusRes?.failureReason || statusRes?.message || getTranslation(pollMsgKey);
                    setError(errMsg);
                    showToast("error", getTranslation("error"), errMsg);
                }
            } catch {
                // Keep polling silently
            }
        }, 3000);

        return () => {
            active = false;
            clearInterval(intervalId);
        };
    }, [visible, qrData?.transactionRef, orderId, backendUrl, routePrefix, isReservationDeposit, branchId, onPaymentSuccess, getTranslation]);

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={onClose}
        >
            <View style={styles.backdrop}>
                {visible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
                <View style={styles.card}>
                    <View style={styles.header}>
                        <View style={styles.titleRow}>
                            <View style={styles.titleIconCircle}>
                                <MaterialIcons name="qr-code-2" size={20} color="#0D9488" />
                            </View>
                            <Text style={styles.title}>{getTranslation("paybyqrlink")}</Text>
                        </View>
                        <TouchableOpacity onPress={onClose} style={styles.closeIcon}>
                            <MaterialIcons name="close" size={20} color="#6B7280" />
                        </TouchableOpacity>
                    </View>

                    {Array.isArray(qrData?.availableGateways) && qrData.availableGateways.length > 1 ? (
                        <View style={styles.providerTabs}>
                            {qrData.availableGateways.map((gw) => (
                                <TouchableOpacity
                                    key={gw.id}
                                    style={[styles.providerChip, provider === gw.id && styles.providerChipActive]}
                                    onPress={() => generateLink(gw.id)}
                                    disabled={loading}
                                >
                                    <Text style={[styles.providerChipText, provider === gw.id && styles.providerChipTextActive]}>
                                        {getTranslation(gw.id)}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    ) : null}

                    {loading ? (
                        <View style={styles.centerBox}>
                            <ActivityIndicator size="large" color="#0D9488" />
                        </View>
                    ) : error ? (
                        <View style={styles.centerBox}>
                            <Text style={styles.errorText}>{error}</Text>
                        </View>
                    ) : qrData ? (
                        <View style={styles.contentWrap}>
                            <Text style={styles.amountBanner}>
                                {isReservationDeposit
                                    ? `${getTranslation("reservation")} #${reservationNo ?? qrData.reservationNo ?? ""} · ${qrData.currencySymbol || (qrData.currency ? `${qrData.currency} ` : "$")}${Number(qrData.amount || 0).toFixed(Number.isInteger(qrData.decimal) ? qrData.decimal : 2)}`
                                    : `#${order?.orderno} · ${formatPrice(qrData.amount ?? order?.balanceDue ?? order?.totalprice, order?.currencysymbol, order?.currencyposition, order?.thousandseparator, order?.decimalseparator, order?.decimal)}`}
                            </Text>
                            <Text style={styles.hintText}>{getTranslation("scanqrtopay")}</Text>
                            {qrData.qrCodeDataUrl ? (
                                <Image source={{ uri: qrData.qrCodeDataUrl }} style={styles.qrImage} resizeMode="contain" />
                            ) : null}
                            <View style={styles.waitingBadge}>
                                <ActivityIndicator size="small" color="#B45309" />
                                <Text style={styles.waitingText}>{getTranslation("waitingforpayment")}</Text>
                            </View>
                            {qrData.paymentUrl ? (
                                <TouchableOpacity
                                    style={styles.shareBtn}
                                    onPress={() => Share.share({ message: qrData.paymentUrl, url: qrData.paymentUrl }).catch(() => { })}
                                >
                                    <MaterialIcons name="share" size={18} color="#fff" />
                                    <Text style={styles.shareBtnText}>{getTranslation("sharelink")}</Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    ) : null}
                </View>
            </View>
            <AppToast isInsideModal={true} />
        </Modal>
    );
};

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: "rgba(0, 0, 0, 0.45)",
        justifyContent: "center",
        alignItems: "center",
        padding: theme.spacing.lg,
    },
    card: {
        width: "100%",
        maxWidth: 390,
        backgroundColor: theme.colors.card,
        borderRadius: 24,
        padding: 20,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.35,
        shadowRadius: 20,
        elevation: 15,
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: theme.spacing.md,
    },
    titleRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },
    titleIconCircle: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: "#F0FDFA",
        alignItems: "center",
        justifyContent: "center",
    },
    title: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
    },
    closeIcon: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: "#F3F4F6",
        alignItems: "center",
        justifyContent: "center",
    },
    providerTabs: {
        flexDirection: "row",
        justifyContent: "center",
        flexWrap: "wrap",
        gap: 8,
        marginBottom: theme.spacing.md,
    },
    providerChip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: "#CBD5E1",
    },
    providerChipActive: {
        borderColor: "#0D9488",
        backgroundColor: "#0D94881A",
    },
    providerChipText: {
        fontSize: 12,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textDark,
    },
    providerChipTextActive: {
        color: "#0F766E",
        fontWeight: theme.fontWeights.bold,
    },
    centerBox: {
        paddingVertical: 40,
        alignItems: "center",
        justifyContent: "center",
    },
    errorText: {
        color: "#DC2626",
        fontSize: theme.fontSizes.sm,
        textAlign: "center",
    },
    contentWrap: {
        alignItems: "center",
        gap: 10,
    },
    amountBanner: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
    },
    hintText: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textSecondary,
        textAlign: "center",
    },
    qrImage: {
        width: 210,
        height: 210,
        borderRadius: 12,
        backgroundColor: "#FFFFFF",
    },
    waitingBadge: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: "#FEF3C7",
    },
    waitingText: {
        fontSize: 12,
        fontWeight: theme.fontWeights.semibold,
        color: "#B45309",
    },
    shareBtn: {
        marginTop: 6,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        width: "100%",
        minHeight: 48,
        paddingVertical: 12,
        borderRadius: 14,
        backgroundColor: "#028802",
    },
    shareBtnText: {
        color: "#FFFFFF",
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.bold,
    },
});

export default PayByQrLinkModal;
