import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, DeviceEventEmitter, Easing, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { showToast } from "../../../Components/Custom/Toast";
import BarcodeQuickScanBar from '../../../Components/Custom/BarcodeQuickScanBar';
import WeightEntryModal from '../../../Components/Custom/WeightEntryModal';
import { getOrderItemBaseLineAmount, isWeightedOrderItem } from '../../../utils/scaleBarcodeParser';
import ItemModificationSheet from '../../../Components/Waiter/Home/ItemModificationSheet';
import { useTranslation } from '../../../context/translation';
import { useCurrency } from '../../../hooks/useCurrency';
import useEmployeeDetails from '../../../hooks/useEmployeeDetails';
import theme from '../../../styles/theme';
import {
  getCart,
  saveCart,
  clearAppliedCoupon,
  mergeMatchingCartItems,
  notifyCartUpdated,
} from '../../../utils/cartService';
import Constants from 'expo-constants';
import LoadingModal from '../../../Components/Custom/LoadingModal';
import BillSection from '../../../Components/Waiter/Cart/BillSection';
import BranchOperatingHoursBanner from '../../../Components/Custom/Branch/BranchOperatingHoursBanner';
import { isOrderTypeBlockedAfterHours } from '../../../utils/branchHoursHelper';
import CartItem from '../../../Components/Waiter/Cart/CartItem';
import AiUpsellStrip from '../../../Components/Custom/AiUpsellStrip';
import TableSelectionModal from '../../../Components/Waiter/Cart/TableSelectionModal';
import { computeCartBilling } from '../../../utils/billingCalculator';

