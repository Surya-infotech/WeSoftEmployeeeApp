import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useRoute } from '@react-navigation/native';
import Constants from "expo-constants";
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PhoneInput from "react-native-phone-number-input";
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import { useCurrency } from '../../../hooks/useCurrency';
import theme from '../../../styles/theme';
import { showToast } from '../../../Components/Custom/Toast';
import LoadingModal from '../../../Components/Custom/LoadingModal';
import CustomInput from '../../../Components/Custom/CustomInput';
import BillSection from '../../../Components/Waiter/Cart/BillSection';
import GuestInsightStrip from '../../../Components/Custom/GuestInsightStrip';
import { computeCartBilling } from '../../../utils/billingCalculator';
import {
  clearAppliedCoupon,
  notifyCartUpdated,
} from '../../../utils/cartService';
import { isOrderTypeBlockedAfterHours } from '../../../utils/branchHoursHelper';

const CustomerSearchScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { getTranslation } = useTranslation();
  const { formatPrice, currencySettings } = useCurrency();
  const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
  const phoneInput = useRef(null);
  const { orderData } = route.params || {};
  const [phoneNumber, setPhoneNumber] = useState('');
  const [formattedPhoneNumber, setFormattedPhoneNumber] = useState('');
  const [countryCode, setCountryCode] = useState('IN');
  const [customer, setCustomer] = useState(null);
  const [guestSummary, setGuestSummary] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchPerformed, setSearchPerformed] = useState(false);
  const [isUpdatingExistingOrder, setIsUpdatingExistingOrder] = useState(false);
  const [checkoutPosPayload, setCheckoutPosPayload] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [
          storedOrderNo,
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
          AsyncStorage.getItem('currentOrderNo'),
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
        setIsUpdatingExistingOrder(Boolean(storedOrderNo));
        setCheckoutPosPayload({
          branchTaxes: orderData?.branchTaxes?.length
            ? orderData.branchTaxes
            : (storedTaxes ? JSON.parse(storedTaxes) : []),
          orderTypeDetails: storedOrderTypes ? JSON.parse(storedOrderTypes) : (orderData?.orderTypeTaxes || []),
          taxApplicationMode: orderData?.taxApplicationMode || taxApplicationMode || 'apply_all',
          itemTaxOverridesBranch: orderData?.itemTaxOverridesBranch ?? (itemTaxOverridesBranch === 'true'),
          itemTaxOverridesOrderType: orderData?.itemTaxOverridesOrderType ?? (itemTaxOverridesOrderType === 'true'),
          orderTypeTaxOverridesBranch: orderData?.orderTypeTaxOverridesBranch ?? (orderTypeTaxOverridesBranch === 'true'),
          inclusiveTaxIncreasesPrice: orderData?.inclusiveTaxIncreasesPrice ?? (inclusiveTaxIncreasesPrice === 'true'),
          additionalCharges: storedAdditionalCharges ? JSON.parse(storedAdditionalCharges) : [],
          specialDayCharges: storedSpecialDayCharges ? JSON.parse(storedSpecialDayCharges) : [],
          roundoff: orderData?.roundoff?.status
            ? orderData.roundoff
            : (storedRoundoff ? JSON.parse(storedRoundoff) : (orderData?.roundoff || { status: false })),
        });
      } catch (err) {
        console.log('Error loading Waiter checkout config:', err);
      }
    })();
  }, [orderData]);

  const checkoutBilling =
    !isUpdatingExistingOrder && orderData?.items?.length && checkoutPosPayload
      ? computeCartBilling(
        orderData.items,
        checkoutPosPayload,
        orderData?.ordertype || 'Dine-in',
        null,
        currencySettings.currencyDecimal,
        null,
      )
      : null;

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: getTranslation("searchcustomer"),
      headerTitleAlign: "left",
      headerBackVisible: false,
      headerLeft: () => (
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, getTranslation]);

  const handleSearch = async () => {
    if (!phoneNumber.trim()) {
      showToast('error', getTranslation('error'), getTranslation('pleaseentermobilenumber'));
      return;
    }

    const fullMobileNumber = String(formattedPhoneNumber || phoneNumber);

    setIsSearching(true);
    setSearchPerformed(true);
    setCustomer(null);
    setGuestSummary(null);

    try {
      const [ownerId, branchId] = await Promise.all([
        AsyncStorage.getItem('ownerid'),
        AsyncStorage.getItem('selectedBranchid'),
      ]);
      const qs = new URLSearchParams();
      if (ownerId) qs.set('ownerId', ownerId);
      if (branchId) qs.set('branchId', branchId);
      const querySuffix = qs.toString() ? `?${qs.toString()}` : '';
      const response = await fetch(
        `${BACKEND_URL}/Employee/Cart/SearchByMobile/${encodeURIComponent(fullMobileNumber)}${querySuffix}`,
        {
          method: 'GET',
          headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
        }
      );

      const data = await response.json();
      if (response.ok) {
        if (data.customer || data.guestSummary) {
          setCustomer(data.customer || null);
          setGuestSummary(data.guestSummary || null);
          showToast('success', getTranslation('success'), getTranslation('customerfound'));
        } else {
          setCustomer(null);
          setGuestSummary(null);
          showToast('error', getTranslation('error'), getTranslation('nocustomerfound'));
        }
      } else {
        setCustomer(null);
        setGuestSummary(null);
        showToast('error', getTranslation('error'), getTranslation('failedtosearchcustomer'));
      }
    } catch (error) {
      console.log('Customer search error:', error);
      setCustomer(null);
      setGuestSummary(null);
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    } finally {
      setIsSearching(false);
    }
  };

  const handleConfirm = async () => {
    if (!phoneNumber.trim()) {
      showToast('error', getTranslation('error'), getTranslation('pleaseentermobilenumber'));
      return;
    }

    if (!orderData.tableid) {
      showToast('error', getTranslation('error'), getTranslation('tablenotfound'));
      return;
    }

    setIsSubmitting(true);

    try {
      const employeeid = await AsyncStorage.getItem('employeeid');
      const branchid = await AsyncStorage.getItem('selectedBranchid');
      const ownerid = await AsyncStorage.getItem('ownerid');
      const customerid = customer?.customerid || null;
      const fullMobileNumber = String(formattedPhoneNumber || phoneNumber);

      const effectiveTaxes = checkoutBilling?.taxRows?.length ? checkoutBilling.taxRows : (orderData?.taxes || []);
      const effectiveTotalTax = checkoutBilling ? checkoutBilling.totalExclusiveTax : (orderData?.totaltax || orderData?.totalExclusiveTax || 0);
      const effectiveGrandTotal = checkoutBilling ? checkoutBilling.grandTotal : (orderData?.totalprice || orderData?.grandTotal || 0);
      const effectiveRoundoff = checkoutBilling ? checkoutBilling.roundoff : (orderData?.roundoff || { status: false });

      const additionalCharges = checkoutBilling
        ? (checkoutBilling.additionalCharges || [])
        : (orderData?.additionalCharges || orderData?.additional_charges || []);
      const specialDayCharges = checkoutBilling
        ? (checkoutBilling.specialDayCharges || [])
        : (orderData?.specialDayCharges || orderData?.special_charges || orderData?.specialdaycharges || []);

      const orderPayload = {
        ...orderData,
        customerid,
        fullMobileNumber,
        ordertype: orderData?.ordertype || 'Dine-in',
        discountAmount: 0,
        coupon: null,
        couponcode: null,
        memberCode: '',
        membershipId: null,
        removeMembership: true,
        membershipDiscountAmount: 0,
        membership: null,
        loyaltyPointsDiscount: 0,
        pointsToRedeem: 0,
        giftCards: [],
        taxes: effectiveTaxes,
        totaltax: effectiveTotalTax,
        totalExclusiveTax: effectiveTotalTax,
        roundoff: effectiveRoundoff,
        roundoffAmount: effectiveRoundoff?.roundedAmount ?? 0,
        beforeTaxCharges: checkoutBilling ? (checkoutBilling.beforeTaxCharges || []) : (orderData?.beforeTaxCharges || []),
        afterTaxCharges: checkoutBilling ? (checkoutBilling.afterTaxCharges || []) : (orderData?.afterTaxCharges || []),
        grandTotal: effectiveGrandTotal,
        totalprice: effectiveGrandTotal,
        additionalCharges,
        specialDayCharges,
        additional_charges: additionalCharges,
        special_charges: specialDayCharges,
        specialdaycharges: specialDayCharges,
        channel: orderData?.channel || 'employee_app',
      };

      const storedOrderNo = await AsyncStorage.getItem('currentOrderNo');

      const statusRaw = await AsyncStorage.getItem('selectedBranchStatus');
      const branchStatus = statusRaw ? JSON.parse(statusRaw) : null;
      const afterHoursRaw = await AsyncStorage.getItem('selectedBranchAfterHoursOrdering');
      const afterHoursOrdering = afterHoursRaw ? JSON.parse(afterHoursRaw) : null;

      if (isOrderTypeBlockedAfterHours(orderPayload.ordertype, branchStatus, afterHoursOrdering)) {
        const displayLbl = getTranslation(orderPayload.ordertype);
        const notAvailMsg = getTranslation('ordertypenotavailableafterhours');
        showToast('error', getTranslation('error'), `${displayLbl} ${notAvailMsg}.`);
        setIsSubmitting(false);
        return;
      }
      let response;
      if (storedOrderNo) {
        const custId = customerid || '0';
        response = await fetch(`${BACKEND_URL}/Employee/Cart/UpdateOrder/${employeeid}/${branchid}/${ownerid}/${storedOrderNo}/${custId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
          body: JSON.stringify(orderPayload),
        });
      } else {
        response = await fetch(`${BACKEND_URL}/Employee/Cart/AddOrder/${employeeid}/${branchid}/${ownerid}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
          body: JSON.stringify(orderPayload),
        });
      }

      const data = await response.json();

      if (response.ok) {
        const currentOrderId = await AsyncStorage.getItem('currentOrderId');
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
        showToast('success', getTranslation('success'), storedOrderNo ? getTranslation('orderupdatedsuccessfully') : getTranslation('orderconfirmed'));
        if (storedOrderNo && currentOrderId) {
          navigation.navigate('OrderDetail', { orderId: currentOrderId, orderNo: storedOrderNo });
        } else {
          navigation.navigate('MainApp', { screen: getTranslation('orders') });
        }
      } else {
        const errorMessages = {
          "Table No. not found. Please Scan the Table Qr Code": getTranslation('tablenotfound'),
          "Table is not available for ordering. Please select another table": getTranslation('tableisnotavailablefororderingpleaseselectanothertable'),
        };
        showToast('error', getTranslation('orderfailed'), errorMessages[data.message] || data.message || getTranslation('failedtoprocessorder'));
      }
    } catch (error) {
      console.log('Order confirmation error:', error);
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <View style={styles.searchSection}>
            <CustomInput
              label={getTranslation("mobilenumber")}
              renderCustomInput={() => (
                <PhoneInput
                  ref={phoneInput}
                  defaultValue={phoneNumber}
                  defaultCode={countryCode}
                  layout="first"
                  onChangeText={(text) => {
                    setPhoneNumber(text);
                    setCustomer(null);
                    setGuestSummary(null);
                    setSearchPerformed(false);
                  }}
                  onChangeFormattedText={(text) => {
                    setFormattedPhoneNumber(text);
                  }}
                  onChangeCountry={(country) => {
                    setCountryCode(country.cca2);
                  }}
                  withDarkTheme={false}
                  withShadow={false}
                  autoFocus={false}
                  containerStyle={styles.phoneInputContainerNew}
                  textContainerStyle={styles.phoneInputTextContainer}
                  textInputStyle={styles.phoneTextInputStyle}
                  codeTextStyle={styles.phoneCodeTextStyle}
                  flagButtonStyle={styles.phoneFlagButton}
                  countryPickerButtonStyle={styles.phoneCountryPickerButton}
                  placeholder={getTranslation("mobilenumber")}
                  textInputProps={{
                    placeholderTextColor: theme.colors.textLight,
                  }}
                />
              )}
            />

            <TouchableOpacity
              style={[styles.searchButton, isSearching && styles.searchButtonDisabled]}
              onPress={handleSearch}
              disabled={isSearching}
            >
              {isSearching ? (
                <ActivityIndicator color="white" size="small" />
              ) : (
                <>
                  <MaterialIcons name="search" size={20} color="white" style={styles.searchIcon} />
                  <Text style={styles.searchButtonText}>{getTranslation("search")}</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {searchPerformed && (
            <View style={styles.resultsContainer}>
              {customer ? (
                <>
                  <View style={styles.resultsHeader}>
                    <MaterialIcons name="person" size={24} color={theme.colors.primary} />
                    <Text style={styles.resultsTitle}>
                      {getTranslation('customerdetails')}
                    </Text>
                  </View>

                  <View style={styles.customerCard}>
                    <View style={styles.customerHeader}>
                      <View style={styles.customerAvatar}>
                        <MaterialIcons name="person" size={24} color="white" />
                      </View>
                      <View style={styles.customerInfo}>
                        <Text style={styles.customerName} numberOfLines={1}>
                          {customer.customerfirstname} {customer.customerlastname}
                        </Text>
                        {Boolean(customer.phone) && (
                          <View style={styles.customerPhoneRow}>
                            <MaterialIcons name="phone" size={14} color={theme.colors.primary} />
                            <Text style={styles.detailValue} numberOfLines={1}>
                              {customer.phone}
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                    <GuestInsightStrip
                      guestSummary={guestSummary}
                      formatPrice={formatPrice}
                      showGuestName={false}
                      showRewards={false}
                    />
                  </View>
                </>
              ) : !isSearching && (
                <View style={styles.noResultsContainer}>
                  <View style={styles.noResultsIconContainer}>
                    <MaterialIcons name="search-off" size={60} color="#E5E7EB" />
                  </View>
                  <Text style={styles.noResultsTitle}>
                    {getTranslation('nocustomersfound')}
                  </Text>
                  <Text style={styles.noResultsText}>
                    {getTranslation('trydifferentnumber')}
                  </Text>
                </View>
              )}

              {!isUpdatingExistingOrder && Boolean(checkoutBilling || orderData) && (
                <View style={styles.couponWrap}>
                  <BillSection
                    overallTotal={parseFloat((checkoutBilling ? checkoutBilling.subtotal : (orderData?.subtotal || 0)) || 0).toFixed(currencySettings.currencyDecimal)}
                    discountAmount={0}
                    coupon={null}
                    membershipDiscountAmount={0}
                    appliedMembership={null}
                    billingSummary={checkoutBilling}
                    beforeTaxCharges={checkoutBilling ? checkoutBilling.beforeTaxCharges : (orderData?.beforeTaxCharges || [])}
                    taxes={checkoutBilling?.taxRows?.length ? checkoutBilling.taxRows : (orderData?.taxes || [])}
                    totalExclusiveTax={checkoutBilling ? checkoutBilling.totalExclusiveTax : (Number(orderData?.totalExclusiveTax ?? orderData?.totaltax) || 0)}
                    afterTaxCharges={checkoutBilling ? checkoutBilling.afterTaxCharges : (orderData?.afterTaxCharges || [])}
                    roundoff={checkoutBilling ? checkoutBilling.roundoff : (orderData?.roundoff || { status: false })}
                    grandTotal={parseFloat((checkoutBilling ? checkoutBilling.grandTotal : (orderData?.grandTotal || 0)) || 0).toFixed(currencySettings.currencyDecimal)}
                    giftCardPaid={0}
                    hideButton={true}
                  />
                </View>
              )}

              <TouchableOpacity
                style={[styles.confirmButton, isSubmitting && styles.confirmButtonDisabled]}
                onPress={handleConfirm}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <ActivityIndicator color="white" size="small" />
                ) : (
                  <>
                    <MaterialIcons name="check-circle" size={20} color="white" style={styles.confirmIcon} />
                    <Text style={styles.confirmButtonText}>
                      {getTranslation("confirmorder")}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>

      <LoadingModal visible={isSubmitting} loadingText={getTranslation("creatingorder")} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  container: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  backButton: { marginRight: 8 },
  couponWrap: {
    marginTop: 14,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 20,
  },
  searchSection: {
    marginBottom: 20,
  },
  phoneFlagButton: {
    width: 60,
  },
  phoneCountryPickerButton: {
    paddingLeft: 10,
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
  searchButton: {
    backgroundColor: theme.colors.primary,
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  searchButtonDisabled: {
    backgroundColor: '#9CA3AF',
  },
  searchIcon: {
    marginRight: 8,
  },
  searchButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  resultsContainer: {
    marginTop: 20,
  },
  resultsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  resultsTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: theme.colors.primary,
    marginLeft: 8,
  },
  customerCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  customerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  customerAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  customerInfo: {
    flex: 1,
    gap: 4,
  },
  customerName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1F2937',
  },
  customerPhoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailValue: {
    fontSize: 14,
    color: '#6B7280',
    fontWeight: '600',
    flexShrink: 1,
  },
  confirmButton: {
    backgroundColor: '#10B981',
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  confirmButtonDisabled: {
    backgroundColor: '#9CA3AF',
  },
  confirmIcon: {
    marginRight: 8,
  },
  confirmButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  noResultsContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    backgroundColor: 'white',
    borderRadius: 16,
    marginBottom: 20,
  },
  noResultsIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#F9FAFB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  noResultsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1F2937',
    textAlign: 'center',
    marginBottom: 8,
  },
  noResultsText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 20,
  },
});

export default CustomerSearchScreen;