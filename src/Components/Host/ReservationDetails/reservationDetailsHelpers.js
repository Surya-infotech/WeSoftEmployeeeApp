export const getStatusColor = (status) => {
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

const TABLE_ASSIGNMENT_LOG_REGEX = /^(.*?)\s*\(Table\s+(.+?)\s*->\s*(.+?)\)\s*$/i;
const DEPOSIT_PAID_LOG_REGEX = /^(.*?)\s*\(Deposit Paid\s*·\s*(.+?)\)\s*$/i;
const DEPOSIT_DESK_LOG_REGEX = /^(.*?)\s*\(Deposit Paid at Desk\s*\((.+?)\)\)\s*$/i;
const DEPOSIT_WAIVED_LOG_REGEX = /^(.*?)\s*\(Deposit Waived by\s+(.+?)(?:\s*(?:·\s*(.+?)|\(Reason:\s*(.+?)\)))?\)\s*$/i;
const DEPOSIT_REFUNDED_LOG_REGEX = /^(.*?)\s*\(Deposit Refunded:\s*(.+?)\)\s*$/i;
const DEPOSIT_REFUND_FAILED_LOG_REGEX = /^(.*?)\s*\(Deposit Refund Failed\s*-\s*(.+?)\)\s*$/i;
const DEPOSIT_FORFEITED_LOG_REGEX = /^(.*?)\s*\(Deposit Forfeited\)\s*$/i;
const DEPOSIT_PENDING_LINK_LOG_REGEX = /^(.*?)\s*\(Pending Deposit Payment Link\)\s*$/i;
const DEPOSIT_APPLIED_LOG_REGEX = /^(.*?)\s*\(Deposit Applied to Order\s*#?(.+?)\)\s*$/i;
const DEPOSIT_RESTORED_LOG_REGEX = /^(.*?)\s*\(Deposit Restored:\s*(.+?)\)\s*$/i;
const GENERIC_PAREN_LOG_REGEX = /^([^(]+?)\s*\((.+)\)\s*$/;
const KNOWN_PAYMENT_METHODS = new Set(["cash", "card", "online", "razorpay", "stripe", "paypal"]);

export const parseReservationStatusLog = (rawStatus) => {
    const statusText = String(rawStatus || "").trim();
    if (!statusText) return { kind: "plain", baseStatus: "" };

    const tableMatch = statusText.match(TABLE_ASSIGNMENT_LOG_REGEX);
    if (tableMatch) {
        return {
            kind: "table",
            baseStatus: tableMatch[1].trim(),
            prevTable: tableMatch[2].trim(),
            nextTable: tableMatch[3].trim(),
        };
    }

    const deskMatch = statusText.match(DEPOSIT_DESK_LOG_REGEX);
    if (deskMatch) {
        return {
            kind: "deposit_desk",
            baseStatus: deskMatch[1].trim(),
            method: deskMatch[2].trim(),
        };
    }

    const paidMatch = statusText.match(DEPOSIT_PAID_LOG_REGEX);
    if (paidMatch) {
        return {
            kind: "deposit_paid",
            baseStatus: paidMatch[1].trim(),
            method: paidMatch[2].trim(),
        };
    }

    const waivedMatch = statusText.match(DEPOSIT_WAIVED_LOG_REGEX);
    if (waivedMatch) {
        return {
            kind: "deposit_waived",
            baseStatus: waivedMatch[1].trim(),
            managerName: waivedMatch[2].trim(),
            reason: (waivedMatch[3] || waivedMatch[4] || "").trim(),
        };
    }

    const refundedMatch = statusText.match(DEPOSIT_REFUNDED_LOG_REGEX);
    if (refundedMatch) {
        return {
            kind: "deposit_refunded",
            baseStatus: refundedMatch[1].trim(),
            detail: refundedMatch[2].trim(),
        };
    }

    const refundFailedMatch = statusText.match(DEPOSIT_REFUND_FAILED_LOG_REGEX);
    if (refundFailedMatch) {
        return {
            kind: "deposit_refund_failed",
            baseStatus: refundFailedMatch[1].trim(),
            reason: refundFailedMatch[2].trim(),
        };
    }

    const forfeitedMatch = statusText.match(DEPOSIT_FORFEITED_LOG_REGEX);
    if (forfeitedMatch) {
        return { kind: "deposit_forfeited", baseStatus: forfeitedMatch[1].trim() };
    }

    const pendingLinkMatch = statusText.match(DEPOSIT_PENDING_LINK_LOG_REGEX);
    if (pendingLinkMatch) {
        return { kind: "deposit_pending_link", baseStatus: pendingLinkMatch[1].trim() };
    }

    const appliedMatch = statusText.match(DEPOSIT_APPLIED_LOG_REGEX);
    if (appliedMatch) {
        return {
            kind: "deposit_applied",
            baseStatus: appliedMatch[1].trim(),
            orderRef: appliedMatch[2].trim(),
        };
    }

    const restoredMatch = statusText.match(DEPOSIT_RESTORED_LOG_REGEX);
    if (restoredMatch) {
        return {
            kind: "deposit_restored",
            baseStatus: restoredMatch[1].trim(),
            detail: restoredMatch[2].trim(),
        };
    }

    const genericMatch = statusText.match(GENERIC_PAREN_LOG_REGEX);
    if (genericMatch) {
        return {
            kind: "generic",
            baseStatus: genericMatch[1].trim(),
            detail: genericMatch[2].trim(),
        };
    }

    return { kind: "plain", baseStatus: statusText };
};

const formatTableAssignmentLabel = (label, getTranslation) => (
    label?.toLowerCase() === "unassigned" ? getTranslation("unassigned") : label
);

const formatPaymentMethodLabel = (method, getTranslation) => {
    const clean = String(method || "").trim();
    if (!clean) return "";
    return KNOWN_PAYMENT_METHODS.has(clean.toLowerCase()) ? getTranslation(clean) : clean;
};

export const formatStatusLogLabel = (rawStatus, getTranslation) => {
    const parsed = parseReservationStatusLog(rawStatus);
    if (!parsed.baseStatus) return "";
    const translatedStatus = getTranslation(parsed.baseStatus);

    switch (parsed.kind) {
        case "table": {
            const prevLabel = formatTableAssignmentLabel(parsed.prevTable, getTranslation);
            const nextLabel = formatTableAssignmentLabel(parsed.nextTable, getTranslation);
            return `${translatedStatus} (${getTranslation("table")} ${prevLabel} -> ${nextLabel})`;
        }
        case "deposit_paid": {
            const methodLabel = formatPaymentMethodLabel(parsed.method, getTranslation);
            return `${translatedStatus} (${getTranslation("depositpaid")} · ${methodLabel})`;
        }
        case "deposit_desk": {
            const methodLabel = formatPaymentMethodLabel(parsed.method, getTranslation);
            return `${translatedStatus} (${getTranslation("depositpaidatdesk")} (${methodLabel}))`;
        }
        case "deposit_waived":
            return `${translatedStatus} (${getTranslation("depositwaivedby")} ${parsed.managerName}${parsed.reason ? ` · ${parsed.reason}` : ""})`;
        case "deposit_refunded":
            return `${translatedStatus} (${getTranslation("depositrefunded")}: ${parsed.detail})`;
        case "deposit_refund_failed":
            return `${translatedStatus} (${getTranslation("depositrefundfailed")} - ${parsed.reason})`;
        case "deposit_forfeited":
            return `${translatedStatus} (${getTranslation("depositforfeited")})`;
        case "deposit_pending_link":
            return `${translatedStatus} (${getTranslation("pendingdepositlink")})`;
        case "deposit_applied":
            return `${translatedStatus} (${getTranslation("depositappliedtoorder")} #${parsed.orderRef})`;
        case "deposit_restored":
            return `${translatedStatus} (${getTranslation("depositrestored")}: ${parsed.detail})`;
        case "generic":
            return `${translatedStatus} (${parsed.detail})`;
        default:
            return translatedStatus;
    }
};
