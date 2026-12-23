import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { BackHandler, DeviceEventEmitter, Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import Logo from "../../../../assets/EmployeeLogo.png";
import { showToast } from '../../../Components/Custom/Toast';
import HeaderNotificationButton, { HeaderIconButton, headerIconStyles } from '../../../Components/General/HeaderNotificationButton';
import CashierMenuBrowsePanel from '../../Cashier/Menu/CashierMenuBrowsePanel';
import BranchOperatingHoursBanner from '../../../Components/Custom/Branch/BranchOperatingHoursBanner';
import WaiterCallAlertBanner from '../../../Components/Waiter/WaiterCallAlertBanner';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import useEmployeeDetails from '../../../hooks/useEmployeeDetails';
import { BRANCH_CURRENCY_UPDATED_EVENT } from '../../../hooks/useCurrency';
import { resolveMenuImageUri } from '../../../utils/menuImageUri';
import { calculateItemPrice } from '../../../utils/priceCalculator';
import { notifyCartUpdated } from '../../../utils/cartService';

/** Add-ons from item document matching backend get_itemcategory response */
const getAddonsForItem = (item) => {
  const raw = item?.addons;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((a) => ({
      addonid: a.addonid ?? a._id ?? a.id,
      addonname: a.addonname ?? a.name ?? '',
      price: Number(a.price) || 0,
      currency: a.currency || null,
      currencysymbol: a.currencysymbol || null,
    }))
    .filter((a) => a.addonid != null && a.addonname !== '');
};

const HomeScreen = ({ setCartItemCount }) => {
  const navigation = useNavigation();
  const { getTranslation } = useTranslation();
  const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL;
  const { ownerId, owner_id, branchId, selectedBusinessName, selectedBranchName, loadingEmployeeDetails, fetchEmployeeDetails } = useEmployeeDetails();
  const [menuItems, setMenuItems] = useState([]);
  const [dealsBundles, setDealsBundles] = useState([]);
  const [posPayload, setPosPayload] = useState(null);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [branchStatus, setBranchStatus] = useState(null);

  useFocusEffect(
    useCallback(() => {
      const backHandler = BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          BackHandler.exitApp();
          return true;
        }
      );

      return () => backHandler.remove();
    }, [])
  );

  const loadSelectedInfo = useCallback(async () => {
    const expiryTimeStr = await AsyncStorage.getItem('selectionExpiry');

    if (expiryTimeStr) {
      const expiryTime = parseInt(expiryTimeStr, 10);
      if (Date.now() > expiryTime) {
        await AsyncStorage.removeItem('selectionExpiry');
        await AsyncStorage.removeItem('qrcodescanner');
        await AsyncStorage.removeItem('selectedTableId');
        await AsyncStorage.removeItem('selectedTableNo');
        await AsyncStorage.removeItem('cart');
        await AsyncStorage.removeItem('appliedCoupon');
        await AsyncStorage.removeItem('currentOrderId');
        await AsyncStorage.removeItem('currentOrderNo');
        await AsyncStorage.removeItem('existingOrderSummary');
        notifyCartUpdated();
        if (setCartItemCount) setCartItemCount(0);
        return;
      }
    }
  }, [setCartItemCount]);

  useEffect(() => {
    (async () => {
      try {
        const storedStatus = await AsyncStorage.getItem('selectedBranchStatus');
        if (storedStatus) setBranchStatus(JSON.parse(storedStatus));
      } catch (e) {
        console.log('Error reading branch status in HomeScreen:', e);
      }
    })();
  }, []);

  useEffect(() => {
    loadSelectedInfo();
  }, [loadSelectedInfo]);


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

        const itemsToSet = [];
        const keysToRemove = [];

        if (data.branchTaxes && Array.isArray(data.branchTaxes)) {
          itemsToSet.push(['selectedBranchTaxes', JSON.stringify(data.branchTaxes)]);
        } else keysToRemove.push('selectedBranchTaxes');

        if (data.orderTypeDetails && Array.isArray(data.orderTypeDetails)) {
          itemsToSet.push(['selectedBranchOrderTypeDetails', JSON.stringify(data.orderTypeDetails)]);
        } else keysToRemove.push('selectedBranchOrderTypeDetails');

        if (data.branchStatus) {
          itemsToSet.push(['selectedBranchStatus', JSON.stringify(data.branchStatus)]);
          setBranchStatus(data.branchStatus);
        } else keysToRemove.push('selectedBranchStatus');

        if (data.afterHoursOrdering) {
          itemsToSet.push(['selectedBranchAfterHoursOrdering', JSON.stringify(data.afterHoursOrdering)]);
        } else keysToRemove.push('selectedBranchAfterHoursOrdering');

        if (data.taxApplicationMode) {
          itemsToSet.push(['taxApplicationMode', data.taxApplicationMode]);
        }
        if (typeof data.itemTaxOverridesBranch === 'boolean') {
          itemsToSet.push(['itemTaxOverridesBranch', data.itemTaxOverridesBranch ? 'true' : 'false']);
        }
        if (typeof data.itemTaxOverridesOrderType === 'boolean') {
          itemsToSet.push(['itemTaxOverridesOrderType', data.itemTaxOverridesOrderType ? 'true' : 'false']);
        }
        if (typeof data.orderTypeTaxOverridesBranch === 'boolean') {
          itemsToSet.push(['orderTypeTaxOverridesBranch', data.orderTypeTaxOverridesBranch ? 'true' : 'false']);
        }
        if (typeof data.inclusiveTaxIncreasesPrice === 'boolean') {
          itemsToSet.push(['inclusiveTaxIncreasesPrice', data.inclusiveTaxIncreasesPrice ? 'true' : 'false']);
        }

        if (data.additionalCharges && Array.isArray(data.additionalCharges)) {
          itemsToSet.push(['selectedBranchAdditionalCharges', JSON.stringify(data.additionalCharges)]);
        } else keysToRemove.push('selectedBranchAdditionalCharges');

        if (data.specialDayCharges && Array.isArray(data.specialDayCharges)) {
          itemsToSet.push(['selectedBranchSpecialDayCharges', JSON.stringify(data.specialDayCharges)]);
        } else keysToRemove.push('selectedBranchSpecialDayCharges');

        if (data.roundoff) {
          itemsToSet.push(['selectedBranchRoundoff', JSON.stringify(data.roundoff)]);
        } else keysToRemove.push('selectedBranchRoundoff');

        if (typeof data.pos === 'boolean') {
          itemsToSet.push(['selectedBranchPos', data.pos ? 'true' : 'false']);
        } else keysToRemove.push('selectedBranchPos');

        if (data.branchSetting && typeof data.branchSetting.assigntochef === 'boolean') {
          itemsToSet.push(['selectedBranchAssignToChef', data.branchSetting.assigntochef ? 'true' : 'false']);
        }
        if (typeof data.couponEnabled === 'boolean') {
          itemsToSet.push(['selectedBranchCouponEnabled', data.couponEnabled ? 'true' : 'false']);
        } else if (data.modules && typeof data.modules.coupon === 'boolean') {
          itemsToSet.push(['selectedBranchCouponEnabled', data.modules.coupon ? 'true' : 'false']);
        }
        if (typeof data.membershipEnabled === 'boolean') {
          itemsToSet.push(['selectedBranchMembershipEnabled', data.membershipEnabled ? 'true' : 'false']);
        } else if (data.modules && typeof data.modules.membership === 'boolean') {
          itemsToSet.push(['selectedBranchMembershipEnabled', data.modules.membership ? 'true' : 'false']);
        }

        if (data.currency != null) itemsToSet.push(['selectedBranchcurrency', data.currency]);
        if (data.currencysymbol != null) itemsToSet.push(['selectedBranchcurrencysymbol', data.currencysymbol]);
        if (data.currencyposition != null) itemsToSet.push(['currencyposition', data.currencyposition]);
        if (data.thousandseparator != null) itemsToSet.push(['thousandseparator', data.thousandseparator]);
        if (data.decimalseparator != null) itemsToSet.push(['decimalseparator', data.decimalseparator]);
        if (data.decimal != null) itemsToSet.push(['currencydecimal', data.decimal.toString()]);

        try {
          await Promise.all([
            itemsToSet.length > 0 ? AsyncStorage.multiSet(itemsToSet) : Promise.resolve(),
            keysToRemove.length > 0 ? AsyncStorage.multiRemove(keysToRemove) : Promise.resolve(),
          ]);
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
              const calculatedPrice = calculateItemPrice(item, data);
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
                itemtype: item.itemtype || item.itemType || '',
                description: item.description || '',
                preparationtime: item.preparationtime || '',
                price: calculatedPrice,
                rawPrice: Number(item.price) || 0,
                taxes: Array.isArray(item.taxes) ? item.taxes : [],
                currency: item.currency || data.currency,
                currencysymbol: item.currencysymbol || data.currencysymbol,
                image: itemImageUrl,
                imageUrl: itemImageUrl,
                menuid: menuDetails?.menuid || menuDetails?.menuId,
                menuDetails: menuDetails
                  ? { ...menuDetails, imageUrl: menuImageUrl ?? menuDetails.imageUrl }
                  : menuDetails,
                menuImageUrl: menuImageUrl ?? menuDetails?.imageUrl,
                addons: getAddonsForItem(item),
              });
            });
          });
        });

        setMenuItems(formattedMenuItems);
        AsyncStorage.setItem('waiterRawMenuItems', JSON.stringify(formattedMenuItems)).catch(() => { });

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
        AsyncStorage.setItem('waiterRawDeals', JSON.stringify(formattedDeals)).catch(() => { });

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

  const handleQRCodeScan = useCallback(async () => {
    navigation.navigate('QRScanner');
  }, [navigation]);

  const displayDeals = useMemo(() => {
    if (!posPayload) return dealsBundles;
    return dealsBundles.map((deal) => ({
      ...deal,
      price: calculateItemPrice(deal, posPayload),
    }));
  }, [dealsBundles, posPayload]);

  const showSearch = !loadingEmployeeDetails && !!ownerId;

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: () => null,
      headerLeft: () => (
        <View style={styles.headerBrandRow}>
          <Image
            source={Logo}
            style={styles.headerLogo}
          />
          <View style={styles.headerBrandTextWrap}>
            <View>
              <View style={styles.headerTitleRow}>
                <View style={styles.headerTitleBox}>
                  <Text style={styles.headerBusinessName} numberOfLines={1}>{selectedBusinessName}</Text>
                </View>
              </View>
              {selectedBranchName && (
                <View style={styles.headerTitleBox}>
                  <Text style={styles.headerBranchName} numberOfLines={1}>{selectedBranchName}</Text>
                </View>
              )}
            </View>
          </View>
        </View>
      ),
      headerRight: () => (
        <View style={headerIconStyles.headerRightContainer}>
          {showSearch && (
            <>
              <HeaderIconButton
                iconName="search"
                iconSize={22}
                onPress={() => navigation.navigate('Search', { menuItems })}
                accessibilityLabel={getTranslation('search')}
              />
              <HeaderIconButton
                iconName="qr-code-scanner"
                iconSize={20}
                onPress={handleQRCodeScan}
                accessibilityLabel={getTranslation('scanqrcode')}
              />
            </>
          )}
          <HeaderNotificationButton />
        </View>
      ),
    });
  }, [navigation, selectedBusinessName, selectedBranchName, menuItems, handleQRCodeScan, showSearch, getTranslation]);

  useFocusEffect(
    useCallback(() => {
      const checkAndResetCart = async () => {
        const expiryTimeStr = await AsyncStorage.getItem('selectionExpiry');
        if (expiryTimeStr) {
          const expiryTime = parseInt(expiryTimeStr, 10);
          if (Date.now() > expiryTime) {
            if (setCartItemCount) {
              setCartItemCount(0);
            }
          }
        }
      };
      checkAndResetCart();

      return () => { };
    }, [setCartItemCount])
  );

  if (!loadingEmployeeDetails && !ownerId) {
    return (
      <View style={styles.noJobContainer}>
        <View style={styles.noJobContent}>
          <MaterialIcons name="work-off" size={80} color="#ccc" />
          <Text style={styles.noJobTitle}>{getTranslation('noCurrentJobFound')}</Text>
          <Text style={styles.noJobMessage}>{getTranslation('noCurrentJobMessage')}</Text>
          <TouchableOpacity
            style={styles.refreshButton}
            onPress={onRefresh}
          >
            <Text style={styles.refreshButtonText}>{getTranslation('refresh')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <BranchOperatingHoursBanner branchStatus={branchStatus} />
      <WaiterCallAlertBanner owner_id={owner_id} branchId={branchId} />
      <CashierMenuBrowsePanel
        navigation={navigation}
        menuItems={menuItems}
        dealsBundles={displayDeals}
        loading={loadingMenu}
        ownerId={ownerId}
        branchId={branchId}
        posPayload={posPayload}
        refreshing={refreshing}
        onRefresh={onRefresh}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  headerBrandRow: {
    flexDirection: "row",
    alignItems: "center",
    marginLeft: 8,
  },
  headerLogo: {
    width: 50,
    height: 50,
    resizeMode: "contain",
    marginRight: 2,
  },
  headerBrandTextWrap: {
    marginRight: 5,
    maxWidth: 250,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  headerTitleBox: {
    width: 200,
    height: 20,
    justifyContent: "center",
  },
  headerBusinessName: {
    fontWeight: "bold",
    lineHeight: 20,
  },
  headerBranchName: {
    lineHeight: 20,
  },
  noJobContainer: {
    flex: 1,
    backgroundColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  noJobContent: {
    alignItems: "center",
    justifyContent: "center",
  },
  noJobTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#333",
    marginTop: 20,
    marginBottom: 10,
    textAlign: "center",
  },
  noJobMessage: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    lineHeight: 24,
    marginBottom: 30,
  },
  refreshButton: {
    backgroundColor: "#4CAF50",
    paddingHorizontal: 30,
    paddingVertical: 12,
    borderRadius: 8,
  },
  refreshButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
});

export default HomeScreen;