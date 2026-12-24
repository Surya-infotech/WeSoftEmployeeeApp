import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import { useCurrency } from '../../../hooks/useCurrency';
import theme from '../../../styles/theme';
import { showToast } from '../../Custom/Toast';

const BillSection = ({
    overallTotal,
    discountAmount = 0,
    coupon = null,
    appliedCoupon = null,
    membershipDiscountAmount = 0,
    appliedMembership = null,
    billingSummary = null,
    beforeTaxCharges = [],
    taxes = [],
    totalExclusiveTax = 0,
    afterTaxCharges = [],
    roundoff = { status: false },
    grandTotal,
    reservationDeposit = null,
    giftCardPaid = 0,
    walletPaid = 0,
    prepareOrderData,
    onAddOrder,
    buttonText,
    disabled = false,
    hideButton = false,
    buttonIcon = "check-circle",
    buttonDisabled = false,
    isBlocked = false,
    title,
}) => {
    const resolvedDiscountAmount = Number(billingSummary?.discountAmount ?? discountAmount ?? 0);
    const resolvedCoupon = billingSummary?.coupon || coupon || appliedCoupon || null;
    const resolvedMembershipDiscount = Number(billingSummary?.membershipDiscountAmount ?? membershipDiscountAmount ?? 0);
    const resolvedMembership = billingSummary?.membership || appliedMembership || null;
    const remainingAfterMembership = Number(
        billingSummary?.remainingAfterMembership ?? Math.max(0, Number(overallTotal || 0) - resolvedMembershipDiscount)
    );
    const netSubtotalVal = Number(
        billingSummary?.netSubtotal ?? Math.max(0, remainingAfterMembership - resolvedDiscountAmount)
    );
    const allowSave = Number(resolvedMembership?.allowanceSavings || 0);
    const planSave = Number(resolvedMembership?.orderDiscount ?? resolvedMembership?.discountamount ?? 0);
    const showMembershipRow = resolvedMembershipDiscount > 0;
    const isBtnDisabled = Boolean(disabled || buttonDisabled || isBlocked);

    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const { formatPrice } = useCurrency();
    const [isUpdatingOrder, setIsUpdatingOrder] = useState(false);

    useFocusEffect(
        useCallback(() => {
            const checkOrderNo = async () => {
                try {
                    const storedOrderNo = await AsyncStorage.getItem('currentOrderNo');
                    setIsUpdatingOrder(!!storedOrderNo);
                } catch (error) {
                    console.log('Error checking order number:', error);
                    setIsUpdatingOrder(false);
                }
            };
            checkOrderNo();
        }, [])
    );

    const handleAddOrderClick = async () => {
        if (isBtnDisabled) return;
        if (onAddOrder) {
            onAddOrder();
            return;
        }
        if (!prepareOrderData) return;
        const orderData = await prepareOrderData();
        const role = await AsyncStorage.getItem('employeerole');

        if (!orderData.tableid && role !== 'Cashier') {
            showToast('error', getTranslation('error'), getTranslation('tablenotfound'));
            return;
        }

        navigation.navigate('CustomerSearch', { orderData });
    };

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <MaterialIcons name="receipt-long" size={24} color={theme.colors.primary} />
                <Text style={styles.heading}>{title || getTranslation("billdetails")}</Text>
            </View>
            <View style={styles.totalsContainer}>
                {/* Sub Total */}
                <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>{getTranslation("subtotal")}</Text>
                    <Text style={styles.totalValue}>{formatPrice(overallTotal)}</Text>
                </View>

                {/* Membership Discount */}
                {showMembershipRow && (
                    <>
                        <View style={styles.chargeRow}>
                            <Text style={[styles.chargeLabel, styles.membershipHighlightText]}>
                                {getTranslation("membership")}
                                {resolvedMembership?.memberCode ? ` (${resolvedMembership.memberCode})` : ''}
                            </Text>
                            <Text style={[styles.chargeValue, styles.membershipHighlightText]}>
                                {`- ${formatPrice(resolvedMembershipDiscount)}`}
                            </Text>
                        </View>
                        {allowSave > 0 && planSave > 0 && (
                            <Text style={styles.membershipSubtext}>
                                {getTranslation("freeitems")} {formatPrice(allowSave)} · {getTranslation("plan")} {formatPrice(planSave)}
                            </Text>
                        )}
                        {resolvedMembershipDiscount > 0 && resolvedDiscountAmount > 0 && (
                            <View style={styles.chargeRow}>
                                <Text style={[styles.chargeLabel, styles.afterMembershipText]}>
                                    {getTranslation("aftermembership")}
                                </Text>
                                <Text style={[styles.chargeValue, styles.afterMembershipText]}>
                                    {formatPrice(remainingAfterMembership)}
                                </Text>
                            </View>
                        )}
                    </>
                )}

                {/* Coupon Discount */}
                {resolvedDiscountAmount > 0 && (() => {
                    const cpPct =
                        String(resolvedCoupon?.discounttype || '').toLowerCase() === 'percentage' &&
                            Number(resolvedCoupon?.discountvalue) > 0
                            ? ` · ${resolvedCoupon.discountvalue}%`
                            : '';
                    const cpLabel = resolvedCoupon?.couponcode ? ` (${resolvedCoupon.couponcode}${cpPct})` : '';
                    return (
                        <View style={styles.chargeRow}>
                            <Text style={[styles.chargeLabel, styles.couponDiscountText]}>
                                {getTranslation("discount")}
                                {cpLabel}
                            </Text>
                            <Text style={[styles.chargeValue, styles.couponDiscountText]}>
                                - {formatPrice(resolvedDiscountAmount)}
                            </Text>
                        </View>
                    );
                })()}

                {/* Net Subtotal */}
                {(resolvedMembershipDiscount > 0 || resolvedDiscountAmount > 0) && (
                    <View style={styles.chargeRow}>
                        <Text style={[styles.chargeLabel, styles.netSubtotalLabel]}>
                            {getTranslation("netsubtotal")}
                        </Text>
                        <Text style={[styles.chargeValue, styles.netSubtotalValue]}>
                            {formatPrice(netSubtotalVal)}
                        </Text>
                    </View>
                )}

                {/* Before Tax Charges */}
                {beforeTaxCharges.map((charge, idx) => {
                    const name = charge.name || charge.chargename || charge.eventname;
                    const val = charge.val ?? charge.chargevalue ?? charge.value;
                    const isPct = String(charge.chargetype || charge.chargeType || charge.type || '').toLowerCase().trim() === 'percentage';
                    const hasVal = val != null && val !== '';
                    return (
                        <View style={styles.chargeRow} key={charge.id || `btc-${idx}`}>
                            <Text style={styles.chargeLabel}>
                                {name}{isPct && hasVal ? ` (${val}%)` : ''}
                            </Text>
                            <Text style={styles.chargeValue}>{formatPrice(charge.amount)}</Text>
                        </View>
                    );
                })}

                {/* Exclusive Taxes */}
                {taxes.map((tax, idx) => {
                    const isPct = String(tax.taxtype || tax.taxType || tax.type || '').toLowerCase().trim() === 'percentage';
                    const taxRate = tax.price ?? tax.rate ?? 0;
                    const taxAmount = typeof tax.amount === 'number'
                        ? tax.amount
                        : (typeof tax.calculatedAmount === 'number'
                            ? tax.calculatedAmount
                            : (isPct
                                ? overallTotal * (parseFloat(taxRate) / 100)
                                : parseFloat(taxRate)));
                    const hasRate = taxRate != null && taxRate !== '' && Number(taxRate) > 0;
                    return (
                        <View style={styles.taxRow} key={tax.taxid || tax._id || tax.taxname || `tax-${idx}`}>
                            <View style={styles.taxLabelContainer}>
                                <MaterialIcons name="add" size={14} color={theme.colors.textLight} />
                                <Text style={styles.taxLabel}>
                                    {tax.taxname}{isPct && hasRate ? ` (${taxRate}%)` : ''}
                                </Text>
                            </View>
                            <Text style={styles.taxValue}>{formatPrice(taxAmount)}</Text>
                        </View>
                    );
                })}

                {/* Total Tax Summary Line */}
                {taxes.length > 0 && (
                    <View style={styles.taxRow}>
                        <View style={styles.taxLabelContainer}>
                            <Text style={[styles.taxLabel, styles.totalTaxText]}>
                                {getTranslation("totaltax")}
                            </Text>
                        </View>
                        <Text style={[styles.taxValue, styles.totalTaxText]}>
                            {formatPrice(totalExclusiveTax)}
                        </Text>
                    </View>
                )}

                {/* After Tax Charges */}
                {afterTaxCharges.map((charge, idx) => {
                    const name = charge.name || charge.chargename || charge.eventname;
                    const val = charge.val ?? charge.chargevalue ?? charge.value;
                    const isPct = String(charge.chargetype || charge.chargeType || charge.type || '').toLowerCase().trim() === 'percentage';
                    const hasVal = val != null && val !== '';
                    return (
                        <View style={styles.chargeRow} key={charge.id || `atc-${idx}`}>
                            <Text style={styles.chargeLabel}>
                                {name}{isPct && hasVal ? ` (${val}%)` : ''}
                            </Text>
                            <Text style={styles.chargeValue}>{formatPrice(charge.amount)}</Text>
                        </View>
                    );
                })}

                {/* Round Off Line */}
                {Boolean(roundoff && (roundoff.status === true || roundoff.status === 'true')) && (
                    <View style={styles.taxRow}>
                        <View style={styles.taxLabelContainer}>
                            <Text style={styles.taxLabel}>
                                {getTranslation("roundoff")}
                            </Text>
                        </View>
                        <Text style={styles.taxValue}>
                            {(roundoff.roundedAmount ?? 0) > 0
                                ? `+${formatPrice(roundoff.roundedAmount)}`
                                : (roundoff.roundedAmount ?? 0) < 0
                                    ? `-${formatPrice(Math.abs(roundoff.roundedAmount))}`
                                    : formatPrice(0)}
                        </Text>
                    </View>
                )}

                <View style={styles.grandTotalDivider} />

                {/* Grand Total */}
                <LinearGradient
                    colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.grandTotalRow}
                >
                    <Text style={styles.grandTotalLabel}>{getTranslation("grandtotal")}</Text>
                    <Text style={styles.grandTotalValue}>{formatPrice(grandTotal)}</Text>
                </LinearGradient>

                {Number(reservationDeposit?.amount || 0) > 0 && (
                    <View style={styles.depositDeductionCard}>
                        <View style={styles.depositDeductionRow}>
                            <Text style={styles.depositDeductionLabel}>
                                {getTranslation("advancebookingdeposit")}{reservationDeposit?.reservationid ? ` (#${reservationDeposit.reservationid})` : ''}
                            </Text>
                            <Text style={styles.depositDeductionValue}>
                                - {formatPrice(Number(reservationDeposit.amount || 0))}
                            </Text>
                        </View>
                        <View style={styles.depositBalanceRow}>
                            <Text style={styles.depositBalanceLabel}>{getTranslation("balancedue")}</Text>
                            <Text style={styles.depositBalanceValue}>
                                {formatPrice(Math.max(0, Number(grandTotal || 0) - Number(reservationDeposit.amount || 0)))}
                            </Text>
                        </View>
                    </View>
                )}

                {(Number(giftCardPaid || 0) > 0 || Number(walletPaid || 0) > 0) && (
                    <View style={styles.depositDeductionCard}>
                        {Number(giftCardPaid || 0) > 0 && (
                            <View style={styles.depositDeductionRow}>
                                <Text style={styles.depositDeductionLabel}>{getTranslation("giftcardpaid")}</Text>
                                <Text style={styles.depositDeductionValue}>- {formatPrice(Number(giftCardPaid || 0))}</Text>
                            </View>
                        )}
                        {Number(walletPaid || 0) > 0 && (
                            <View style={styles.depositDeductionRow}>
                                <Text style={styles.depositDeductionLabel}>{getTranslation("walletpaid")}</Text>
                                <Text style={styles.depositDeductionValue}>- {formatPrice(Number(walletPaid || 0))}</Text>
                            </View>
                        )}
                        <View style={styles.depositBalanceRow}>
                            <Text style={styles.depositBalanceLabel}>{getTranslation("posremainingtopay")}</Text>
                            <Text style={styles.depositBalanceValue}>
                                {formatPrice(
                                    Math.max(
                                        0,
                                        Number(grandTotal || 0) -
                                            Number(reservationDeposit?.amount || 0) -
                                            Number(giftCardPaid || 0) -
                                            Number(walletPaid || 0)
                                    )
                                )}
                            </Text>
                        </View>
                    </View>
                )}
            </View>

            {!hideButton && (
                <TouchableOpacity
                    style={[styles.addOrderButton, isBtnDisabled && styles.addOrderButtonDisabled]}
                    onPress={handleAddOrderClick}
                    activeOpacity={isBtnDisabled ? 1 : 0.85}
                    disabled={isBtnDisabled}
                >
                    <LinearGradient
                        colors={
                            isBlocked
                                ? ['#EF4444', '#DC2626']
                                : (disabled || buttonDisabled)
                                    ? ['#9CA3AF', '#6B7280']
                                    : [theme.colors.primary, theme.colors.primaryDark]
                        }
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.addOrderGradient}
                    >
                        <MaterialIcons name={isBlocked ? "lock-outline" : buttonIcon} size={20} color={theme.colors.text} />
                        <Text style={styles.addOrderButtonText}>
                            {buttonText || (isUpdatingOrder ? getTranslation("updateorder") : getTranslation("addorder"))}
                        </Text>
                    </LinearGradient>
                </TouchableOpacity>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        marginTop: theme.spacing.xs,
    },
    membershipHighlightText: {
        color: '#6200EA',
        fontWeight: '700',
    },
    afterMembershipText: {
        fontSize: 12.5,
        color: '#64748B',
    },
    couponDiscountText: {
        color: '#059669',
        fontWeight: '700',
    },
    netSubtotalLabel: {
        fontWeight: '600',
        color: '#475569',
    },
    netSubtotalValue: {
        fontWeight: '700',
        color: '#0F172A',
    },
    totalTaxText: {
        fontWeight: '700',
        color: theme.colors.textDark,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        marginBottom: theme.spacing.md,
        paddingHorizontal: theme.spacing.xs,
    },
    heading: {
        fontSize: theme.fontSizes.xl,
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.textDark,
        letterSpacing: -0.5,
    },
    totalsContainer: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.lg,
        marginBottom: theme.spacing.base,
        ...theme.shadows.large,
    },
    totalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    totalLabel: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textSecondary,
        fontWeight: theme.fontWeights.medium,
    },
    totalValue: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
    },
    chargeRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: theme.spacing.xs + 2,
    },
    chargeLabel: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textLight,
        fontWeight: theme.fontWeights.medium,
        flexShrink: 1,
    },
    chargeValue: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textSecondary,
        fontWeight: theme.fontWeights.semibold,
    },
    membershipSubtext: {
        fontSize: 12,
        color: '#64748B',
        marginTop: -2,
        marginBottom: 2,
    },
    taxRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: theme.spacing.sm,
    },
    taxLabelContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.xs,
        flex: 1,
    },
    taxLabel: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textLight,
        fontWeight: theme.fontWeights.medium,
        flexShrink: 1,
    },
    taxValue: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textSecondary,
        fontWeight: theme.fontWeights.semibold,
    },
    grandTotalDivider: {
        height: 2,
        backgroundColor: theme.colors.borderLight,
        marginVertical: theme.spacing.md,
    },
    grandTotalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.borderRadius.md,
    },
    grandTotalLabel: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.text,
    },
    grandTotalValue: {
        fontSize: theme.fontSizes.xl,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.text,
    },
    depositDeductionCard: {
        marginTop: theme.spacing.sm,
        padding: theme.spacing.sm,
        borderRadius: theme.borderRadius.md,
        backgroundColor: '#ECFDF5',
        borderWidth: 1,
        borderColor: '#A7F3D0',
        gap: 6,
    },
    depositDeductionRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    depositDeductionLabel: {
        fontSize: 12.5,
        fontWeight: '600',
        color: '#065F46',
        flex: 1,
        paddingRight: 8,
    },
    depositDeductionValue: {
        fontSize: 13,
        fontWeight: '700',
        color: '#047857',
    },
    depositBalanceRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 6,
        borderTopWidth: 1,
        borderTopColor: '#A7F3D0',
    },
    depositBalanceLabel: {
        fontSize: 13.5,
        fontWeight: '700',
        color: '#0F172A',
    },
    depositBalanceValue: {
        fontSize: 15,
        fontWeight: '800',
        color: '#0F172A',
    },
    addOrderButton: {
        borderRadius: theme.borderRadius.lg,
        overflow: 'hidden',
        ...theme.shadows.large,
    },
    addOrderButtonDisabled: {
        opacity: 0.65,
    },
    addOrderGradient: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.lg,
        gap: theme.spacing.sm,
    },
    addOrderButtonText: {
        color: theme.colors.text,
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        letterSpacing: 0.3,
    },
});

export default BillSection;