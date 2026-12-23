import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Constants from 'expo-constants';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import PhoneInput from 'react-native-phone-number-input';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import LoadingModal from '../../../Components/Custom/LoadingModal';
import OrderStatusModal from '../../../Components/Custom/Modal/OrderStatusModal';
import { showToast } from '../../../Components/Custom/Toast';
import CustomInput from '../../../Components/Custom/CustomInput';
import TableSelectionModal from '../../../Components/Waiter/Cart/TableSelectionModal';
import BranchOperatingHoursBanner from '../../../Components/Custom/Branch/BranchOperatingHoursBanner';
import { isOrderTypeBlockedAfterHours } from '../../../utils/branchHoursHelper';
import { useTranslation } from '../../../context/translation';
import { useCurrency } from '../../../hooks/useCurrency';
import theme from '../../../styles/theme';
import { useShift } from '../../../context/ShiftContext';
import {
  getCart,
  getAppliedCoupon,
  saveAppliedCoupon,
  clearAppliedCoupon,
  notifyCartUpdated,
} from '../../../utils/cartService';
import { computeCartBilling } from '../../../utils/billingCalculator';
import BillSection from '../../../Components/Waiter/Cart/BillSection';
import CouponSection from '../../../Components/Custom/CouponSection';
import MembershipSection from '../../../Components/Custom/MembershipSection';
import GuestInsightStrip from '../../../Components/Custom/GuestInsightStrip';
import PayByQrLinkModal from '../../../Components/Custom/Order/PayByQrLinkModal';
import GiftCardCheckoutCard from '../../../Components/Custom/Order/GiftCardCheckoutCard';
import CashbackCheckoutCard from '../../../Components/Custom/Order/CashbackCheckoutCard';
import { lookupEmployeeCustomerWallet } from '../../../utils/cashbackService';
import {
  getOrderTypeBackgroundColor,
  getOrderTypeIcon,
} from '../../../utils/statusUtils';

const QUICK_ORDER_TYPE = 'Quick Order';
const PAYMENT_CASH = 'Cash';
const PAYMENT_ONLINE = 'Online';

const CashierCheckoutScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const orderType = route.params?.orderType || QUICK_ORDER_TYPE;
  const passedOrderData = route.params?.orderData || null;
  const { getTranslation } = useTranslation();
  const { formatPrice, currencySettings } = useCurrency();
  const { activeShift, selectedStation, openModal, fetchActiveShift } = useShift();
  const phoneInputRef = useRef(null);
  const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

  const [phoneNumber, setPhoneNumber] = useState('');
  const [formattedPhoneNumber, setFormattedPhoneNumber] = useState('');
  const [countryCode, setCountryCode] = useState('IN');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const isDeliveryOrder = orderType === 'Delivery';
  const isDineIn =
    typeof orderType === 'string' &&
    (orderType.trim().toLowerCase() === 'dine-in' ||
      orderType.trim().toLowerCase() === 'dine in' ||
      orderType.trim().toLowerCase() === 'dinein' ||
      orderType.trim() === 'Dine-in' ||
      orderType === getTranslation('dine-in'));
  const [paymentMethod, setPaymentMethod] = useState(
    isDeliveryOrder ? PAYMENT_ONLINE : null,
  );
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [tableNo, setTableNo] = useState(null);
  const [tableId, setTableId] = useState(isDineIn ? (passedOrderData?.tableid || null) : null);
  const [selectedTableDeposit, setSelectedTableDeposit] = useState(null);
  const [tableModalVisible, setTableModalVisible] = useState(false);
  const [branchStatus, setBranchStatus] = useState(null);
  const [afterHoursOrdering, setAfterHoursOrdering] = useState(null);
  const [couponEnabled, setCouponEnabled] = useState(true);
  const [appliedCoupon, setAppliedCoupon] = useState(passedOrderData?.coupon || null);
  const [membershipEnabled, setMembershipEnabled] = useState(true);
  const [appliedMembership, setAppliedMembership] = useState(null);
  const [membershipRemovedByUser, setMembershipRemovedByUser] = useState(false);
  const [giftCardsEnabled, setGiftCardsEnabled] = useState(false);
  const [cashbackEnabled, setCashbackEnabled] = useState(false);
  const [appliedGiftCards, setAppliedGiftCards] = useState([]);
  const [walletLookup, setWalletLookup] = useState(null);
  const [rewardIdsMeta, setRewardIdsMeta] = useState({ ownerId: null, branchId: null });
  const [checkoutPosPayload, setCheckoutPosPayload] = useState(null);
  const [checkoutItems, setCheckoutItems] = useState(passedOrderData?.items || []);
  const [qrOrder, setQrOrder] = useState(null);
  const [excessDepositInfo, setExcessDepositInfo] = useState(null);
  const excessDepositModalRef = useRef(null);
  const [guestSummary, setGuestSummary] = useState(null);

  // Lightweight guest insight lookup on phone entry in Cashier checkout
  useEffect(() => {
    const rawPhone = String(formattedPhoneNumber || phoneNumber || '').trim();
    const digits = rawPhone.replace(/\D/g, '');
    const isQuick = typeof orderType === 'string' && orderType.trim().toLowerCase() === 'quick order';
    if (isQuick || digits.length < 6) {
      setGuestSummary(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const [ownerId, branchId] = await Promise.all([
          AsyncStorage.getItem('ownerid'),
          AsyncStorage.getItem('selectedBranchid'),
        ]);
        if (!ownerId || !branchId) return;
        const res = await fetch(
          `${BACKEND_URL}/Employee/Cart/Cashier/GuestSummary/${ownerId}/${branchId}?phone=${encodeURIComponent(rawPhone)}`,
          {
            method: 'GET',
            headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!cancelled) {
          setGuestSummary(res.ok ? (data?.guestSummary || null) : null);
        }
      } catch {
        if (!cancelled) setGuestSummary(null);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [BACKEND_URL, formattedPhoneNumber, orderType, phoneNumber]);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const [oId, bId] = await Promise.all([
        AsyncStorage.getItem('ownerid'),
        AsyncStorage.getItem('selectedBranchid'),
      ]);
      if (!oId || !bId || cancelled) return;
      setRewardIdsMeta({ ownerId: oId, branchId: bId });
    }, 50);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const statusRaw = await AsyncStorage.getItem('selectedBranchStatus');
        if (statusRaw) setBranchStatus(JSON.parse(statusRaw));
        const afterHoursRaw = await AsyncStorage.getItem('selectedBranchAfterHoursOrdering');
        if (afterHoursRaw) setAfterHoursOrdering(JSON.parse(afterHoursRaw));
        const storedCouponEnabled = await AsyncStorage.getItem('selectedBranchCouponEnabled');
        if (storedCouponEnabled !== null) {
          setCouponEnabled(storedCouponEnabled === 'true');
        }
        const storedMembershipEnabled = await AsyncStorage.getItem('selectedBranchMembershipEnabled');
        if (storedMembershipEnabled !== null) {
          setMembershipEnabled(storedMembershipEnabled === 'true');
        }
        const storedGiftCardsEnabled = await AsyncStorage.getItem('selectedBranchGiftCardsEnabled');
        if (storedGiftCardsEnabled !== null) {
          setGiftCardsEnabled(storedGiftCardsEnabled === 'true');
        }
        const storedCashbackEnabled = await AsyncStorage.getItem('selectedBranchCashbackEnabled');
        if (storedCashbackEnabled !== null) {
          setCashbackEnabled(storedCashbackEnabled === 'true');
        }
        const [metaOwnerId, metaBranchId] = await Promise.all([
          AsyncStorage.getItem('ownerid'),
          AsyncStorage.getItem('selectedBranchid'),
        ]);
        if (metaOwnerId && metaBranchId) {
          setRewardIdsMeta({ ownerId: metaOwnerId, branchId: metaBranchId });
        }
        if (!passedOrderData?.coupon) {
          const storedCoupon = await getAppliedCoupon();
          if (storedCoupon) setAppliedCoupon(storedCoupon);
        }
        const [
          storedTaxes,
          storedOrderTypes,
          taxApplicationMode,
          itemTaxOverridesBranch,
          itemTaxOverridesOrderType,
          orderTypeTaxOverridesBranch,
          inclusiveTaxIncreasesPrice,
          storedAdditionalCharges,
          storedSpecialDayCharges,
          storedRoundoff,
        ] = await Promise.all([
          AsyncStorage.getItem('selectedBranchTaxes'),
          AsyncStorage.getItem('selectedBranchOrderTypeDetails'),
          AsyncStorage.getItem('taxApplicationMode'),
          AsyncStorage.getItem('itemTaxOverridesBranch'),
          AsyncStorage.getItem('itemTaxOverridesOrderType'),
          AsyncStorage.getItem('orderTypeTaxOverridesBranch'),
          AsyncStorage.getItem('inclusiveTaxIncreasesPrice'),
          AsyncStorage.getItem('selectedBranchAdditionalCharges'),
          AsyncStorage.getItem('selectedBranchSpecialDayCharges'),
          AsyncStorage.getItem('selectedBranchRoundoff'),
        ]);
        setCheckoutPosPayload({
          branchTaxes: passedOrderData?.branchTaxes?.length
            ? passedOrderData.branchTaxes
            : (storedTaxes ? JSON.parse(storedTaxes) : []),
          orderTypeDetails: passedOrderData?.orderTypeTaxes?.length
            ? passedOrderData.orderTypeTaxes
            : (storedOrderTypes ? JSON.parse(storedOrderTypes) : []),
          taxApplicationMode: passedOrderData?.taxApplicationMode || taxApplicationMode || 'apply_all',
          itemTaxOverridesBranch: passedOrderData?.itemTaxOverridesBranch ?? (itemTaxOverridesBranch === 'true'),
          itemTaxOverridesOrderType: passedOrderData?.itemTaxOverridesOrderType ?? (itemTaxOverridesOrderType === 'true'),
          orderTypeTaxOverridesBranch: passedOrderData?.orderTypeTaxOverridesBranch ?? (orderTypeTaxOverridesBranch === 'true'),
          inclusiveTaxIncreasesPrice: passedOrderData?.inclusiveTaxIncreasesPrice ?? (inclusiveTaxIncreasesPrice === 'true'),
          additionalCharges: storedAdditionalCharges ? JSON.parse(storedAdditionalCharges) : [],
          specialDayCharges: storedSpecialDayCharges ? JSON.parse(storedSpecialDayCharges) : [],
          roundoff: passedOrderData?.roundoff?.status
            ? passedOrderData.roundoff
            : (storedRoundoff ? JSON.parse(storedRoundoff) : (passedOrderData?.roundoff || { status: false })),
        });
        if (!passedOrderData?.items?.length) {
          const cart = await getCart();
          setCheckoutItems(cart);
        }
      } catch (err) {
        console.log('Error loading branch hours in checkout:', err);
      }
    })();
  }, [passedOrderData]);

  const checkoutBilling =
    checkoutItems.length > 0 && checkoutPosPayload
      ? computeCartBilling(
        checkoutItems,
        checkoutPosPayload,
        orderType,
        appliedCoupon,
        currencySettings.currencyDecimal,
        appliedMembership,
      )
      : null;

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const oId = rewardIdsMeta.ownerId || await AsyncStorage.getItem('ownerid');
      const bId = rewardIdsMeta.branchId || await AsyncStorage.getItem('selectedBranchid');
      if (!oId || !bId || cancelled) return;
      const rawPhone = String(formattedPhoneNumber || phoneNumber || '').trim();
      const digits = rawPhone.replace(/\D/g, '');
      if (cashbackEnabled && digits.length >= 6) {
        const walRes = await lookupEmployeeCustomerWallet({
          backendUrl: BACKEND_URL,
          ownerId: oId,
          branchId: bId,
          phone: rawPhone,
          orderAmount: Number(checkoutBilling ? checkoutBilling.grandTotal : (passedOrderData?.grandTotal || 0)),
          hasCoupon: Boolean(appliedCoupon && !checkoutBilling?.couponBlockedByMembership && Number(checkoutBilling?.discountAmount || 0) > 0),
          hasMembership: Boolean(appliedMembership?.membership),
          hasLoyaltyPoints: false,
        });
        if (!cancelled) setWalletLookup(walRes);
      } else if (!cancelled) {
        setWalletLookup(null);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    BACKEND_URL,
    formattedPhoneNumber,
    phoneNumber,
    cashbackEnabled,
    rewardIdsMeta.ownerId,
    rewardIdsMeta.branchId,
    checkoutBilling?.grandTotal,
    checkoutBilling?.discountAmount,
    checkoutBilling?.couponBlockedByMembership,
    passedOrderData?.grandTotal,
    appliedCoupon,
    appliedMembership,
  ]);

  useEffect(() => {
    if (!appliedCoupon || !checkoutBilling) return;
    const subtotalVal = Number(checkoutBilling.subtotal) || 0;
    const remainingVal = Number(
      checkoutBilling.remainingAfterMembership ?? checkoutBilling.subtotal ?? 0,
    );
    if (subtotalVal > 0 && remainingVal <= 0) {
      setAppliedCoupon(null);
      clearAppliedCoupon().catch(() => { });
      showToast('info', getTranslation('information'), getTranslation('couponremovedzerototal'));
    }
  }, [appliedCoupon, checkoutBilling, getTranslation]);

  const isCurrentTabBlocked = isOrderTypeBlockedAfterHours(orderType, branchStatus, afterHoursOrdering);

  const isQuickOrder = orderType === QUICK_ORDER_TYPE;

  const getOrderTypeLabel = useCallback(
    (name) => {
      if (!name) return '';
      if (name === QUICK_ORDER_TYPE) return getTranslation('quickorder');
      const translated = getTranslation(name);
      return translated && translated !== name ? translated : name;
    },
    [getTranslation],
  );

  const loadTableDetails = useCallback(async () => {
    if (!isDineIn) {
      setTableNo(null);
      setTableId(null);
      setSelectedTableDeposit(null);
      return;
    }
    try {
      const storedTableNo = await AsyncStorage.getItem('selectedTableNo');
      const storedTableId = await AsyncStorage.getItem('selectedTableId');
      const storedDepositRaw = await AsyncStorage.getItem('selectedTableDeposit');
      if (storedTableNo) {
        setTableNo(storedTableNo);
        setTableId(storedTableId || passedOrderData?.tableid || null);
        if (storedDepositRaw) {
          try {
            setSelectedTableDeposit(JSON.parse(storedDepositRaw));
          } catch {
            setSelectedTableDeposit(null);
          }
        } else {
          setSelectedTableDeposit(null);
        }
      } else if (passedOrderData?.tableid) {
        setTableId(passedOrderData.tableid);
        setTableNo(passedOrderData.tableno?.toString() || null);
        setSelectedTableDeposit(null);
      } else {
        setTableNo(null);
        setTableId(null);
        setSelectedTableDeposit(null);
      }
    } catch (error) {
      console.log('Error loading table number from AsyncStorage:', error);
    }
  }, [isDineIn, passedOrderData?.tableid, passedOrderData?.tableno]);

  useFocusEffect(
    useCallback(() => {
      loadTableDetails();
    }, [loadTableDetails])
  );

  const handleScanQR = useCallback(() => {
    navigation.navigate('QRScanner', { returnToCart: true });
  }, [navigation]);

  const handleTableSelected = useCallback((selectedTable) => {
    const tNo = selectedTable?.tableno?.toString() || null;
    const tId = selectedTable?._id || selectedTable?.tableid?.toString() || null;
    const dep = selectedTable?.seatedReservation?.deposit;
    const depInfo = dep?.status === 'paid' && Number(dep.amount || 0) > 0
      ? {
        reservationId: selectedTable.seatedReservation?._id || null,
        reservationid: selectedTable.seatedReservation?.reservationid || null,
        amount: Number(dep.amount || 0),
        currencySymbol: dep.currencySymbol || '',
      }
      : null;
    setTableNo(tNo);
    setTableId(tId);
    setSelectedTableDeposit(depInfo);
    if (depInfo) {
      AsyncStorage.setItem('selectedTableDeposit', JSON.stringify(depInfo)).catch(() => { });
    } else {
      AsyncStorage.removeItem('selectedTableDeposit').catch(() => { });
    }
  }, []);

  const handleClearTable = useCallback(async () => {
    try {
      await AsyncStorage.removeItem('selectedTableId');
      await AsyncStorage.removeItem('selectedTableNo');
      await AsyncStorage.removeItem('selectedTableDeposit');
    } catch (error) {
      console.log('Error clearing table from AsyncStorage:', error);
    }
    setTableNo(null);
    setTableId(null);
    setSelectedTableDeposit(null);
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: getTranslation('checkout'),
      headerTitleAlign: 'left',
      headerBackVisible: false,
      headerLeft: () => (
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, getTranslation]);

  const handleCreateOrder = useCallback(async () => {
    if (isSubmittingOrder) return;
    if (isCurrentTabBlocked) {
      const displayLbl = getTranslation(orderType);
      const notAvailMsg = getTranslation('ordertypenotavailableafterhours');
      showToast('error', getTranslation('error'), `${displayLbl} ${notAvailMsg}.`);
      return;
    }

    if (!isQuickOrder) {
      if (!phoneNumber.trim()) {
        showToast('error', getTranslation('error'), getTranslation('pleaseentermobilenumber'));
        return;
      }
      if (phoneInputRef.current && !phoneInputRef.current.isValidNumber(phoneNumber)) {
        showToast('error', getTranslation('error'), getTranslation('pleaseenteravaildphonenumber'));
        return;
      }
    }

    if (isDeliveryOrder && !deliveryAddress.trim()) {
      showToast('error', getTranslation('error'), getTranslation('pleaseenterdeliveryaddress'));
      return;
    }

    if (!paymentMethod) {
      showToast('error', getTranslation('error'), getTranslation('pleaseselectpaymentmethod'));
      return;
    }

    if (!activeShift || String(activeShift.status || '').toLowerCase() !== 'open') {
      showToast(
        'error',
        getTranslation('shiftrequired'),
        getTranslation('pleaseopenshiftbeforecheckout')
      );
      openModal('OPEN');
      return;
    }

    const cartItems = passedOrderData?.items?.length ? passedOrderData.items : await getCart();
    if (!cartItems.length) {
      showToast('error', getTranslation('error'), getTranslation('yourcartisempty'));
      navigation.goBack();
      return;
    }

    const isUnlimitedAllowed = isQuickOrder || isDineIn;
    if (!isUnlimitedAllowed) {
      const hasUnlimited = (cartItems || []).some(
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

    let employeeid;
    let branchid;
    let ownerid;
    try {
      employeeid = await AsyncStorage.getItem('employeeid');
      branchid = await AsyncStorage.getItem('selectedBranchid');
      ownerid = await AsyncStorage.getItem('ownerid');
    } catch {
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
      return;
    }

    if (!employeeid || !branchid || !ownerid) {
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
      return;
    }

    const storedTaxes = await AsyncStorage.getItem('selectedBranchTaxes');
    const taxes = storedTaxes ? JSON.parse(storedTaxes) : [];
    const currency = await AsyncStorage.getItem('selectedBranchcurrency');
    const phonenumber = !isQuickOrder ? String(formattedPhoneNumber || phoneNumber).trim() : '';

    setIsSubmittingOrder(true);

    try {
      const mappedItems = (cartItems || []).map((item) => {
        const isDeal = Boolean(item.isDeal || item.isdeal || (Array.isArray(item.bundleItems) && item.bundleItems.length > 0));
        const rawBundleItems = Array.isArray(item.bundleItems)
          ? item.bundleItems
          : (Array.isArray(item.bundleitems) ? item.bundleitems : (Array.isArray(item.items) ? item.items : []));
        const mappedBundleItems = rawBundleItems.map((bi) => {
          const q = Number(bi.quantity ?? bi.qty ?? 1);
          const biItemId = bi.itemid != null && !isNaN(Number(bi.itemid))
            ? Number(bi.itemid)
            : (bi.itemId != null && !isNaN(Number(bi.itemId))
              ? Number(bi.itemId)
              : (bi.id != null && !isNaN(Number(bi.id)) ? Number(bi.id) : undefined));
          return {
            itemid: biItemId !== undefined && !isNaN(biItemId) ? biItemId : undefined,
            itemname: bi.itemname || bi.name || '',
            quantity: q,
            qty: q,
            isunlimited: Boolean(bi.isunlimited ?? bi.isUnlimited ?? false),
          };
        });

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
          menuid: item.menuid != null && !isNaN(Number(item.menuid)) ? Number(item.menuid) : (item.menuId != null && !isNaN(Number(item.menuId)) ? Number(item.menuId) : undefined),
          isDeal,
          dealsbundlesid: dealsId,
          bundletype: item.bundletype || item.bundleType || (isDeal ? 'Combo' : undefined),
          bundleItems: mappedBundleItems,
        };
      });

      const effectiveSubtotal = checkoutBilling ? checkoutBilling.subtotal : (passedOrderData?.subtotal || 0);
      const effectiveDiscount = checkoutBilling ? (checkoutBilling.discountAmount || 0) : (Number(passedOrderData?.discountAmount) || 0);
      const effectiveBeforeTax = checkoutBilling ? checkoutBilling.beforeTaxCharges : (passedOrderData?.beforeTaxCharges || []);
      const effectiveAfterTax = checkoutBilling ? checkoutBilling.afterTaxCharges : (passedOrderData?.afterTaxCharges || []);
      const effectiveAdditional = checkoutBilling ? checkoutBilling.additionalCharges : (passedOrderData?.additionalCharges || []);
      const effectiveSpecialDay = checkoutBilling ? checkoutBilling.specialDayCharges : (passedOrderData?.specialDayCharges || []);
      const effectiveTaxes = checkoutBilling?.taxRows?.length ? checkoutBilling.taxRows : (passedOrderData?.taxes?.length ? passedOrderData.taxes : taxes);
      const effectiveTotalTax = checkoutBilling ? checkoutBilling.totalExclusiveTax : (passedOrderData?.totalExclusiveTax || 0);
      const effectiveRoundoff = checkoutBilling ? checkoutBilling.roundoff : (passedOrderData?.roundoff || { status: false });
      const effectiveGrandTotal = checkoutBilling ? checkoutBilling.grandTotal : (passedOrderData?.grandTotal || 0);

      const activeCouponForOrder =
        checkoutBilling &&
          !checkoutBilling.coupon &&
          (checkoutBilling.couponBlockedByMembership ||
            (checkoutBilling.remainingAfterMembership ?? checkoutBilling.subtotal) <= 0)
          ? null
          : (appliedCoupon || passedOrderData?.coupon || null);

      const orderPayload = {
        ...(passedOrderData || {}),
        items: mappedItems,
        taxes: effectiveTaxes,
        branchTaxes: passedOrderData?.branchTaxes || [],
        orderTypeTaxes: passedOrderData?.orderTypeTaxes || [],
        itemTaxes: passedOrderData?.itemTaxes || [],
        subtotal: effectiveSubtotal,
        subtotalprice: passedOrderData?.subtotalprice || effectiveSubtotal,
        discountAmount: effectiveDiscount,
        coupon: activeCouponForOrder,
        couponcode: activeCouponForOrder?.couponcode || null,
        memberCode: appliedMembership?.membership?.memberCode || '',
        membershipId: appliedMembership?.membership?.membershipid ?? null,
        removeMembership: membershipRemovedByUser,
        membershipDiscountAmount: checkoutBilling ? (checkoutBilling.membershipDiscountAmount || 0) : 0,
        membership: checkoutBilling ? checkoutBilling.membership : null,
        loyaltyPointsDiscount: 0,
        pointsToRedeem: 0,
        giftCards: appliedGiftCards
          .filter((c) => Number(c.amount || 0) > 0)
          .map((c) => ({
            giftCardId: c.giftCardId,
            code: c.code || undefined,
            qrToken: c.qrToken || undefined,
            pin: c.pin,
            amount: Number(c.amount || 0),
          })),
        channel: 'employee_app',
        beforeTaxCharges: effectiveBeforeTax,
        afterTaxCharges: effectiveAfterTax,
        additionalCharges: effectiveAdditional,
        specialDayCharges: effectiveSpecialDay,
        additional_charges: effectiveAdditional,
        special_charges: effectiveSpecialDay,
        specialdaycharges: effectiveSpecialDay,
        roundoff: effectiveRoundoff,
        roundoffAmount: effectiveRoundoff?.roundedAmount || 0,
        totalExclusiveTax: effectiveTotalTax,
        totaltax: effectiveTotalTax,
        grandTotal: effectiveGrandTotal,
        totalprice: effectiveGrandTotal,
        currencySymbol: currencySettings.currencySymbol,
        currency: passedOrderData?.currency || currency,
        ordertype: orderType,
        phonenumber,
        fullMobileNumber: phonenumber,
        phoneNumber: phonenumber,
        paymentmethod: paymentMethod,
        paymentstatus: (paymentMethod === PAYMENT_ONLINE && Math.max(0, Number(effectiveGrandTotal || 0) - (isDineIn ? Number(selectedTableDeposit?.amount || 0) : 0) - appliedGiftCards.reduce((s, c) => s + Math.max(0, Number(c.amount || 0)), 0)) > 0) ? 'UnPaid' : 'Paid',
        ...(paymentMethod === PAYMENT_ONLINE && Math.max(0, Number(effectiveGrandTotal || 0) - (isDineIn ? Number(selectedTableDeposit?.amount || 0) : 0) - appliedGiftCards.reduce((s, c) => s + Math.max(0, Number(c.amount || 0)), 0)) > 0 ? { deferOnlinePayment: true } : {}),
        ...(isDeliveryOrder && { address: deliveryAddress.trim(), deliveryAddress: deliveryAddress.trim() }),
        tableid: isDineIn ? (tableId || null) : null,
        taxApplicationMode: passedOrderData?.taxApplicationMode || 'apply_all',
        inclusiveTaxIncreasesPrice: Boolean(passedOrderData?.inclusiveTaxIncreasesPrice),
        itemTaxOverridesBranch: Boolean(passedOrderData?.itemTaxOverridesBranch),
        itemTaxOverridesOrderType: Boolean(passedOrderData?.itemTaxOverridesOrderType),
        orderTypeTaxOverridesBranch: Boolean(passedOrderData?.orderTypeTaxOverridesBranch),
        registershiftid: activeShift?._id || null,
        posstationid: selectedStation?.posstationid || null,
        posstationname: selectedStation?.posstationname || '',
      };

      const response = await fetch(
        `${BACKEND_URL}/Employee/Cart/Cashier/AddOrder/${employeeid}/${branchid}/${ownerid}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
          body: JSON.stringify(orderPayload),
        },
      );

      const data = await response.json();

      if (response.ok) {
        const createdOrder = data?.order || data?.data || null;
        await AsyncStorage.removeItem('cart');
        await clearAppliedCoupon();
        await AsyncStorage.removeItem('selectedTableId');
        await AsyncStorage.removeItem('selectedTableNo');
        await AsyncStorage.removeItem('selectedTableDeposit');
        notifyCartUpdated();
        fetchActiveShift();
        setTableNo(null);
        setTableId(null);
        setSelectedTableDeposit(null);
        const remainingBalance = Number(createdOrder?.balanceDue ?? createdOrder?.totalprice ?? 0);
        if (paymentMethod === PAYMENT_ONLINE && createdOrder?._id && remainingBalance > 0) {
          setQrOrder(createdOrder);
        } else {
          if (data?.depositExcessRefundPrompt) {
            const p = data.depositExcessRefundPrompt;
            setExcessDepositInfo({
              id: p.reservationNo ?? p.reservationid ?? '',
              amount: Number(p.excessAmount || 0).toFixed(2),
            });
            showToast('success', getTranslation('success'), getTranslation('orderconfirmed'));
            excessDepositModalRef.current?.open();
          } else {
            showToast('success', getTranslation('success'), getTranslation('orderconfirmed'));
            navigation.navigate('MainApp', { screen: getTranslation('orders') });
          }
        }
      } else {
        const tableErrorMessages = {
          'Table is currently occupied. Please select another table.': getTranslation('tableisoccupied'),
          'This table is already Occupied, you cannot add a new order': getTranslation('tableisoccupied'),
          'Table is not available for ordering. Please select another table': getTranslation(
            'tableisnotavailablefororderingpleaseselectanothertable',
          ),
          'Table No. not found. Please Scan the Table Qr Code': getTranslation('tablenotfound'),
        };
        const mappedTableError = tableErrorMessages[data.message];
        if (mappedTableError) {
          await AsyncStorage.removeItem('selectedTableId');
          await AsyncStorage.removeItem('selectedTableNo');
          setTableNo(null);
          setTableId(null);
        }
        const detail =
          mappedTableError ||
          (typeof data.message === 'string' && data.message.length > 0
            ? data.message
            : getTranslation('failedtoprocessorder'));
        showToast('error', getTranslation('orderfailed'), detail);
      }
    } catch (error) {
      console.log('Cashier submit order error:', error);
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    } finally {
      setIsSubmittingOrder(false);
    }
  }, [
    BACKEND_URL,
    activeShift,
    currencySettings.currencySymbol,
    deliveryAddress,
    fetchActiveShift,
    formattedPhoneNumber,
    getTranslation,
    isCurrentTabBlocked,
    isDeliveryOrder,
    isDineIn,
    isQuickOrder,
    isSubmittingOrder,
    navigation,
    openModal,
    orderType,
    passedOrderData,
    paymentMethod,
    phoneNumber,
    selectedStation,
    tableId,
    appliedCoupon,
    appliedMembership,
    membershipRemovedByUser,
    checkoutBilling,
  ]);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <LoadingModal visible={isSubmittingOrder} loadingText={getTranslation('creatingorder')} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <BranchOperatingHoursBanner branchStatus={branchStatus} style={styles.operatingHoursBanner} />
          <View
            style={[
              styles.orderTypeBadge,
              { backgroundColor: getOrderTypeBackgroundColor(orderType) + '15' },
            ]}
          >
            <MaterialIcons
              name={getOrderTypeIcon(orderType)}
              size={20}
              color={getOrderTypeBackgroundColor(orderType)}
            />
            <Text
              style={[
                styles.orderTypeBadgeText,
                { color: getOrderTypeBackgroundColor(orderType) },
              ]}
            >
              {getOrderTypeLabel(orderType)}
            </Text>
          </View>

          {isDineIn && (
            !tableNo ? (
              <TouchableOpacity
                style={styles.noTableBanner}
                activeOpacity={0.8}
                onPress={() => setTableModalVisible(true)}
              >
                <View style={styles.noTableBannerLeft}>
                  <View style={styles.noTableIconWrap}>
                    <MaterialIcons name="table-restaurant" size={20} color={theme.colors.primary} />
                  </View>
                  <View style={styles.noTableTextWrap}>
                    <Text style={styles.noTableTitle}>
                      {getTranslation('notableselected')}
                    </Text>
                    <Text style={styles.noTableSubtitle}>
                      {getTranslation('taptochoosetable')}
                    </Text>
                  </View>
                </View>
                <MaterialIcons name="chevron-right" size={22} color={theme.colors.primary} />
              </TouchableOpacity>
            ) : (
              <View style={styles.cardShadowWrapper}>
                <View style={styles.tableNoContainer}>
                  <TouchableOpacity
                    style={styles.tableNoTouchable}
                    activeOpacity={0.7}
                    onPress={() => setTableModalVisible(true)}
                  >
                    <View style={styles.infoIconBox}>
                      <MaterialIcons name="table-restaurant" size={18} color={theme.colors.text} />
                    </View>
                    <View style={styles.infoTextContainer}>
                      <Text style={styles.infoLabel}>{getTranslation('tableno')}</Text>
                      <Text style={styles.infoValue}>{tableNo}</Text>
                    </View>
                    <MaterialIcons name="edit" size={18} color={theme.colors.textLight} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={handleClearTable}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    style={styles.clearTableButton}
                  >
                    <MaterialIcons name="close" size={20} color={theme.colors.error} />
                  </TouchableOpacity>
                </View>
              </View>
            )
          )}

          {!isQuickOrder ? (
            <>
              <CustomInput
                label={getTranslation('phonenumber')}
                renderCustomInput={() => (
                  <PhoneInput
                    ref={phoneInputRef}
                    defaultValue={phoneNumber}
                    defaultCode={countryCode}
                    layout="first"
                    onChangeText={setPhoneNumber}
                    onChangeFormattedText={setFormattedPhoneNumber}
                    onChangeCountry={(country) => setCountryCode(country.cca2)}
                    withDarkTheme={false}
                    withShadow={false}
                    containerStyle={styles.phoneInputContainerNew}
                    textContainerStyle={styles.phoneInputTextContainer}
                    textInputStyle={styles.phoneTextInputStyle}
                    codeTextStyle={styles.phoneCodeTextStyle}
                    flagButtonStyle={styles.phoneFlagButton}
                    countryPickerButtonStyle={styles.phoneCountryPickerButton}
                    placeholder={getTranslation('mobilenumber')}
                    textInputProps={{
                      placeholderTextColor: theme.colors.textLight,
                    }}
                  />
                )}
              />
              <GuestInsightStrip
                guestSummary={guestSummary}
                formatPrice={formatPrice}
                showGuestName={true}
                style={styles.guestInsightStrip}
              />
            </>
          ) : null}

          {isDeliveryOrder ? (
            <CustomInput
              label={getTranslation('deliveryaddress')}
              value={deliveryAddress}
              onChangeText={setDeliveryAddress}
              placeholder={getTranslation('enterdeliveryaddress')}
              placeholderTextColor={theme.colors.textMuted}
              multiline
              numberOfLines={3}
              inputStyle={styles.deliveryAddressInput}
            />
          ) : null}

          <View style={styles.field}>
            <Text style={styles.label}>{getTranslation('paymentmethod')}</Text>
            <View style={styles.paymentMethodRow}>
              {!isDeliveryOrder ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[
                    styles.paymentMethodOption,
                    paymentMethod === PAYMENT_CASH && styles.paymentMethodOptionSelected,
                  ]}
                  onPress={() => setPaymentMethod(PAYMENT_CASH)}
                >
                  <MaterialIcons
                    name="payments"
                    size={22}
                    color={
                      paymentMethod === PAYMENT_CASH ? theme.colors.primary : theme.colors.textMuted
                    }
                  />
                  <Text
                    style={[
                      styles.paymentMethodOptionText,
                      paymentMethod === PAYMENT_CASH && styles.paymentMethodOptionTextSelected,
                    ]}
                  >
                    {getTranslation('cash')}
                  </Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                activeOpacity={0.85}
                style={[
                  styles.paymentMethodOption,
                  paymentMethod === PAYMENT_ONLINE && styles.payByQrMethodOptionSelected,
                ]}
                onPress={() => setPaymentMethod(PAYMENT_ONLINE)}
              >
                <MaterialIcons
                  name="qr-code-2"
                  size={22}
                  color={paymentMethod === PAYMENT_ONLINE ? '#FFFFFF' : '#0D9488'}
                />
                <Text
                  style={[
                    styles.paymentMethodOptionText,
                    styles.payByQrMethodOptionText,
                    paymentMethod === PAYMENT_ONLINE && styles.payByQrMethodOptionTextSelected,
                  ]}
                  numberOfLines={1}
                >
                  {getTranslation('paybyqrlink')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <MembershipSection
            enabled={membershipEnabled}
            rolePath="Cashier"
            orderType={orderType}
            subtotal={checkoutBilling ? checkoutBilling.subtotal : (Number(passedOrderData?.subtotal) || 0)}
            items={checkoutItems}
            phone={!isQuickOrder ? String(formattedPhoneNumber || phoneNumber).trim() : ''}
            appliedMembership={appliedMembership}
            appliedCoupon={appliedCoupon}
            onMembershipApplied={(res) => {
              setMembershipRemovedByUser(false);
              setAppliedMembership(res);
            }}
            onMembershipRemoved={() => {
              setMembershipRemovedByUser(true);
              setAppliedMembership(null);
            }}
            disabled={isSubmittingOrder || isCurrentTabBlocked}
          />

          <CouponSection
            enabled={couponEnabled}
            rolePath="Cashier"
            orderType={orderType}
            subtotal={checkoutBilling ? checkoutBilling.subtotal : (Number(passedOrderData?.subtotal) || 0)}
            remainingSubtotal={
              checkoutBilling
                ? (checkoutBilling.remainingAfterMembership ?? checkoutBilling.subtotal)
                : null
            }
            blockedByMembership={Boolean(checkoutBilling?.couponBlockedByMembership)}
            phone={!isQuickOrder ? String(formattedPhoneNumber || phoneNumber).trim() : ''}
            appliedCoupon={appliedCoupon}
            discountAmount={checkoutBilling ? (checkoutBilling.discountAmount || 0) : (Number(passedOrderData?.discountAmount) || 0)}
            onCouponApplied={async (couponObj) => {
              setAppliedCoupon(couponObj);
              await saveAppliedCoupon(couponObj);
            }}
            onCouponRemoved={async () => {
              setAppliedCoupon(null);
              await clearAppliedCoupon();
            }}
            disabled={isSubmittingOrder || isCurrentTabBlocked}
          />

          {Boolean(checkoutBilling || passedOrderData) && (
            <>
              <GiftCardCheckoutCard
                backendUrl={BACKEND_URL}
                ownerId={rewardIdsMeta.ownerId}
                branchId={rewardIdsMeta.branchId}
                giftCardsEnabled={giftCardsEnabled}
                grossDue={Math.max(
                  0,
                  Number(checkoutBilling ? checkoutBilling.grandTotal : (passedOrderData?.grandTotal || 0)) -
                    (isDineIn ? Number(selectedTableDeposit?.amount || 0) : 0)
                )}
                appliedGiftCards={appliedGiftCards}
                onChangeGiftCards={setAppliedGiftCards}
                disabled={isSubmittingOrder || isCurrentTabBlocked}
              />
              <CashbackCheckoutCard
                cashbackEnabled={cashbackEnabled}
                walletLookup={walletLookup}
              />
              <BillSection
                overallTotal={parseFloat((checkoutBilling ? checkoutBilling.subtotal : (passedOrderData?.subtotal || 0)) || 0).toFixed(currencySettings.currencyDecimal)}
                discountAmount={checkoutBilling ? (checkoutBilling.discountAmount || 0) : (Number(passedOrderData?.discountAmount) || 0)}
                coupon={checkoutBilling ? checkoutBilling.coupon : (appliedCoupon || passedOrderData?.coupon || null)}
                membershipDiscountAmount={checkoutBilling ? (checkoutBilling.membershipDiscountAmount || 0) : (Number(passedOrderData?.membershipDiscountAmount) || 0)}
                appliedMembership={checkoutBilling ? checkoutBilling.membership : (passedOrderData?.membership || null)}
                billingSummary={checkoutBilling}
                beforeTaxCharges={checkoutBilling ? checkoutBilling.beforeTaxCharges : (passedOrderData?.beforeTaxCharges || [])}
                taxes={checkoutBilling?.taxRows?.length ? checkoutBilling.taxRows : (passedOrderData?.taxes || [])}
                totalExclusiveTax={checkoutBilling ? checkoutBilling.totalExclusiveTax : (Number(passedOrderData?.totalExclusiveTax ?? passedOrderData?.totaltax) || 0)}
                afterTaxCharges={checkoutBilling ? checkoutBilling.afterTaxCharges : (passedOrderData?.afterTaxCharges || [])}
                roundoff={checkoutBilling ? checkoutBilling.roundoff : (passedOrderData?.roundoff || { status: false })}
                grandTotal={parseFloat((checkoutBilling ? checkoutBilling.grandTotal : (passedOrderData?.grandTotal || 0)) || 0).toFixed(currencySettings.currencyDecimal)}
                reservationDeposit={isDineIn && Number(selectedTableDeposit?.amount || 0) > 0 ? selectedTableDeposit : null}
                giftCardPaid={appliedGiftCards.reduce((s, c) => s + Math.max(0, Number(c.amount || 0)), 0)}
                hideButton={true}
              />
            </>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[
              styles.createButton,
              paymentMethod === PAYMENT_ONLINE && !isCurrentTabBlocked && styles.payByQrCreateButton,
              isCurrentTabBlocked && styles.createButtonBlocked,
            ]}
            onPress={handleCreateOrder}
            activeOpacity={isCurrentTabBlocked ? 1 : 0.85}
            disabled={isSubmittingOrder || isCurrentTabBlocked}
          >
            <MaterialIcons
              name={
                isCurrentTabBlocked
                  ? 'lock-outline'
                  : (paymentMethod === PAYMENT_ONLINE ? 'qr-code-2' : 'check-circle')
              }
              size={22}
              color={
                !isCurrentTabBlocked && paymentMethod === PAYMENT_ONLINE
                  ? '#FFFFFF'
                  : theme.colors.text
              }
            />
            <Text
              style={[
                styles.createButtonText,
                !isCurrentTabBlocked && paymentMethod === PAYMENT_ONLINE && styles.payByQrCreateButtonText,
              ]}
            >
              {isCurrentTabBlocked
                ? (getTranslation('blockedafterhours'))
                : (paymentMethod === PAYMENT_ONLINE &&
                  Math.max(
                    0,
                    Number(checkoutBilling ? checkoutBilling.grandTotal : (passedOrderData?.grandTotal || 0)) -
                    (isDineIn ? Number(selectedTableDeposit?.amount || 0) : 0) -
                    appliedGiftCards.reduce((s, c) => s + Math.max(0, Number(c.amount || 0)), 0)
                  ) > 0
                  ? getTranslation('paybyqrlink')
                  : getTranslation('createorder'))}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {isDineIn && (
        <TableSelectionModal
          visible={tableModalVisible}
          onClose={() => setTableModalVisible(false)}
          onScanQR={handleScanQR}
          onTableSelected={handleTableSelected}
          currentTableNo={tableNo}
        />
      )}

      <PayByQrLinkModal
        visible={Boolean(qrOrder)}
        onClose={() => {
          setQrOrder(null);
          showToast('success', getTranslation('success'), getTranslation('orderconfirmed'));
          navigation.navigate('MainApp', { screen: getTranslation('orders') });
        }}
        order={qrOrder}
        orderId={qrOrder?._id}
        backendUrl={BACKEND_URL}
        routePrefix="/Employee/Order/Cashier"
        onPaymentSuccess={() => {
          setQrOrder(null);
          fetchActiveShift();
          navigation.navigate('MainApp', { screen: getTranslation('orders') });
        }}
      />

      <OrderStatusModal
        ref={excessDepositModalRef}
        title={getTranslation('excessdepositremaining')}
        message={excessDepositInfo ? getTranslation('excessdepositremainingmsg', excessDepositInfo) : ''}
        iconName="info-outline"
        iconColor="#D97706"
        showCancelButton={false}
        confirmText="close"
        onConfirm={() => navigation.navigate('MainApp', { screen: getTranslation('orders') })}
        onCancel={() => navigation.navigate('MainApp', { screen: getTranslation('orders') })}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: theme.spacing.lg,
    paddingBottom: theme.spacing.xl,
  },
  backButton: { marginRight: 8 },
  operatingHoursBanner: {
    marginHorizontal: 0,
    marginBottom: 12,
  },
  guestInsightStrip: {
    marginTop: -4,
    marginBottom: 14,
  },
  deliveryAddressInput: {
    textAlignVertical: 'top',
    minHeight: 80,
  },
  payByQrMethodOptionText: {
    color: '#0D9488',
  },
  orderTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.lg,
    marginBottom: theme.spacing.lg,
  },
  orderTypeBadgeText: {
    fontSize: theme.fontSizes.lg,
    fontWeight: theme.fontWeights.bold,
    marginLeft: theme.spacing.sm,
  },
  noTableBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#D4E6CF',
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.lg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  noTableBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    flex: 1,
  },
  noTableIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EEF6EC',
    justifyContent: 'center',
    alignItems: 'center',
  },
  noTableTextWrap: {
    flex: 1,
  },
  noTableTitle: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
  },
  noTableSubtitle: {
    fontSize: theme.fontSizes.xs,
    color: theme.colors.textLight,
    marginTop: 2,
  },
  cardShadowWrapper: {
    marginBottom: theme.spacing.lg,
  },
  tableNoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.lg,
    gap: theme.spacing.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  tableNoTouchable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  clearTableButton: {
    padding: theme.spacing.xs,
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoIconBox: {
    width: 36,
    height: 36,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.primary,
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
  field: {
    marginBottom: theme.spacing.lg,
  },
  label: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textDark,
    marginBottom: theme.spacing.sm,
  },
  phoneFlagButton: {
    width: 60,
  },
  phoneCountryPickerButton: {
    paddingLeft: theme.spacing.sm,
  },
  phoneInputContainerNew: {
    flex: 1,
    height: 50,
    backgroundColor: 'transparent',
  },
  phoneInputTextContainer: {
    backgroundColor: 'transparent',
    paddingVertical: 0,
    paddingHorizontal: 0,
    height: 50,
  },
  phoneTextInputStyle: {
    fontFamily: theme.fontFamily.default,
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.medium,
    color: theme.colors.textPrimary,
    height: 50,
  },
  phoneCodeTextStyle: {
    fontFamily: theme.fontFamily.default,
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.medium,
    color: theme.colors.textPrimary,
  },
  paymentMethodRow: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  paymentMethodOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.sm,
    borderRadius: theme.borderRadius.lg,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  paymentMethodOptionSelected: {
    borderColor: theme.colors.primary,
    backgroundColor: `${theme.colors.primary}12`,
  },
  paymentMethodOptionText: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textMuted,
  },
  paymentMethodOptionTextSelected: {
    color: theme.colors.primary,
  },
  payByQrMethodOptionSelected: {
    borderColor: '#0D9488',
    backgroundColor: '#0D9488',
  },
  payByQrMethodOptionTextSelected: {
    color: '#FFFFFF',
  },
  footer: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    backgroundColor: theme.colors.backgroundLight,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.borderRadius.lg,
    backgroundColor: theme.colors.success,
  },
  payByQrCreateButton: {
    backgroundColor: '#0D9488',
  },
  createButtonBlocked: {
    backgroundColor: '#EF4444',
    opacity: 0.7,
  },
  createButtonText: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.text,
  },
  payByQrCreateButtonText: {
    color: '#FFFFFF',
  },
});

export default CashierCheckoutScreen;