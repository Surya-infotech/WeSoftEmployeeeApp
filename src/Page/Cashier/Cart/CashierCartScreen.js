/**
 * Cashier cart — line items + bill details matching Waiter cart with priority charges,
 * tax calculation modes, roundoff, and cashier checkout.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, DeviceEventEmitter, Easing, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { showToast } from '../../../Components/Custom/Toast';
import BarcodeQuickScanBar from '../../../Components/Custom/BarcodeQuickScanBar';
import WeightEntryModal from '../../../Components/Custom/WeightEntryModal';
import Constants from 'expo-constants';
import BillSection from '../../../Components/Waiter/Cart/BillSection';
import CartItem from '../../../Components/Waiter/Cart/CartItem';
import AiUpsellStrip from '../../../Components/Custom/AiUpsellStrip';
import ItemModificationSheet from '../../../Components/Waiter/Home/ItemModificationSheet';
import { useTranslation } from '../../../context/translation';
import { useCurrency } from '../../../hooks/useCurrency';
import useEmployeeDetails from '../../../hooks/useEmployeeDetails';
import theme from '../../../styles/theme';
import { computeCartBilling } from '../../../utils/billingCalculator';
import { calculateItemPrice } from '../../../utils/priceCalculator';
import {
  getCart,
  saveCart,
  getAppliedCoupon,
  saveAppliedCoupon,
  clearAppliedCoupon,
  mergeMatchingCartItems,
  notifyCartUpdated,
} from '../../../utils/cartService';
import { checkAppliedCouponEligibility } from '../../../utils/couponService';
import CouponSection from '../../../Components/Custom/CouponSection';
import BranchOperatingHoursBanner from '../../../Components/Custom/Branch/BranchOperatingHoursBanner';
import { isOrderTypeBlockedAfterHours } from '../../../utils/branchHoursHelper';

/** Selected value for Quick Order tab (matches API `ordertype` for print & complete). */
const QUICK_ORDER_TYPE = 'Quick Order';

const orderTypeDisplayName = (ot) => {
  if (!ot) return '';
  const raw = ot.ordertypename;
  return typeof raw === 'string' ? raw.trim() : '';
};