const CartScreen = () => {
  const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL;
  const navigation = useNavigation();
  const { getTranslation } = useTranslation();
  const { formatPrice, currencySettings } = useCurrency();
  const { ownerId, branchId, hasAiAccess } = useEmployeeDetails();
  const itemModificationSheetRef = useRef();
  const [rawMenuItems, setRawMenuItems] = useState([]);
  const [cartItems, setCartItems] = useState([]);
  const translateYAnimation = useRef(new Animated.Value(0)).current;
  const [overallTotal, setOverallTotal] = useState(0);
  const [taxes, setTaxes] = useState([]);
  const [grandTotal, setGrandTotal] = useState(0);
  const [tableNo, setTableNo] = useState(null);
  const [orderNo, setOrderNo] = useState(null);
  const [currentEditingItem, setCurrentEditingItem] = useState(null);
  const [weightEditItem, setWeightEditItem] = useState(null);
  const [tableModalVisible, setTableModalVisible] = useState(false);
  const [pendingOrderProceed, setPendingOrderProceed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: getTranslation('cart'),
      headerTitleStyle: { fontWeight: '700', fontSize: 20, },
      headerRight: () => (
        cartItems.length > 0 ? (
          <View style={styles.headerRightContainer}>
            <TouchableOpacity onPress={() => navigation.navigate('CartPreview')} activeOpacity={0.7}>
              <MaterialIcons name="preview" size={24} color={theme.colors.primary} />
            </TouchableOpacity>
          </View>
        ) : null
      ),
    });
  }, [navigation, cartItems.length, getTranslation]);

  const [taxRows, setTaxRows] = useState([]);
  const [selectedOrderType, setSelectedOrderType] = useState('Dine-in');
  const [branchStatus, setBranchStatus] = useState(null);
  const [afterHoursOrdering, setAfterHoursOrdering] = useState(null);
  const [posPayload, setPosPayload] = useState({});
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

  const loadCartItems = useCallback(async () => {
    try {
      const cart = await getCart();
      const mergedCart = mergeMatchingCartItems(cart);
      if (mergedCart.length !== cart.length) {
        await saveCart(mergedCart);
      }
      setCartItems(mergedCart);
      await clearAppliedCoupon().catch(() => { });
      if (mergedCart.length === 0) {
        setOverallTotal(0);
        setTaxRows([]);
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
    } catch (error) {
      console.log('Error loading cart items from AsyncStorage:', error);
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    }
  }, [getTranslation]);

  const loadTaxes = useCallback(async () => {
    try {
      const storedTaxes = await AsyncStorage.getItem('selectedBranchTaxes');
      const storedOrderTypes = await AsyncStorage.getItem('selectedBranchOrderTypeDetails');
      const statusRaw = await AsyncStorage.getItem('selectedBranchStatus');
      const parsedStatus = statusRaw ? JSON.parse(statusRaw) : null;
      setBranchStatus(parsedStatus);
      const afterHoursRaw = await AsyncStorage.getItem('selectedBranchAfterHoursOrdering');
      const parsedAfterHours = afterHoursRaw ? JSON.parse(afterHoursRaw) : null;
      setAfterHoursOrdering(parsedAfterHours);
      const taxApplicationMode = await AsyncStorage.getItem('taxApplicationMode');
      const itemTaxOverridesBranch = (await AsyncStorage.getItem('itemTaxOverridesBranch')) === 'true';
      const itemTaxOverridesOrderType = (await AsyncStorage.getItem('itemTaxOverridesOrderType')) === 'true';
      const orderTypeTaxOverridesBranch = (await AsyncStorage.getItem('orderTypeTaxOverridesBranch')) === 'true';
      const inclusiveTaxIncreasesPrice = (await AsyncStorage.getItem('inclusiveTaxIncreasesPrice')) === 'true';
      const storedAdditionalCharges = await AsyncStorage.getItem('selectedBranchAdditionalCharges');
      const storedSpecialDayCharges = await AsyncStorage.getItem('selectedBranchSpecialDayCharges');
      const storedRoundoff = await AsyncStorage.getItem('selectedBranchRoundoff');
      const storedRawMenu = await AsyncStorage.getItem('waiterRawMenuItems');
      if (storedRawMenu) {
        try {
          const parsedRaw = JSON.parse(storedRawMenu);
          if (Array.isArray(parsedRaw)) setRawMenuItems(parsedRaw);
        } catch {
          /* ignore */
        }
      }

      const branchTaxesParsed = storedTaxes ? JSON.parse(storedTaxes) : [];
      const orderTypesParsed = storedOrderTypes ? JSON.parse(storedOrderTypes) : [];
      const additionalChargesParsed = storedAdditionalCharges ? JSON.parse(storedAdditionalCharges) : [];
      const specialDayChargesParsed = storedSpecialDayCharges ? JSON.parse(storedSpecialDayCharges) : [];
      const roundoffParsed = storedRoundoff ? JSON.parse(storedRoundoff) : { status: false };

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

      const storedOrderType = (await AsyncStorage.getItem('orderType')) || (await AsyncStorage.getItem('selectedOrderType'));
      if (storedOrderType) {
        try {
          const parsed = JSON.parse(storedOrderType);
          setSelectedOrderType(parsed?.ordertypename || parsed?.ordertypeid || storedOrderType);
        } catch {
          setSelectedOrderType(storedOrderType);
        }
      }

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

  const loadTableNo = useCallback(async () => {
    try {
      const storedTableNo = await AsyncStorage.getItem('selectedTableNo');
      if (storedTableNo) {
        setTableNo(storedTableNo);
      } else {
        setTableNo(null);
      }
    } catch (error) {
      console.log('Error loading table number from AsyncStorage:', error);
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    }
  }, [getTranslation]);

  const loadOrderNo = useCallback(async () => {
    try {
      const storedOrderNo = await AsyncStorage.getItem('currentOrderNo');
      if (storedOrderNo) {
        setOrderNo(storedOrderNo);
      } else {
        setOrderNo(null);
      }
    } catch (error) {
      console.log('Error loading order number from AsyncStorage:', error);
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    }
  }, [getTranslation]);

  useFocusEffect(
    useCallback(() => {
      loadCartItems();
      loadTaxes();
      loadTableNo();
      loadOrderNo();
    }, [loadCartItems, loadTableNo, loadOrderNo, loadTaxes])
  );

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('cartUpdated', loadCartItems);
    return () => sub.remove();
  }, [loadCartItems]);

  useEffect(() => {
    if (cartItems.length > 0) {
      const billing = computeCartBilling(
        cartItems,
        posPayload,
        selectedOrderType,
        null,
        currencySettings.currencyDecimal,
      );
      setOverallTotal(billing.subtotal);
      setTaxRows(billing.taxRows);
      setGrandTotal(billing.grandTotal);
      setBillingSummary(billing);
    } else {
      setOverallTotal(0);
      setTaxRows([]);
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
  }, [cartItems, posPayload, selectedOrderType, currencySettings.currencyDecimal]);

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

  const handleItemTotalChange = useCallback(() => {
    if (cartItems.length > 0) {
      const billing = computeCartBilling(
        cartItems,
        posPayload,
        selectedOrderType,
        null,
        currencySettings.currencyDecimal,
      );
      setOverallTotal(billing.subtotal);
      setTaxRows(billing.taxRows);
      setGrandTotal(billing.grandTotal);
    }
  }, [cartItems, posPayload, selectedOrderType, currencySettings.currencyDecimal]);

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

  const handleSpecialInstructionsBlur = () => {
    setCartItems(prev => {
      const mergedCart = mergeMatchingCartItems(prev);
      if (mergedCart.length !== prev.length) {
        updateCartInStorage(mergedCart);
        return mergedCart;
      }
      return prev;
    });
  };

  const handleModifyAddons = (cartItem) => {
    const itemForSheet = {
      id: cartItem.itemId,
      name: cartItem.name,
      price: cartItem.price,
      image: cartItem.image,
      description: cartItem.description,
      addons: cartItem.addons || [],
      cartItemId: cartItem.cartItemId,
    };

    setCurrentEditingItem(cartItem);
    itemModificationSheetRef.current.open(itemForSheet);
  };

  const handleAddonUpdateFromSheet = async (updatedAddons) => {
    if (!currentEditingItem) return;

    const updatedCart = cartItems.map(item => {
      if (item.cartItemId === currentEditingItem.cartItemId) {
        return {
          ...item,
          addons: updatedAddons,
        };
      }
      return item;
    });

    const mergedCart = mergeMatchingCartItems(updatedCart);
    setCartItems(mergedCart);
    await updateCartInStorage(mergedCart);
    setCurrentEditingItem(null);
  };

  const prepareOrderData = async () => {
    const currency = await AsyncStorage.getItem("selectedBranchcurrency");
    const tableid = await AsyncStorage.getItem("selectedTableId");
    const storedTaxMode = await AsyncStorage.getItem('taxApplicationMode');
    const storedIncTax = await AsyncStorage.getItem('inclusiveTaxIncreasesPrice');
    const storedItemTaxBranch = await AsyncStorage.getItem('itemTaxOverridesBranch');
    const storedItemTaxOT = await AsyncStorage.getItem('itemTaxOverridesOrderType');
    const storedOTTaxBranch = await AsyncStorage.getItem('orderTypeTaxOverridesBranch');

    const computedSubtotal = parseFloat(billingSummary.subtotal || overallTotal).toFixed(currencySettings.currencyDecimal);
    const computedGrandTotal = parseFloat(billingSummary.grandTotal || grandTotal).toFixed(currencySettings.currencyDecimal);
    const computedTaxList = billingSummary.taxRows.length > 0 ? billingSummary.taxRows : (taxRows.length > 0 ? taxRows : taxes);
    const computedTotalTax = parseFloat(billingSummary.totalExclusiveTax || 0).toFixed(currencySettings.currencyDecimal);

    const additionalCharges = billingSummary.additionalCharges || [];
    const specialDayCharges = billingSummary.specialDayCharges || [];

    const processedItems = (cartItems || []).map((item) => {
      const itemQuantity = Number(item.quantity || item.qty || 1);
      const itemPrice = Number(item.price || 0);
      const itemRawPrice = Number(item.rawPrice !== undefined ? item.rawPrice : itemPrice);

      const selectedAddons = (item.addons || [])
        .filter((addon) => addon.selected === true || addon.selected === undefined)
        .map((addon) => {
          const addonPrice = Number(addon.price || addon.addonprice || 0);
          return {
            addonid: addon.addonid,
            addonname: addon.addonname || addon.name,
            addonprice: addonPrice,
            price: addonPrice,
            selected: true,
          };
        });

      const addonMultiplier = isWeightedOrderItem(item) ? 1 : itemQuantity;
      const itemAddonsTotal = selectedAddons.reduce((sum, a) => sum + a.addonprice * addonMultiplier, 0);
      const itemAmount = Number((getOrderItemBaseLineAmount(item) + itemAddonsTotal).toFixed(currencySettings.currencyDecimal));

      const itemTaxList = (item.taxes || [])
        .filter((t) => !t.taxLevel || String(t.taxLevel).toLowerCase() === 'item')
        .map((t) => ({
          taxid: t.taxid != null && !isNaN(Number(t.taxid)) ? Number(t.taxid) : undefined,
          taxname: String(t.taxname || ''),
          taxtype: String(t.taxtype || 'percentage').toLowerCase() === 'fixed' ? 'fixed' : 'percentage',
          taxcomputation: String(t.taxcomputation || 'exclusive').toLowerCase() === 'inclusive' ? 'inclusive' : 'exclusive',
          taxLevel: 'item',
          price: Number(t.price ?? t.rate ?? 0),
          calculatedAmount: Number(t.calculatedAmount ?? t.amount ?? 0),
        }));

      const appliedTaxList = (item.appliedTaxes && item.appliedTaxes.length > 0)
        ? item.appliedTaxes.map((t) => ({
          taxid: t.taxid != null && !isNaN(Number(t.taxid)) ? Number(t.taxid) : undefined,
          taxname: String(t.taxname || ''),
          taxtype: String(t.taxtype || 'percentage').toLowerCase() === 'fixed' ? 'fixed' : 'percentage',
          taxcomputation: String(t.taxcomputation || 'exclusive').toLowerCase() === 'inclusive' ? 'inclusive' : 'exclusive',
          taxLevel: ['branch', 'ordertype', 'item'].includes(String(t.taxLevel || '').toLowerCase()) ? String(t.taxLevel).toLowerCase() : 'item',
          price: Number(t.price ?? t.rate ?? 0),
          calculatedAmount: Number(t.calculatedAmount ?? t.amount ?? 0),
        }))
        : itemTaxList;

      return {
        ...item,
        cartItemId: item.cartItemId,
        itemId: item.itemId || item.id || item._id,
        itemid: item.itemid != null ? item.itemid : (item.itemId != null ? item.itemId : (item.id != null ? item.id : undefined)),
        menuid: item.menuid != null ? item.menuid : (item.menuId != null ? item.menuId : undefined),
        name: item.name || item.itemname,
        itemname: item.name || item.itemname,
        quantity: itemQuantity,
        qty: itemQuantity,
        price: itemPrice,
        rawPrice: itemRawPrice,
        amount: itemAmount,
        addons: selectedAddons,
        taxes: itemTaxList,
        appliedTaxes: appliedTaxList,
        itemtype: item.itemtype || 'Veg',
        specialInstructions: item.specialInstructions || '',
      };
    });

    return {
      items: processedItems,
      subtotal: computedSubtotal,
      subtotalprice: computedSubtotal,
      discountAmount: 0,
      coupon: null,
      couponcode: null,
      channel: 'employee_app',
      beforeTaxCharges: billingSummary.beforeTaxCharges || [],
      taxes: computedTaxList,
      branchTaxes: (computedTaxList || []).filter(t => t.taxLevel === 'branch' && t.taxname),
      orderTypeTaxes: (computedTaxList || []).filter(t => t.taxLevel === 'ordertype' && t.taxname),
      itemTaxes: (computedTaxList || []).filter(t => t.taxLevel === 'item' && t.taxname),
      totalExclusiveTax: computedTotalTax,
      totaltax: computedTotalTax,
      afterTaxCharges: billingSummary.afterTaxCharges || [],
      additionalCharges,
      specialDayCharges,
      additional_charges: additionalCharges,
      special_charges: specialDayCharges,
      specialdaycharges: specialDayCharges,
      roundoff: billingSummary.roundoff || { status: false },
      roundoffAmount: billingSummary.roundoff?.roundedAmount ?? 0,
      grandTotal: computedGrandTotal,
      totalprice: computedGrandTotal,
      currencySymbol: currencySettings.currencySymbol,
      currency,
      ordertype: selectedOrderType || 'Dine-in',
      tableid,
      taxApplicationMode: posPayload?.taxApplicationMode || storedTaxMode || 'apply_all',
      inclusiveTaxIncreasesPrice: posPayload?.inclusiveTaxIncreasesPrice !== undefined ? Boolean(posPayload.inclusiveTaxIncreasesPrice) : storedIncTax === 'true',
      itemTaxOverridesBranch: posPayload?.itemTaxOverridesBranch !== undefined ? Boolean(posPayload.itemTaxOverridesBranch) : storedItemTaxBranch === 'true',
      itemTaxOverridesOrderType: posPayload?.itemTaxOverridesOrderType !== undefined ? Boolean(posPayload.itemTaxOverridesOrderType) : storedItemTaxOT === 'true',
      orderTypeTaxOverridesBranch: posPayload?.orderTypeTaxOverridesBranch !== undefined ? Boolean(posPayload.orderTypeTaxOverridesBranch) : storedOTTaxBranch === 'true',
    };
  };

  const handleProceedToOrder = async () => {
    try {
      if (isSubmitting) return;

      const isCurrentOrderTypeBlocked = isOrderTypeBlockedAfterHours(selectedOrderType, branchStatus, afterHoursOrdering);
      if (isCurrentOrderTypeBlocked) {
        const displayLbl = getTranslation(selectedOrderType);
        const notAvailMsg = getTranslation('ordertypenotavailableafterhours');
        showToast('error', getTranslation('error'), `${displayLbl} ${notAvailMsg}.`);
        return;
      }
      const storedOrderNo = await AsyncStorage.getItem('currentOrderNo');
      if (storedOrderNo) {
        setIsSubmitting(true);
        const employeeid = await AsyncStorage.getItem('employeeid');
        const branchid = await AsyncStorage.getItem('selectedBranchid');
        const ownerid = await AsyncStorage.getItem('ownerid');
        const currentOrderId = await AsyncStorage.getItem('currentOrderId');
        const storedCustomerId = await AsyncStorage.getItem('currentOrderCustomerId');
        const customerid = storedCustomerId || '0';

        const orderData = await prepareOrderData();
        const payload = {
          ...orderData,
          customerid,
        };

        const response = await fetch(`${BACKEND_URL}/Employee/Cart/UpdateOrder/${employeeid}/${branchid}/${ownerid}/${storedOrderNo}/${customerid}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
          body: JSON.stringify(payload),
        });

        const data = await response.json();

        if (response.ok) {
          await AsyncStorage.removeItem('cart');
          await clearAppliedCoupon();
          await AsyncStorage.removeItem('currentOrderNo');
          await AsyncStorage.removeItem('currentOrderId');
          await AsyncStorage.removeItem('currentOrderCustomerId');
          await AsyncStorage.removeItem('currentOrderCustomerName');
          await AsyncStorage.removeItem('currentOrderCustomerPhone');
          await AsyncStorage.removeItem('selectedTableId');
          await AsyncStorage.removeItem('selectedTableNo');
          await AsyncStorage.removeItem('existingOrderSummary');
          notifyCartUpdated();
          setCartItems([]);
          setOverallTotal(0);
          setGrandTotal(0);
          setOrderNo(null);
          setTableNo(null);
          showToast('success', getTranslation('success'), getTranslation('orderupdatedsuccessfully'));
          if (currentOrderId) {
            navigation.navigate('OrderDetail', { orderId: currentOrderId, orderNo: storedOrderNo });
          } else {
            navigation.navigate('MainApp', { screen: getTranslation('orders') });
          }
        } else {
          showToast('error', getTranslation('orderfailed'), data.message || getTranslation('somethingWentWrong'));
        }
        setIsSubmitting(false);
        return;
      }

      const currentTableId = await AsyncStorage.getItem('selectedTableId');
      const role = await AsyncStorage.getItem('employeerole');

      if (!currentTableId && role !== 'Cashier') {
        setPendingOrderProceed(true);
        setTableModalVisible(true);
        return;
      }

      const orderData = await prepareOrderData();
      navigation.navigate('CustomerSearch', { orderData });
    } catch (error) {
      console.log('Error creating/updating order:', error);
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
      setIsSubmitting(false);
    }
  };

  const handleScanQR = () => {
    navigation.navigate('QRScanner', { returnToCart: true });
  };

  const handleTableSelected = async (selectedTable) => {
    setTableNo(selectedTable.tableno);
    if (pendingOrderProceed) {
      setPendingOrderProceed(false);
      setTimeout(async () => {
        try {
          const orderData = await prepareOrderData();
          orderData.tableid = selectedTable._id || selectedTable.tableid?.toString();
          navigation.navigate('CustomerSearch', { orderData });
        } catch (err) {
          console.log('Error navigating to CustomerSearch after selecting table:', err);
        }
      }, 150);
    }
  };

  const isCurrentOrderTypeBlocked = isOrderTypeBlockedAfterHours(selectedOrderType, branchStatus, afterHoursOrdering);

  return (
    <View style={styles.fullScreenContainer}>
      <ScrollView
        contentContainerStyle={styles.scrollViewContent}
        showsVerticalScrollIndicator={false}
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
          {cartItems.length > 0 && !tableNo && !orderNo && (
            <TouchableOpacity
              style={styles.noTableBanner}
              activeOpacity={0.8}
              onPress={() => {
                setPendingOrderProceed(false);
                setTableModalVisible(true);
              }}
            >
              <View style={styles.noTableBannerLeft}>
                <View style={styles.noTableIconWrap}>
                  <MaterialIcons name="table-restaurant" size={20} color={theme.colors.primary} />
                </View>
                <View style={styles.noTableTextWrap}>
                  <Text style={styles.noTableTitle}>
                    {getTranslation("notableselected")}
                  </Text>
                  <Text style={styles.noTableSubtitle}>
                    {getTranslation("taptochoosetable")}
                  </Text>
                </View>
              </View>
              <MaterialIcons name="chevron-right" size={22} color={theme.colors.primary} />
            </TouchableOpacity>
          )}

          {(tableNo || orderNo) && (
            <View style={styles.infoCardsRow}>
              {tableNo && (
                <View style={styles.cardShadowWrapper}>
                  <TouchableOpacity
                    style={styles.tableNoContainer}
                    activeOpacity={0.7}
                    onPress={() => {
                      setPendingOrderProceed(false);
                      setTableModalVisible(true);
                    }}
                  >
                    <View style={styles.infoIconBox}>
                      <MaterialIcons name="table-restaurant" size={18} color={theme.colors.text} />
                    </View>
                    <View style={styles.infoTextContainer}>
                      <Text style={styles.infoLabel}>{getTranslation("tableno")}</Text>
                      <Text style={styles.infoValue}>{tableNo}</Text>
                    </View>
                    <MaterialIcons name="edit" size={16} color={theme.colors.textLight} />
                  </TouchableOpacity>
                </View>
              )}

              {orderNo && (
                <View style={styles.cardShadowWrapper}>
                  <View style={styles.orderNoContainer}>
                    <View style={styles.infoIconBox}>
                      <MaterialIcons name="receipt" size={18} color={theme.colors.text} />
                    </View>
                    <View style={styles.infoTextContainer}>
                      <Text style={styles.infoLabel}>{getTranslation("orderno")}</Text>
                      <Text style={styles.infoValue}>#{orderNo}</Text>
                    </View>
                  </View>
                </View>
              )}
            </View>
          )}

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
              <Text style={styles.emptyCartTitle}>{getTranslation("yourcartisempty")}</Text>
              <Text style={styles.emptyCartSubtitle}>{getTranslation("additemtoyourcarttogetstarted")}</Text>
              <TouchableOpacity
                style={styles.browseItemsButton}
                onPress={() => navigation.navigate('MainApp', { screen: 'Home' })}
                activeOpacity={0.8}
              >
                <Text style={styles.browseItemsText}>{getTranslation("browseitems")}</Text>
                <MaterialIcons name="arrow-forward" size={20} color={theme.colors.primary} />
              </TouchableOpacity>
            </View>
          ) : (
            <View>
              <BranchOperatingHoursBanner branchStatus={branchStatus} />
              <View style={styles.itemsHeader}>
                <MaterialIcons name="shopping-bag" size={22} color={theme.colors.primary} />
                <Text style={styles.title}>{getTranslation("itemdetails")}</Text>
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
                    onSpecialInstructionsBlur={handleSpecialInstructionsBlur}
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

              <BillSection
                overallTotal={parseFloat(billingSummary.subtotal || overallTotal).toFixed(currencySettings.currencyDecimal)}
                discountAmount={0}
                coupon={null}
                billingSummary={{ ...billingSummary, discountAmount: 0, coupon: null, membershipDiscountAmount: 0, membership: null }}
                beforeTaxCharges={billingSummary.beforeTaxCharges}
                taxes={billingSummary.taxRows.length > 0 ? billingSummary.taxRows : (taxRows.length > 0 ? taxRows : taxes)}
                totalExclusiveTax={billingSummary.totalExclusiveTax}
                afterTaxCharges={billingSummary.afterTaxCharges}
                roundoff={billingSummary.roundoff}
                grandTotal={parseFloat(billingSummary.grandTotal || grandTotal).toFixed(currencySettings.currencyDecimal)}
                prepareOrderData={prepareOrderData}
                onAddOrder={handleProceedToOrder}
                isBlocked={isCurrentOrderTypeBlocked}
                buttonText={isCurrentOrderTypeBlocked ? (getTranslation('blockedafterhours')) : undefined}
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

      <TableSelectionModal
        visible={tableModalVisible}
        onClose={() => {
          setTableModalVisible(false);
          setPendingOrderProceed(false);
        }}
        onScanQR={handleScanQR}
        onTableSelected={handleTableSelected}
        currentTableNo={tableNo}
      />

      <LoadingModal visible={isSubmitting} loadingText={getTranslation("processingorder")} />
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
  },
  container: {
    flex: 1,
    padding: theme.spacing.sm,
    backgroundColor: theme.colors.backgroundLight,
  },
  infoCardsRow: {
    flexDirection: 'row',
    marginBottom: theme.spacing.sm,
    gap: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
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
    marginBottom: theme.spacing.sm,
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
    flex: 1,
    paddingVertical: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs - 2,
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
  orderNoContainer: {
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
    paddingVertical: theme.spacing.huge,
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

export default CartScreen;