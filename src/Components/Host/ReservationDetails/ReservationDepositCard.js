import { Text, TouchableOpacity, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import styles from "./reservationDetailsStyles";

const ReservationDepositCard = ({
    reservation,
    getTranslation,
    isProcessingRefund,
    onOpenCollectModal,
    onOpenPayLinkModal,
    onOpenWaiveModal,
    onRetryRefund,
    onOpenGoodwillRefundModal,
}) => {
    if (!(reservation.deposit?.required || (reservation.deposit?.status && reservation.deposit.status !== "not_required"))) {
        return null;
    }

    const dep = reservation.deposit || {};
    const sym = dep.currencySymbol || "$";
    const amtStr = `${sym}${Number(dep.amount || 0).toFixed(2)}`;
    const isWaived = dep.required && Number(dep.amount) === 0 && Boolean(dep.refundReason);
    const isPendingPay = dep.status === "pending_payment";
    const labelMap = {
        paid: { label: getTranslation("paid"), bg: "#DCFCE7", color: "#15803D" },
        applied_to_bill: { label: getTranslation("appliedtobill"), bg: "#CCFBF1", color: "#0F766E" },
        pending_payment: { label: getTranslation("Pending Payment"), bg: "#FEF3C7", color: "#B45309" },
        partially_refunded: { label: getTranslation("partiallyrefunded"), bg: "#E0E7FF", color: "#4338CA" },
        refunded: { label: getTranslation("refunded"), bg: "#E0E7FF", color: "#4338CA" },
        forfeited: { label: getTranslation("forfeited"), bg: "#FEE2E2", color: "#B91C1C" },
        not_required: { label: isWaived ? getTranslation("waived") : getTranslation("notrequired"), bg: "#E0F2FE", color: "#0369A1" },
    };
    const badge = labelMap[dep.status] || labelMap.not_required;
    const policy = dep.policySnapshot || {};
    const lowerStatus = String(reservation.status || "").toLowerCase();

    return (
        <View style={styles.card}>
            <View style={[styles.cardTitleRow, styles.depositCardTitleRow]}>
                <View style={styles.depositTitleLeft}>
                    <MaterialIcons name="payments" size={22} color="#0D9488" />
                    <Text style={styles.cardTitle}>{getTranslation("bookingdeposit")}</Text>
                </View>
                <View style={[styles.depositBadge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.depositBadgeText, { color: badge.color }]}>{badge.label}</Text>
                </View>
            </View>

            <Text style={styles.depositAmountText}>
                {isWaived ? getTranslation("waived") : amtStr}
            </Text>

            {dep.paymentMethod ? (
                <Text style={styles.depMetaText}>{getTranslation("method")}: {dep.paymentMethod}{dep.paymentProvider ? ` (${dep.paymentProvider})` : ""}</Text>
            ) : null}
            {dep.transactionRef ? (
                <Text style={styles.depMetaText}>{getTranslation("ref")}: {dep.transactionRef}</Text>
            ) : null}
            {Number(dep.refundedAmount) > 0 ? (
                <Text style={[styles.depMetaText, styles.tealBoldText]}>
                    {getTranslation("refunded")}: {sym}{Number(dep.refundedAmount).toFixed(2)}{dep.refundMethod ? ` (${dep.refundMethod})` : ""}{dep.providerRefundId ? ` · ${dep.providerRefundId}` : ""}
                </Text>
            ) : null}
            {dep.refundStatus === "failed" ? (
                <Text style={[styles.depMetaText, styles.depRefundFailedText]}>
                    {getTranslation("gatewayrefundfailed")}: {dep.refundError || getTranslation("tapretryrefundbelow")}
                </Text>
            ) : null}
            {dep.refundReason ? (
                <Text style={styles.depMetaText}>{isWaived ? getTranslation("waivereason") : getTranslation("note")}: {dep.refundReason}{dep.refundedByName ? ` · ${dep.refundedByName}` : ""}</Text>
            ) : null}
            {policy.freeCancellationHoursBefore != null ? (
                <Text style={styles.depMetaText}>
                    {getTranslation("policy")}: {getTranslation("freecancel")} ≥ {policy.freeCancellationHoursBefore}h
                    {policy.partialRefundHoursBefore != null ? ` · ${policy.partialRefundPercent || 0}% ≥ ${policy.partialRefundHoursBefore}h` : ""}
                </Text>
            ) : null}

            {isPendingPay && !["cancelled", "rejected", "expired", "completed"].includes(lowerStatus) && (
                <View style={styles.depActionRow}>
                    <TouchableOpacity
                        style={[styles.depActionBtn, styles.depActionBtnCollect]}
                        onPress={onOpenCollectModal}
                    >
                        <Text style={styles.depActionBtnText}>{getTranslation("collectcashcard")}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.depActionBtn, styles.depActionBtnPayLink]}
                        onPress={onOpenPayLinkModal}
                    >
                        <Text style={styles.depActionBtnText}>{getTranslation("paylinkqr")}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.depActionBtn, styles.depActionBtnNeutral]}
                        onPress={onOpenWaiveModal}
                    >
                        <Text style={styles.depActionBtnText}>{getTranslation("waivepin")}</Text>
                    </TouchableOpacity>
                </View>
            )}

            {!isPendingPay && dep.required && Number(dep.amount) > 0 && (
                dep.refundStatus === "failed" ||
                (["paid", "partially_refunded", "forfeited"].includes(dep.status) &&
                    Number(dep.refundedAmount || 0) < Number(dep.amount) &&
                    ["cancelled", "rejected", "no show", "noshow"].includes(lowerStatus))
            ) && (
                <View style={styles.depActionRow}>
                    {dep.refundStatus === "failed" && (
                        <TouchableOpacity
                            style={[styles.depActionBtn, styles.depActionBtnRetry]}
                            disabled={isProcessingRefund}
                            onPress={onRetryRefund}
                        >
                            <Text style={styles.depActionBtnText}>{isProcessingRefund ? getTranslation("retrying") : getTranslation("retryrefund")}</Text>
                        </TouchableOpacity>
                    )}
                    {["paid", "partially_refunded", "forfeited"].includes(dep.status) && Number(dep.refundedAmount || 0) < Number(dep.amount) && (
                        <TouchableOpacity
                            style={[styles.depActionBtn, styles.depActionBtnNeutral]}
                            disabled={isProcessingRefund}
                            onPress={() => onOpenGoodwillRefundModal(dep)}
                        >
                            <Text style={styles.depActionBtnText}>{getTranslation("goodwillrefundpin")}</Text>
                        </TouchableOpacity>
                    )}
                </View>
            )}
        </View>
    );
};

export default ReservationDepositCard;
