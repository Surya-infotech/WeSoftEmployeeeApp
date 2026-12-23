import AsyncStorage from '@react-native-async-storage/async-storage';
import { BlurView } from 'expo-blur';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import Constants from 'expo-constants';
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import {
  applyCouponToOrder,
  fetchAvailableCoupons,
  normalizeCouponCode,
  validateCouponCode,
} from '../../utils/couponService';
import AppToast from './AppToast';
import { showToast } from './Toast';
import { getAnyStoredEmployeeId } from '../../utils/employeeStorageHelper';

const CouponSection = ({
  enabled = true,
  mode = 'cart',
  rolePath = 'Cashier',
  orderType = '',
  subtotal = 0,
  phone = '',
  customerId = null,
  appliedCoupon = null,
  discountAmount = 0,
  remainingSubtotal = null,
  blockedByMembership = false,
  orderId = null,
  employeeId = null,
  currencyConfig = null,
  onCouponApplied,
  onCouponRemoved,
  onOrderUpdated,
  disabled = false,
  compact = false,
}) => {
  const { getTranslation } = useTranslation();
  const { formatPrice } = useCurrency();
  const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL || '';

  const [couponInput, setCouponInput] = useState('');
  const [applying, setApplying] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [loadingOffers, setLoadingOffers] = useState(false);
  const [offersModalVisible, setOffersModalVisible] = useState(false);
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [serverModuleEnabled, setServerModuleEnabled] = useState(true);
  const [inlineError, setInlineError] = useState('');

  const numericSubtotal = Number(subtotal) || 0;
  const effectiveCouponBase =
    remainingSubtotal !== null && remainingSubtotal !== undefined
      ? Math.max(0, Number(remainingSubtotal) || 0)
      : numericSubtotal;
  const isZeroRemaining = numericSubtotal > 0 && effectiveCouponBase <= 0;
  const isBlockedByMembership = Boolean(blockedByMembership) && !isZeroRemaining;
  const isEntryDisabled = disabled || isZeroRemaining || isBlockedByMembership;

  const formatMoney = useCallback(
    (amount) => {
      if (currencyConfig) {
        return formatPrice(
          amount,
          currencyConfig.symbol,
          currencyConfig.position,
          currencyConfig.thousandSep,
          currencyConfig.decimalSep,
          currencyConfig.decimal,
        );
      }
      return formatPrice(amount);
    },
    [currencyConfig, formatPrice],
  );

  const loadOffers = useCallback(
    async ({ silent = false } = {}) => {
      if (!enabled) return;
      if (!silent) setLoadingOffers(true);
      try {
        const ownerId = await AsyncStorage.getItem('ownerid');
        const branchId = await AsyncStorage.getItem('selectedBranchid');
        if (!ownerId || !branchId) return;

        const res = await fetchAvailableCoupons({
          backendUrl: BACKEND_URL,
          ownerId,
          branchId,
          orderType,
          subtotal: effectiveCouponBase,
          phone,
          customerId,
          channel: 'employee_app',
          rolePath,
        });

        if (res.ok) {
          const isModuleOn = res.enabled === true;
          setServerModuleEnabled(isModuleOn);
          setAvailableCoupons(Array.isArray(res.coupons) ? res.coupons : []);
          AsyncStorage.setItem('selectedBranchCouponEnabled', isModuleOn ? 'true' : 'false').catch(() => { });
        }
      } catch (err) {
        console.log('Error loading available coupons:', err);
        if (!silent) setAvailableCoupons([]);
      } finally {
        if (!silent) setLoadingOffers(false);
      }
    },
    [enabled, BACKEND_URL, orderType, effectiveCouponBase, phone, customerId, rolePath],
  );

  useEffect(() => {
    if (!enabled) return;
    loadOffers({ silent: true });
  }, [enabled, loadOffers]);

  const handleApplyCode = useCallback(
    async (rawCode) => {
      if (isEntryDisabled) {
        const blockedMsg = isZeroRemaining
          ? getTranslation('couponnotneededzerototal')
          : getTranslation('couponblockedbymembership');
        setInlineError(blockedMsg);
        showToast('info', getTranslation('information'), blockedMsg);
        return;
      }

      const cleanCode = normalizeCouponCode(rawCode ?? couponInput);
      if (!cleanCode) {
        setInlineError(getTranslation('entercouponcode'));
        return;
      }
      if (applying) return;

      setInlineError('');
      setApplying(true);
      try {
        const ownerId = await AsyncStorage.getItem('ownerid');
        const branchId = await AsyncStorage.getItem('selectedBranchid');
        const storedEmpId =
          employeeId ||
          (await getAnyStoredEmployeeId());

        if (mode === 'order') {
          if (!orderId || !ownerId) {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            return;
          }
          const result = await applyCouponToOrder({
            backendUrl: BACKEND_URL,
            orderId,
            ownerId,
            employeeId: storedEmpId,
            couponCode: cleanCode,
            removeCoupon: false,
            channel: 'employee_app',
          });

          if (result.ok) {
            setCouponInput('');
            setInlineError('');
            setOffersModalVisible(false);
            showToast(
              'success',
              getTranslation('success'),
              result.message || `${cleanCode} - ${getTranslation('couponapplied')}`,
            );
            if (onOrderUpdated) onOrderUpdated(result.order, result);
          } else {
            const msg =
              result.message ||
              (result.messageKey ? getTranslation(result.messageKey) : null) ||
              getTranslation('invalidcoupon');
            setInlineError(msg);
            showToast('error', getTranslation('error'), msg);
          }
          return;
        }

        const result = await validateCouponCode({
          backendUrl: BACKEND_URL,
          ownerId,
          branchId,
          couponCode: cleanCode,
          orderType,
          subtotal: effectiveCouponBase,
          phone,
          customerId,
          channel: 'employee_app',
          rolePath,
        });

        if (result.valid && result.coupon) {
          if (onCouponApplied) {
            await onCouponApplied(result.coupon, result.discountAmount);
          }
          setCouponInput('');
          setInlineError('');
          setOffersModalVisible(false);
          showToast(
            'success',
            getTranslation('success'),
            `${result.coupon.couponcode} - ${getTranslation('couponapplied')}`,
          );
        } else {
          const msg =
            result.message ||
            (result.messageKey ? getTranslation(result.messageKey) : null) ||
            getTranslation('invalidcouponcode');
          setInlineError(msg);
          showToast('error', getTranslation('error'), msg);
        }
      } catch (err) {
        console.log('Error applying coupon:', err);
        showToast('error', getTranslation('error'), getTranslation('failedtoapplycoupon'));
      } finally {
        setApplying(false);
      }
    },
    [
      isEntryDisabled,
      isZeroRemaining,
      couponInput,
      applying,
      getTranslation,
      employeeId,
      mode,
      orderId,
      BACKEND_URL,
      onOrderUpdated,
      orderType,
      effectiveCouponBase,
      phone,
      customerId,
      rolePath,
      onCouponApplied,
    ],
  );

  const handleRemove = useCallback(async () => {
    setInlineError('');
    setRemoving(true);
    try {
      if (mode === 'order') {
        const ownerId = await AsyncStorage.getItem('ownerid');
        const storedEmpId =
          employeeId ||
          (await getAnyStoredEmployeeId());
        if (!orderId || !ownerId) return;

        const result = await applyCouponToOrder({
          backendUrl: BACKEND_URL,
          orderId,
          ownerId,
          employeeId: storedEmpId,
          removeCoupon: true,
          channel: 'employee_app',
        });

        if (result.ok) {
          showToast(
            'success',
            getTranslation('success'),
            result.message || getTranslation('couponremoved'),
          );
          if (onOrderUpdated) onOrderUpdated(result.order, result);
        } else {
          showToast(
            'error',
            getTranslation('error'),
            result.message ||
            (result.messageKey ? getTranslation(result.messageKey) : null) ||
            getTranslation('somethingWentWrong'),
          );
        }
        return;
      }

      if (onCouponRemoved) {
        await onCouponRemoved();
      }
      showToast('success', getTranslation('success'), getTranslation('couponremoved'));
    } catch (err) {
      console.log('Error removing coupon:', err);
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    } finally {
      setRemoving(false);
    }
  }, [
    mode,
    employeeId,
    orderId,
    BACKEND_URL,
    getTranslation,
    onOrderUpdated,
    onCouponRemoved,
  ]);

  const handleOpenOffers = useCallback(() => {
    if (isEntryDisabled) return;
    setOffersModalVisible(true);
    loadOffers();
  }, [isEntryDisabled, loadOffers]);

  const formatDiscountBadge = useCallback(
    (c) => {
      if (!c) return '';
      if (String(c.discounttype || '').toLowerCase() === 'percentage') {
        return `${Number(c.discountvalue || 0)}% ${getTranslation('offdiscount')}`;
      }
      return `${formatMoney(Number(c.discountvalue || 0))} ${getTranslation('offdiscount')}`;
    },
    [formatMoney, getTranslation],
  );

  if (!enabled || !serverModuleEnabled) {
    return null;
  }

  const hasApplied = Boolean(appliedCoupon && appliedCoupon.couponcode);
  const resolvedDiscount =
    Number(discountAmount) > 0
      ? Number(discountAmount)
      : Number(appliedCoupon?.discountamount ?? appliedCoupon?.discountAmount ?? 0);

  const sortedCoupons = [...availableCoupons].sort((a, b) => {
    const aLocked = a?.isEligible === false || a?.eligible === false ? 1 : 0;
    const bLocked = b?.isEligible === false || b?.eligible === false ? 1 : 0;
    if (aLocked !== bLocked) return aLocked - bLocked;
    return (Number(b?.estimatedDiscount) || 0) - (Number(a?.estimatedDiscount) || 0);
  });

  return (
    <View style={[styles.wrapper, compact && styles.wrapperCompact]}>
      {hasApplied && !isZeroRemaining ? (
        <View style={[styles.appliedCard, isBlockedByMembership && styles.pausedCard]}>
          <View style={styles.appliedLeft}>
            <View style={[styles.appliedIconBox, isBlockedByMembership && styles.pausedIconBox]}>
              <MaterialIcons
                name={isBlockedByMembership ? 'pause-circle-outline' : 'check-circle'}
                size={20}
                color="#fff"
              />
            </View>
            <View style={styles.appliedTextWrap}>
              <View style={styles.appliedCodeRow}>
                <Text style={[styles.appliedCode, isBlockedByMembership && styles.pausedTextDark]}>
                  {appliedCoupon.couponcode}
                </Text>
                <View style={[styles.appliedBadge, isBlockedByMembership && styles.pausedBadge]}>
                  <Text
                    style={[styles.appliedBadgeText, isBlockedByMembership && styles.pausedTextDark]}
                  >
                    {formatDiscountBadge(appliedCoupon)}
                  </Text>
                </View>
                {isBlockedByMembership ? (
                  <View style={styles.pausedTag}>
                    <Text style={styles.pausedTagText}>{getTranslation('paused')}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.appliedSavings, isBlockedByMembership && styles.pausedTextDark]}>
                {isBlockedByMembership
                  ? getTranslation('couponpausednotstackable')
                  : `${getTranslation('yousaved')} ${formatMoney(resolvedDiscount)}`}
              </Text>
            </View>
          </View>
          {!disabled && (
            <TouchableOpacity
              style={styles.removeBtn}
              onPress={handleRemove}
              disabled={removing || applying}
              activeOpacity={0.75}
            >
              {removing ? (
                <ActivityIndicator size="small" color="#DC2626" />
              ) : (
                <>
                  <MaterialIcons name="close" size={16} color="#DC2626" />
                  <Text style={styles.removeBtnText}>{getTranslation('remove')}</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <View style={styles.entryCard}>
          <View style={styles.entryHeader}>
            <View style={styles.headerLabelRow}>
              <MaterialIcons name="local-offer" size={18} color={theme.colors.primary} />
              <Text style={styles.headerLabel}>{getTranslation('applycoupon')}</Text>
            </View>
            <TouchableOpacity
              style={[styles.viewCouponsBtn, isEntryDisabled && styles.viewCouponsBtnDisabled]}
              onPress={handleOpenOffers}
              disabled={isEntryDisabled}
              activeOpacity={0.7}
            >
              <Text style={styles.viewCouponsText}>{getTranslation('viewcoupons')}</Text>
              <MaterialIcons name="chevron-right" size={18} color={theme.colors.primary} />
            </TouchableOpacity>
          </View>

          <View style={[styles.inputRow, isEntryDisabled && styles.inputRowDisabled]}>
            <TextInput
              style={styles.input}
              placeholder={getTranslation('entercouponcode')}
              placeholderTextColor="#94A3B8"
              value={couponInput}
              onChangeText={(txt) => {
                setCouponInput(txt.toUpperCase());
                if (inlineError) setInlineError('');
              }}
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!isEntryDisabled && !applying}
            />
            <TouchableOpacity
              style={[
                styles.applyBtn,
                (isEntryDisabled || applying || !couponInput.trim()) && styles.applyBtnDisabled,
              ]}
              onPress={() => handleApplyCode()}
              disabled={isEntryDisabled || applying || !couponInput.trim()}
              activeOpacity={0.8}
            >
              {applying ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.applyBtnText}>{getTranslation('apply')}</Text>
              )}
            </TouchableOpacity>
          </View>

          {isZeroRemaining ? (
            <Text style={styles.zeroNoteText}>{getTranslation('couponnotneededzerototal')}</Text>
          ) : isBlockedByMembership ? (
            <Text style={styles.blockedNoteText}>
              {getTranslation('couponblockedbymembership')}
            </Text>
          ) : inlineError ? (
            <Text style={styles.errorText}>{inlineError}</Text>
          ) : null}
        </View>
      )}

      <Modal
        visible={offersModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => !applying && setOffersModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          {offersModalVisible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <View style={styles.modalIconCircle}>
                  <MaterialIcons name="confirmation-number" size={20} color={theme.colors.primaryDark} />
                </View>
                <Text style={styles.modalTitle}>{getTranslation('availablecoupons')}</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => !applying && setOffersModalVisible(false)}
              >
                <MaterialIcons name="close" size={20} color="#6B7280" />
              </TouchableOpacity>
            </View>

            {loadingOffers ? (
              <View style={styles.modalCenterState}>
                <ActivityIndicator size="large" color={theme.colors.primary} />
                <Text style={styles.stateText}>{getTranslation('loading')}</Text>
              </View>
            ) : sortedCoupons.length === 0 ? (
              <View style={styles.modalCenterState}>
                <MaterialIcons name="local-offer" size={44} color="#94A3B8" />
                <Text style={styles.stateText}>{getTranslation('nocouponsavailable')}</Text>
              </View>
            ) : (
              <FlatList
                data={sortedCoupons}
                keyExtractor={(item) => String(item.couponid || item.couponcode)}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                renderItem={({ item }) => {
                  const isEligible = item.isEligible !== false && item.eligible !== false;
                  return (
                    <View style={[styles.offerCard, !isEligible && styles.offerCardIneligible]}>
                      <View style={styles.offerTop}>
                        <View style={styles.offerCodeWrap}>
                          <View style={styles.codeChip}>
                            <Text style={styles.codeChipText}>{item.couponcode}</Text>
                          </View>
                          <Text style={styles.discountBadgeText}>
                            {formatDiscountBadge(item)}
                          </Text>
                          {String(item.eligibility || '').toLowerCase() === 'members_only' ? (
                            <View style={styles.membersOnlyChip}>
                              <Text style={styles.membersOnlyChipText}>
                                {getTranslation('membersonly')}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        <TouchableOpacity
                          style={[
                            styles.offerApplyBtn,
                            (!isEligible || applying || isEntryDisabled) &&
                            styles.offerApplyBtnDisabled,
                          ]}
                          disabled={!isEligible || applying || isEntryDisabled}
                          onPress={() => handleApplyCode(item.couponcode)}
                        >
                          <Text style={styles.offerApplyText}>{getTranslation('apply')}</Text>
                        </TouchableOpacity>
                      </View>

                      {item.couponname ? (
                        <Text style={styles.offerTitle}>{item.couponname}</Text>
                      ) : null}
                      {item.description ? (
                        <Text style={styles.offerDesc}>{item.description}</Text>
                      ) : null}

                      <View style={styles.metaRow}>
                        {Number(item.minorderamount) > 0 ? (
                          <View style={styles.metaChip}>
                            <Text style={styles.metaChipText}>
                              {getTranslation('minorder')}: {formatMoney(item.minorderamount)}
                            </Text>
                          </View>
                        ) : null}
                        {String(item.discounttype || '').toLowerCase() === 'percentage' &&
                          Number(item.maxdiscountamount) > 0 ? (
                          <View style={styles.metaChip}>
                            <Text style={styles.metaChipText}>
                              {getTranslation('maxdiscount')}: {formatMoney(item.maxdiscountamount)}
                            </Text>
                          </View>
                        ) : null}
                        {item.endDate ? (
                          <View style={styles.metaChip}>
                            <Text style={styles.metaChipText}>
                              {getTranslation('validuntil')}: {String(item.endDate).slice(0, 10)}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      {!isEligible && item.ineligibleReason ? (
                        <Text style={styles.ineligibleText}>{item.ineligibleReason}</Text>
                      ) : null}
                    </View>
                  );
                }}
              />
            )}
          </View>
        </View>
        <AppToast isInsideModal={true} />
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginTop: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  wrapperCompact: {
    marginTop: theme.spacing.xs,
    marginBottom: theme.spacing.sm,
  },
  entryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    ...theme.shadows.small,
  },
  entryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.sm,
  },
  headerLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerLabel: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
  },
  viewCouponsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  viewCouponsBtnDisabled: {
    opacity: 0.45,
  },
  viewCouponsText: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.primary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  inputRowDisabled: {
    opacity: 0.55,
  },
  input: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: theme.spacing.md,
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
    backgroundColor: '#F8FAFC',
  },
  applyBtn: {
    height: 42,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: 78,
  },
  applyBtnDisabled: {
    backgroundColor: '#94A3B8',
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.bold,
  },
  errorText: {
    marginTop: 6,
    fontSize: theme.fontSizes.xs,
    fontWeight: theme.fontWeights.semibold,
    color: '#DC2626',
  },
  zeroNoteText: {
    marginTop: 6,
    fontSize: theme.fontSizes.xs,
    fontWeight: theme.fontWeights.semibold,
    color: '#0F766E',
  },
  blockedNoteText: {
    marginTop: 6,
    fontSize: theme.fontSizes.xs,
    fontWeight: theme.fontWeights.semibold,
    color: '#B45309',
  },
  appliedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  pausedCard: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  appliedLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    flex: 1,
  },
  appliedIconBox: {
    width: 34,
    height: 34,
    borderRadius: theme.borderRadius.md,
    backgroundColor: '#028802',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pausedIconBox: {
    backgroundColor: '#D97706',
  },
  appliedTextWrap: {
    flex: 1,
  },
  appliedCodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  appliedCode: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.extrabold,
    color: '#166534',
    letterSpacing: 0.4,
  },
  pausedTextDark: {
    color: '#92400E',
  },
  appliedBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  pausedBadge: {
    backgroundColor: '#FEF3C7',
  },
  appliedBadgeText: {
    fontSize: theme.fontSizes.xs,
    fontWeight: theme.fontWeights.bold,
    color: '#15803D',
  },
  pausedTag: {
    backgroundColor: '#FDE68A',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  pausedTagText: {
    fontSize: theme.fontSizes.xs,
    fontWeight: theme.fontWeights.bold,
    color: '#92400E',
  },
  appliedSavings: {
    fontSize: theme.fontSizes.sm,
    color: '#15803D',
    fontWeight: theme.fontWeights.semibold,
    marginTop: 2,
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FFFFFF',
  },
  removeBtnText: {
    fontSize: theme.fontSizes.xs,
    fontWeight: theme.fontWeights.bold,
    color: '#DC2626',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '82%',
    minHeight: '45%',
    paddingBottom: theme.spacing.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: theme.spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: `${theme.colors.primary}18`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: theme.fontSizes.lg,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCenterState: {
    paddingVertical: 48,
    paddingHorizontal: theme.spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  stateText: {
    fontSize: theme.fontSizes.base,
    color: theme.colors.textLight,
    fontWeight: theme.fontWeights.medium,
    textAlign: 'center',
  },
  listContent: {
    padding: theme.spacing.base,
    gap: theme.spacing.md,
  },
  offerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderLeftWidth: 4,
    borderLeftColor: theme.colors.primary,
    marginBottom: theme.spacing.sm,
    ...theme.shadows.small,
  },
  offerCardIneligible: {
    borderLeftColor: '#94A3B8',
    backgroundColor: '#F8FAFC',
    opacity: 0.85,
  },
  offerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 6,
  },
  offerCodeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    flex: 1,
  },
  codeChip: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#22C55E',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  codeChipText: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.extrabold,
    color: '#166534',
    letterSpacing: 0.5,
  },
  discountBadgeText: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.primary,
  },
  membersOnlyChip: {
    backgroundColor: '#CCFBF1',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  membersOnlyChipText: {
    fontSize: theme.fontSizes.xs,
    fontWeight: theme.fontWeights.bold,
    color: '#0F766E',
  },
  offerApplyBtn: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: theme.borderRadius.md,
  },
  offerApplyBtnDisabled: {
    backgroundColor: '#CBD5E1',
  },
  offerApplyText: {
    color: '#FFFFFF',
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.bold,
  },
  offerTitle: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
    marginBottom: 2,
  },
  offerDesc: {
    fontSize: theme.fontSizes.sm,
    color: theme.colors.textSecondary,
    marginBottom: 8,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaChip: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  metaChipText: {
    fontSize: theme.fontSizes.xs,
    fontWeight: theme.fontWeights.semibold,
    color: '#475569',
  },
  ineligibleText: {
    marginTop: 6,
    fontSize: theme.fontSizes.xs,
    fontWeight: theme.fontWeights.bold,
    color: '#D97706',
  },
});

export default CouponSection;