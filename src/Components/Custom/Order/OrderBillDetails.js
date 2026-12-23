import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "../../../context/translation";
import theme from "../../../styles/theme";
import { formatPrice } from "../../../utils/currencyFormatter";

/**
 * Renders the Order Details Bill Details card matching the User App breakdown
 * (Subtotal, Membership, After Membership, Coupon Discount, Net Subtotal,
 * Before/After-Tax Charges, Taxes card, Round Off, Grand Total, and Refund Banner).
 */
const OrderBillDetails = ({ order, displayPaymentStatus, showLoyaltyBalance = true }) => {
    const { getTranslation } = useTranslation();

    if (!order) return null;

    const getDeduplicatedCharges = (timing) => {
        const rawList = (order?.additionalCharges || [])
            .concat(order?.specialDayCharges || [])
            .filter((c) => c && (c.applicationtiming || timing) === timing);

        const chargeMap = new Map();
        for (const c of rawList) {
            if (!c) continue;
            const name = String(c.name || c.chargename || c.eventname || "").trim();
            if (!name) continue;
            const key = (c.chargeid || c.specialdayid || c.id || c._id || name)
                .toString()
                .toLowerCase();

            if (!chargeMap.has(key)) {
                chargeMap.set(key, c);
            }
        }
        return Array.from(chargeMap.values());
    };

    const beforeTaxCharges = getDeduplicatedCharges("before_tax");
    const afterTaxCharges = getDeduplicatedCharges("after_tax");

    const totalBeforeTaxChargeAmount = beforeTaxCharges.reduce(
        (sum, c) => sum + (Number(c.amount) || 0),
        0
    );

    const orderMembershipObj = order?.membership || null;
    const memberAllowSave = Number(orderMembershipObj?.allowanceSavings || 0);
    const memberPlanSave = Number(orderMembershipObj?.discountamount || 0);
    const membershipDiscountForDisplay =
        Number(
            order?.membershipDiscountAmount ??
            (memberPlanSave + memberAllowSave || 0)
        ) || 0;
    const discountAmountForDisplay =
        Number(order?.discountAmount ?? order?.coupon?.discountamount ?? 0) || 0;
    const loyaltyDiscountForDisplay =
        Number(order?.loyaltyPointsDiscount ?? order?.loyalty?.discountAmount ?? 0) || 0;
    const subtotalForDisplay = Number(
        order?.subtotalprice ?? order?.subtotalPrice ?? 0
    );
    const afterMembershipForDisplay = Math.max(
        0,
        subtotalForDisplay - membershipDiscountForDisplay
    );
    const netSubtotalForDisplay = Math.max(
        0,
        afterMembershipForDisplay - discountAmountForDisplay - loyaltyDiscountForDisplay
    );
    const showMembershipBillRow = membershipDiscountForDisplay > 0;
    const taxableBase = netSubtotalForDisplay + totalBeforeTaxChargeAmount;

    const displayTaxes = (() => {
        let list;
        if (Array.isArray(order.taxes) && order.taxes.length > 0) {
            list = [...order.taxes];
        } else {
            const branch = Array.isArray(order.branchTaxes) ? order.branchTaxes : [];
            const orderType = Array.isArray(order.orderTypeTaxes) ? order.orderTypeTaxes : [];
            const itemLvl = Array.isArray(order.itemTaxes) ? order.itemTaxes : [];
            list = [...branch, ...orderType, ...itemLvl];
        }

        if (list.length === 0 && Array.isArray(order.kotDetails)) {
            const itemTaxMap = new Map();
            for (const kot of order.kotDetails) {
                if (!kot) continue;
                for (const item of Array.isArray(kot.kotItems) ? kot.kotItems : []) {
                    if (!item) continue;
                    const itemTaxesList =
                        Array.isArray(item.appliedTaxes) && item.appliedTaxes.length > 0
                            ? item.appliedTaxes
                            : item.taxes || [];
                    for (const t of itemTaxesList) {
                        if (!t || !t.taxname) continue;
                        const key = t.taxid != null ? String(t.taxid) : String(t.taxname);
                        if (itemTaxMap.has(key)) {
                            const existing = itemTaxMap.get(key);
                            existing.calculatedAmount =
                                (existing.calculatedAmount || 0) +
                                (t.calculatedAmount || t.amount || 0);
                        } else {
                            itemTaxMap.set(key, { ...t });
                        }
                    }
                }
            }
            list = Array.from(itemTaxMap.values());
        } else if (list.length === 0 && Array.isArray(order.items)) {
            const itemTaxMap = new Map();
            for (const item of order.items) {
                if (
                    String(item?.itemStatus || item?.itemstatus || item?.status || "").toLowerCase() ===
                    "cancelled"
                ) {
                    continue;
                }
                const itemTaxesList =
                    Array.isArray(item?.appliedTaxes) && item.appliedTaxes.length > 0
                        ? item.appliedTaxes
                        : item?.taxes || [];
                for (const t of itemTaxesList) {
                    if (!t || !t.taxname) continue;
                    const key = t.taxid != null ? String(t.taxid) : String(t.taxname);
                    if (itemTaxMap.has(key)) {
                        const existing = itemTaxMap.get(key);
                        existing.calculatedAmount =
                            (existing.calculatedAmount || 0) +
                            (t.calculatedAmount || t.amount || 0);
                    } else {
                        itemTaxMap.set(key, { ...t });
                    }
                }
            }
            list = Array.from(itemTaxMap.values());
        }

        const validTaxes = list.filter(
            (t) =>
                t &&
                t.taxname &&
                String(t.taxname).trim() !== "" &&
                String(t.taxcomputation ?? "exclusive").toLowerCase() !== "inclusive"
        );
        const aggregatedMap = new Map();
        for (const t of validTaxes) {
            const key = t.taxid != null ? String(t.taxid) : String(t.taxname);
            if (aggregatedMap.has(key)) {
                const existing = aggregatedMap.get(key);
                if (t.calculatedAmount != null || t.amount != null) {
                    existing.calculatedAmount =
                        Number(existing.calculatedAmount ?? existing.amount ?? 0) +
                        Number(t.calculatedAmount ?? t.amount ?? 0);
                    existing.amount = existing.calculatedAmount;
                }
            } else {
                aggregatedMap.set(key, { ...t });
            }
        }
        return Array.from(aggregatedMap.values());
    })();

    const getTaxAmount = (tax) => {
        if (tax?.calculatedAmount != null && !isNaN(Number(tax.calculatedAmount))) {
            return Number(tax.calculatedAmount);
        }
        if (tax?.amount != null && !isNaN(Number(tax.amount))) {
            return Number(tax.amount);
        }
        const rate = Number(tax.price ?? tax.rate) || 0;
        const isPct = String(tax.taxtype ?? "percentage").toLowerCase() === "percentage";
        return isPct ? (taxableBase * rate) / 100 : rate;
    };

    const calculatedTotalTax = displayTaxes.reduce((sum, t) => sum + getTaxAmount(t), 0);
    const effectiveTotalTax =
        order?.totaltax !== undefined && order?.totaltax !== null && !isNaN(Number(order.totaltax))
            ? Number(order.totaltax)
            : calculatedTotalTax;

    const totalAfterTaxChargeAmount = afterTaxCharges.reduce(
        (sum, c) => sum + (Number(c.amount) || 0),
        0
    );

    const roundoffAmount = Number(order?.roundoff?.roundedAmount ?? order?.roundoffAmount ?? 0);
    const showRoundoff = Boolean(order?.roundoff?.status || roundoffAmount !== 0);

    const displayedGrandTotal =
        order?.totalprice !== undefined &&
            order?.totalprice !== null &&
            !isNaN(Number(order.totalprice))
            ? Number(order.totalprice)
            : taxableBase +
            effectiveTotalTax +
            totalAfterTaxChargeAmount +
            (showRoundoff ? roundoffAmount : 0);

    const reservationDepositApplied = Number(order?.reservationDepositApplied || 0) || 0;
    const hasReservationDeposit = reservationDepositApplied > 0;
    const depositBalanceDue =
        order?.balanceDue != null && !isNaN(Number(order.balanceDue))
            ? Math.max(0, Number(order.balanceDue))
            : Math.max(0, displayedGrandTotal - reservationDepositApplied);

    const currentPayStatus = String(
        displayPaymentStatus || order?.paymentstatus || order?.paymentStatus || ""
    ).toLowerCase();
    const isPaidOrRefunded = currentPayStatus === "paid" || currentPayStatus === "refunded";
    const refundAmt = isPaidOrRefunded
        ? Number(order?.refundAmount ?? order?.refundamount ?? 0) > 0
            ? Number(order?.refundAmount ?? order?.refundamount)
            : currentPayStatus === "refunded"
                ? Number(displayedGrandTotal || order?.totalprice || order?.totalPrice || 0)
                : 0
        : 0;
    const hasRefund = isPaidOrRefunded && refundAmt > 0;
    const refundList = Array.isArray(order?.refundDetails)
        ? order.refundDetails
        : Array.isArray(order?.refunddetails)
            ? order.refunddetails
            : [];
    const refundItemNames = refundList
        .filter((r) => r && (r.itemname || r.name))
        .map((r) => `${r.itemname || r.name} (x${r.qty || r.quantity || 1})`);

    const gcPaid = Number(order?.giftCardPaidAmount ?? order?.splitPaymentSummary?.giftCardPaidAmount ?? 0) || 0;
    const walPaid = Number(order?.walletPaidAmount ?? order?.splitPaymentSummary?.walletPaidAmount ?? 0) || 0;
    const remPaid = Number(order?.remainingPaidAmount ?? order?.splitPaymentSummary?.remainingPaidAmount ?? 0) || 0;
    const remMethod = order?.remainingPaymentMethod ?? order?.splitPaymentSummary?.remainingPaymentMethod ?? "";
    const cbEarned = Number(order?.cashback?.cashbackAmount ?? order?.cashbackEarnedAmount ?? 0) || 0;
    const hasTenderRows = gcPaid > 0 || walPaid > 0;
    const hasRemainingSplit = hasTenderRows && remPaid > 0;
    const hasPaymentSummary = hasTenderRows || cbEarned > 0;

    const fmt = (amount) =>
        formatPrice(
            amount,
            order?.currencysymbol,
            order?.currencyposition,
            order?.thousandseparator,
            order?.decimalseparator,
            order?.decimal
        );

    const renderChargeRow = (chg, keyPrefix, index) => {
        const rawVal = chg.chargevalue ?? chg.val ?? chg.value;
        const valLabel =
            rawVal != null && rawVal !== ""
                ? chg.chargetype === "percentage"
                    ? `(${rawVal}%)`
                    : chg.chargetype === "fixed"
                        ? `(${fmt(rawVal)})`
                        : `(${rawVal})`
                : "";
        return (
            <View key={`${keyPrefix}-${index}`} style={styles.summaryRow}>
                <View style={styles.billLabelWithBadge}>
                    <Text style={styles.detailChargeLabel}>
                        {chg.name || chg.chargename || chg.eventname}
                    </Text>
                    {valLabel ? (
                        <View style={styles.rateBadgePill}>
                            <Text style={styles.rateBadgeText}>{valLabel}</Text>
                        </View>
                    ) : null}
                </View>
                <Text style={styles.detailChargeValue}>{fmt(chg.amount)}</Text>
            </View>
        );
    };

    return (
        <>
            <Text style={styles.sectionTitle}>{getTranslation("billdetails")}</Text>
            <View style={styles.sectionContainer}>
                <LinearGradient
                    colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.cardTopAccent}
                />

                <View style={styles.billDetailsContainer}>
                    {/* Subtotal */}
                    <View style={styles.summaryRow}>
                        <Text style={styles.summaryLabel}>{getTranslation("subtotal")}</Text>
                        <Text style={styles.summaryValue}>{fmt(subtotalForDisplay)}</Text>
                    </View>

                    {/* Membership Discount */}
                    {showMembershipBillRow && (
                        <>
                            <View style={styles.summaryRow}>
                                <View style={styles.billLabelWithBadge}>
                                    <Text style={styles.discountRowLabel}>
                                        {getTranslation("membership")}
                                    </Text>
                                    {orderMembershipObj?.memberCode ||
                                        orderMembershipObj?.planName ||
                                        orderMembershipObj?.planname ? (
                                        <View style={styles.rateBadgePill}>
                                            <Text style={styles.rateBadgeText}>
                                                {orderMembershipObj?.memberCode
                                                    ? `(${orderMembershipObj.badgeText || orderMembershipObj.planName || orderMembershipObj.planname || getTranslation("vip")} · ${orderMembershipObj.memberCode})`
                                                    : `(${orderMembershipObj.planName || orderMembershipObj.planname})`}
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>
                                <Text style={styles.discountRowValue}>
                                    {`- ${fmt(membershipDiscountForDisplay)}`}
                                </Text>
                            </View>
                            {memberAllowSave > 0 && memberPlanSave > 0 && (
                                <Text style={styles.membershipBreakdownSubtext}>
                                    {getTranslation("freeitems")} {fmt(memberAllowSave)} ·{" "}
                                    {getTranslation("plan")} {fmt(memberPlanSave)}
                                </Text>
                            )}
                            {membershipDiscountForDisplay > 0 && discountAmountForDisplay > 0 && (
                                <View style={styles.summaryRow}>
                                    <Text style={styles.afterDiscountLabel}>
                                        {getTranslation("aftermembership")}
                                    </Text>
                                    <Text style={styles.afterDiscountValue}>
                                        {fmt(afterMembershipForDisplay)}
                                    </Text>
                                </View>
                            )}
                        </>
                    )}

                    {/* Coupon Discount */}
                    {discountAmountForDisplay > 0 && (
                        <View style={styles.summaryRow}>
                            <View style={styles.billLabelWithBadge}>
                                <Text style={styles.discountRowLabel}>
                                    {getTranslation("discount")}
                                </Text>
                                {order?.coupon?.couponcode ? (
                                    <View style={styles.rateBadgePill}>
                                        <Text style={styles.rateBadgeText}>
                                            ({order.coupon.couponcode}
                                            {String(order.coupon.discounttype || "").toLowerCase() ===
                                                "percentage" &&
                                                Number(order.coupon.discountvalue) > 0
                                                ? ` · ${order.coupon.discountvalue}%`
                                                : ""}
                                            )
                                        </Text>
                                    </View>
                                ) : null}
                            </View>
                            <Text style={styles.discountRowValue}>
                                - {fmt(discountAmountForDisplay)}
                            </Text>
                        </View>
                    )}

                    {/* Loyalty Points Discount */}
                    {loyaltyDiscountForDisplay > 0 && (
                        <View style={styles.summaryRow}>
                            <Text style={[styles.discountRowLabel, styles.loyaltyDiscountText]}>
                                {getTranslation("loyaltypointsdiscount")}
                                {order?.loyalty?.pointsRedeemed > 0
                                    ? ` (${order.loyalty.pointsRedeemed} ${getTranslation("loyaltypointsabbr")})`
                                    : ""}
                            </Text>
                            <Text style={[styles.discountRowValue, styles.loyaltyDiscountText]}>
                                - {fmt(loyaltyDiscountForDisplay)}
                            </Text>
                        </View>
                    )}

                    {/* Net Subtotal */}
                    {(membershipDiscountForDisplay > 0 || discountAmountForDisplay > 0 || loyaltyDiscountForDisplay > 0) && (
                        <View style={styles.summaryRow}>
                            <Text style={styles.netSubtotalLabel}>
                                {getTranslation("netsubtotal")}
                            </Text>
                            <Text style={styles.netSubtotalValue}>
                                {fmt(netSubtotalForDisplay)}
                            </Text>
                        </View>
                    )}

                    {/* Before-Tax Charges */}
                    {beforeTaxCharges.map((chg, idx) => renderChargeRow(chg, "before", idx))}

                    {/* Exclusive Taxes */}
                    {displayTaxes.length > 0 && (
                        <View style={styles.taxesSection}>
                            <View style={styles.taxCard}>
                                <View style={styles.taxCardHeader}>
                                    <Text style={styles.taxCardTitle}>{getTranslation("taxes")}</Text>
                                    {displayTaxes.length > 1 && (
                                        <View style={styles.taxCardBadge}>
                                            <Text style={styles.taxCardBadgeText}>
                                                {displayTaxes.length} {getTranslation("taxes")}
                                            </Text>
                                        </View>
                                    )}
                                </View>
                                <View style={styles.taxCardItems}>
                                    {displayTaxes.map((tax, index) => {
                                        const taxPrice = getTaxAmount(tax);
                                        const rateText =
                                            tax.taxtype === "percentage"
                                                ? `(${tax.price ?? tax.rate}%)`
                                                : tax.taxtype === "fixed"
                                                    ? `(${fmt(tax.price ?? tax.rate)})`
                                                    : "";
                                        return (
                                            <View key={`tax-${index}`} style={styles.taxRow}>
                                                <View style={styles.taxLabelContent}>
                                                    <Text style={styles.taxBullet}>+</Text>
                                                    <Text style={styles.taxsummaryLabel}>
                                                        {tax.taxname}
                                                    </Text>
                                                    {rateText ? (
                                                        <Text style={styles.taxTypeLabel}>
                                                            {rateText}
                                                        </Text>
                                                    ) : null}
                                                </View>
                                                <Text style={styles.taxsummaryValue}>
                                                    {fmt(taxPrice)}
                                                </Text>
                                            </View>
                                        );
                                    })}
                                </View>
                                {displayTaxes.length > 1 && (
                                    <View style={styles.taxCardTotalRow}>
                                        <Text style={styles.summaryLabelBold}>
                                            {getTranslation("totaltax")}
                                        </Text>
                                        <Text style={styles.summaryValueBold}>
                                            {fmt(effectiveTotalTax)}
                                        </Text>
                                    </View>
                                )}
                            </View>
                        </View>
                    )}

                    {/* After-Tax Charges */}
                    {afterTaxCharges.map((chg, idx) => renderChargeRow(chg, "after", idx))}

                    {/* Round Off */}
                    {showRoundoff && (
                        <View style={styles.summaryRow}>
                            <Text style={styles.detailChargeLabel}>
                                {getTranslation("roundoff")}
                            </Text>
                            <Text style={styles.detailChargeValue}>
                                {roundoffAmount > 0
                                    ? `+${fmt(roundoffAmount)}`
                                    : roundoffAmount < 0
                                        ? `-${fmt(Math.abs(roundoffAmount))}`
                                        : fmt(0)}
                            </Text>
                        </View>
                    )}
                </View>

                <View style={styles.totalDivider} />

                <View style={[styles.totalContainer, (hasRefund || hasPaymentSummary) && styles.totalContainerHasRefund]}>
                    <View style={styles.finalTotalRow}>
                        <View style={styles.totalLabelContainer}>
                            <MaterialIcons
                                name="account-balance-wallet"
                                size={20}
                                color={theme.colors.success}
                            />
                            <Text style={styles.totalsummaryLabel}>
                                {getTranslation("grandtotal")}
                            </Text>
                        </View>
                        <Text style={styles.detailTotal}>{fmt(displayedGrandTotal)}</Text>
                    </View>
                </View>

                {hasPaymentSummary && (() => {
                    const remLower = String(remMethod || "").trim().toLowerCase();
                    const remLabel = ["cash", "online", "razorpay", "stripe", "paypal"].includes(remLower)
                        ? getTranslation(remLower)
                        : (remMethod || getTranslation("remainingpaid"));
                    return (
                        <View style={[styles.paymentSummaryCard, hasRefund && styles.paymentSummaryCardHasRefund]}>
                            <View style={styles.paymentSummaryHeader}>
                                <View style={styles.paymentSummaryIconWrap}>
                                    <MaterialIcons name="payments" size={16} color="#028802" />
                                </View>
                                <Text style={styles.paymentSummaryTitle}>
                                    {getTranslation("paymentsummary")}
                                </Text>
                            </View>

                            <View style={styles.paymentSummaryRows}>
                                {gcPaid > 0 && (
                                    <View style={styles.paymentSummaryRow}>
                                        <View style={styles.paymentSummaryLabelRow}>
                                            <MaterialIcons name="card-giftcard" size={15} color="#028802" />
                                            <Text style={styles.paymentSummaryLabel}>{getTranslation("giftcardpaid")}</Text>
                                        </View>
                                        <Text style={styles.paymentSummaryDeductionValue}>
                                            - {fmt(gcPaid)}
                                        </Text>
                                    </View>
                                )}
                                {walPaid > 0 && (
                                    <View style={styles.paymentSummaryRow}>
                                        <View style={styles.paymentSummaryLabelRow}>
                                            <MaterialIcons name="account-balance-wallet" size={15} color="#028802" />
                                            <Text style={styles.paymentSummaryLabel}>{getTranslation("walletpaid")}</Text>
                                        </View>
                                        <Text style={styles.paymentSummaryDeductionValue}>
                                            - {fmt(walPaid)}
                                        </Text>
                                    </View>
                                )}
                                {hasRemainingSplit && (
                                    <View style={[styles.paymentSummaryRow, styles.paymentSummaryRowDividerTop]}>
                                        <View style={styles.paymentSummaryLabelRow}>
                                            <MaterialIcons name="payments" size={15} color="#0F172A" />
                                            <Text style={styles.paymentSummaryRemainingLabel}>{remLabel}</Text>
                                        </View>
                                        <Text style={styles.paymentSummaryRemainingValue}>
                                            {fmt(remPaid)}
                                        </Text>
                                    </View>
                                )}
                                {cbEarned > 0 && (
                                    <View
                                        style={[
                                            styles.paymentSummaryRow,
                                            (hasTenderRows || hasRemainingSplit) && styles.paymentSummaryRowDividerTop,
                                        ]}
                                    >
                                        <View style={styles.paymentSummaryLabelRow}>
                                            <MaterialIcons name="account-balance-wallet" size={15} color="#15803D" />
                                            <Text style={styles.paymentSummaryCashbackText}>
                                                {getTranslation("cashbackearned")}
                                            </Text>
                                        </View>
                                        <Text style={styles.paymentSummaryCashbackText}>
                                            +{fmt(cbEarned)} ({getTranslation("addedtowallet")})
                                        </Text>
                                    </View>
                                )}
                            </View>
                        </View>
                    );
                })()}

                {(() => {
                    const loyalty = order?.loyalty;
                    if (!loyalty) return null;
                    const pointsRedeemed = Number(loyalty.pointsRedeemed || 0);
                    const pointsEarned = Number(loyalty.pointsEarned || 0);
                    const hasBalance = showLoyaltyBalance && loyalty.availablePointsAfter != null;
                    if (pointsEarned <= 0 && pointsRedeemed <= 0 && !hasBalance) return null;
                    const hasActivity = pointsEarned > 0 || pointsRedeemed > 0;
                    const ptsAbbr = getTranslation("loyaltypointsabbr");

                    return (
                        <View style={styles.loyaltyCard}>
                            {pointsRedeemed > 0 && (
                                <View style={styles.loyaltyRow}>
                                    <View style={styles.loyaltyLabelGroup}>
                                        <View style={[styles.loyaltyIconWrap, styles.loyaltyIconAmber]}>
                                            <MaterialIcons name="redeem" size={16} color="#B45309" />
                                        </View>
                                        <Text style={styles.loyaltyLabel}>
                                            {getTranslation("loyaltypointsredeemed")}
                                        </Text>
                                    </View>
                                    <Text style={styles.loyaltyRedeemedValue}>
                                        -{pointsRedeemed} {ptsAbbr}
                                    </Text>
                                </View>
                            )}
                            {pointsEarned > 0 && (
                                <View style={styles.loyaltyRow}>
                                    <View style={styles.loyaltyLabelGroup}>
                                        <View style={[styles.loyaltyIconWrap, styles.loyaltyIconGreen]}>
                                            <MaterialIcons name="stars" size={16} color="#15803D" />
                                        </View>
                                        <Text style={styles.loyaltyEarnedLabel}>
                                            {getTranslation("loyaltypointsearned")}
                                        </Text>
                                    </View>
                                    <View style={styles.loyaltyEarnedBadge}>
                                        <Text style={styles.loyaltyEarnedBadgeText}>
                                            +{pointsEarned} {ptsAbbr}
                                        </Text>
                                    </View>
                                </View>
                            )}
                            {hasBalance && (
                                <View style={[styles.loyaltyRow, hasActivity && styles.loyaltyBalanceRow]}>
                                    <View style={styles.loyaltyLabelGroup}>
                                        <View style={[styles.loyaltyIconWrap, styles.loyaltyIconAmber]}>
                                            <MaterialIcons name="loyalty" size={16} color="#B45309" />
                                        </View>
                                        <Text style={styles.loyaltyBalanceLabel}>
                                            {getTranslation("loyaltyupdatedbalance")}
                                        </Text>
                                    </View>
                                    <Text style={styles.loyaltyBalanceValue}>
                                        {loyalty.availablePointsAfter} {ptsAbbr}
                                    </Text>
                                </View>
                            )}
                        </View>
                    );
                })()}

                {hasReservationDeposit && (
                    <View style={styles.depositDeductionCard}>
                        <View style={styles.depositRow}>
                            <Text style={styles.depositLabel}>
                                {getTranslation("advancebookingdepositapplied")}
                                {order?.linkedReservationId ? ` (#${order.linkedReservationId})` : ""}
                            </Text>
                            <Text style={styles.depositValue}>- {fmt(reservationDepositApplied)}</Text>
                        </View>
                        <View style={styles.balanceRow}>
                            <Text style={styles.balanceLabel}>{getTranslation("balancedue")}</Text>
                            <Text style={styles.balanceValue}>{fmt(depositBalanceDue)}</Text>
                        </View>
                    </View>
                )}

                {/* Refund Amount Banner */}
                {hasRefund && (
                    <LinearGradient
                        colors={["#fff1f2", "#ffe4e6"]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.billRefundBanner}
                    >
                        <View style={styles.refundLabelContainer}>
                            <View style={styles.refundIconWrap}>
                                <MaterialIcons name="currency-exchange" size={18} color="#e11d48" />
                            </View>
                            <View style={styles.refundTextGroup}>
                                <Text style={styles.refundTitle}>
                                    {getTranslation("refundamount")}
                                </Text>
                                {refundItemNames.length > 0 && (
                                    <Text style={styles.refundSubtitle} numberOfLines={2}>
                                        {refundItemNames.join(", ")}
                                    </Text>
                                )}
                            </View>
                        </View>
                        <Text style={styles.refundValue}>{fmt(refundAmt)}</Text>
                    </LinearGradient>
                )}
            </View>
        </>
    );
};

const styles = StyleSheet.create({
    sectionTitle: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        marginBottom: theme.spacing.sm,
        paddingHorizontal: theme.spacing.xs,
    },
    loyaltyDiscountText: {
        color: "#D97706",
    },
    sectionContainer: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        marginBottom: theme.spacing.base,
        overflow: "hidden",
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        ...theme.shadows.large,
    },
    cardTopAccent: {
        height: 4,
        width: "100%",
    },
    billDetailsContainer: {
        paddingHorizontal: theme.spacing.base,
        paddingTop: theme.spacing.base,
        paddingBottom: theme.spacing.sm,
        gap: theme.spacing.sm,
    },
    summaryRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },
    summaryLabel: {
        fontSize: theme.fontSizes.md,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.bold,
    },
    summaryValue: {
        fontSize: theme.fontSizes.md,
        color: "#0F172A",
        fontWeight: theme.fontWeights.extrabold,
    },
    billLabelWithBadge: {
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 6,
        flex: 1,
        marginRight: 8,
    },
    rateBadgePill: {
        backgroundColor: "#F1F5F9",
        borderRadius: 6,
        paddingHorizontal: 7,
        paddingVertical: 2,
    },
    rateBadgeText: {
        fontSize: 11.5,
        fontWeight: "700",
        color: "#64748B",
    },
    discountRowLabel: {
        fontSize: 14,
        color: "#028802",
        fontWeight: "700",
    },
    discountRowValue: {
        fontSize: 14,
        color: "#028802",
        fontWeight: "800",
    },
    membershipBreakdownSubtext: {
        fontSize: 12,
        color: "#64748B",
        marginTop: -4,
    },
    afterDiscountLabel: {
        fontSize: 13,
        color: "#64748B",
        fontWeight: "500",
    },
    afterDiscountValue: {
        fontSize: 13,
        color: "#475569",
        fontWeight: "600",
    },
    netSubtotalLabel: {
        fontSize: 13.5,
        color: "#475569",
        fontWeight: "600",
    },
    netSubtotalValue: {
        fontSize: 13.5,
        color: "#1E293B",
        fontWeight: "700",
    },
    detailChargeLabel: {
        fontSize: 14,
        color: "#475569",
        fontWeight: "500",
    },
    detailChargeValue: {
        fontSize: 14,
        color: "#0F172A",
        fontWeight: "700",
    },
    summaryLabelBold: {
        fontSize: 13.5,
        fontWeight: "700",
        color: "#334155",
    },
    summaryValueBold: {
        fontSize: 13.5,
        fontWeight: "700",
        color: "#0F172A",
    },
    taxesSection: {
        gap: theme.spacing.sm,
    },
    taxCard: {
        backgroundColor: "#F8FAFC",
        borderRadius: 10,
        borderWidth: 1,
        borderColor: "#E2E8F0",
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 6,
    },
    taxCardHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },
    taxCardTitle: {
        fontSize: 11.5,
        fontWeight: "800",
        color: "#64748B",
        textTransform: "uppercase",
        letterSpacing: 0.5,
    },
    taxCardBadge: {
        backgroundColor: "#E2E8F0",
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
    },
    taxCardBadgeText: {
        fontSize: 10.5,
        fontWeight: "700",
        color: "#475569",
    },
    taxCardItems: {
        gap: 4,
    },
    taxRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },
    taxLabelContent: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 5,
        marginRight: theme.spacing.sm,
    },
    taxBullet: {
        fontSize: 13,
        fontWeight: "700",
        color: "#64748B",
    },
    taxsummaryLabel: {
        fontSize: 13.5,
        color: "#475569",
        fontWeight: "500",
    },
    taxTypeLabel: {
        fontSize: 12.5,
        color: "#64748B",
        fontWeight: "500",
    },
    taxsummaryValue: {
        fontSize: 13.5,
        color: "#0F172A",
        fontWeight: "700",
    },
    taxCardTotalRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        borderTopWidth: 1,
        borderTopColor: "#E2E8F0",
        paddingTop: 6,
        marginTop: 2,
    },
    totalDivider: {
        height: 1.5,
        backgroundColor: theme.colors.borderLight,
        marginTop: theme.spacing.sm,
        marginBottom: theme.spacing.sm,
        marginHorizontal: theme.spacing.base,
    },
    totalContainer: {
        marginHorizontal: theme.spacing.base,
        marginBottom: theme.spacing.base,
        borderRadius: theme.borderRadius.lg,
        backgroundColor: theme.colors.success + "10",
        paddingHorizontal: theme.spacing.sm + 1,
        paddingVertical: theme.spacing.sm + 1,
        borderWidth: 2,
        borderColor: theme.colors.success + "40",
    },
    totalContainerHasRefund: {
        marginBottom: theme.spacing.sm,
    },
    finalTotalRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },
    totalLabelContainer: {
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.sm + 2,
    },
    totalsummaryLabel: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.extrabold,
        textTransform: "uppercase",
        letterSpacing: 1,
    },
    detailTotal: {
        fontSize: theme.fontSizes.xl,
        color: theme.colors.success,
        fontWeight: theme.fontWeights.extrabold,
        letterSpacing: 0,
    },
    billRefundBanner: {
        marginHorizontal: theme.spacing.base,
        marginBottom: theme.spacing.base,
        paddingHorizontal: theme.spacing.base,
        paddingVertical: theme.spacing.sm + 4,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: "#fecdd3",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        shadowColor: "#e11d48",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 3,
        elevation: 1,
    },
    refundLabelContainer: {
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.sm + 2,
        flex: 1,
        marginRight: theme.spacing.sm,
    },
    refundIconWrap: {
        width: 34,
        height: 34,
        borderRadius: 8,
        backgroundColor: "#ffe4e6",
        justifyContent: "center",
        alignItems: "center",
    },
    refundTextGroup: {
        flex: 1,
        gap: 2,
    },
    refundTitle: {
        color: "#9f1239",
        fontWeight: theme.fontWeights.extrabold,
        fontSize: theme.fontSizes.sm + 1,
        letterSpacing: -0.2,
    },
    refundSubtitle: {
        fontSize: theme.fontSizes.xs,
        color: "#be123c",
        fontWeight: theme.fontWeights.medium,
    },
    refundValue: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.extrabold,
        color: "#e11d48",
        letterSpacing: -0.2,
        textAlign: "right",
    },
    depositDeductionCard: {
        marginHorizontal: theme.spacing.base,
        marginBottom: theme.spacing.base,
        paddingHorizontal: theme.spacing.base,
        paddingVertical: theme.spacing.sm + 4,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: "#99F6E4",
        backgroundColor: "#F0FDFA",
        gap: 6,
    },
    depositRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },
    depositLabel: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.semibold,
        color: "#0F766E",
        flex: 1,
        marginRight: 8,
    },
    depositValue: {
        fontSize: theme.fontSizes.sm + 1,
        fontWeight: theme.fontWeights.bold,
        color: "#0F766E",
    },
    balanceRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingTop: 6,
        borderTopWidth: 1,
        borderTopColor: "#99F6E4",
    },
    balanceLabel: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.extrabold,
        color: "#0F172A",
    },
    balanceValue: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.extrabold,
        color: "#0F172A",
    },
    loyaltyCard: {
        marginHorizontal: theme.spacing.base,
        marginBottom: theme.spacing.base,
        paddingHorizontal: theme.spacing.base,
        paddingVertical: theme.spacing.sm + 4,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: "#FDE68A",
        backgroundColor: "#FFFBEB",
        gap: 8,
    },
    loyaltyRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 8,
    },
    loyaltyLabelGroup: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    loyaltyIconWrap: {
        width: 28,
        height: 28,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
    },
    loyaltyIconAmber: {
        backgroundColor: "#FEF3C7",
    },
    loyaltyIconGreen: {
        backgroundColor: "#DCFCE7",
    },
    loyaltyLabel: {
        flex: 1,
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.semibold,
        color: "#92400E",
    },
    loyaltyEarnedLabel: {
        flex: 1,
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.bold,
        color: "#166534",
    },
    loyaltyRedeemedValue: {
        fontSize: theme.fontSizes.sm + 1,
        fontWeight: theme.fontWeights.bold,
        color: "#92400E",
    },
    loyaltyEarnedBadge: {
        backgroundColor: "#DCFCE7",
        borderWidth: 1,
        borderColor: "#86EFAC",
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 3,
    },
    loyaltyEarnedBadgeText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.extrabold,
        color: "#15803D",
    },
    loyaltyBalanceRow: {
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: "#FDE68A",
    },
    loyaltyBalanceLabel: {
        flex: 1,
        fontSize: theme.fontSizes.sm + 1,
        fontWeight: theme.fontWeights.bold,
        color: "#78350F",
    },
    loyaltyBalanceValue: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.extrabold,
        color: "#92400E",
    },
    paymentSummaryCard: {
        marginHorizontal: theme.spacing.base,
        marginBottom: theme.spacing.base,
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm + 4,
        borderRadius: theme.borderRadius.lg,
        backgroundColor: "#F8FAFC",
        borderWidth: 1,
        borderColor: "#E2E8F0",
        gap: 9,
    },
    paymentSummaryCardHasRefund: {
        marginBottom: theme.spacing.sm,
    },
    paymentSummaryHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: "#CBD5E1",
    },
    paymentSummaryIconWrap: {
        width: 28,
        height: 28,
        borderRadius: 8,
        backgroundColor: "#DCFCE7",
        justifyContent: "center",
        alignItems: "center",
    },
    paymentSummaryTitle: {
        fontSize: 13.5,
        fontWeight: "700",
        color: "#0F172A",
    },
    paymentSummaryRows: {
        gap: 8,
    },
    paymentSummaryRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
    },
    paymentSummaryRowDividerTop: {
        marginTop: 2,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: "#CBD5E1",
    },
    paymentSummaryLabelRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        flex: 1,
    },
    paymentSummaryLabel: {
        fontSize: 13,
        fontWeight: "500",
        color: "#475569",
        flexShrink: 1,
    },
    paymentSummaryDeductionValue: {
        fontSize: 13,
        fontWeight: "700",
        color: "#028802",
    },
    paymentSummaryRemainingLabel: {
        fontSize: 13,
        fontWeight: "700",
        color: "#0F172A",
        flexShrink: 1,
    },
    paymentSummaryRemainingValue: {
        fontSize: 13.5,
        fontWeight: "800",
        color: "#0F172A",
    },
    paymentSummaryCashbackText: {
        fontSize: 13,
        fontWeight: "700",
        color: "#15803D",
        flexShrink: 1,
    },
});

export default OrderBillDetails;