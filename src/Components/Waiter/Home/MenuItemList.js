import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { EventEmitter } from 'fbemitter';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DeviceEventEmitter, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import { useCurrency } from '../../../hooks/useCurrency';
import theme from '../../../styles/theme';
import { addItemToCart } from '../../../utils/cartService';
import { showToast } from '../../Custom/Toast';
import CategoryList from './CategoryList';
import ItemModificationSheet from './ItemModificationSheet';
import MenuItemCard from './MenuItemCard';
import WeightEntryModal from '../../Custom/WeightEntryModal';
import { isWeightedOrderItem } from '../../../utils/scaleBarcodeParser';

if (!global.eventEmitter) global.eventEmitter = new EventEmitter();

const MenuList = ({ route }) => {
    const { menuName, items: rawItems, hideCategories = false, displayMenuName = null, ownerId } = route.params;
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const itemsWithId = rawItems;
    const itemModificationSheetRef = useRef();
    const [cartItemCount, setCartItemCount] = useState(0);
    const [selectedCategory, setSelectedCategory] = useState(null);
    const [weightModalItem, setWeightModalItem] = useState(null);
    const { formatPrice } = useCurrency();

    const categories = useMemo(() => {
        const uniqueCategoriesMap = {};
        itemsWithId.forEach(item => {
            if (item.category && !uniqueCategoriesMap[item.category]) {
                uniqueCategoriesMap[item.category] = {
                    name: item.category,
                    imageUrl: item.image || item.imageUrl || null
                };
            }
        });
        return Object.values(uniqueCategoriesMap);
    }, [itemsWithId]);

    const filteredItems = useMemo(() => {
        if (!selectedCategory) return itemsWithId;
        return itemsWithId.filter(item => item.category === selectedCategory);
    }, [itemsWithId, selectedCategory]);

    useEffect(() => {
        if (categories.length > 0 && !selectedCategory) {
            setSelectedCategory(categories[0].name);
        }
    }, [categories, selectedCategory]);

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
            headerTitle: menuName,
            headerTitleAlign: 'left',
            headerBackVisible: false,
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
            headerRight: () => (
                <TouchableOpacity onPress={() => navigation.navigate('MainApp', { screen: 'Cart' })} style={[styles.cartButton]}>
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
    }, [navigation, menuName, cartItemCount]);

    const navigateToItemDetails = (itemId) => { navigation.navigate('ItemDetails', { itemId: itemId, ownerId: ownerId }); };

    const openDrawer = (item) => {
        if (isWeightedOrderItem(item)) {
            if (item.allowManualWeightEntry === false) {
                showToast('error', getTranslation('error'), getTranslation('manualweightdisabledscanbarcode'));
                return;
            }
            setWeightModalItem(item);
            return;
        }
        itemModificationSheetRef.current.open(item);
    };

    const handleAddToCart = async (item) => {
        if (isWeightedOrderItem(item)) {
            openDrawer(item);
            return;
        }
        const addons = item.addons ? item.addons.map(addon => ({
            addonid: addon.addonid,
            addonname: addon.addonname,
            price: addon.price,
            selected: false
        })) : [];

        await addItemToCart(item, {
            addons,
            image: item.image,
            description: item.description,
            showToast,
            getTranslation,
            eventEmitter: global.eventEmitter,
        });
    };

    const handleCategorySelect = (category) => {
        setSelectedCategory(category);
    };

    return (
        <SafeAreaView style={styles.flexOne} edges={['left', 'right', 'bottom']}>
            <View style={styles.container}>
                {!hideCategories && categories.length > 0 && (
                    <View style={styles.categoryContainer}>
                        <CategoryList
                            categories={categories}
                            loading={false}
                            selectedCategory={selectedCategory}
                            onCategorySelect={handleCategorySelect}
                            showHeading={false}
                        />
                    </View>
                )}

                <ScrollView style={styles.scrollContainer} showsVerticalScrollIndicator={false}  >
                    <View style={styles.menuListColumnContainer}>
                        {filteredItems.map((item) => (
                            <MenuItemCard
                                key={item.id.toString()}
                                item={item}
                                formatPrice={formatPrice}
                                onItemPress={navigateToItemDetails}
                                onModify={openDrawer}
                                onAddToCart={handleAddToCart}
                                showNoImageFallback={true}
                                displayMenuName={displayMenuName}
                            />
                        ))}
                    </View>

                    {filteredItems.length === 0 && (
                        <View style={styles.emptyContainer}>
                            <MaterialIcons name="restaurant" size={60} color={theme.colors.border} />
                            <Text style={styles.emptyText}>
                                {getTranslation('noitemsfound')}
                            </Text>
                        </View>
                    )}
                </ScrollView>
            </View>

            <ItemModificationSheet ref={itemModificationSheetRef} formatPrice={formatPrice} eventEmitter={global.eventEmitter} />
            <WeightEntryModal
                visible={Boolean(weightModalItem)}
                item={weightModalItem}
                onClose={() => setWeightModalItem(null)}
                onConfirm={async (netWeight) => {
                    const targetItem = weightModalItem;
                    setWeightModalItem(null);
                    if (!targetItem) return;
                    if (targetItem.addons && targetItem.addons.length > 0) {
                        itemModificationSheetRef.current?.open({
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
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    backButton: { marginRight: 8 },
    cartButton: {
        marginRight: theme.spacing.sm + 2,
        padding: theme.spacing.sm,
        borderRadius: theme.borderRadius.xs + 1,
    },
    flexOne: {
        flex: 1,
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
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    categoryContainer: {
        marginTop: 4,
        paddingHorizontal: theme.spacing.md,
        paddingTop: theme.spacing.sm,
        backgroundColor: theme.colors.backgroundLight,
    },
    scrollContainer: {
        flex: 1,
        paddingHorizontal: theme.spacing.md,
    },
    menuListColumnContainer: {
        marginTop: theme.spacing.sm,
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: theme.spacing.xxxl,
        paddingHorizontal: theme.spacing.lg,
        marginTop: theme.spacing.xl,
    },
    emptyText: {
        fontSize: theme.fontSizes.md,
        color: theme.colors.textLight,
        fontWeight: theme.fontWeights.medium,
        marginTop: theme.spacing.md,
    },
});

export default MenuList;
