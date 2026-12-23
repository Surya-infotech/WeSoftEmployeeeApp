import { EventEmitter } from 'fbemitter';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import CashierMenuBrowseShimmer, {
  CATEGORY_RAIL_WIDTH,
  CAT_CARD_IMAGE_H,
  CAT_CARD_INFO_MIN_H,
  CashierCategoryListShimmer,
  CashierCategoryRailShimmer,
  CashierMenuItemListShimmer,
  ITEM_ACTION_SIZE,
  ITEM_ROW_IMG_W,
  ITEM_ROW_MIN_H,
  ITEM_ROW_THUMB_MIN_H,
} from '../../../Components/Custom/Shimmer/Cashier/Menu/CashierMenuShimmer';
import ItemModificationSheet from '../../../Components/Waiter/Home/ItemModificationSheet';
import BarcodeQuickScanBar from '../../../Components/Custom/BarcodeQuickScanBar';
import WeightEntryModal from '../../../Components/Custom/WeightEntryModal';
import { showToast } from '../../../Components/Custom/Toast';
import { useTranslation } from '../../../context/translation';
import { useCurrency } from '../../../hooks/useCurrency';
import theme from '../../../styles/theme';
import { addItemToCart } from '../../../utils/cartService';
import { isUsableMenuImageUri } from '../../../utils/menuImageUri';
import { formatDealItemsSummary } from '../../../utils/dealItemFormatter';
import { isWeightedOrderItem } from '../../../utils/scaleBarcodeParser';

if (!global.eventEmitter) global.eventEmitter = new EventEmitter();

const UNCATEGORIZED_KEY = '__uncategorized__';
const UNCATEGORIZED_MENU_KEY = '__other_menu__';
const DEALS_CATEGORY_KEY = '__deals_and_bundles__';

const itemCategoryKey = (item) => item.category?.trim() || UNCATEGORIZED_KEY;

const menuLabelForItem = (item) => {
  const d = item.menuDetails;
  const raw = d?.menuname ?? d?.menuName ?? d?.MenuName ?? d?.name;
  const s = typeof raw === 'string' ? raw.trim() : '';
  return s || UNCATEGORIZED_MENU_KEY;
};

const usableItemImageUri = (uri) => (isUsableMenuImageUri(uri) ? uri.trim() : null);

const resolveItemImageUri = (item) =>
  usableItemImageUri(item?.image) ||
  usableItemImageUri(item?.imageUrl) ||
  usableItemImageUri(item?.ImageUrl);

const firstMenuImageUri = (item) => {
  const d = item.menuDetails;
  return (
    usableItemImageUri(d?.imageUrl) ||
    usableItemImageUri(d?.ImageUrl) ||
    usableItemImageUri(d?.menuImageUrl) ||
    usableItemImageUri(item.menuImageUrl) ||
    resolveItemImageUri(item)
  );
};

/**
 * POS layout: categories (vertical, left) → menus (horizontal) → items (vertical FlatList below menus).
 */