const CashierCartScreen = () => {
  const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL;
  const navigation = useNavigation();
  const { getTranslation } = useTranslation();
  const { formatPrice, currencySettings } = useCurrency();
  const { ownerId, branchId, hasAiAccess } = useEmployeeDetails();
  const itemModificationSheetRef = useRef();
  const [cartItems, setCartItems] = useState([]);
  const translateYAnimation = useRef(new Animated.Value(0)).current;
  const [overallTotal, setOverallTotal] = useState(0);
  const [taxes, setTaxes] = useState([]);
  const [grandTotal, setGrandTotal] = useState(0);
  const [currentEditingItem, setCurrentEditingItem] = useState(null);
  const [weightEditItem, setWeightEditItem] = useState(null);
  const [selectedOrderType, setSelectedOrderType] = useState(QUICK_ORDER_TYPE);
  const [branchStatus, setBranchStatus] = useState(null);
  const [afterHoursOrdering, setAfterHoursOrdering] = useState(null);
  const [rawMenuItems, setRawMenuItems] = useState([]);
  const [rawDeals, setRawDeals] = useState([]);
  const [posPayload, setPosPayload] = useState({});
  const [couponEnabled, setCouponEnabled] = useState(true);
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [billingSummary, setBillingSummary] = useState({
    subtotal: 0,
    discountAmount: 0,
    coupon: null,
    beforeTaxCharges: [],
    taxRows: [],
    totalExclusiveTax: 0,
    afterTaxCharges: [],
    additionalCharges: [],
    specialDayCharges: [],
    roundoff: { status: false },
    grandTotal: 0,
  });

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: getTranslation('cart'),
      headerTitleStyle: { fontWeight: '700', fontSize: 20 },
      headerRight: () =>
        cartItems.length > 0 ? (
          <View style={styles.headerRightContainer}>
            <TouchableOpacity
              onPress={() =>
                navigation.navigate('CartPreview', {
                  hideTableAndOrderDetails: true,
                  orderTypeName: selectedOrderType || null,
                })
              }
              activeOpacity={0.7}
            >
              <MaterialIcons name="preview" size={24} color={theme.colors.primary} />
            </TouchableOpacity>
          </View>
        ) : null,
    });
  }, [navigation, getTranslation, cartItems.length, selectedOrderType]);

  const loadCartItems = useCallback(async () => {
    try {
      const items = await getCart();
      const mergedItems = mergeMatchingCartItems(items);
      if (mergedItems.length !== items.length) {
        await saveCart(mergedItems);
      }
      setCartItems(mergedItems);
      if (mergedItems.length === 0) {
        await clearAppliedCoupon();
        setAppliedCoupon(null);
        setOverallTotal(0);
        setGrandTotal(0);
        setBillingSummary({
          subtotal: 0,
          discountAmount: 0,
          coupon: null,
          beforeTaxCharges: [],
          taxRows: [],
          totalExclusiveTax: 0,
          afterTaxCharges: [],
          additionalCharges: [],
          specialDayCharges: [],
          roundoff: { status: false },
          grandTotal: 0,
        });
      } else {
        const storedCoupon = await getAppliedCoupon();
        setAppliedCoupon(storedCoupon || null);
      }
    } catch (error) {
      console.log('Error loading cart from AsyncStorage:', error);
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    }
  }, [getTranslation]);

  const loadTaxes = useCallback(async () => {
    try {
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
      const storedRawDeals = await AsyncStorage.getItem('cashierRawDeals');
      const storedCouponEnabled = await AsyncStorage.getItem('selectedBranchCouponEnabled');
      if (storedCouponEnabled !== null) {
        setCouponEnabled(storedCouponEnabled === 'true');
      }

      const branchTaxesParsed = storedTaxes ? JSON.parse(storedTaxes) : [];
      const orderTypesParsed = storedOrderTypes ? JSON.parse(storedOrderTypes) : [];
      const additionalChargesParsed = storedAdditionalCharges ? JSON.parse(storedAdditionalCharges) : [];
      const specialDayChargesParsed = storedSpecialDayCharges ? JSON.parse(storedSpecialDayCharges) : [];
      const roundoffParsed = storedRoundoff ? JSON.parse(storedRoundoff) : { status: false };
      const rawMenuParsed = storedRawMenu ? JSON.parse(storedRawMenu) : [];
      const rawDealsParsed = storedRawDeals ? JSON.parse(storedRawDeals) : [];

      setRawMenuItems(rawMenuParsed);
      setRawDeals(rawDealsParsed);
      setTaxes(branchTaxesParsed);
      setPosPayload({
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
      });

      // Background refresh branch settings to ensure latest roundoff rules from Admin Panel
      const ownerid = await AsyncStorage.getItem('ownerid');
      const branchid = await AsyncStorage.getItem('selectedBranchid');
      if (ownerid && branchid && BACKEND_URL) {
        try {
          const response = await fetch(`${BACKEND_URL}/Employee/Home/GetItemcategory/${ownerid}/${branchid}`, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
          });
          if (response.ok) {
            const data = await response.json();
            if (data.roundoff) {
              await AsyncStorage.setItem('selectedBranchRoundoff', JSON.stringify(data.roundoff));
            }
            if (data.branchTaxes) {
              await AsyncStorage.setItem('selectedBranchTaxes', JSON.stringify(data.branchTaxes));
            }
            if (data.additionalCharges) {
              await AsyncStorage.setItem('selectedBranchAdditionalCharges', JSON.stringify(data.additionalCharges));
            }
            if (data.specialDayCharges) {
              await AsyncStorage.setItem('selectedBranchSpecialDayCharges', JSON.stringify(data.specialDayCharges));
            }
            const resolvedCouponEnabled =
              typeof data.couponEnabled === 'boolean'
                ? data.couponEnabled
                : typeof data.modules?.coupon === 'boolean'
                  ? data.modules.coupon
                  : null;
            if (resolvedCouponEnabled !== null) {
              await AsyncStorage.setItem('selectedBranchCouponEnabled', resolvedCouponEnabled ? 'true' : 'false');
              setCouponEnabled(resolvedCouponEnabled);
            }
            setPosPayload(prev => ({
              ...prev,
              roundoff: data.roundoff || prev?.roundoff || { status: false },
              branchTaxes: data.branchTaxes || prev?.branchTaxes || [],
              additionalCharges: data.additionalCharges || prev?.additionalCharges || [],
              specialDayCharges: data.specialDayCharges || prev?.specialDayCharges || [],
            }));
            if (data.branchTaxes) {
              setTaxes(data.branchTaxes);
            }
          }
        } catch {
          // ignore background refresh failure
        }
      }
    } catch (error) {
      console.log('Error loading taxes from AsyncStorage:', error);
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    }
  }, [getTranslation]);

  const loadOrderTypes = useCallback(async () => {
    try {
      const storedOrderType = await AsyncStorage.getItem('cashierSelectedOrderType');
      if (storedOrderType) {
        setSelectedOrderType(storedOrderType);
        return;
      }

      const posRaw = await AsyncStorage.getItem('selectedBranchPos');
      const isPos = posRaw === null ? true : posRaw === 'true';

      const statusRaw = await AsyncStorage.getItem('selectedBranchStatus');
      const parsedStatus = statusRaw ? JSON.parse(statusRaw) : null;
      setBranchStatus(parsedStatus);

      const afterHoursRaw = await AsyncStorage.getItem('selectedBranchAfterHoursOrdering');
      const parsedAfterHours = afterHoursRaw ? JSON.parse(afterHoursRaw) : null;
      setAfterHoursOrdering(parsedAfterHours);

      const raw = await AsyncStorage.getItem('selectedBranchOrderTypeDetails');
      const parsed = raw ? JSON.parse(raw) : [];
      const list = Array.isArray(parsed) ? parsed : [];
      const enabled = list.filter(
        (ot) => ot && (ot.isEnabled === undefined || ot.isEnabled === true),
      );

      setSelectedOrderType(isPos ? QUICK_ORDER_TYPE : (enabled.length ? orderTypeDisplayName(enabled[0]) : QUICK_ORDER_TYPE));
    } catch (error) {
      console.log('Error loading order types from AsyncStorage:', error);
      setSelectedOrderType(QUICK_ORDER_TYPE);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadCartItems();
      loadTaxes();
      loadOrderTypes();
    }, [loadCartItems, loadTaxes, loadOrderTypes])
  );

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('cartUpdated', loadCartItems);
    return () => sub.remove();
  }, [loadCartItems]);

  // Recalculate item prices dynamically when selectedOrderType, posPayload, rawMenuItems, or rawDeals changes
  useEffect(() => {
    if (!posPayload || Object.keys(posPayload).length === 0 || !cartItems.length) return;

    let hasPriceChange = false;
    const updatedItems = cartItems.map((item) => {
      if (item.isDeal) {
        const dealIdStr = String(item.dealsbundlesid || item.itemId || item.id);
        const foundInDeals = (rawDeals || []).find(
          (d) => String(d.dealsbundlesid || d.id) === dealIdStr,
        );

        const trueRawPrice = Number(
          foundInDeals?.rawPrice ?? foundInDeals?.price ?? item.rawPrice ?? item.price,
        ) || 0;
        const trueTaxes =
          Array.isArray(foundInDeals?.taxes) && foundInDeals.taxes.length > 0
            ? foundInDeals.taxes
            : Array.isArray(item.taxes)
              ? item.taxes
              : [];

        const dealToCalc = {
          ...item,
          rawPrice: trueRawPrice,
          taxes: trueTaxes,
        };

        const newPrice = calculateItemPrice(dealToCalc, posPayload, selectedOrderType);
        if (item.price !== newPrice || item.rawPrice !== trueRawPrice) {
          hasPriceChange = true;
          return {
            ...item,
            price: newPrice,
            rawPrice: trueRawPrice,
            taxes: trueTaxes,
          };
        }
        return item;
      }

      const itemIdStr = String(item.itemId || item.id || item.itemid);
      const foundInMenu = (rawMenuItems || []).find(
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

      const newPrice = calculateItemPrice(itemToCalc, posPayload, selectedOrderType);
      if (item.price !== newPrice || item.rawPrice !== trueRawPrice) {
        hasPriceChange = true;
        return {
          ...item,
          price: newPrice,
          rawPrice: trueRawPrice,
          taxes: trueTaxes,
        };
      }
      return item;
    });

    if (hasPriceChange) {
      setCartItems(updatedItems);
      saveCart(updatedItems).catch(() => { });
    }
  }, [posPayload, selectedOrderType, rawMenuItems, rawDeals, cartItems]);

  useEffect(() => {
    if (cartItems.length > 0) {
      const billing = computeCartBilling(
        cartItems,
        posPayload,
        selectedOrderType,
        appliedCoupon,
        currencySettings.currencyDecimal,
      );
      setOverallTotal(billing.subtotal);
      setGrandTotal(billing.grandTotal);
      setBillingSummary(billing);

      if (appliedCoupon?.couponcode) {
        const eligibility = checkAppliedCouponEligibility(appliedCoupon, {
          subtotal: billing.subtotal,
          orderType: selectedOrderType,
        });
        if (!eligibility.valid) {
          setAppliedCoupon(null);
          clearAppliedCoupon().catch(() => { });
          showToast(
            'error',
            getTranslation('couponremoved'),
            eligibility.reason === 'min_order'
              ? getTranslation('minordernotmet')
              : getTranslation('couponnotvalidforordertype'),
          );
        }
      }
    } else {
      setOverallTotal(0);
      setGrandTotal(0);
      setBillingSummary({
        subtotal: 0,
        discountAmount: 0,
        coupon: null,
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
  }, [cartItems, posPayload, selectedOrderType, appliedCoupon, currencySettings.currencyDecimal, getTranslation]);

  useEffect(() => {
    if (cartItems.length === 0) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(translateYAnimation, {
            toValue: -10,
            duration: 600,
            easing: Easing.easeInOut,
            useNativeDriver: true,
          }),
          Animated.timing(translateYAnimation, {
            toValue: 0,
            duration: 600,
            easing: Easing.easeInOut,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      translateYAnimation.stopAnimation();
      translateYAnimation.setValue(0);
    }
  }, [cartItems, translateYAnimation]);

  const updateCartInStorage = async (updatedCart) => {
    const saved = await saveCart(updatedCart);
    if (saved) {
      notifyCartUpdated();
    } else {
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    }
  };

  const increaseQuantity = (cartItemId) => {
    const updatedCart = cartItems.map(item =>
      item.cartItemId === cartItemId ? { ...item, quantity: (item.quantity || 0) + 1 } : item
    );
    setCartItems(updatedCart);
    updateCartInStorage(updatedCart);
  };

  const decreaseQuantity = (cartItemId) => {
    const currentQuantity = cartItems.find(item => item.cartItemId === cartItemId)?.quantity || 0;
    let updatedCart;
    if (currentQuantity > 1) {
      updatedCart = cartItems.map(item =>
        item.cartItemId === cartItemId ? { ...item, quantity: item.quantity - 1 } : item
      );
    } else if (currentQuantity === 1) {
      updatedCart = cartItems.filter(item => item.cartItemId !== cartItemId);
    } else {
      return;
    }
    setCartItems(updatedCart);
    updateCartInStorage(updatedCart);
  };

  const removeCartItem = (cartItemId) => {
    const updatedCart = cartItems.filter(item => item.cartItemId !== cartItemId);
    setCartItems(updatedCart);
    updateCartInStorage(updatedCart);
  };

  const handleItemTotalChange = useCallback((_itemId, _total) => {
    // Recomputed reactively in the useEffect
  }, []);

  const animatedStyle = {
    transform: [{ translateY: translateYAnimation }],
  };

  const handleSpecialInstructionsChange = (cartItemId, instructions) => {
    const updatedCart = cartItems.map(item =>
      item.cartItemId === cartItemId ? { ...item, specialInstructions: instructions } : item
    );
    setCartItems(updatedCart);
    updateCartInStorage(updatedCart);
  };

  const handleModifyAddons = (cartItem) => {
    const itemForSheet = {
      id: cartItem.itemId || cartItem.dealsbundlesid || cartItem.id,
      name: cartItem.name,
      price: cartItem.price,
      image: cartItem.image,
      description: cartItem.description,
      addons: cartItem.addons || [],
      cartItemId: cartItem.cartItemId,
      isDeal: Boolean(cartItem.isDeal),
      dealsbundlesid: cartItem.dealsbundlesid,
      bundletype: cartItem.bundletype,
      bundleItems: cartItem.bundleItems,
    };
    setCurrentEditingItem(cartItem);
    itemModificationSheetRef.current.open(itemForSheet);
  };

  const handleAddonUpdateFromSheet = async (updatedAddons) => {
    if (!currentEditingItem) return;
    const updatedCart = cartItems.map(item => {
      if (item.cartItemId === currentEditingItem.cartItemId) {
        return { ...item, addons: updatedAddons };
      }
      return item;
    });
    const mergedCart = mergeMatchingCartItems(updatedCart);
    setCartItems(mergedCart);
    await updateCartInStorage(mergedCart);
    setCurrentEditingItem(null);
  };

  const prepareOrderData = useCallback(async () => {
    const currency = await AsyncStorage.getItem('selectedBranchcurrency');
    const tableid = await AsyncStorage.getItem('selectedTableId');

    const isDineIn =
      typeof selectedOrderType === 'string' &&
      (selectedOrderType.trim().toLowerCase() === 'dine-in' ||
        selectedOrderType.trim().toLowerCase() === 'dine in' ||
        selectedOrderType.trim().toLowerCase() === 'dinein' ||
        selectedOrderType.trim() === 'Dine-in' ||
        selectedOrderType === getTranslation('dine-in'));
    const computedSubtotal = parseFloat(billingSummary.subtotal || overallTotal).toFixed(currencySettings.currencyDecimal);
    const computedGrandTotal = parseFloat(billingSummary.grandTotal || grandTotal).toFixed(currencySettings.currencyDecimal);
    const computedTaxList = billingSummary.taxRows?.length > 0 ? billingSummary.taxRows : taxes;
    const computedTotalTax = parseFloat(billingSummary.totalExclusiveTax || 0).toFixed(currencySettings.currencyDecimal);

    const additionalCharges = billingSummary.additionalCharges || [];
    const specialDayCharges = billingSummary.specialDayCharges || [];

    const mappedCartItems = cartItems.map((item) => {
      const isDeal = Boolean(item.isDeal || item.isdeal || (Array.isArray(item.bundleItems) && item.bundleItems.length > 0));
      const dealsId = item.dealsbundlesid != null && !isNaN(Number(item.dealsbundlesid))
        ? Number(item.dealsbundlesid)
        : (item.dealsBundlesId != null && !isNaN(Number(item.dealsBundlesId)) ? Number(item.dealsBundlesId) : undefined);
      const resolvedItemid = isDeal
        ? dealsId
        : (item.itemid != null && !isNaN(Number(item.itemid))
          ? Number(item.itemid)
          : (item.itemId != null && !isNaN(Number(item.itemId))
            ? Number(item.itemId)
            : (item.id != null && !isNaN(Number(item.id)) ? Number(item.id) : undefined)));
      return {
        ...item,
        itemid: resolvedItemid,
        itemId: item.itemId || item.id || (resolvedItemid != null ? String(resolvedItemid) : ''),
        isDeal,
        dealsbundlesid: dealsId,
        bundletype: item.bundletype || (isDeal ? 'Combo' : undefined),
        bundleItems: Array.isArray(item.bundleItems) ? item.bundleItems : [],
      };
    });

    return {
      items: mappedCartItems,
      subtotal: computedSubtotal,
      subtotalprice: computedSubtotal,
      discountAmount: Number(billingSummary.discountAmount) || 0,
      coupon: appliedCoupon || billingSummary.coupon || null,
      couponcode: (appliedCoupon || billingSummary.coupon)?.couponcode || null,
      channel: 'employee_app',
      beforeTaxCharges: billingSummary.beforeTaxCharges || [],
      taxes: computedTaxList,
      branchTaxes: posPayload?.branchTaxes || [],
      orderTypeTaxes: posPayload?.orderTypeDetails || [],
      itemTaxes: (billingSummary.taxRows || []).filter(t => t.taxLevel === 'item'),
      totalExclusiveTax: computedTotalTax,
      totaltax: computedTotalTax,
      afterTaxCharges: billingSummary.afterTaxCharges || [],
      additionalCharges,
      specialDayCharges,
      additional_charges: additionalCharges,
      special_charges: specialDayCharges,
      specialdaycharges: specialDayCharges,
      roundoff: billingSummary.roundoff || { status: false },
      roundoffAmount: billingSummary.roundoff?.roundedAmount || 0,
      grandTotal: computedGrandTotal,
      totalprice: computedGrandTotal,
      currencySymbol: currencySettings.currencySymbol,
      currency,
      tableid: isDineIn ? (tableid || null) : null,
      taxApplicationMode: posPayload?.taxApplicationMode || 'apply_all',
      inclusiveTaxIncreasesPrice: Boolean(posPayload?.inclusiveTaxIncreasesPrice),
      itemTaxOverridesBranch: Boolean(posPayload?.itemTaxOverridesBranch),
      itemTaxOverridesOrderType: Boolean(posPayload?.itemTaxOverridesOrderType),
      orderTypeTaxOverridesBranch: Boolean(posPayload?.orderTypeTaxOverridesBranch),
    };
  }, [
    billingSummary,
    overallTotal,
    grandTotal,
    taxes,
    cartItems,
    currencySettings.currencyDecimal,
    currencySettings.currencySymbol,
    posPayload,
    selectedOrderType,
    appliedCoupon,
    getTranslation,
  ]);

  const handleAddOrder = useCallback(async () => {
    const cashierOrderType = await AsyncStorage.getItem('cashierSelectedOrderType');
    const orderTypeToUse = selectedOrderType || cashierOrderType || QUICK_ORDER_TYPE;
    if (!orderTypeToUse || cartItems.length === 0) return;

    const isCurrentTabBlocked = isOrderTypeBlockedAfterHours(orderTypeToUse, branchStatus, afterHoursOrdering);
    if (isCurrentTabBlocked) {
      const displayLbl = getTranslation(orderTypeToUse);
      const notAvailMsg = getTranslation('ordertypenotavailableafterhours');
      showToast('error', getTranslation('error'), `${displayLbl} ${notAvailMsg}.`);
      return;
    }

    const isDineIn =
      typeof orderTypeToUse === 'string' &&
      (orderTypeToUse.trim().toLowerCase() === 'dine-in' ||
        orderTypeToUse.trim().toLowerCase() === 'dine in' ||
        orderTypeToUse.trim().toLowerCase() === 'dinein' ||
        orderTypeToUse.trim() === 'Dine-in' ||
        orderTypeToUse === getTranslation('dine-in'));
    const isQuick = orderTypeToUse === QUICK_ORDER_TYPE || orderTypeToUse === getTranslation('quickorder');
    const isUnlimitedAllowed = isQuick || isDineIn;

    if (!isUnlimitedAllowed) {
      const hasUnlimited = cartItems.some(
        (it) => it.isDeal && String(it.bundletype || '').toLowerCase() === 'unlimited'
      );
      if (hasUnlimited) {
        showToast(
          'error',
          getTranslation('error'),
          getTranslation('unlimiteddealorderrestriction')
        );
        return;
      }
    }

    const orderData = await prepareOrderData();
    navigation.navigate('CashierCheckout', { orderType: orderTypeToUse, orderData });
  }, [navigation, selectedOrderType, cartItems, getTranslation, prepareOrderData, branchStatus, afterHoursOrdering]);

  const isCurrentTabBlocked = isOrderTypeBlockedAfterHours(selectedOrderType, branchStatus, afterHoursOrdering);

  return (
    <View style={styles.fullScreenContainer}>
      <ScrollView
        contentContainerStyle={styles.scrollViewContent}
        showsVerticalScrollIndicator={false}
        scrollEnabled
      >
        <View style={styles.container}>
          <BarcodeQuickScanBar
            compact
            menuItems={rawMenuItems}
            ownerId={ownerId}
            branchId={branchId}
            posPayload={posPayload}
            selectedOrderType={selectedOrderType}
            onCartChanged={loadCartItems}
            onRequireAddons={(itemWithPack) => {
              setCurrentEditingItem(null);
              itemModificationSheetRef.current?.open(itemWithPack);
            }}
          />
          {cartItems.length === 0 ? (
            <View style={styles.emptyCartContainer}>
              <Animated.View style={animatedStyle}>
                <LinearGradient
                  colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.emptyIconContainer}
                >
                  <MaterialIcons name="shopping-cart" size={60} color={theme.colors.text} />
                </LinearGradient>
              </Animated.View>
              <Text style={styles.emptyCartTitle}>{getTranslation('yourcartisempty')}</Text>
              <Text style={styles.emptyCartSubtitle}>{getTranslation('additemtoyourcarttogetstarted')}</Text>
              <TouchableOpacity
                style={styles.browseItemsButton}
                onPress={() => navigation.navigate('MainApp', { screen: getTranslation('menus') })}
                activeOpacity={0.8}
              >
                <Text style={styles.browseItemsText}>{getTranslation('browseitems')}</Text>
                <MaterialIcons name="arrow-forward" size={20} color={theme.colors.primary} />
              </TouchableOpacity>
            </View>
          ) : (
            <View>
              <BranchOperatingHoursBanner branchStatus={branchStatus} />
              <View style={styles.itemsHeader}>
                <MaterialIcons name="shopping-bag" size={22} color={theme.colors.primary} />
                <Text style={styles.title}>{getTranslation('itemdetails')}</Text>
                <View style={styles.itemCountBadge}>
                  <Text style={styles.itemCountText}>{cartItems.length}</Text>
                </View>
              </View>

              <View>
                {cartItems.map((item) => (
                  <CartItem
                    key={item.cartItemId || item.itemId}
                    item={item}
                    onIncreaseQuantity={increaseQuantity}
                    onDecreaseQuantity={decreaseQuantity}
                    onEditWeight={(it) => setWeightEditItem(it)}
                    onRemoveItem={removeCartItem}
                    onItemTotalChange={handleItemTotalChange}
                    onSpecialInstructionsChange={handleSpecialInstructionsChange}
                    onModifyAddons={handleModifyAddons}
                  />
                ))}
              </View>

              <AiUpsellStrip
                ownerId={ownerId}
                branchId={branchId}
                hasAiAccess={hasAiAccess}
                cartItems={cartItems}
                formatPrice={formatPrice}
                onItemAdded={loadCartItems}
              />

              <CouponSection
                enabled={couponEnabled}
                rolePath="Cashier"
                orderType={selectedOrderType}
                subtotal={billingSummary.subtotal || overallTotal}
                appliedCoupon={appliedCoupon}
                discountAmount={billingSummary.discountAmount || 0}
                onCouponApplied={async (couponObj) => {
                  setAppliedCoupon(couponObj);
                  await saveAppliedCoupon(couponObj);
                }}
                onCouponRemoved={async () => {
                  setAppliedCoupon(null);
                  await clearAppliedCoupon();
                }}
                disabled={isCurrentTabBlocked}
              />

              <BillSection
                overallTotal={parseFloat(billingSummary.subtotal || overallTotal).toFixed(currencySettings.currencyDecimal)}
                discountAmount={billingSummary.discountAmount || 0}
                coupon={billingSummary.coupon || appliedCoupon}
                billingSummary={billingSummary}
                beforeTaxCharges={billingSummary.beforeTaxCharges}
                taxes={billingSummary.taxRows?.length > 0 ? billingSummary.taxRows : taxes}
                totalExclusiveTax={billingSummary.totalExclusiveTax}
                afterTaxCharges={billingSummary.afterTaxCharges}
                roundoff={billingSummary.roundoff}
                grandTotal={parseFloat(billingSummary.grandTotal || grandTotal).toFixed(currencySettings.currencyDecimal)}
                prepareOrderData={prepareOrderData}
                onAddOrder={handleAddOrder}
                buttonText={isCurrentTabBlocked ? (getTranslation('blockedafterhours')) : getTranslation('checkout')}
                isBlocked={isCurrentTabBlocked}
              />
            </View>
          )}
        </View>
      </ScrollView>

      <ItemModificationSheet
        ref={itemModificationSheetRef}
        formatPrice={formatPrice}
        eventEmitter={global.eventEmitter}
        onCartUpdate={loadCartItems}
        onAddonUpdate={handleAddonUpdateFromSheet}
      />
      <WeightEntryModal
        visible={Boolean(weightEditItem)}
        item={weightEditItem}
        unitPrice={weightEditItem?.price}
        initialWeight={weightEditItem?.quantity}
        isEdit
        onClose={() => setWeightEditItem(null)}
        onConfirm={(netWeight) => {
          const targetId = weightEditItem?.cartItemId || weightEditItem?.itemId;
          setWeightEditItem(null);
          if (!targetId) return;
          const updatedCart = cartItems.map((it) =>
            (it.cartItemId || it.itemId) === targetId
              ? { ...it, quantity: netWeight, scaleEmbeddedPrice: null }
              : it
          );
          setCartItems(updatedCart);
          updateCartInStorage(updatedCart);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  fullScreenContainer: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  scrollViewContent: {
    flexGrow: 1,
    paddingBottom: theme.spacing.sm,
  },
  container: {
    flex: 1,
    padding: theme.spacing.sm,
    backgroundColor: theme.colors.backgroundLight,
  },
  itemsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  title: {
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
  emptyCartContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: theme.spacing.xxxl * 2,
    paddingHorizontal: theme.spacing.lg,
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.xl,
    ...theme.shadows.large,
  },
  emptyCartTitle: {
    fontSize: theme.fontSizes.xxl,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
    marginBottom: theme.spacing.sm,
    textAlign: 'center',
  },
  emptyCartSubtitle: {
    fontSize: theme.fontSizes.base,
    color: theme.colors.textLight,
    fontWeight: theme.fontWeights.medium,
    textAlign: 'center',
    marginBottom: theme.spacing.xl,
  },
  browseItemsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.backgroundLight,
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.xl,
    borderRadius: theme.borderRadius.lg,
    gap: theme.spacing.sm,
    borderWidth: 2,
    borderColor: theme.colors.primary,
    ...theme.shadows.small,
  },
  browseItemsText: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.primary,
  },
  headerRightContainer: {
    marginRight: 15,
  },
});

export default CashierCartScreen;