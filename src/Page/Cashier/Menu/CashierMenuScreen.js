import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { DeviceEventEmitter, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { showToast } from '../../../Components/Custom/Toast';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import useEmployeeDetails from '../../../hooks/useEmployeeDetails';
import { BRANCH_CURRENCY_UPDATED_EVENT } from '../../../hooks/useCurrency';
import { calculateItemPrice } from '../../../utils/priceCalculator';
import CashierMenuBrowsePanel from './CashierMenuBrowsePanel';
import { isUsableMenuImageUri, resolveMenuImageUri } from '../../../utils/menuImageUri';
import { getOrderTypeIcon } from '../../../utils/statusUtils';
import BranchOperatingHoursBanner from '../../../Components/Custom/Branch/BranchOperatingHoursBanner';
import { isOrderTypeBlockedAfterHours } from '../../../utils/branchHoursHelper';
import CashierShiftBar from '../../../Components/Cashier/Shift/CashierShiftBar';
import { HeaderIconButton, headerIconStyles } from '../../../Components/General/HeaderNotificationButton';

const MENU_IMAGE_PREFETCH_LIMIT = 48;
const QUICK_ORDER_TYPE = 'Quick Order';

const orderTypeDisplayName = (ot) => {
  if (!ot) return '';
  const raw = ot.ordertypename;
  return typeof raw === 'string' ? raw.trim() : '';
};

const CashierMenuScreen = () => {
  const navigation = useNavigation();
  const { getTranslation } = useTranslation();
  const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
  const { ownerId, branchId, loadingEmployeeDetails, fetchEmployeeDetails } = useEmployeeDetails();
  const [menuItems, setMenuItems] = useState([]);
  const [dealsBundles, setDealsBundles] = useState([]);
  const [posPayload, setPosPayload] = useState(null);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [branchOrderTypes, setBranchOrderTypes] = useState([]);
  const [branchPosEnabled, setBranchPosEnabled] = useState(false);
  const [selectedOrderType, setSelectedOrderType] = useState(QUICK_ORDER_TYPE);
  const [branchStatus, setBranchStatus] = useState(null);
  const [afterHoursOrdering, setAfterHoursOrdering] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const expiryTimeStr = await AsyncStorage.getItem('selectionExpiry');
      if (!expiryTimeStr || cancelled) return;
      const expiryTime = parseInt(expiryTimeStr, 10);
      if (Date.now() <= expiryTime) return;
      await AsyncStorage.multiRemove([
        'selectionExpiry',
        'qrcodescanner',
        'selectedTableId',
        'selectedTableNo',
        'cart',
        'appliedCoupon',
        'currentOrderId',
        'currentOrderNo',
        'selectedBranchOrderTypeDetails',
        'selectedBranchPos',
      ]);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchMenuData = async () => {
    if (ownerId && branchId && !loadingEmployeeDetails) {
      setLoadingMenu(true);
      try {
        const response = await fetch(`${BACKEND_URL}/Employee/Home/GetItemcategory/${ownerId}/${branchId}`, {
          method: 'GET',
          headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
        });
        if (!response.ok) {
          const errorData = await response.json();
          console.log('Error fetching menu data:', errorData);
          showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
          setLoadingMenu(false);
          return;
        }
        const data = await response.json();
        const formattedItemCategories = data.formattedItemCategories || [];
        setPosPayload(data);

        if (data.branchTaxes && Array.isArray(data.branchTaxes)) {
          await AsyncStorage.setItem('selectedBranchTaxes', JSON.stringify(data.branchTaxes));
        } else await AsyncStorage.removeItem('selectedBranchTaxes');

        if (data.branchStatus) {
          await AsyncStorage.setItem('selectedBranchStatus', JSON.stringify(data.branchStatus));
          setBranchStatus(data.branchStatus);
        } else {
          await AsyncStorage.removeItem('selectedBranchStatus');
          setBranchStatus(null);
        }

        if (data.afterHoursOrdering) {
          await AsyncStorage.setItem('selectedBranchAfterHoursOrdering', JSON.stringify(data.afterHoursOrdering));
          setAfterHoursOrdering(data.afterHoursOrdering);
        } else {
          await AsyncStorage.removeItem('selectedBranchAfterHoursOrdering');
          setAfterHoursOrdering(null);
        }

        if (data.orderTypeDetails && Array.isArray(data.orderTypeDetails)) {
          await AsyncStorage.setItem('selectedBranchOrderTypeDetails', JSON.stringify(data.orderTypeDetails));
          const enabled = data.orderTypeDetails.filter(
            (ot) => ot && (ot.isEnabled === undefined || ot.isEnabled === true),
          );
          setBranchOrderTypes(enabled);
        } else {
          await AsyncStorage.removeItem('selectedBranchOrderTypeDetails');
          setBranchOrderTypes([]);
        }

        if (data.taxApplicationMode) {
          await AsyncStorage.setItem('taxApplicationMode', data.taxApplicationMode);
        }
        if (typeof data.itemTaxOverridesBranch === 'boolean') {
          await AsyncStorage.setItem('itemTaxOverridesBranch', data.itemTaxOverridesBranch ? 'true' : 'false');
        }
        if (typeof data.itemTaxOverridesOrderType === 'boolean') {
          await AsyncStorage.setItem('itemTaxOverridesOrderType', data.itemTaxOverridesOrderType ? 'true' : 'false');
        }
        if (typeof data.orderTypeTaxOverridesBranch === 'boolean') {
          await AsyncStorage.setItem('orderTypeTaxOverridesBranch', data.orderTypeTaxOverridesBranch ? 'true' : 'false');
        }
        if (typeof data.inclusiveTaxIncreasesPrice === 'boolean') {
          await AsyncStorage.setItem('inclusiveTaxIncreasesPrice', data.inclusiveTaxIncreasesPrice ? 'true' : 'false');
        }

        if (data.additionalCharges && Array.isArray(data.additionalCharges)) {
          await AsyncStorage.setItem('selectedBranchAdditionalCharges', JSON.stringify(data.additionalCharges));
        } else await AsyncStorage.removeItem('selectedBranchAdditionalCharges');

        if (data.specialDayCharges && Array.isArray(data.specialDayCharges)) {
          await AsyncStorage.setItem('selectedBranchSpecialDayCharges', JSON.stringify(data.specialDayCharges));
        } else await AsyncStorage.removeItem('selectedBranchSpecialDayCharges');

        if (data.roundoff) {
          await AsyncStorage.setItem('selectedBranchRoundoff', JSON.stringify(data.roundoff));
        } else await AsyncStorage.removeItem('selectedBranchRoundoff');

        if (typeof data.pos === 'boolean') {
          await AsyncStorage.setItem('selectedBranchPos', data.pos ? 'true' : 'false');
          setBranchPosEnabled(data.pos);
        } else {
          await AsyncStorage.setItem('selectedBranchPos', 'true');
          setBranchPosEnabled(true);
        }

        if (data.branchSetting && typeof data.branchSetting.assigntochef === 'boolean') {
          await AsyncStorage.setItem('selectedBranchAssignToChef', data.branchSetting.assigntochef ? 'true' : 'false');
        }
        if (typeof data.couponEnabled === 'boolean') {
          await AsyncStorage.setItem('selectedBranchCouponEnabled', data.couponEnabled ? 'true' : 'false');
        } else if (data.modules && typeof data.modules.coupon === 'boolean') {
          await AsyncStorage.setItem('selectedBranchCouponEnabled', data.modules.coupon ? 'true' : 'false');
        }
        if (typeof data.membershipEnabled === 'boolean') {
          await AsyncStorage.setItem('selectedBranchMembershipEnabled', data.membershipEnabled ? 'true' : 'false');
        } else if (data.modules && typeof data.modules.membership === 'boolean') {
          await AsyncStorage.setItem('selectedBranchMembershipEnabled', data.modules.membership ? 'true' : 'false');
        }

        try {
          if (data.currency != null) await AsyncStorage.setItem('selectedBranchcurrency', data.currency);
          if (data.currencysymbol != null) await AsyncStorage.setItem('selectedBranchcurrencysymbol', data.currencysymbol);
          if (data.currencyposition != null) await AsyncStorage.setItem('currencyposition', data.currencyposition);
          if (data.thousandseparator != null) await AsyncStorage.setItem('thousandseparator', data.thousandseparator);
          if (data.decimalseparator != null) await AsyncStorage.setItem('decimalseparator', data.decimalseparator);
          if (data.decimal != null) await AsyncStorage.setItem('currencydecimal', data.decimal.toString());
          DeviceEventEmitter.emit(BRANCH_CURRENCY_UPDATED_EVENT);
        } catch (storageError) {
          console.log('Failed to store branch details in AsyncStorage:', storageError);
          showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        }

        const formattedMenuItems = [];
        formattedItemCategories.forEach((category) => {
          const categoryImageUrl = resolveMenuImageUri(
            [category.imageUrl, category.ImageUrl],
            BACKEND_URL,
          );
          category.menuGroups.forEach((menuGroup) => {
            const menuDetails = menuGroup.menuDetails;
            const menuImageUrl = resolveMenuImageUri(
              [menuDetails?.imageUrl, menuDetails?.ImageUrl, menuDetails?.menuImageUrl],
              BACKEND_URL,
            );
            menuGroup.itemDetails.forEach((item) => {
              const itemImageUrl = resolveMenuImageUri(
                [item.imageUrl, item.ImageUrl, item.image],
                BACKEND_URL,
              );
              formattedMenuItems.push({
                id: (item.itemid || item.itemId || item.id || '').toString(),
                sku: item.sku || '',
                barcode: item.barcode || '',
                secondaryBarcodes: Array.isArray(item.secondaryBarcodes) ? item.secondaryBarcodes : [],
                pricingMode: item.pricingMode === 'weight' ? 'weight' : 'fixed',
                weightUnit: ['kg', 'g', 'lb'].includes(item.weightUnit) ? item.weightUnit : 'kg',
                scalePluCode: item.scalePluCode || '',
                allowManualWeightEntry: item.allowManualWeightEntry !== false,
                category: category.itemcategoryname || category.categoryName || '',
                categoryImageUrl,
                name: item.itemname || item.itemName || item.name || '',
                itemtype: item.itemtype || item.itemType || (item.isVeg === true ? 'veg' : item.isVeg === false ? 'non-veg' : ''),
                description: item.description || '',
                price: Number(item.price) || 0,
                rawPrice: Number(item.price) || 0,
                taxes: Array.isArray(item.taxes) ? item.taxes : [],
                currency: item.currency || data.currency,
                currencysymbol: item.currencysymbol || data.currencysymbol,
                image: itemImageUrl,
                imageUrl: itemImageUrl,
                menuid: menuDetails?.menuid,
                menuDetails: menuDetails
                  ? { ...menuDetails, imageUrl: menuImageUrl ?? menuDetails.imageUrl }
                  : menuDetails,
                menuImageUrl: menuImageUrl ?? menuDetails?.imageUrl,
                addons: item.addons || [],
              });
            });
          });
        });

        const prefetchUrls = new Set();
        formattedMenuItems.forEach((row) => {
          if (isUsableMenuImageUri(row.imageUrl)) prefetchUrls.add(row.imageUrl.trim());
          if (isUsableMenuImageUri(row.categoryImageUrl)) prefetchUrls.add(row.categoryImageUrl.trim());
          if (isUsableMenuImageUri(row.menuImageUrl)) prefetchUrls.add(row.menuImageUrl.trim());
        });
        [...prefetchUrls].slice(0, MENU_IMAGE_PREFETCH_LIMIT).forEach((url) => {
          Image.prefetch(url).catch(() => { });
        });
        setMenuItems(formattedMenuItems);
        await AsyncStorage.setItem('cashierRawMenuItems', JSON.stringify(formattedMenuItems)).catch(() => { });

        const rawDeals = Array.isArray(data.dealsBundles) ? data.dealsBundles : [];
        const formattedDeals = rawDeals.map((bundle) => {
          const isAvail = bundle.status !== false && bundle.status !== 'false' && bundle.isAvailable !== false;
          const imageUrl = resolveMenuImageUri(
            [bundle.imageUrl, bundle.ImageUrl, bundle.image],
            BACKEND_URL,
          );
          const bItems = Array.isArray(bundle.bundleItems) && bundle.bundleItems.length > 0
            ? bundle.bundleItems
            : (Array.isArray(bundle.items) ? bundle.items : []);
          return {
            id: `deal_${bundle.dealsbundlesid}`,
            dealsbundlesid: bundle.dealsbundlesid,
            name: bundle.dealsbundlesname || '',
            dealsbundlesname: bundle.dealsbundlesname || '',
            bundletype: bundle.bundletype || 'Combo',
            itemtype: bundle.itemtype || 'Veg',
            price: Number(bundle.price) || 0,
            rawPrice: Number(bundle.price) || 0,
            image: imageUrl,
            imageUrl,
            description: bundle.description || '',
            addons: Array.isArray(bundle.addons) ? bundle.addons : [],
            items: bItems,
            bundleItems: bItems,
            availability: bundle.availability,
            availabilityBadge: bundle.availabilityBadge || (isAvail ? 'Available' : 'Unavailable'),
            sessionBadge: bundle.sessionBadge || '',
            statusColor: bundle.statusColor || (isAvail ? 'success' : 'danger'),
            mealsessions: Array.isArray(bundle.mealsessions) ? bundle.mealsessions : [],
            isAvailable: isAvail,
            isDeal: true,
            taxes: Array.isArray(bundle.taxes) ? bundle.taxes : [],
          };
        });
        setDealsBundles(formattedDeals);
        await AsyncStorage.setItem('cashierRawDeals', JSON.stringify(formattedDeals)).catch(() => { });

        setLoadingMenu(false);
      } catch (error) {
        console.log('Failed to fetch menu data:', error);
        showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        setLoadingMenu(false);
      }
    }
  };

  useEffect(() => {
    fetchEmployeeDetails();
  }, [fetchEmployeeDetails]);

  useEffect(() => {
    fetchMenuData();
  }, [BACKEND_URL, ownerId, branchId, loadingEmployeeDetails]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchEmployeeDetails();
    await fetchMenuData();
    setRefreshing(false);
  }, [ownerId, branchId, loadingEmployeeDetails]);

  const displayMenuItems = useMemo(() => {
    if (!posPayload) return menuItems;
    return menuItems.map((item) => ({
      ...item,
      price: calculateItemPrice(item, posPayload, selectedOrderType),
    }));
  }, [menuItems, posPayload, selectedOrderType]);

  const displayDeals = useMemo(() => {
    if (!posPayload) return dealsBundles;
    return dealsBundles.map((deal) => ({
      ...deal,
      price: calculateItemPrice(deal, posPayload, selectedOrderType),
    }));
  }, [dealsBundles, posPayload, selectedOrderType]);

  useLayoutEffect(() => {
    const showSearch = !loadingEmployeeDetails && !!ownerId;
    navigation.setOptions({
      headerTitleAlign: 'left',
      headerTitle: () => (
        <Text style={styles.headerTitleText}>
          {getTranslation('menus')}
        </Text>
      ),
      headerRight: () =>
        showSearch ? (
          <View style={headerIconStyles.headerRightContainer}>
            <HeaderIconButton
              iconName="search"
              iconSize={22}
              onPress={() => navigation.navigate('Search', { menuItems: displayMenuItems })}
              accessibilityLabel={getTranslation('search')}
            />
          </View>
        ) : null,
    });
  }, [navigation, displayMenuItems, loadingEmployeeDetails, ownerId, getTranslation]);

  const loadOrderTypes = useCallback(async () => {
    try {
      const posRaw = await AsyncStorage.getItem('selectedBranchPos');
      const isPos = posRaw === null ? true : posRaw === 'true';
      setBranchPosEnabled(isPos);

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
      setBranchOrderTypes(enabled);

      const storedSelected = await AsyncStorage.getItem('cashierSelectedOrderType');

      setSelectedOrderType((prev) => {
        const current = storedSelected || prev;
        const labelOf = (o) => orderTypeDisplayName(o);
        const valid = new Set(
          enabled.map((o) => labelOf(o)).filter((s) => s.length > 0),
        );
        if (isPos) valid.add(QUICK_ORDER_TYPE);

        const allTabs = [];
        if (isPos) allTabs.push(QUICK_ORDER_TYPE);
        enabled.forEach((o) => {
          const l = labelOf(o);
          if (l) allTabs.push(l);
        });

        const allowedTabs = allTabs.filter(
          (t) => !isOrderTypeBlockedAfterHours(t, parsedStatus, parsedAfterHours)
        );

        if (allowedTabs.includes(current)) {
          return current;
        }
        if (allowedTabs.length > 0) {
          return allowedTabs[0];
        }
        if (current && valid.has(current)) {
          return current;
        }
        return isPos ? QUICK_ORDER_TYPE : (allTabs[0] || QUICK_ORDER_TYPE);
      });
    } catch (error) {
      console.log('Error loading order types from AsyncStorage:', error);
      setBranchOrderTypes([]);
      setBranchPosEnabled(true);
      setSelectedOrderType(QUICK_ORDER_TYPE);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadOrderTypes();
    }, [loadOrderTypes])
  );

  useEffect(() => {
    if (selectedOrderType) {
      AsyncStorage.setItem('cashierSelectedOrderType', selectedOrderType).catch(() => { });
    }
  }, [selectedOrderType]);

  const handleSelectOrderType = async (orderType) => {
    const isBlocked = isOrderTypeBlockedAfterHours(orderType, branchStatus, afterHoursOrdering);
    if (isBlocked) {
      const displayLbl = getTranslation(orderType);
      const notAvailMsg = getTranslation('ordertypenotavailableafterhours');
      showToast('warning', getTranslation('warning'), `${displayLbl} ${notAvailMsg}.`);
      return;
    }
    setSelectedOrderType(orderType);
    await AsyncStorage.setItem('cashierSelectedOrderType', orderType).catch(() => { });
  };

  const renderTopOrderSection = () => {
    const hasOrderTabs = branchPosEnabled || branchOrderTypes.length > 0;
    if (!hasOrderTabs) {
      return null;
    }

    const quickLabel = getTranslation('quickorder');
    const isQuickBlocked = isOrderTypeBlockedAfterHours(QUICK_ORDER_TYPE, branchStatus, afterHoursOrdering);

    return (
      <View style={styles.orderTypeSection}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.orderTypesScrollContent}
        >
          {branchPosEnabled ? (
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => handleSelectOrderType(QUICK_ORDER_TYPE)}
              style={[
                styles.orderTypeTab,
                selectedOrderType === QUICK_ORDER_TYPE && styles.orderTypeTabSelected,
                isQuickBlocked && styles.orderTypeTabBlocked,
              ]}
            >
              <View
                style={[
                  styles.orderTypeIconBox,
                  selectedOrderType === QUICK_ORDER_TYPE && styles.orderTypeIconBoxSelected,
                  isQuickBlocked && styles.orderTypeIconBoxBlocked,
                ]}
              >
                <MaterialIcons
                  name={isQuickBlocked ? "lock-outline" : getOrderTypeIcon('Quick Order')}
                  size={18}
                  color={
                    selectedOrderType === QUICK_ORDER_TYPE
                      ? theme.colors.primary
                      : isQuickBlocked
                        ? "#DC2626"
                        : "#555"
                  }
                />
              </View>
              <Text
                style={[
                  styles.orderTypeTabText,
                  selectedOrderType === QUICK_ORDER_TYPE && styles.orderTypeTabTextSelected,
                  isQuickBlocked && styles.orderTypeTabTextBlocked,
                ]}
                numberOfLines={1}
              >
                {quickLabel}
              </Text>
            </TouchableOpacity>
          ) : null}

          {branchOrderTypes.map((ot, index) => {
            const rawLabel = orderTypeDisplayName(ot);
            const label = rawLabel || String(index + 1);
            const selected = selectedOrderType === label;
            const isBlocked = isOrderTypeBlockedAfterHours(label, branchStatus, afterHoursOrdering);
            const iconName = isBlocked ? "lock-outline" : getOrderTypeIcon(label);
            return (
              <TouchableOpacity
                key={`order-type-${index}-${label}`}
                activeOpacity={0.75}
                onPress={() => handleSelectOrderType(label)}
                style={[
                  styles.orderTypeTab,
                  selected && styles.orderTypeTabSelected,
                  isBlocked && styles.orderTypeTabBlocked,
                ]}
              >
                <View
                  style={[
                    styles.orderTypeIconBox,
                    selected && styles.orderTypeIconBoxSelected,
                    isBlocked && styles.orderTypeIconBoxBlocked,
                  ]}
                >
                  <MaterialIcons
                    name={iconName}
                    size={18}
                    color={
                      selected
                        ? theme.colors.primary
                        : isBlocked
                          ? "#DC2626"
                          : "#555"
                    }
                  />
                </View>
                <Text
                  style={[
                    styles.orderTypeTabText,
                    selected && styles.orderTypeTabTextSelected,
                    isBlocked && styles.orderTypeTabTextBlocked,
                  ]}
                  numberOfLines={1}
                >
                  {rawLabel ? getTranslation(rawLabel) : `${getTranslation("type")} ${index + 1}`}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  if (!loadingEmployeeDetails && !ownerId) {
    return (
      <View style={styles.screenContainer}>
        <View style={styles.noJobContainer}>
          <MaterialIcons name="work-off" size={80} color={theme.colors.primaryLight} />
          <Text style={styles.noJobTitle}>{getTranslation('noCurrentJobFound')}</Text>
          <Text style={styles.noJobMessage}>{getTranslation('noCurrentJobMessage')}</Text>
          <TouchableOpacity activeOpacity={0.9} onPress={onRefresh} style={styles.refreshBtnWrap}>
            <LinearGradient
              colors={[theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.refreshButton}
            >
              <Text style={styles.refreshButtonText}>{getTranslation('refresh')}</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screenContainer}>
      <BranchOperatingHoursBanner branchStatus={branchStatus} />
      <CashierShiftBar />
      {renderTopOrderSection()}
      <CashierMenuBrowsePanel
        navigation={navigation}
        menuItems={displayMenuItems}
        dealsBundles={displayDeals}
        loading={loadingMenu}
        ownerId={ownerId}
        branchId={branchId}
        posPayload={posPayload}
        refreshing={refreshing}
        onRefresh={onRefresh}
        selectedOrderType={selectedOrderType}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  headerTitleText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111',
  },
  orderTypeSection: {
    backgroundColor: theme.colors.card || '#FFFFFF',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight || '#F0F0F0',
  },
  orderTypesScrollContent: {
    paddingVertical: 4,
    paddingHorizontal: 2,
    alignItems: 'center',
    flexDirection: 'row',
  },
  orderTypeTab: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card || '#FFFFFF',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    marginRight: 10,
    borderWidth: 1.5,
    borderColor: '#e5e5e5',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  orderTypeTabSelected: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  orderTypeTabBlocked: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
    opacity: 0.7,
  },
  orderTypeIconBox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.colors.primary + '15',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  orderTypeIconBoxSelected: {
    backgroundColor: '#FFFFFF',
  },
  orderTypeIconBoxBlocked: {
    backgroundColor: '#FEE2E2',
  },
  orderTypeTabText: {
    fontSize: 13,
    fontWeight: theme.fontWeights.semibold || '600',
    color: theme.colors.textDark || '#111',
  },
  orderTypeTabTextSelected: {
    color: '#FFFFFF',
    fontWeight: theme.fontWeights.bold || '700',
  },
  orderTypeTabTextBlocked: {
    color: '#991B1B',
  },
  noJobContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  noJobTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 20,
    marginBottom: 10,
    textAlign: 'center',
  },
  noJobMessage: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 30,
  },
  refreshBtnWrap: {
    borderRadius: 10,
    overflow: 'hidden',
    ...theme.shadows.small,
  },
  refreshButton: {
    paddingHorizontal: 30,
    paddingVertical: 12,
    borderRadius: 10,
  },
  refreshButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default CashierMenuScreen;