const CashierMenuBrowsePanel = ({
  navigation,
  menuItems,
  dealsBundles = [],
  loading,
  ownerId,
  branchId,
  posPayload = null,
  refreshing,
  onRefresh,
  selectedOrderType,
}) => {
  const { getTranslation } = useTranslation();
  const { formatPrice } = useCurrency();
  const sheetRef = useRef();
  const [scanSearchQuery, setScanSearchQuery] = useState('');
  const [weightModalItem, setWeightModalItem] = useState(null);

  const categoryRows = useMemo(() => {
    const rows = [];
    if (dealsBundles && dealsBundles.length > 0) {
      rows.push({
        key: DEALS_CATEGORY_KEY,
        title: getTranslation('dealsandbundles'),
        imageUrl: null,
        isDeals: true,
      });
    }
    const indexByKey = new Map();
    for (const item of menuItems) {
      const key = itemCategoryKey(item);
      const categoryImg = usableItemImageUri(item.categoryImageUrl);
      const cand =
        categoryImg ||
        firstMenuImageUri(item) ||
        resolveItemImageUri(item);
      if (!indexByKey.has(key)) {
        indexByKey.set(key, rows.length);
        rows.push({
          key,
          title: key === UNCATEGORIZED_KEY ? getTranslation('other') : item.category.trim(),
          imageUrl: cand || null,
        });
      } else {
        const idx = indexByKey.get(key);
        if (categoryImg) {
          rows[idx].imageUrl = categoryImg;
        } else if (cand && !rows[idx].imageUrl) {
          rows[idx].imageUrl = cand;
        }
      }
    }
    return rows;
  }, [dealsBundles, menuItems, getTranslation]);

  const [selectedCatKey, setSelectedCatKey] = useState(null);

  useEffect(() => {
    if (!categoryRows.length) {
      setSelectedCatKey(null);
      return;
    }
    setSelectedCatKey((prev) =>
      prev != null && categoryRows.some((r) => r.key === prev) ? prev : categoryRows[0].key
    );
  }, [categoryRows]);

  const [selectedDealFilter, setSelectedDealFilter] = useState('all');

  const isDineIn = useMemo(() => {
    const s = String(selectedOrderType || '').trim().toLowerCase();
    return s === 'dine-in' || s === 'dine in' || s === 'dinein' || selectedOrderType === getTranslation('dine-in');
  }, [selectedOrderType, getTranslation]);

  const isQuickOrder = selectedOrderType === 'Quick Order';
  const isUnlimitedDealAllowed = isQuickOrder || isDineIn;

  const isDealsSelected = selectedCatKey === DEALS_CATEGORY_KEY;

  const filteredDeals = useMemo(() => {
    if (!isDealsSelected) return [];
    if (selectedDealFilter === 'all') return dealsBundles;
    return dealsBundles.filter((d) => (d.bundletype || 'Combo') === selectedDealFilter);
  }, [dealsBundles, isDealsSelected, selectedDealFilter]);

  const menuRowsForCategory = useMemo(() => {
    if (selectedCatKey == null || isDealsSelected) return [];
    const byLabel = new Map();
    for (const item of menuItems) {
      if (itemCategoryKey(item) !== selectedCatKey) continue;
      const label = menuLabelForItem(item);
      const menuImg = firstMenuImageUri(item);
      const itemImg = resolveItemImageUri(item);
      const cand = menuImg || itemImg;
      if (!byLabel.has(label)) {
        byLabel.set(label, { label, imageUrl: cand || null });
      } else if (cand && !byLabel.get(label).imageUrl) {
        byLabel.get(label).imageUrl = cand;
      }
    }
    return [...byLabel.keys()]
      .sort((a, b) => a.localeCompare(b))
      .map((k) => byLabel.get(k));
  }, [menuItems, selectedCatKey, isDealsSelected]);

  const [selectedMenuLabel, setSelectedMenuLabel] = useState(null);

  useEffect(() => {
    const labels = menuRowsForCategory.map((r) => r.label);
    if (!labels.length) {
      setSelectedMenuLabel(null);
      return;
    }
    setSelectedMenuLabel((prev) =>
      prev != null && labels.includes(prev) ? prev : labels[0]
    );
  }, [menuRowsForCategory]);

  const filteredItems = useMemo(() => {
    const q = scanSearchQuery.trim().toLowerCase();
    if (q) {
      return menuItems.filter((item) => {
        const nameMatch = String(item.name || '').toLowerCase().includes(q);
        const skuMatch = String(item.sku || '').toLowerCase().includes(q);
        const barcodeMatch = String(item.barcode || '').toLowerCase().includes(q);
        const secMatch = Array.isArray(item.secondaryBarcodes) && item.secondaryBarcodes.some(
          (s) => String(s?.code || '').toLowerCase().includes(q)
        );
        return nameMatch || skuMatch || barcodeMatch || secMatch;
      });
    }
    if (selectedCatKey == null || selectedMenuLabel == null) return [];
    return menuItems.filter(
      (i) => itemCategoryKey(i) === selectedCatKey && menuLabelForItem(i) === selectedMenuLabel
    );
  }, [menuItems, selectedCatKey, selectedMenuLabel, scanSearchQuery]);

  const promptWeightOrOpen = (item) => {
    if (item.allowManualWeightEntry === false) {
      showToast(
        'error',
        getTranslation('error'),
        getTranslation('manualweightdisabledscanbarcode'),
      );
      return;
    }
    setWeightModalItem(item);
  };

  const openModify = (item) => {
    if (isWeightedOrderItem(item)) {
      promptWeightOrOpen(item);
      return;
    }
    sheetRef.current?.open(item);
  };

  const isDealScheduleAvailable = (deal) => {
    if (!deal) return false;
    if (deal.isAvailable !== undefined) return Boolean(deal.isAvailable);
    const badge = String(deal.availabilityBadge || '').trim().toLowerCase();
    return badge === 'available' || badge === 'available today' || badge === 'limited offer';
  };

  const handleAddDeal = async (deal) => {
    if (!deal) return;
    const isUnlimited = String(deal.bundletype || '').toLowerCase() === 'unlimited';
    if (isUnlimited && !isUnlimitedDealAllowed) {
      showToast(
        'error',
        getTranslation('error'),
        getTranslation('unlimiteddealorderrestriction')
      );
      return;
    }
    const isScheduleAvail = isDealScheduleAvailable(deal);
    if (!isScheduleAvail) {
      showToast(
        'error',
        getTranslation('error'),
        deal.sessionBadge || deal.availabilityBadge || getTranslation('unavailable')
      );
      return;
    }
    const defaultAddons = (deal.addons || []).map((a) => ({
      addonid: a.addonid,
      addonname: a.addonname,
      price: a.price,
      selected: false,
    }));
    await addItemToCart(
      {
        id: deal.id,
        itemId: deal.id,
        name: deal.name || deal.dealsbundlesname,
        price: deal.price,
        rawPrice: deal.rawPrice !== undefined ? deal.rawPrice : deal.price,
        itemtype: deal.itemtype || 'Veg',
        image: deal.imageUrl || deal.image,
        imageUrl: deal.imageUrl || deal.image,
        description: deal.description || '',
        addons: deal.addons || [],
        isDeal: true,
        dealsbundlesid: deal.dealsbundlesid,
        bundletype: deal.bundletype || 'Combo',
        bundleItems: deal.bundleItems || deal.items || [],
        availability: deal.availability,
        availabilityBadge: deal.availabilityBadge,
        sessionBadge: deal.sessionBadge,
        statusColor: deal.statusColor,
        mealsessions: deal.mealsessions,
        taxes: Array.isArray(deal.taxes) ? deal.taxes : [],
      },
      {
        addons: defaultAddons,
        image: deal.imageUrl || deal.image,
        description: deal.description,
        showToast,
        getTranslation,
        eventEmitter: global.eventEmitter,
      }
    );
  };

  const handleDealAddonClick = (deal) => {
    if (!deal) return;
    const isUnlimited = String(deal.bundletype || '').toLowerCase() === 'unlimited';
    const isOrderTypeAllowed = !isUnlimited || isUnlimitedDealAllowed;
    const isScheduleAvail = isDealScheduleAvailable(deal);
    const isAvail = isScheduleAvail && isOrderTypeAllowed;

    sheetRef.current?.open({
      id: deal.id,
      itemId: deal.id,
      name: deal.name || deal.dealsbundlesname,
      price: deal.price,
      rawPrice: deal.rawPrice !== undefined ? deal.rawPrice : deal.price,
      image: deal.imageUrl || deal.image,
      description: deal.description || '',
      addons: deal.addons || [],
      isDeal: true,
      dealsbundlesid: deal.dealsbundlesid,
      bundletype: deal.bundletype || 'Combo',
      bundleItems: deal.bundleItems || deal.items || [],
      availability: deal.availability,
      availabilityBadge: deal.availabilityBadge,
      sessionBadge: deal.sessionBadge,
      statusColor: deal.statusColor,
      mealsessions: deal.mealsessions,
      isAvailable: isAvail,
      isScheduleAvail,
      isOrderTypeAllowed,
      taxes: Array.isArray(deal.taxes) ? deal.taxes : [],
    });
  };

  const addPlain = async (item) => {
    if (isWeightedOrderItem(item)) {
      promptWeightOrOpen(item);
      return;
    }
    const addons = item.addons
      ? item.addons.map((a) => ({
        addonid: a.addonid,
        addonname: a.addonname,
        price: a.price,
        selected: false,
      }))
      : [];
    await addItemToCart(item, {
      addons,
      image: item.image,
      description: item.description,
      showToast,
      getTranslation,
      eventEmitter: global.eventEmitter,
    });
  };

  const keyExtractor = useCallback(
    (item, index) => `${item.id}-${item.menuid ?? ''}-${selectedMenuLabel}-${index}`,
    [selectedMenuLabel]
  );

  const renderItemRow = ({ item }) => {
    const hasAddons = item.addons?.length > 0;
    const itemImageUri = resolveItemImageUri(item);
    const itemTypeStr = item.itemtype || item.itemType || (item.isVeg === true ? 'veg' : item.isVeg === false ? 'non-veg' : 'veg');
    const isVeg = itemTypeStr ? String(itemTypeStr).trim().toLowerCase() === 'veg' : true;

    return (
      <LinearGradient
        colors={['#FFFFFF', '#FBFDF9', '#F5FAF6']}
        style={styles.rowGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <View style={styles.rowInner}>
          <View style={styles.thumbWrap}>
            <TouchableOpacity
              style={styles.thumbTouchable}
              onPress={() => navigation.navigate('ItemDetails', { itemId: item.id, ownerId, selectedOrderType })}
              activeOpacity={0.85}
            >
              {itemImageUri ? (
                <Image
                  source={{ uri: itemImageUri }}
                  style={styles.thumb}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  recyclingKey={itemImageUri}
                  transition={120}
                />
              ) : (
                <View style={styles.thumbPlaceholder}>
                  <MaterialIcons name="fastfood" size={20} color={theme.colors.primaryLight} />
                </View>
              )}
              {Boolean(itemTypeStr) && (
                <View
                  pointerEvents="none"
                  style={[
                    styles.itemTypeBadge,
                    isVeg ? styles.vegBadge : styles.nonVegBadge
                  ]}
                >
                  <View style={[
                    styles.itemTypeDot,
                    isVeg ? styles.vegDot : styles.nonVegDot
                  ]} />
                </View>
              )}
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={styles.info}
            onPress={() => navigation.navigate('ItemDetails', { itemId: item.id, ownerId, selectedOrderType })}
            activeOpacity={0.8}
          >
            <Text style={styles.itemName} numberOfLines={2}>
              {item.name}
            </Text>
            {item.price ? (
              <Text style={styles.price}>
                {formatPrice(item.price)}{isWeightedOrderItem(item) ? `/${item.weightUnit || 'kg'}` : ''}
              </Text>
            ) : null}
          </TouchableOpacity>
          <View style={styles.itemActions}>
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => addPlain(item)}
              accessibilityLabel={getTranslation('add')}
              style={styles.actionBtnSquare}
            >
              <LinearGradient
                colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.actionBtnSquareFill}
              >
                <MaterialIcons name="add" size={20} color={theme.colors.text} />
              </LinearGradient>
            </TouchableOpacity>
            {hasAddons ? (
              <TouchableOpacity
                style={styles.actionBtnSquareOutlined}
                onPress={() => openModify(item)}
                activeOpacity={0.85}
                accessibilityLabel={getTranslation('addons')}
              >
                <MaterialIcons name="tune" size={17} color={theme.colors.primaryDark} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </LinearGradient>
    );
  };

  const renderDealRow = ({ item: deal }) => {
    const isUnlimited = String(deal.bundletype || '').toLowerCase() === 'unlimited';
    const isOrderTypeAllowed = !isUnlimited || isUnlimitedDealAllowed;
    const isScheduleAvail = isDealScheduleAvailable(deal);
    const isAvail = isScheduleAvail && isOrderTypeAllowed;
    const hasAddons = deal.addons?.length > 0;
    const dealImageUri = usableItemImageUri(deal.imageUrl) || usableItemImageUri(deal.image);
    const itemTypeStr = deal.itemtype || 'Veg';
    const isVeg = String(itemTypeStr).trim().toLowerCase() === 'veg';
    const bundleItemsList = Array.isArray(deal.bundleItems) && deal.bundleItems.length > 0
      ? deal.bundleItems
      : (Array.isArray(deal.items) ? deal.items : []);

    const statusBadgeColor = isUnlimited && !isUnlimitedDealAllowed
      ? 'danger'
      : (deal.statusColor || (isAvail ? 'success' : 'danger'));

    const statusBadgeText = isUnlimited && !isUnlimitedDealAllowed
      ? (getTranslation('dineinquickonly'))
      : (deal.availabilityBadge || (isAvail ? (getTranslation('available')) : (getTranslation('unavailable'))));

    return (
      <View style={[styles.posDealCard, !isAvail && styles.posDealCardUnavailable]}>
        {/* Top Hero Image Banner */}
        <TouchableOpacity
          style={styles.posDealImageWrap}
          onPress={() => handleDealAddonClick(deal)}
          activeOpacity={0.9}
        >
          {dealImageUri ? (
            <Image
              source={{ uri: dealImageUri }}
              style={styles.posDealCardImage}
              contentFit="cover"
              cachePolicy="memory-disk"
              recyclingKey={dealImageUri}
              transition={120}
            />
          ) : (
            <View style={styles.posDealImagePlaceholder}>
              <MaterialIcons name="local-offer" size={32} color={theme.colors.border} />
            </View>
          )}

          {/* Gradient overlay for clear badge contrast */}
          <LinearGradient
            colors={['rgba(0,0,0,0.32)', 'transparent', 'rgba(0,0,0,0.45)']}
            style={StyleSheet.absoluteFillObject}
            pointerEvents="none"
          />

          {/* Top Badges: Diet (Left) & Deal Type (Right) */}
          <View style={styles.posDealTopBadges} pointerEvents="none">
            {Boolean(itemTypeStr) && (
              <View style={[styles.posDealDietBadge, isVeg ? styles.vegBadge : styles.nonVegBadge]}>
                <View style={[styles.itemTypeDot, isVeg ? styles.vegDot : styles.nonVegDot]} />
              </View>
            )}
            <View style={[styles.posDealTypeBadge, isUnlimited ? styles.posDealTypeUnlimited : styles.posDealTypeCombo]}>
              <Text style={styles.posDealTypeBadgeText}>
                {String(deal.bundletype || getTranslation('combo')).toUpperCase()}
              </Text>
            </View>
          </View>

          {/* Bottom Right Badge: Availability Status */}
          <View style={styles.posDealBottomBadge} pointerEvents="none">
            <View style={[styles.posDealStatusPill, styles[`dealStatus_${statusBadgeColor}`]]}>
              <Text style={styles.posDealStatusPillText} numberOfLines={1}>
                {statusBadgeText}
              </Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* Card Body */}
        <TouchableOpacity
          style={styles.posDealBody}
          onPress={() => handleDealAddonClick(deal)}
          activeOpacity={0.85}
        >
          {/* Title & Meal Session Row */}
          <View style={styles.posDealTitleRow}>
            <Text style={styles.posDealName} numberOfLines={2}>
              {deal.name || deal.dealsbundlesname}
            </Text>
            {Boolean(deal.sessionBadge) && (
              <View style={styles.dealSessionTag}>
                <MaterialIcons name="schedule" size={11} color="#7C3AED" />
                <Text style={styles.dealSessionText} numberOfLines={1}>
                  {deal.sessionBadge}
                </Text>
              </View>
            )}
          </View>

          {/* Included Items Summary Box (matching Owner Panel .pos-deal-included-summary) */}
          {bundleItemsList.length > 0 && (
            <View style={styles.posDealIncludedSummary}>
              <Text style={styles.posDealIncludedLabel}>
                {getTranslation('includes')}:{' '}
              </Text>
              <Text style={styles.posDealIncludedText} numberOfLines={3}>
                {formatDealItemsSummary(bundleItemsList, deal.bundletype)}
              </Text>
            </View>
          )}

          {/* Description (if present) */}
          {Boolean(deal.description) && (
            <Text style={styles.posDealDescText} numberOfLines={2}>
              {deal.description}
            </Text>
          )}

          {/* Card Footer: Price & Actions */}
          <View style={styles.posDealFooter}>
            <Text style={styles.posDealPrice}>
              {deal.price ? formatPrice(deal.price) : ''}
            </Text>
            <View style={styles.posDealActions}>
              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => handleAddDeal(deal)}
                accessibilityLabel={getTranslation('add')}
                style={[
                  styles.posDealActionBtnAdd,
                  !isAvail && styles.actionBtnDisabled,
                ]}
                disabled={!isAvail}
              >
                <LinearGradient
                  colors={isAvail ? [theme.colors.gradientStart, theme.colors.gradientEnd] : ['#CBD5E1', '#94A3B8']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.posDealActionBtnAddFill}
                >
                  <MaterialIcons name="add-shopping-cart" size={18} color={isAvail ? theme.colors.text : '#fff'} />
                </LinearGradient>
              </TouchableOpacity>
              {hasAddons ? (
                <TouchableOpacity
                  style={[
                    styles.posDealActionBtnOptions,
                    !isAvail && styles.actionBtnDisabled,
                  ]}
                  onPress={() => handleDealAddonClick(deal)}
                  activeOpacity={0.85}
                  disabled={!isAvail}
                  accessibilityLabel={getTranslation('addons')}
                >
                  <MaterialIcons name="tune" size={17} color={isAvail ? theme.colors.primaryDark : '#999'} />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        </TouchableOpacity>
      </View>
    );
  };

  const ListEmpty = useCallback(() => {
    if (loading) {
      return <CashierMenuItemListShimmer />;
    }
    return (
      <View style={styles.empty}>
        <MaterialIcons name="restaurant" size={48} color={theme.colors.border} />
        <Text style={styles.emptyText}>{getTranslation('nomenufound')}</Text>
      </View>
    );
  }, [loading, getTranslation]);

  if (loading && !menuItems.length) {
    return (
      <>
        <CashierMenuBrowseShimmer />
        <ItemModificationSheet ref={sheetRef} formatPrice={formatPrice} eventEmitter={global.eventEmitter} />
      </>
    );
  }

  return (
    <View style={styles.root}>
      <BarcodeQuickScanBar
        menuItems={menuItems}
        ownerId={ownerId}
        branchId={branchId}
        posPayload={posPayload}
        selectedOrderType={selectedOrderType}
        searchQuery={scanSearchQuery}
        onSearchQueryChange={setScanSearchQuery}
        onRequireAddons={(itemWithPack) => sheetRef.current?.open(itemWithPack)}
      />
      <View style={styles.outerRow}>
        <View style={styles.categoryRail}>
          <ScrollView
            style={styles.categoryScroll}
            contentContainerStyle={styles.categoryScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator
            nestedScrollEnabled
          >
            {loading && !categoryRows.length ? (
              <CashierCategoryRailShimmer />
            ) : (
              categoryRows.map((row) => {
                const sel = selectedCatKey === row.key;
                if (row.isDeals) {
                  return (
                    <TouchableOpacity
                      key={row.key}
                      activeOpacity={0.85}
                      onPress={() => setSelectedCatKey(row.key)}
                      style={[styles.catCardTouchDeals, sel && styles.catCardTouchDealsSelected]}
                    >
                      <View style={[styles.catDealsIconBox, sel && styles.catDealsIconBoxSelected]}>
                        <MaterialIcons
                          name="local-offer"
                          size={19}
                          color={sel ? '#FFFFFF' : '#D97706'}
                        />
                      </View>
                      <View style={styles.catCategoryInfoDeals}>
                        <Text
                          style={[styles.catCategoryNameDeals, sel && styles.catCategoryNameDealsSelected]}
                          numberOfLines={2}
                        >
                          {row.title}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                }
                return (
                  <TouchableOpacity
                    key={row.key}
                    activeOpacity={0.85}
                    onPress={() => setSelectedCatKey(row.key)}
                    style={[styles.catCardTouch, sel && styles.catCardTouchSelected]}
                  >
                    <View style={styles.catImageContainer}>
                      {row.imageUrl ? (
                        <>
                          <Image
                            source={{ uri: row.imageUrl }}
                            style={styles.catCategoryImage}
                            contentFit="cover"
                            cachePolicy="memory-disk"
                            recyclingKey={row.imageUrl}
                            transition={120}
                          />
                          <LinearGradient
                            colors={['transparent', 'rgba(0,0,0,0.5)']}
                            style={styles.catImageGradient}
                          />
                        </>
                      ) : (
                        <View style={styles.catNoImageContainer}>
                          <MaterialIcons name="category" size={theme.iconSizes.md} color={theme.colors.border} />
                        </View>
                      )}
                    </View>
                    <View style={[styles.catCategoryInfo, sel && styles.catCategoryInfoSelected]}>
                      <Text style={[styles.catCategoryName, sel && styles.catCategoryNameSelected]} numberOfLines={2}>
                        {row.title}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </View>

        <View style={styles.mainPane}>
          <View style={styles.menuBar}>
            {isDealsSelected ? (
              <ScrollView
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                style={styles.menuListScroll}
                contentContainerStyle={styles.menuListScrollInner}
                keyboardShouldPersistTaps="handled"
              >
                {[
                  { key: 'all', label: getTranslation('alldeals') },
                  { key: 'Combo', label: getTranslation('combos') },
                  { key: 'Unlimited', label: getTranslation('unlimited') },
                ].map((dTab) => {
                  const sel = selectedDealFilter === dTab.key;
                  return (
                    <TouchableOpacity
                      key={dTab.key}
                      activeOpacity={0.8}
                      onPress={() => setSelectedDealFilter(dTab.key)}
                      style={[styles.menuListItem, sel && styles.menuListItemSelected, styles.dealFilterTab]}
                    >
                      {sel ? (
                        <LinearGradient
                          colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={styles.menuListGradient}
                        >
                          <Text style={styles.menuListTextSelected} numberOfLines={1} ellipsizeMode="tail">
                            {dTab.label}
                          </Text>
                        </LinearGradient>
                      ) : (
                        <View style={styles.menuListItemContent}>
                          <Text style={styles.menuListText} numberOfLines={1} ellipsizeMode="tail">
                            {dTab.label}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : (
              <ScrollView
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                style={styles.menuListScroll}
                contentContainerStyle={styles.menuListScrollInner}
                keyboardShouldPersistTaps="handled"
              >
                {loading && menuRowsForCategory.length === 0 ? (
                  <CashierCategoryListShimmer />
                ) : menuRowsForCategory.length === 0 ? (
                  <View style={styles.menuBarEmpty} />
                ) : (
                  menuRowsForCategory.flatMap((mrow, index) => {
                    const sel = selectedMenuLabel === mrow.label;
                    const pill = (
                      <TouchableOpacity
                        key={mrow.label}
                        activeOpacity={0.8}
                        onPress={() => setSelectedMenuLabel(mrow.label)}
                        style={[styles.menuListItem, sel && styles.menuListItemSelected]}
                      >
                        {sel ? (
                          <LinearGradient
                            colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.menuListGradient}
                          >
                            {mrow.imageUrl ? (
                              <View style={styles.menuListImageWrapper}>
                                <Image
                                  source={{ uri: mrow.imageUrl }}
                                  style={styles.menuListImage}
                                  contentFit="cover"
                                  cachePolicy="memory-disk"
                                  recyclingKey={mrow.imageUrl}
                                  transition={120}
                                />
                              </View>
                            ) : null}
                            <Text style={styles.menuListTextSelected} numberOfLines={1} ellipsizeMode="tail">
                              {mrow.label === UNCATEGORIZED_MENU_KEY ? getTranslation('other') : mrow.label}
                            </Text>
                          </LinearGradient>
                        ) : (
                          <View style={styles.menuListItemContent}>
                            {mrow.imageUrl ? (
                              <View style={styles.menuListImageWrapper}>
                                <Image
                                  source={{ uri: mrow.imageUrl }}
                                  style={styles.menuListImage}
                                  contentFit="cover"
                                  cachePolicy="memory-disk"
                                  recyclingKey={mrow.imageUrl}
                                  transition={120}
                                />
                              </View>
                            ) : null}
                            <Text style={styles.menuListText} numberOfLines={1} ellipsizeMode="tail">
                              {mrow.label === UNCATEGORIZED_MENU_KEY ? getTranslation('other') : mrow.label}
                            </Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                    if (index >= menuRowsForCategory.length - 1) return [pill];
                    return [
                      pill,
                      <View key={`menu-sp-${index}`} style={styles.menuListSpacer} />,
                    ];
                  })
                )}
              </ScrollView>
            )}
          </View>

          <View style={styles.itemsPane}>
            <FlatList
              style={styles.itemList}
              data={isDealsSelected && !scanSearchQuery.trim() ? filteredDeals : filteredItems}
              keyExtractor={isDealsSelected && !scanSearchQuery.trim() ? (item, index) => `${item.id || item.dealsbundlesid}-${index}` : keyExtractor}
              renderItem={isDealsSelected && !scanSearchQuery.trim() ? renderDealRow : renderItemRow}
              ListEmptyComponent={ListEmpty}
              initialNumToRender={8}
              maxToRenderPerBatch={8}
              windowSize={7}
              removeClippedSubviews={Platform.OS === 'android'}
              updateCellsBatchingPeriod={50}
              contentContainerStyle={[
                styles.flatContent,
                (isDealsSelected && !scanSearchQuery.trim() ? filteredDeals : filteredItems).length === 0 && styles.flatContentEmpty,
              ]}
              showsVerticalScrollIndicator
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
              refreshControl={
                onRefresh ? (
                  <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} {...theme.refreshControl} />
                ) : undefined
              }
            />
          </View>
        </View>
      </View>
      <ItemModificationSheet ref={sheetRef} formatPrice={formatPrice} eventEmitter={global.eventEmitter} />
      <WeightEntryModal
        visible={Boolean(weightModalItem)}
        item={weightModalItem}
        onClose={() => setWeightModalItem(null)}
        onConfirm={async (netWeight) => {
          const targetItem = weightModalItem;
          setWeightModalItem(null);
          if (!targetItem) return;
          if (targetItem.addons && targetItem.addons.length > 0) {
            sheetRef.current?.open({
              ...targetItem,
              pricingMode: 'weight',
              packQty: netWeight,
              scannedBarcode: '',
              scaleEmbeddedPrice: null,
            });
            return;
          }
          await addItemToCart(
            { ...targetItem, pricingMode: 'weight' },
            {
              addons: [],
              image: targetItem.image,
              description: targetItem.description,
              quantity: netWeight,
              showToast,
              getTranslation,
              eventEmitter: global.eventEmitter,
            },
          );
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  dealFilterTab: {
    marginRight: 8,
  },
  outerRow: {
    flex: 1,
    flexDirection: 'row',
    minHeight: 0,
  },
  categoryRail: {
    width: CATEGORY_RAIL_WIDTH,
    flexGrow: 0,
    flexShrink: 0,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: theme.colors.backgroundLight,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: theme.colors.borderLight,
    paddingBottom: theme.spacing.sm,
  },
  categoryScroll: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  categoryScrollContent: {
    paddingTop: theme.spacing.xs,
    paddingHorizontal: 5,
    paddingBottom: theme.spacing.md,
  },
  catCardTouch: {
    width: '100%',
    marginBottom: theme.spacing.xs + 2,
    backgroundColor: theme.colors.card,
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    ...theme.shadows.small,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
  },
  catCardTouchSelected: {
    elevation: 6,
    shadowOpacity: 0.2,
  },
  catImageContainer: {
    position: 'relative',
    width: '100%',
    height: CAT_CARD_IMAGE_H,
    overflow: 'hidden',
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
  },
  catCategoryImage: {
    width: '100%',
    height: '100%',
  },
  catImageGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 22,
  },
  catNoImageContainer: {
    width: '100%',
    height: '100%',
    backgroundColor: theme.colors.backgroundDark,
    justifyContent: 'center',
    alignItems: 'center',
  },
  catCategoryInfo: {
    paddingHorizontal: 5,
    paddingVertical: theme.spacing.xs + 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.card,
    minHeight: CAT_CARD_INFO_MIN_H,
    borderBottomLeftRadius: theme.borderRadius.lg,
    borderBottomRightRadius: theme.borderRadius.lg,
  },
  catCategoryInfoSelected: {
    backgroundColor: 'rgba(138,177,125,0.08)',
  },
  catCategoryName: {
    fontSize: theme.fontSizes.xs + 1,
    fontWeight: theme.fontWeights.bold,
    textAlign: 'center',
    color: theme.colors.textDark,
    lineHeight: 14,
  },
  catCategoryNameSelected: {
    color: theme.colors.primaryDark,
  },
  catCardTouchDeals: {
    width: '100%',
    marginBottom: theme.spacing.xs + 2,
    backgroundColor: '#FFFBEB',
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: CAT_CARD_IMAGE_H + CAT_CARD_INFO_MIN_H,
    ...theme.shadows.small,
    shadowColor: '#F59E0B',
    shadowOpacity: 0.1,
  },
  catCardTouchDealsSelected: {
    backgroundColor: '#FEF3C7',
    borderColor: '#D97706',
    borderWidth: 1.5,
    elevation: 4,
    shadowColor: '#D97706',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  catDealsIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  catDealsIconBoxSelected: {
    backgroundColor: '#D97706',
  },
  catCategoryInfoDeals: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  catCategoryNameDeals: {
    fontSize: theme.fontSizes.xs + 1,
    fontWeight: '700',
    textAlign: 'center',
    color: '#B45309',
    lineHeight: 14,
  },
  catCategoryNameDealsSelected: {
    color: '#92400E',
    fontWeight: '800',
  },
  mainPane: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    flexDirection: 'column',
    backgroundColor: 'transparent',
  },
  menuBar: {
    flexShrink: 0,
    flexGrow: 0,
    justifyContent: 'flex-start',
    alignItems: 'stretch',
    paddingTop: theme.spacing.sm,
    backgroundColor: 'transparent',
  },
  itemsPane: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
  },
  menuListScroll: {
    alignSelf: 'stretch',
    paddingVertical: theme.spacing.xs,
    marginBottom: theme.spacing.sm,
  },
  menuListScrollInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingLeft: theme.spacing.sm,
    paddingRight: theme.spacing.sm,
    minHeight: 52,
  },
  menuBarEmpty: {
    flexGrow: 1,
    width: '100%',
    minHeight: 52,
    paddingVertical: theme.spacing.sm,
  },
  menuListItem: {
    borderRadius: theme.borderRadius.round,
    marginBottom: theme.spacing.xs,
    ...theme.shadows.small,
  },
  menuListItemContent: {
    paddingLeft: theme.spacing.sm,
    paddingRight: theme.spacing.lg - 2,
    paddingVertical: theme.spacing.sm - 2,
    backgroundColor: theme.colors.backgroundGray,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.borderRadius.round,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  menuListGradient: {
    paddingLeft: theme.spacing.sm,
    paddingRight: theme.spacing.lg - 2,
    paddingVertical: theme.spacing.sm - 2,
    borderRadius: theme.borderRadius.round,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  menuListImageWrapper: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: theme.colors.backgroundLight,
    flexShrink: 0,
  },
  menuListImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  menuListItemSelected: {
    shadowColor: theme.colors.accent,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 5,
  },
  menuListText: {
    fontSize: theme.fontSizes.body,
    color: theme.colors.textPrimary,
    fontWeight: theme.fontWeights.semibold,
    flexShrink: 1,
    flexGrow: 1,
    minWidth: 48,
  },
  menuListTextSelected: {
    color: theme.colors.text,
    fontWeight: theme.fontWeights.bold,
    fontSize: theme.fontSizes.body,
    flexShrink: 1,
    flexGrow: 1,
    minWidth: 48,
  },
  menuListSpacer: {
    width: theme.spacing.sm + 2,
  },
  itemList: {
    flex: 1,
  },
  flatContent: {
    paddingHorizontal: theme.spacing.sm,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xxl,
  },
  flatContentEmpty: {
    flexGrow: 1,
  },
  empty: {
    flex: 1,
    paddingVertical: theme.spacing.xxl * 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.md,
  },
  emptyText: {
    fontSize: theme.fontSizes.md,
    color: theme.colors.textLight,
    textAlign: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  rowGradient: {
    borderRadius: theme.borderRadius.md,
    marginBottom: theme.spacing.xs + 2,
    borderWidth: 1,
    borderColor: 'rgba(111,154,97,0.16)',
    overflow: 'hidden',
    ...theme.shadows.small,
    shadowOpacity: 0.07,
    elevation: 2,
  },
  rowInner: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingVertical: 0,
    paddingRight: theme.spacing.sm,
    paddingLeft: 0,
    minHeight: ITEM_ROW_MIN_H,
  },
  thumbWrap: {
    width: ITEM_ROW_IMG_W,
    marginRight: theme.spacing.sm,
    alignSelf: 'stretch',
    borderRadius: 0,
    borderTopLeftRadius: 0,
    borderBottomLeftRadius: 0,
    borderTopRightRadius: theme.borderRadius.sm,
    borderBottomRightRadius: theme.borderRadius.sm,
    overflow: 'hidden',
    backgroundColor: theme.colors.backgroundGray,
    borderWidth: StyleSheet.hairlineWidth,
    // borderColor: 'rgba(111,154,97,0.14)',
    flexShrink: 0,
  },
  thumbTouchable: {
    flex: 1,
    width: '100%',
    minHeight: ITEM_ROW_THUMB_MIN_H,
    position: 'relative',
  },
  thumb: {
    width: '100%',
    height: '100%',
    minHeight: ITEM_ROW_THUMB_MIN_H,
    backgroundColor: theme.colors.backgroundGray,
  },
  thumbPlaceholder: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#F4F9F5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemTypeBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    width: 17,
    height: 17,
    borderRadius: 3.5,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    zIndex: 10,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 2,
  },
  vegBadge: {
    borderColor: '#2E7D32',
  },
  nonVegBadge: {
    borderColor: '#C62828',
  },
  itemTypeDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  vegDot: {
    backgroundColor: '#2E7D32',
  },
  nonVegDot: {
    backgroundColor: '#C62828',
  },
  info: {
    flex: 1,
    marginRight: theme.spacing.sm,
    minWidth: 0,
    justifyContent: 'center',
    paddingVertical: theme.spacing.xs + 2,
  },
  itemName: {
    fontSize: theme.fontSizes.sm + 1,
    fontWeight: '700',
    color: theme.colors.textDark,
    marginBottom: 1,
    letterSpacing: -0.15,
    lineHeight: 17,
  },
  price: {
    fontSize: theme.fontSizes.sm + 1,
    fontWeight: '700',
    color: theme.colors.accentDark,
    letterSpacing: -0.1,
  },
  itemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs + 2,
    flexShrink: 0,
    paddingVertical: theme.spacing.xs + 2,
    alignSelf: 'stretch',
  },
  actionBtnSquare: {
    width: ITEM_ACTION_SIZE,
    height: ITEM_ACTION_SIZE,
    borderRadius: theme.borderRadius.md,
    overflow: 'hidden',
    ...theme.shadows.small,
    elevation: 2,
  },
  actionBtnSquareFill: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionBtnSquareOutlined: {
    width: ITEM_ACTION_SIZE,
    height: ITEM_ACTION_SIZE,
    borderRadius: theme.borderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    borderWidth: 2,
    borderColor: theme.colors.primary,
    ...theme.shadows.small,
    shadowOpacity: 0.06,
    elevation: 2,
  },
  /* Deal & Bundle Card Styles (Matching Owner Panel POS) */
  posDealCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    marginBottom: theme.spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(111,154,97,0.22)',
    ...theme.shadows.small,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  posDealCardUnavailable: {
    opacity: 0.65,
  },
  posDealImageWrap: {
    position: 'relative',
    width: '100%',
    height: 125,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
  },
  posDealCardImage: {
    width: '100%',
    height: '100%',
  },
  posDealImagePlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  posDealTopBadges: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 5,
  },
  posDealDietBadge: {
    width: 17,
    height: 17,
    borderRadius: 3.5,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 2,
  },
  posDealTypeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.35,
    shadowRadius: 2,
    elevation: 3,
  },
  posDealTypeCombo: {
    backgroundColor: '#2563EB',
  },
  posDealTypeUnlimited: {
    backgroundColor: '#7C3AED',
  },
  posDealTypeBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  posDealBottomBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    zIndex: 5,
  },
  posDealStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    elevation: 3,
  },
  dealStatus_success: {
    backgroundColor: '#16A34A',
  },
  dealStatus_warning: {
    backgroundColor: '#D97706',
  },
  dealStatus_danger: {
    backgroundColor: '#DC2626',
  },
  dealStatus_info: {
    backgroundColor: '#0284C7',
  },
  posDealStatusPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  posDealBody: {
    padding: 10,
    backgroundColor: '#FFFFFF',
  },
  posDealTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 4,
  },
  posDealName: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.textDark,
    lineHeight: 19,
    flex: 1,
  },
  posDealIncludedSummary: {
    backgroundColor: 'rgba(111,154,97,0.06)',
    borderLeftWidth: 3,
    borderLeftColor: theme.colors.primaryDark,
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginVertical: 4,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
  },
  posDealIncludedLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: theme.colors.textDark,
  },
  posDealIncludedText: {
    fontSize: 11.5,
    color: theme.colors.textLight,
    lineHeight: 16,
    flex: 1,
  },
  posDealDescText: {
    fontSize: 11,
    color: theme.colors.textLight,
    lineHeight: 15,
    fontStyle: 'italic',
    marginTop: 2,
    marginBottom: 4,
  },
  posDealFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
  },
  posDealPrice: {
    fontSize: 15.5,
    fontWeight: '800',
    color: theme.colors.accentDark,
    letterSpacing: -0.1,
  },
  posDealActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  posDealActionBtnAdd: {
    width: 34,
    height: 34,
    borderRadius: theme.borderRadius.md,
    overflow: 'hidden',
    ...theme.shadows.small,
    elevation: 2,
  },
  posDealActionBtnAddFill: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  posDealActionBtnOptions: {
    width: 34,
    height: 34,
    borderRadius: theme.borderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    borderWidth: 1.5,
    borderColor: theme.colors.primary,
    ...theme.shadows.small,
    shadowOpacity: 0.06,
    elevation: 2,
  },
  actionBtnDisabled: {
    opacity: 0.5,
  },
  dealSessionTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#F3E8FF',
    borderWidth: 1,
    borderColor: '#D8B4FE',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  dealSessionText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#7E22CE',
  },
});

export default CashierMenuBrowsePanel;
