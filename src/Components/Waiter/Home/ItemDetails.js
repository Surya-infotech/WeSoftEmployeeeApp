import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNavigation, useRoute } from '@react-navigation/native';
import { EventEmitter } from 'fbemitter';
import Constants from "expo-constants";
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View, DeviceEventEmitter } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '@expo/vector-icons/Feather';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from "../../../context/translation";
import { showToast } from "../../Custom/Toast";
import { useCurrency } from "../../../hooks/useCurrency";
import theme from "../../../styles/theme";
import { addItemToCart } from "../../../utils/cartService";
import { calculateItemPrice } from "../../../utils/priceCalculator";
import { ItemDetailsShimmer } from "../../Custom/Shimmer/Waiter/Menu/ItemDetailsShimmer";
import { resolveMenuImageUri } from "../../../utils/menuImageUri";

if (!global.eventEmitter) global.eventEmitter = new EventEmitter();

const ItemDetails = () => {
    const route = useRoute();
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const { itemId } = route.params;
    const [itemDetails, setItemDetails] = useState(null);
    const [loading, setLoading] = useState(true);
    const [selectedBranchId, setSelectedBranchId] = useState(null);
    const [selectedAddons, setSelectedAddons] = useState({});
    const [taxSettings, setTaxSettings] = useState(null);
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const insets = useSafeAreaInsets();
    const [cartItemCount, setCartItemCount] = useState(0);
    const { formatPrice } = useCurrency();
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        const loadCartItems = async () => {
            try {
                const cartData = await AsyncStorage.getItem('cart');
                const cart = cartData ? JSON.parse(cartData) : [];
                setCartItemCount(cart.length);
            } catch (error) {
                console.log("Error loading cart items:", error);
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            }
        };

        loadCartItems();

        let unsubscribe;
        if (global.eventEmitter && typeof global.eventEmitter.addListener === 'function') unsubscribe = global.eventEmitter.addListener('cartUpdated', loadCartItems);
        const deviceSub = DeviceEventEmitter.addListener('cartUpdated', loadCartItems);

        return () => {
            if (unsubscribe && typeof unsubscribe.remove === 'function') unsubscribe.remove();
            if (deviceSub && typeof deviceSub.remove === 'function') deviceSub.remove();
        };
    }, []);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('itemdetails'),
            headerTitleAlign: 'left',
            headerBackVisible: false,
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
            headerRight: () => (
                <TouchableOpacity onPress={() => navigation.navigate('MainApp', { screen: getTranslation('cart') })} style={styles.cartButton}>
                    <View>
                        <MaterialIcons name="restaurant-menu" size={25} color="#333" />
                        {cartItemCount > 0 && (
                            <View style={styles.cartBadge}>
                                <Text style={styles.cartBadgeText}>
                                    {cartItemCount}
                                </Text>
                            </View>
                        )}
                    </View>
                </TouchableOpacity>
            ),
        });
    }, [navigation, cartItemCount]);

    useEffect(() => {
        const getSelectedBranchAndSettings = async () => {
            try {
                const branchId = await AsyncStorage.getItem('selectedBranchid');
                setSelectedBranchId(branchId);

                const storedTaxesStr = await AsyncStorage.getItem('selectedBranchTaxes');
                const storedOrderTypesStr = await AsyncStorage.getItem('selectedBranchOrderTypeDetails');
                const branchTaxes = storedTaxesStr ? JSON.parse(storedTaxesStr) : [];
                const orderTypeDetails = storedOrderTypesStr ? JSON.parse(storedOrderTypesStr) : [];

                const taxAppMode = await AsyncStorage.getItem('taxApplicationMode');
                const itemTaxOverridesBranchStr = await AsyncStorage.getItem('itemTaxOverridesBranch');
                const itemTaxOverridesOrderTypeStr = await AsyncStorage.getItem('itemTaxOverridesOrderType');
                const orderTypeTaxOverridesBranchStr = await AsyncStorage.getItem('orderTypeTaxOverridesBranch');
                const inclusiveTaxIncreasesPriceStr = await AsyncStorage.getItem('inclusiveTaxIncreasesPrice');

                setTaxSettings((prev) => ({
                    branchTaxes: prev?.branchTaxes?.length ? prev.branchTaxes : branchTaxes,
                    orderTypeDetails: prev?.orderTypeDetails?.length ? prev.orderTypeDetails : orderTypeDetails,
                    taxApplicationMode: prev?.taxApplicationMode || taxAppMode || "apply_all",
                    itemTaxOverridesBranch: prev?.itemTaxOverridesBranch ?? (itemTaxOverridesBranchStr === 'true'),
                    itemTaxOverridesOrderType: prev?.itemTaxOverridesOrderType ?? (itemTaxOverridesOrderTypeStr === 'true'),
                    orderTypeTaxOverridesBranch: prev?.orderTypeTaxOverridesBranch ?? (orderTypeTaxOverridesBranchStr === 'true'),
                    inclusiveTaxIncreasesPrice: prev?.inclusiveTaxIncreasesPrice ?? (inclusiveTaxIncreasesPriceStr === 'true'),
                }));
            } catch (error) {
                console.log("Error getting selected branch ID and settings:", error);
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            }
        };

        getSelectedBranchAndSettings();
    }, []);

    const fetchItemDetails = async () => {
        setLoading(true);
        try {
            const ownerid = await AsyncStorage.getItem("ownerid");
            const branchId = selectedBranchId || await AsyncStorage.getItem("selectedBranchid");
            const url = branchId
                ? `${BACKEND_URL}/Employee/Home/GetItemDetails/${ownerid}/${itemId}?branchId=${branchId}`
                : `${BACKEND_URL}/Employee/Home/GetItemDetails/${ownerid}/${itemId}`;
            const response = await fetch(url, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin', },
            });
            if (!response.ok) showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            const data = await response.json();
            const resolvedImg = resolveMenuImageUri([data?.imageUrl, data?.ImageUrl, data?.image], BACKEND_URL);
            if (resolvedImg) {
                Image.prefetch(resolvedImg).catch(() => { });
            }
            setItemDetails(data);
            setTaxSettings((prev) => ({
                branchTaxes: data.branchTaxes || prev?.branchTaxes || [],
                orderTypeDetails: data.orderTypeDetails || prev?.orderTypeDetails || [],
                taxApplicationMode: data.taxApplicationMode || prev?.taxApplicationMode || "apply_all",
                itemTaxOverridesBranch: data.itemTaxOverridesBranch ?? prev?.itemTaxOverridesBranch ?? false,
                itemTaxOverridesOrderType: data.itemTaxOverridesOrderType ?? prev?.itemTaxOverridesOrderType ?? false,
                orderTypeTaxOverridesBranch: data.orderTypeTaxOverridesBranch ?? prev?.orderTypeTaxOverridesBranch ?? false,
                inclusiveTaxIncreasesPrice: data.inclusiveTaxIncreasesPrice ?? prev?.inclusiveTaxIncreasesPrice ?? false,
            }));
        } catch (e) {
            console.log("Error fetching item details:", e);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        if (selectedBranchId) fetchItemDetails();
    }, [itemId, selectedBranchId]);

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        await AsyncStorage.getItem('selectedBranchid').then(setSelectedBranchId);
        await fetchItemDetails();
    }, [itemId]);

    const getCurrentBranchDetails = () => {
        if (itemDetails && selectedBranchId && itemDetails.branches) {
            const selectedBranchIdNumber = Number(selectedBranchId);
            return itemDetails.branches.find((branch) => Number(branch.branchid) === selectedBranchIdNumber);
        }
        return null;
    };

    const getPriceForCurrentBranch = () => {
        const currentBranch = getCurrentBranchDetails();
        const basePrice = Number(currentBranch?.price ?? itemDetails?.price) || 0;
        const taxes = currentBranch?.taxes || itemDetails?.taxes || [];

        const item = {
            rawPrice: basePrice,
            price: basePrice,
            taxes: taxes,
        };

        const activeOrderType = route.params?.selectedOrderType || null;
        return calculateItemPrice(item, taxSettings, activeOrderType);
    };

    const handleAddToCart = async () => {
        if (!itemDetails) return;

        const rawAddons = itemDetails.addons || [];
        const allItemAddons = rawAddons.map(addon => {
            const addonId = addon.addonid ?? addon._id ?? addon.id;
            const addonPrice = Number(addon.price ?? addon.addonprice ?? addon.Price) || 0;
            return {
                addonid: addonId,
                addonname: addon.addonname ?? addon.name ?? '',
                price: addonPrice,
                selected: !!selectedAddons[addonId],
            };
        });

        const currentBranch = getCurrentBranchDetails();
        const basePrice = Number(currentBranch?.price ?? itemDetails?.price) || 0;
        const branchTaxes = currentBranch?.taxes || itemDetails?.taxes || [];

        const item = {
            itemid: itemDetails.itemid,
            itemname: itemDetails.itemname,
            price: getPriceForCurrentBranch(),
            rawPrice: basePrice,
            taxes: branchTaxes,
            pricingMode: itemDetails.pricingMode === 'weight' ? 'weight' : 'fixed',
            weightUnit: ['kg', 'g', 'lb'].includes(itemDetails.weightUnit) ? itemDetails.weightUnit : 'kg',
            scalePluCode: itemDetails.scalePluCode || '',
            allowManualWeightEntry: itemDetails.allowManualWeightEntry !== false,
            imageUrl: resolveMenuImageUri([itemDetails.imageUrl, itemDetails.ImageUrl, itemDetails.image], BACKEND_URL),
            description: itemDetails.description,
            itemtype: itemDetails.itemtype,
        };

        await addItemToCart(item, {
            addons: allItemAddons,
            image: item.imageUrl,
            description: itemDetails.description,
            showToast,
            getTranslation,
            eventEmitter: global.eventEmitter,
        });
    };

    const handleAddonSelect = (addon) => {
        const addonId = addon.addonid ?? addon._id ?? addon.id;
        setSelectedAddons(prevAddons => {
            const newAddons = { ...prevAddons };
            if (newAddons[addonId]) delete newAddons[addonId];
            else newAddons[addonId] = addon;
            return newAddons;
        });
    };

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.pageContainer} edges={['left', 'right', 'bottom']}>
                <ItemDetailsShimmer />
            </SafeAreaView>
        );
    }

    if (!itemDetails && !refreshing) {
        return (
            <View style={styles.emptyContainer}>
                <MaterialIcons name="restaurant" size={80} color="#ccc" />
                <Text style={styles.emptyText}>{getTranslation('itemnotfound')}</Text>
            </View>
        );
    }

    const itemDisplayImage = resolveMenuImageUri([itemDetails.imageUrl, itemDetails.ImageUrl, itemDetails.image], BACKEND_URL);

    return (
        <SafeAreaView style={styles.pageContainer} edges={['left', 'right', 'bottom']}>
            <ScrollView
                style={styles.scrollContainer}
                contentContainerStyle={{ paddingBottom: insets.bottom + 35 }}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} {...theme.refreshControl} />
                }
            >
                {itemDisplayImage && (
                    <View style={styles.imageContainer}>
                        <Image
                            source={{ uri: itemDisplayImage }}
                            style={styles.itemImage}
                            contentFit="cover"
                            cachePolicy="memory-disk"
                            priority="high"
                            recyclingKey={itemDisplayImage}
                            transition={150}
                        />
                        <LinearGradient
                            colors={['transparent', 'rgba(0,0,0,0.7)']}
                            style={styles.imageGradient}
                        />
                        {itemDetails.itemtype && (
                            <View style={[
                                styles.itemTypeBadge,
                                itemDetails.itemtype.toLowerCase() === 'veg' ? styles.vegBadge : styles.nonVegBadge
                            ]}>
                                <View style={[
                                    styles.itemTypeDot,
                                    itemDetails.itemtype.toLowerCase() === 'veg' ? styles.vegDot : styles.nonVegDot
                                ]} />
                            </View>
                        )}
                        <View style={styles.priceOverlay}>
                            <View style={styles.priceBadge}>
                                <Text style={styles.itemPrice}>{formatPrice(getPriceForCurrentBranch())}</Text>
                            </View>
                        </View>
                    </View>
                )}

                <View style={styles.contentContainer}>
                    <View style={styles.detailsCard}>
                        <LinearGradient
                            colors={['#6200EA', '#A78BFA']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.cardAccentBar}
                        />

                        <View style={styles.cardContent}>
                            <View style={styles.itemNameSection}>
                                <Text style={styles.itemName}>{itemDetails.itemname}</Text>
                            </View>

                            {(itemDetails.preparationtime || itemDetails.menuname) && (
                                <View style={styles.metaInfoContainer}>
                                    {itemDetails.preparationtime && (
                                        <View style={styles.infoBadge}>
                                            <View style={styles.infoBadgeIcon}>
                                                <Icon name="clock" size={14} color="#fff" />
                                            </View>
                                            <Text style={styles.infoBadgeValue}>{itemDetails.preparationtime} {getTranslation('min')}</Text>
                                        </View>
                                    )}
                                    {itemDetails.menuname && (
                                        <View style={styles.infoBadge}>
                                            <View style={styles.infoBadgeIcon}>
                                                <MaterialIcons name="restaurant-menu" size={14} color="#fff" />
                                            </View>
                                            <Text style={styles.infoBadgeValue}>{itemDetails.menuname}</Text>
                                        </View>
                                    )}
                                </View>
                            )}

                            {itemDetails.description && (
                                <View style={styles.descriptionSection}>
                                    <Text style={styles.itemDescription}>{itemDetails.description}</Text>
                                </View>
                            )}
                        </View>
                    </View>

                    {itemDetails.addons && itemDetails.addons.length > 0 && (
                        <View style={styles.addonsSection}>
                            <LinearGradient
                                colors={['#6200EA', '#A78BFA']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.cardAccentBar}
                            />
                            <View style={styles.addonsSectionContent}>
                                <View style={styles.addonsSectionHeader}>
                                    <View style={styles.addonsSectionIconBox}>
                                        <MaterialIcons name="add-circle-outline" size={20} color="#fff" />
                                    </View>
                                    <View style={styles.addonsSectionTitleContainer}>
                                        <Text style={styles.addonsSectionTitle}>{getTranslation('addons')}</Text>
                                        <Text style={styles.addonsSubtitle}>
                                            {getTranslation('customizeyourorder')}
                                        </Text>
                                    </View>
                                </View>

                                <View >
                                    {itemDetails.addons.map((addon, index) => {
                                        const isFirst = index === 0;
                                        const isLast = index === itemDetails.addons.length - 1;
                                        const addonId = addon.addonid ?? addon._id ?? addon.id;
                                        const addonPrice = Number(addon.price ?? addon.addonprice ?? addon.Price) || 0;
                                        const addonName = addon.addonname ?? addon.name ?? '';

                                        return (
                                            <TouchableOpacity
                                                key={addonId.toString()}
                                                style={[
                                                    styles.addonItem,
                                                    selectedAddons[addonId] && styles.selectedAddonItem,
                                                    isFirst && styles.addonItemFirst,
                                                    isLast && styles.addonItemLast
                                                ]}
                                                onPress={() => handleAddonSelect(addon)}
                                                activeOpacity={0.7}
                                            >
                                                <View style={styles.addonTextContainer}>
                                                    <Text style={styles.addonName}>{addonName}</Text>
                                                    <Text style={styles.addonPrice}>+ {formatPrice(addonPrice)}</Text>
                                                </View>
                                                <MaterialIcons
                                                    name={selectedAddons[addonId] ? "check-circle" : "add-circle-outline"}
                                                    size={24}
                                                    color={selectedAddons[addonId] ? "#6200EA" : "#ddd"}
                                                />
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </View>
                        </View>
                    )}
                </View>
            </ScrollView>

            <View style={[styles.bottomButtonWrapper, { paddingBottom: insets.bottom + 16 }]}>
                <TouchableOpacity
                    style={styles.addButton}
                    onPress={handleAddToCart}
                    activeOpacity={0.8}
                >
                    <LinearGradient
                        colors={['#6200EA', '#4B00B5']}
                        style={styles.addButtonGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                    >
                        <MaterialIcons name="restaurant-menu" size={24} color="#fff" />
                        <Text style={styles.addButtonText}>{getTranslation("addtocart")}</Text>
                    </LinearGradient>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    pageContainer: {
        flex: 1,
        backgroundColor: theme.colors.backgroundGray,
    },
    scrollContainer: {
        flex: 1,
    },
    backButton: { marginRight: 8 },
    cartButton: {
        marginRight: theme.spacing.sm + 2,
        padding: theme.spacing.sm,
        borderRadius: theme.borderRadius.xs + 1,
    },
    cartBadge: {
        position: 'absolute',
        right: -10,
        top: -8,
        backgroundColor: '#6200EA',
        borderRadius: 10,
        width: 18,
        height: 18,
        justifyContent: 'center',
        alignItems: 'center',
    },
    cartBadgeText: {
        color: 'white',
        fontSize: 12,
        fontWeight: 'bold',
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: theme.colors.backgroundGray,
        padding: theme.spacing.lg,
    },
    emptyText: {
        fontSize: theme.fontSizes.lg,
        color: theme.colors.textLight,
        marginTop: theme.spacing.base,
        textAlign: 'center',
    },
    imageContainer: {
        width: '100%',
        height: 320,
        position: 'relative',
        backgroundColor: theme.colors.backgroundGray,
    },
    itemImage: {
        width: '100%',
        height: '100%',
        backgroundColor: theme.colors.backgroundGray,
    },
    imageGradient: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: 120,
    },
    priceOverlay: {
        position: 'absolute',
        bottom: theme.spacing.base,
        right: theme.spacing.base,
    },
    priceBadge: {
        backgroundColor: theme.colors.accent,
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.lg,
        borderRadius: theme.borderRadius.round,
        ...theme.shadows.large,
    },
    itemPrice: {
        fontSize: theme.fontSizes.xxl - 2,
        color: theme.colors.text,
        fontWeight: theme.fontWeights.bold,
        letterSpacing: 0.5,
    },
    contentContainer: {
        marginTop: -20,
        borderTopLeftRadius: theme.borderRadius.xxl + 4,
        borderTopRightRadius: theme.borderRadius.xxl + 4,
        backgroundColor: theme.colors.card,
        overflow: 'hidden',
    },
    detailsCard: {
        backgroundColor: '#fff',
        marginHorizontal: 16,
        marginTop: 16,
        marginBottom: 16,
        borderRadius: 18,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.15,
        shadowRadius: 10,
        elevation: 8,
        overflow: 'hidden',
    },
    cardAccentBar: {
        height: 4,
        width: '100%',
    },
    cardContent: {
        padding: 20,
    },
    itemNameSection: {
        marginBottom: 18,
        paddingBottom: 16,
        borderBottomWidth: 2,
        borderBottomColor: '#f5f5f5',
    },
    itemName: {
        fontSize: 24,
        fontWeight: '800',
        color: '#1a1a1a',
        lineHeight: 32,
        letterSpacing: -0.3,
    },
    metaInfoContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 20,
    },
    infoBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f8f9fa',
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#e9ecef',
        flex: 1,
        minWidth: '45%',
        gap: 10,
    },
    infoBadgeIcon: {
        width: 32,
        height: 32,
        borderRadius: 8,
        backgroundColor: '#6200EA',
        justifyContent: 'center',
        alignItems: 'center',
    },
    infoBadgeValue: {
        fontSize: 14,
        color: '#1a1a1a',
        fontWeight: '700',
        flex: 1,
    },
    descriptionSection: {
        marginTop: 4,
        paddingTop: 20,
        borderTopWidth: 2,
        borderTopColor: '#f5f5f5',
    },
    itemDescription: {
        fontSize: 14,
        color: '#666',
        lineHeight: 22,
        letterSpacing: 0.1,
        backgroundColor: '#fafafa',
        padding: 12,
        borderRadius: 10,
        borderLeftWidth: 3,
        borderLeftColor: '#6200EA',
    },
    addonsSection: {
        backgroundColor: '#fff',
        marginHorizontal: 16,
        marginBottom: 10,
        borderRadius: 18,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.15,
        shadowRadius: 10,
        elevation: 8,
        overflow: 'hidden',
    },
    addonsSectionContent: {
        padding: 20,
    },
    addonsSectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 20,
        paddingBottom: 16,
        borderBottomWidth: 2,
        borderBottomColor: '#f5f5f5',
    },
    addonsSectionIconBox: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#6200EA',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#6200EA',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
        elevation: 3,
    },
    addonsSectionTitleContainer: {
        flex: 1,
    },
    addonsSectionTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#1a1a1a',
        letterSpacing: -0.2,
        marginBottom: 2,
    },
    addonsSubtitle: {
        fontSize: 12,
        color: '#888',
        fontWeight: '500',
        letterSpacing: 0.3,
    },
    addonItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 10,
        backgroundColor: '#f8f9fa',
    },
    addonItemFirst: {
        borderTopLeftRadius: 12,
        borderTopRightRadius: 12,
    },
    addonItemLast: {
        borderBottomLeftRadius: 12,
        borderBottomRightRadius: 12,
    },
    selectedAddonItem: {
        backgroundColor: '#EDE5FF',
        borderColor: '#6200EA',
    },
    addonTextContainer: {
        flex: 1,
    },
    addonName: {
        fontSize: 15,
        color: '#1a1a1a',
        fontWeight: '700',
        marginBottom: 4,
        letterSpacing: 0.1,
    },
    addonPrice: {
        fontSize: 13,
        color: '#6200EA',
        fontWeight: '800',
    },
    bottomButtonWrapper: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: '#fff',
        paddingHorizontal: 16,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#e9ecef',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        elevation: 8,
    },
    addButton: {
        borderRadius: 16,
        overflow: 'hidden',
        shadowColor: '#6200EA',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
    },
    addButtonGradient: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 16,
        paddingHorizontal: 24,
        gap: 12,
    },
    addButtonText: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 18,
        letterSpacing: 0.5,
    },
    itemTypeBadge: {
        position: 'absolute',
        top: 16,
        right: 16,
        width: 24,
        height: 24,
        borderRadius: 6,
        borderWidth: 2,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
        elevation: 6,
    },
    vegBadge: {
        borderColor: '#2E7D32',
    },
    nonVegBadge: {
        borderColor: '#C62828',
    },
    itemTypeDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
    },
    vegDot: {
        backgroundColor: '#2E7D32',
    },
    nonVegDot: {
        backgroundColor: '#C62828',
    },
});

export default ItemDetails;