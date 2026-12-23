import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import Constants from 'expo-constants';
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import { normalizeMemberCode, PLAN_ICON_NAMES, validateMembershipForOrder } from '../../utils/membershipService';

const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL || Constants.manifest?.extra?.BACKEND_URL || '';

const MembershipSection = ({
  enabled = true,
  rolePath = 'Cashier',
  orderType = '',
  subtotal = 0,
  items = [],
  phone = '',
  customerId = null,
  appliedMembership = null,
  appliedCoupon = null,
  onMembershipApplied,
  onMembershipRemoved,
  disabled = false,
}) => {
  const { getTranslation } = useTranslation();
  const { formatPrice } = useCurrency();
  const [codeInput, setCodeInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [removedByUser, setRemovedByUser] = useState(false);

  const runValidate = useCallback(
    async ({ code = '', silent = false } = {}) => {
      if (!enabled || disabled) return;
      const cleanCode = normalizeMemberCode(code || appliedMembership?.membership?.memberCode || codeInput);
      const phoneDigits = String(phone || '').replace(/\D/g, '');
      if (!cleanCode && !customerId && phoneDigits.length < 6) {
        if (!silent) {
          setErrorText(getTranslation('entermembercode'));
        }
        return;
      }

      if (!silent) {
        setLoading(true);
        setErrorText('');
      }
      try {
        const [ownerId, branchId] = await Promise.all([
          AsyncStorage.getItem('ownerid'),
          AsyncStorage.getItem('selectedBranchid'),
        ]);
        const result = await validateMembershipForOrder({
          backendUrl: BACKEND_URL,
          ownerId,
          branchId,
          memberCode: cleanCode,
          phone,
          customerId,
          orderType,
          subtotal,
          items,
          rolePath,
        });
        if (result.valid && result.membership) {
          setRemovedByUser(false);
          setErrorText('');
          if (cleanCode) setCodeInput(result.membership.memberCode || cleanCode);
          if (onMembershipApplied) onMembershipApplied(result);
        } else {
          if (!silent) {
            setErrorText(result.message || getTranslation('membernotfound'));
          } else if (appliedMembership && onMembershipRemoved) {
            onMembershipRemoved();
          }
        }
      } catch {
        if (!silent) setErrorText(getTranslation('somethingWentWrong'));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [enabled, disabled, appliedMembership, codeInput, phone, customerId, orderType, subtotal, items, rolePath, getTranslation, onMembershipApplied, onMembershipRemoved]
  );

  // Auto-detect & keep savings synchronized as customer phone, items, or order type change
  useEffect(() => {
    if (!enabled || removedByUser || Number(subtotal) <= 0) return;
    const phoneDigits = String(phone || '').replace(/\D/g, '');
    const activeCode = appliedMembership?.membership?.memberCode || '';
    if (!activeCode && !customerId && phoneDigits.length < 6) return;

    const timer = setTimeout(() => {
      runValidate({ code: activeCode, silent: true });
    }, 350);
    return () => clearTimeout(timer);
  }, [enabled, removedByUser, subtotal, orderType, phone, customerId, appliedMembership?.membership?.memberCode]);

  if (!enabled) return null;

  const activeMember = appliedMembership?.membership || null;

  const renderAppliedBanner = () => {
    const m = activeMember;
    const benefits = appliedMembership?.benefits || {};
    const redeemed = Array.isArray(m.redeemedAllowances) ? m.redeemedAllowances : [];

    const minOrder = Number(benefits.minOrderAmount || 0);
    const currentSub = Number(subtotal || 0);
    const discType = String(benefits.discountType || m.discounttype || '').toLowerCase();
    const planDiscVal = Number(benefits.discountValue ?? m.discountvalue ?? 0);
    const orderDiscApplied = Number(appliedMembership?.orderDiscount ?? m.discountamount ?? 0);
    const membershipDiscountAmount = Number(appliedMembership?.membershipDiscountAmount || 0);
    const shortfall = minOrder > 0 && currentSub > 0 && minOrder > currentSub ? minOrder - currentSub : 0;
    const showUnlockHint = orderDiscApplied <= 0 && planDiscVal > 0 && shortfall > 0;
    const discountLabel = discType === 'fixed' ? formatPrice(planDiscVal) : `${planDiscVal}%`;
    const planDiscountRowLabel =
      discType === 'percentage' && planDiscVal > 0
        ? getTranslation('plandiscountpercent', { value: planDiscVal })
        : getTranslation('planorderdiscount');
    const hasBreakdown = orderDiscApplied > 0 || redeemed.length > 0;
    const iconName = PLAN_ICON_NAMES[m.icon || 'crown'] || 'workspace-premium';
    const accentColor = m.badgeColor || '#028802';

    return (
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.leftRow}>
            <View style={[styles.iconBox, { backgroundColor: accentColor }]}>
              <MaterialIcons name={iconName} size={18} color="#FFFFFF" />
            </View>
            <View style={styles.infoCol}>
              <View style={styles.titleRow}>
                <Text style={styles.planTitle}>{m.planname}</Text>
                <View style={[styles.badgePill, { backgroundColor: accentColor }]}>
                  <Text style={styles.badgeText}>{m.badgeText || getTranslation('vip')}</Text>
                </View>
                {m.memberCode ? (
                  <View style={styles.codePill}>
                    <Text style={styles.codeText}>{m.memberCode}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.savedText}>
                {membershipDiscountAmount > 0
                  ? getTranslation('savedwithmembership', { amount: formatPrice(membershipDiscountAmount) })
                  : getTranslation('vipmemberperksactive')}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.removeBtn}
            onPress={() => {
              setRemovedByUser(true);
              setCodeInput('');
              setErrorText('');
              if (onMembershipRemoved) onMembershipRemoved();
            }}
            disabled={disabled}
            activeOpacity={0.75}
          >
            <MaterialIcons name="close" size={14} color="#DC2626" />
            <Text style={styles.removeBtnText}>{getTranslation('remove')}</Text>
          </TouchableOpacity>
        </View>

        {hasBreakdown && (
          <View style={styles.breakdownCard}>
            {orderDiscApplied > 0 && (
              <View style={styles.breakdownRow}>
                <View style={styles.breakdownLabelRow}>
                  <MaterialIcons name="check-circle-outline" size={13} color="#028802" />
                  <Text style={styles.breakdownLabel}>{planDiscountRowLabel}</Text>
                </View>
                <Text style={styles.breakdownAmt}>-{formatPrice(orderDiscApplied)}</Text>
              </View>
            )}

            {redeemed.map((r, idx) => (
              <View key={`red_${r.itemid}_${r.periodKey || idx}`} style={styles.breakdownRow}>
                <View style={styles.breakdownLabelRow}>
                  <MaterialIcons name="check-circle-outline" size={13} color="#028802" />
                  <Text style={styles.breakdownLabel}>
                    {getTranslation('free')} {r.itemname || `${getTranslation('item')} #${r.itemid}`} ×{r.qty}
                  </Text>
                </View>
                <Text style={styles.breakdownAmt}>-{formatPrice(r.savedAmount || 0)}</Text>
              </View>
            ))}
          </View>
        )}

        {showUnlockHint && (
          <View style={styles.unlockHintBox}>
            <MaterialIcons name="info-outline" size={14} color="#026B02" />
            <Text style={styles.unlockHintText}>
              {getTranslation('addmoretounlockdiscount', {
                amount: formatPrice(shortfall),
                discount: discountLabel,
              })}
            </Text>
          </View>
        )}

        {appliedCoupon?.couponcode && !appliedMembership?.allowCouponStacking && membershipDiscountAmount > 0 && (
          <View style={styles.stackWarnBox}>
            <Text style={styles.stackWarnText}>
              {getTranslation('couponpausednonstackable', { code: appliedCoupon.couponcode })}
            </Text>
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {activeMember ? (
        renderAppliedBanner()
      ) : (
        <View style={styles.inputRow}>
          <TextInput
            value={codeInput}
            onChangeText={(val) => {
              setCodeInput(val.toUpperCase());
              if (errorText) setErrorText('');
            }}
            placeholder={getTranslation('entermembercode')}
            placeholderTextColor={theme.colors.textLight || '#9CA3AF'}
            style={styles.input}
            autoCapitalize="characters"
            editable={!disabled && !loading}
          />
          <TouchableOpacity
            style={[styles.applyBtn, (disabled || loading) && styles.applyBtnDisabled]}
            onPress={() => runValidate({ code: codeInput })}
            disabled={disabled || loading}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.applyBtnText}>{getTranslation('apply')}</Text>
            )}
          </TouchableOpacity>
        </View>
      )}
      {Boolean(errorText) && <Text style={styles.errorText}>{errorText}</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 10,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
    color: '#111827',
    fontSize: 13,
  },
  applyBtn: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: '#0d9488',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnDisabled: {
    opacity: 0.6,
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  card: {
    borderWidth: 1,
    borderColor: '#86EFAC',
    backgroundColor: '#F0FDF4',
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  leftRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    flex: 1,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#028802',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCol: {
    flex: 1,
    gap: 3,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  planTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#166534',
  },
  badgePill: {
    backgroundColor: '#028802',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
  },
  codePill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  codeText: {
    color: '#15803D',
    fontSize: 11,
    fontWeight: '700',
  },
  savedText: {
    fontSize: 12,
    color: '#15803D',
    fontWeight: '600',
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FFFFFF',
  },
  removeBtnText: {
    color: '#DC2626',
    fontSize: 11.5,
    fontWeight: '700',
  },
  breakdownCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCFCE7',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 5,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  breakdownLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
  },
  breakdownLabel: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '600',
    flexShrink: 1,
  },
  breakdownAmt: {
    fontSize: 12,
    color: '#028802',
    fontWeight: '700',
  },
  unlockHintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  unlockHintText: {
    flex: 1,
    fontSize: 11.5,
    color: '#026B02',
    fontWeight: '600',
    lineHeight: 16,
  },
  stackWarnBox: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  stackWarnText: {
    fontSize: 11.5,
    color: '#92400E',
    lineHeight: 16,
  },
  errorText: {
    marginTop: 4,
    fontSize: 12,
    color: '#DC2626',
  },
});

export default MembershipSection;
