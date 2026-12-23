import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useLayoutEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { showToast } from "../../Custom/Toast";
import { useTranslation } from '../../../context/translation';
import { useCurrency } from '../../../hooks/useCurrency';
import theme from '../../../styles/theme';
import { getCart, getAppliedCoupon } from '../../../utils/cartService';
import {
  getOrderTypeBackgroundColor,
  getOrderTypeIcon,
} from '../../../utils/statusUtils';

import { computeCartBilling } from '../../../utils/billingCalculator';
import { calculateItemPrice } from '../../../utils/priceCalculator';
import { formatDealItemsSummary } from '../../../utils/dealItemFormatter';
import BranchOperatingHoursBanner from '../../../Components/Custom/Branch/BranchOperatingHoursBanner';
import BillSection from './BillSection';
import { formatOrderItemQtyLabel, getOrderItemBaseLineAmount, isWeightedOrderItem } from '../../../utils/scaleBarcodeParser';

const CartPreviewScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const hideTableAndOrderDetails = route.params?.hideTableAndOrderDetails === true;
  const routeOrderTypeName = route.params?.orderTypeName || null;
  const { getTranslation } = useTranslation();
  const { formatPrice, currencySettings } = useCurrency();
  const [cartItems, setCartItems] = useState([]);
  const [overallTotal, setOverallTotal] = useState(0);
  const [taxes, setTaxes] = useState([]);
  const [grandTotal, setGrandTotal] = useState(0);
  const [tableNo, setTableNo] = useState(null);
  const [orderNo, setOrderNo] = useState(null);
  const [orderTypeName, setOrderTypeName] = useState(routeOrderTypeName);
  const [branchStatus, setBranchStatus] = useState(null);
  const [billingSummary, setBillingSummary] = useState({
    subtotal: 0,
    discountAmount: 0,
    coupon: null,
    membershipDiscountAmount: 0,
    membership: null,
    remainingAfterMembership: 0,
    netSubtotal: 0,
    beforeTaxCharges: [],
    taxRows: [],
    totalExclusiveTax: 0,
    afterTaxCharges: [],
    additionalCharges: [],
    specialDayCharges: [],
    roundoff: { status: false },
    grandTotal: 0,
  });

  const getOrderTypeLabel = useCallback(
    (name) => {
      if (!name) return '';
      if (name === 'Quick Order') return getTranslation('quickorder');
      const translated = getTranslation(name);
      return translated && translated !== name ? translated : name;
    },
    [getTranslation],
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: getTranslation('cartpreview'),
      headerTitleAlign: "left",
      headerBackVisible: false,
      headerLeft: () => (
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, getTranslation]);

  const loadCartData = useCallback(async () => {
    try {
      const cart = await getCart();
      const statusRaw = await AsyncStorage.getItem('selectedBranchStatus');
      if (statusRaw) setBranchStatus(JSON.parse(statusRaw));

      const storedTaxes = await AsyncStorage.getItem('selectedBranchTaxes');
      const storedOrderTypes = await AsyncStorage.getItem('selectedBranchOrderTypeDetails');
      const taxApplicationMode = await AsyncStorage.getItem('taxApplicationMode');
      const itemTaxOverridesBranch = (await AsyncStorage.getItem('itemTaxOverridesBranch')) === 'true';
      const itemTaxOverridesOrderType = (await AsyncStorage.getItem('itemTaxOverridesOrderType')) === 'true';
      const orderTypeTaxOverridesBranch = (await AsyncStorage.getItem('orderTypeTaxOverridesBranch')) === 'true';
      const inclusiveTaxIncreasesPrice = (await AsyncStorage.getItem('inclusiveTaxIncreasesPrice')) === 'true';
      const storedAdditionalCharges = await AsyncStorage.getItem('selectedBranchAdditionalCharges');
      const storedSpecialDayCharges = await AsyncStorage.getItem('selectedBranchSpecialDayCharges');
      const storedRoundoff = await AsyncStorage.getItem('selectedBranchRoundoff');
      const storedRawMenu = await AsyncStorage.getItem('cashierRawMenuItems');

      const branchTaxesParsed = storedTaxes ? JSON.parse(storedTaxes) : [];
      const orderTypesParsed = storedOrderTypes ? JSON.parse(storedOrderTypes) : [];
      const additionalChargesParsed = storedAdditionalCharges ? JSON.parse(storedAdditionalCharges) : [];
      const specialDayChargesParsed = storedSpecialDayCharges ? JSON.parse(storedSpecialDayCharges) : [];
      const roundoffParsed = storedRoundoff ? JSON.parse(storedRoundoff) : { status: false };
      const rawMenuParsed = storedRawMenu ? JSON.parse(storedRawMenu) : [];

      const currentPosPayload = {
        branchTaxes: branchTaxesParsed,
        orderTypeDetails: orderTypesParsed,
        taxApplicationMode: taxApplicationMode || 'apply_all',
        itemTaxOverridesBranch,
        itemTaxOverridesOrderType,
        orderTypeTaxOverridesBranch,
        inclusiveTaxIncreasesPrice,
        additionalCharges: additionalChargesParsed,
        specialDayCharges: specialDayChargesParsed,
        roundoff: roundoffParsed,
      };


      const storedTableNo = await AsyncStorage.getItem('selectedTableNo');
      setTableNo(storedTableNo);

      const storedOrderNo = await AsyncStorage.getItem('currentOrderNo');
      setOrderNo(storedOrderNo);

      let resolvedOrderType = routeOrderTypeName;
      if (!resolvedOrderType) {
        const storedSelectedOrderType = await AsyncStorage.getItem('selectedOrderType');
        if (storedSelectedOrderType) {
          try {
            const parsed = JSON.parse(storedSelectedOrderType);
            resolvedOrderType = parsed?.ordertypename || null;
          } catch {
            resolvedOrderType = null;
          }
        }
        if (!resolvedOrderType) {
          const cashierOrderType = await AsyncStorage.getItem('cashierSelectedOrderType');
          const storedOrderTypeName = await AsyncStorage.getItem('orderType');
          resolvedOrderType = cashierOrderType || storedOrderTypeName || null;
        }
      }
      setOrderTypeName(resolvedOrderType);

      // Recalculate cart items prices against true base price
      const updatedCart = cart.map((item) => {
        const itemIdStr = String(item.itemId || item.id || item.itemid);
        const foundInMenu = (rawMenuParsed || []).find(
          (m) => String(m.id || m.itemId || m.itemid) === itemIdStr,
        );

        const trueRawPrice = Number(
          foundInMenu?.rawPrice ?? foundInMenu?.price ?? item.rawPrice ?? item.price,
        ) || 0;
        const trueTaxes =
          Array.isArray(foundInMenu?.taxes) && foundInMenu.taxes.length > 0
            ? foundInMenu.taxes
            : Array.isArray(item.taxes)
              ? item.taxes
              : [];

        const itemToCalc = {
          ...item,
          rawPrice: trueRawPrice,
          taxes: trueTaxes,
        };

        const newPrice = calculateItemPrice(itemToCalc, currentPosPayload, resolvedOrderType);
        return {
          ...item,
          price: newPrice,
          rawPrice: trueRawPrice,
          taxes: trueTaxes,
        };
      });

      setCartItems(updatedCart);
      setTaxes(branchTaxesParsed);

      if (updatedCart.length > 0) {
        const storedCoupon = storedOrderNo || !hideTableAndOrderDetails ? null : await getAppliedCoupon();
        const billing = computeCartBilling(updatedCart, currentPosPayload, resolvedOrderType, storedCoupon, currencySettings.currencyDecimal);
        setOverallTotal(billing.subtotal);
        setGrandTotal(billing.grandTotal);
        setBillingSummary(billing);
      } else {
        setOverallTotal(0);
        setGrandTotal(0);
        setBillingSummary({
          subtotal: 0,
          discountAmount: 0,
          coupon: null,
          membershipDiscountAmount: 0,
          membership: null,
          remainingAfterMembership: 0,
          netSubtotal: 0,
          beforeTaxCharges: [],
          taxRows: [],
          totalExclusiveTax: 0,
          afterTaxCharges: [],
          additionalCharges: [],
          specialDayCharges: [],
          roundoff: { status: false },
          grandTotal: 0,
        });
      }
    } catch (error) {
      console.log('Error loading cart data:', error);
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    }
  }, [getTranslation, routeOrderTypeName, currencySettings.currencyDecimal]);

  useFocusEffect(
    useCallback(() => {
      loadCartData();
    }, [loadCartData])
  );

  const calculateItemTotal = (item) => {
    const baseTotal = getOrderItemBaseLineAmount(item);
    const addonMultiplier = isWeightedOrderItem(item) ? 1 : (item.quantity || 1);

    const selectedAddonsTotalPrice = (item.addons || []).reduce((sum, addon) => {
      const formattedAddonPrice = parseFloat(addon.price || 0).toFixed(currencySettings.currencyDecimal);
      if (addon.selected) return sum + parseFloat(formattedAddonPrice) * addonMultiplier;
      return sum;
    }, 0);

    return baseTotal + selectedAddonsTotalPrice;
  };

  const handleItemNamePress = (itemId) => {
    if (itemId) {
      navigation.navigate('ItemDetails', { itemId: itemId });
    }
  };

  const renderCartItem = (item, index) => {
    const itemTotal = calculateItemTotal(item);
    const selectedAddons = (item.addons || []).filter(addon => addon.selected);

    return (
      <View key={item.cartItemId || index} style={styles.cartItemCard}>
        <View style={styles.itemHeader}>
          <TouchableOpacity style={styles.itemNameSection} onPress={() => handleItemNamePress(item.id || item.itemId)} activeOpacity={0.7}>
            <View style={styles.itemNumberBadge}>
              <Text style={styles.itemNumberText}>{index + 1}</Text>
            </View>
            {item.itemtype && (
              <View style={[
                styles.itemTypeBadge,
                item.itemtype.toLowerCase() === 'veg' ? styles.vegBadge : styles.nonVegBadge
              ]}>
                <View style={[
                  styles.itemTypeDot,
                  item.itemtype.toLowerCase() === 'veg' ? styles.vegDot : styles.nonVegDot
                ]} />
              </View>
            )}
            <Text style={styles.itemName} numberOfLines={2}>{item.name}</Text>
            {item.isDeal && (
              <View style={[
                styles.dealBadge,
                String(item.bundletype || '').toLowerCase() === 'unlimited' ? styles.unlimitedBadge : styles.comboBadge
              ]}>
                <Text style={[
                  styles.dealBadgeText,
                  String(item.bundletype || '').toLowerCase() === 'unlimited' ? styles.unlimitedBadgeText : styles.comboBadgeText
                ]}>
                  {item.bundletype || getTranslation('combo')}
                </Text>
              </View>
            )}
          </TouchableOpacity>
          <View style={styles.quantityBadge}>
            {!isWeightedOrderItem(item) && <MaterialIcons name="close" size={12} color={theme.colors.textLight} />}
            <Text style={styles.quantityText}>{formatOrderItemQtyLabel(item, { prefixFixed: '' })}</Text>
          </View>
        </View>

        <View style={styles.itemDetailsContainer}>
          {item.isDeal && Array.isArray(item.bundleItems) && item.bundleItems.length > 0 && (
            <View style={styles.bundleSummaryRow}>
              <MaterialIcons name="inventory-2" size={13} color={theme.colors.primary} />
              <Text style={styles.bundleSummaryText} numberOfLines={2}>
                {formatDealItemsSummary(item.bundleItems, item.bundletype)}
              </Text>
            </View>
          )}
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>{getTranslation('price')}</Text>
            <Text style={styles.priceValue}>
              {formatPrice(parseFloat(item.price), currencySettings.currencySymbol, currencySettings.currencyPosition, currencySettings.thousandSeparator, currencySettings.decimalSeparator, currencySettings.currencyDecimal)}
            </Text>
          </View>

          {selectedAddons.length > 0 && (
            <View style={styles.addonsSection}>
              <Text style={styles.addonsSectionTitle}>{getTranslation('addons')}:</Text>
              {selectedAddons.map((addon, addonIndex) => (
                <View key={addonIndex} style={styles.addonRow}>
                  <View style={styles.addonDot} />
                  <Text style={styles.addonName}>{addon.addonname}</Text>
                  <Text style={styles.addonPrice}>
                    {formatPrice(parseFloat(addon.price), currencySettings.currencySymbol, currencySettings.currencyPosition, currencySettings.thousandSeparator, currencySettings.decimalSeparator, currencySettings.currencyDecimal)}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {item.specialInstructions && (
            <View style={styles.instructionsContainer}>
              <MaterialIcons name="notes" size={14} color={theme.colors.primary} />
              <Text style={styles.instructionsText} numberOfLines={2}>{item.specialInstructions}</Text>
            </View>
          )}
        </View>

        <View style={styles.itemFooter}>
          <LinearGradient
            colors={[theme.colors.gradientStart + '15', theme.colors.gradientEnd + '10']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.itemTotalContainer}
          >
            <Text style={styles.itemTotalLabel}>{getTranslation('itemtotal')}</Text>
            <Text style={styles.itemTotalValue}>
              {formatPrice(itemTotal, currencySettings.currencySymbol, currencySettings.currencyPosition, currencySettings.thousandSeparator, currencySettings.decimalSeparator, currencySettings.currencyDecimal)}
            </Text>
          </LinearGradient>
        </View>
      </View>
    );
  };

  if (cartItems.length === 0) {
    return (
      <SafeAreaView style={styles.emptyContainer} edges={['bottom']}>
        <LinearGradient
          colors={[theme.colors.gradientStart + '20', theme.colors.gradientEnd + '15']}
          style={styles.emptyIconContainer}
        >
          <MaterialIcons name="shopping-cart" size={60} color={theme.colors.primary} style={styles.emptyCartIcon} />
        </LinearGradient>
        <Text style={styles.emptyTitle}>{getTranslation("yourcartisempty")}</Text>
        <Text style={styles.emptySubtitle}>{getTranslation("additemtoyourcarttogetstarted")}</Text>
        <TouchableOpacity
          style={styles.browseButton}
          onPress={() => navigation.navigate('MainApp', { screen: 'Home' })}
          activeOpacity={0.8}
        >
          <Text style={styles.browseButtonText}>{getTranslation("browseitems")}</Text>
          <MaterialIcons name="arrow-forward" size={20} color="#fff" />
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} >
        <BranchOperatingHoursBanner branchStatus={branchStatus} style={styles.hoursBanner} />
        {orderTypeName ? (
          <View
            style={[
              styles.orderTypeBadge,
              { backgroundColor: getOrderTypeBackgroundColor(orderTypeName) + '15' },
            ]}
          >
            <MaterialIcons
              name={getOrderTypeIcon(orderTypeName)}
              size={18}
              color={getOrderTypeBackgroundColor(orderTypeName)}
            />
            <Text
              style={[
                styles.orderTypeBadgeText,
                { color: getOrderTypeBackgroundColor(orderTypeName) },
              ]}
            >
              {getOrderTypeLabel(orderTypeName)}
            </Text>
          </View>
        ) : null}

        {(tableNo || orderNo) && !hideTableAndOrderDetails && (
          <View style={styles.orderInfoSection}>
            {tableNo && (
              <View style={styles.infoCard}>
                <View style={styles.infoIconBox}>
                  <MaterialIcons name="table-restaurant" size={20} color={theme.colors.primary} />
                </View>
                <View style={styles.infoTextContainer}>
                  <Text style={styles.infoLabel}>{getTranslation("tableno")}</Text>
                  <Text style={styles.infoValue}>{tableNo}</Text>
                </View>
              </View>
            )}
            {orderNo && (
              <View style={styles.infoCard}>
                <View style={styles.infoIconBox}>
                  <MaterialIcons name="receipt" size={20} color={theme.colors.primary} />
                </View>
                <View style={styles.infoTextContainer}>
                  <Text style={styles.infoLabel}>{getTranslation("orderno")}</Text>
                  <Text style={styles.infoValue}>#{orderNo}</Text>
                </View>
              </View>
            )}
          </View>
        )}

        <View style={styles.sectionHeader}>
          <MaterialIcons name="shopping-bag" size={22} color={theme.colors.primary} />
          <Text style={styles.sectionTitle}>{getTranslation("items")}</Text>
          <View style={styles.itemCountBadge}>
            <Text style={styles.itemCountText}>{cartItems.length}</Text>
          </View>
        </View>

        {cartItems.map((item, index) => renderCartItem(item, index))}

        <BillSection
          overallTotal={parseFloat(billingSummary?.subtotal || overallTotal).toFixed(currencySettings.currencyDecimal)}
          discountAmount={billingSummary?.discountAmount || 0}
          coupon={billingSummary?.coupon || null}
          beforeTaxCharges={billingSummary?.beforeTaxCharges || []}
          taxes={billingSummary?.taxRows?.length > 0 ? billingSummary.taxRows : taxes}
          totalExclusiveTax={billingSummary?.totalExclusiveTax || 0}
          afterTaxCharges={billingSummary?.afterTaxCharges || []}
          roundoff={billingSummary?.roundoff || { status: false }}
          grandTotal={parseFloat(billingSummary?.grandTotal || grandTotal).toFixed(currencySettings.currencyDecimal)}
          billingSummary={billingSummary}
          hideButton={true}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  scrollContent: {
    padding: theme.spacing.base,
    paddingBottom: theme.spacing.xl,
  },
  orderTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.lg,
    marginBottom: theme.spacing.md,
  },
  orderTypeBadgeText: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.bold,
    marginLeft: theme.spacing.xs,
  },
  backButton: { marginRight: 8 },
  orderInfoSection: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    marginBottom: theme.spacing.lg,
  },
  infoCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.lg,
    gap: theme.spacing.sm,
    ...theme.shadows.medium,
  },
  infoIconBox: {
    width: 40,
    height: 40,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.primaryLight + '30',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoTextContainer: {
    flex: 1,
  },
  infoLabel: {
    fontSize: theme.fontSizes.xs,
    color: theme.colors.textLight,
    fontWeight: theme.fontWeights.medium,
    marginBottom: 2,
  },
  infoValue: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  sectionTitle: {
    fontSize: theme.fontSizes.xl,
    fontWeight: theme.fontWeights.extrabold,
    color: theme.colors.textDark,
    flex: 1,
  },
  itemCountBadge: {
    backgroundColor: theme.colors.accent,
    paddingHorizontal: theme.spacing.sm + 2,
    paddingVertical: theme.spacing.xs - 2,
    borderRadius: theme.borderRadius.round,
    minWidth: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemCountText: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.text,
  },
  cartItemCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.borderRadius.lg,
    marginBottom: theme.spacing.md,
    overflow: 'hidden',
    ...theme.shadows.medium,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing.md,
    backgroundColor: theme.colors.primaryLight + '15',
  },
  itemNameSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    flex: 1,
  },
  itemNumberBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemNumberText: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.text,
  },
  itemTypeBadge: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  vegBadge: {
    borderColor: '#2E7D32',
  },
  nonVegBadge: {
    borderColor: '#C62828',
  },
  itemTypeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  vegDot: {
    backgroundColor: '#2E7D32',
  },
  nonVegDot: {
    backgroundColor: '#C62828',
  },
  itemName: {
    flex: 1,
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
  },
  quantityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs - 2,
    borderRadius: theme.borderRadius.md,
    gap: 2,
  },
  quantityText: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
  },
  itemDetailsContainer: {
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  priceLabel: {
    fontSize: theme.fontSizes.sm,
    color: theme.colors.textLight,
    fontWeight: theme.fontWeights.medium,
  },
  priceValue: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textDark,
  },
  addonsSection: {
    backgroundColor: theme.colors.backgroundLight,
    padding: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    gap: theme.spacing.xs,
  },
  addonsSectionTitle: {
    fontSize: theme.fontSizes.xs,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textLight,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  addonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  addonDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.primary,
  },
  addonName: {
    flex: 1,
    fontSize: theme.fontSizes.sm,
    color: theme.colors.textDark,
    fontWeight: theme.fontWeights.medium,
  },
  addonPrice: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.primary,
  },
  instructionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    backgroundColor: theme.colors.primaryLight + '20',
    padding: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    borderLeftWidth: 3,
    borderLeftColor: theme.colors.primary,
  },
  instructionsText: {
    flex: 1,
    fontSize: theme.fontSizes.sm,
    color: theme.colors.textDark,
    fontStyle: 'italic',
  },
  itemFooter: {
    padding: theme.spacing.md,
    paddingTop: 0,
  },
  itemTotalContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.primary + '30',
  },
  itemTotalLabel: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textLight,
  },
  itemTotalValue: {
    fontSize: theme.fontSizes.lg,
    fontWeight: theme.fontWeights.extrabold,
    color: theme.colors.primary,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.xl,
  },
  emptyCartIcon: {
    opacity: 0.7,
  },
  hoursBanner: {
    marginHorizontal: 0,
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: theme.fontSizes.xxl,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
    marginBottom: theme.spacing.sm,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: theme.fontSizes.base,
    color: theme.colors.textLight,
    textAlign: 'center',
    marginBottom: theme.spacing.xl,
  },
  browseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.xl,
    borderRadius: theme.borderRadius.lg,
    gap: theme.spacing.sm,
    ...theme.shadows.medium,
  },
  browseButtonText: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.bold,
    color: '#fff',
  },
  dealBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: theme.spacing.xs,
    alignSelf: 'center',
  },
  comboBadge: {
    backgroundColor: '#E0F2FE',
  },
  unlimitedBadge: {
    backgroundColor: '#F3E8FF',
  },
  dealBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  comboBadgeText: {
    color: '#0284C7',
  },
  unlimitedBadgeText: {
    color: '#7E22CE',
  },
  bundleSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: theme.spacing.xs,
  },
  bundleSummaryText: {
    fontSize: theme.fontSizes.xs,
    color: theme.colors.textLight,
    flex: 1,
  },
});

export default CartPreviewScreen;

