import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';

/**
 * Centralized Cart Service
 * Handles all cart operations with AsyncStorage
 */

const CART_STORAGE_KEY = 'cart';
const APPLIED_COUPON_STORAGE_KEY = 'appliedCoupon';

/**
 * Notify all cart listeners (both global/custom EventEmitter and DeviceEventEmitter)
 */
export const notifyCartUpdated = (eventEmitter) => {
    try {
        if (eventEmitter && typeof eventEmitter.emit === 'function') {
            eventEmitter.emit('cartUpdated');
        } else if (global.eventEmitter && typeof global.eventEmitter.emit === 'function') {
            global.eventEmitter.emit('cartUpdated');
        }
        DeviceEventEmitter.emit('cartUpdated');
    } catch (e) {
        console.log('Error notifying cartUpdated:', e);
    }
};

/**
 * Generate unique cart item ID
 * Format: cartitem_{timestamp}_{random}
 */
const generateCartItemId = () => {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000000);
    return `cartitem_${timestamp}_${random}`;
};

/**
 * Get the current cart from AsyncStorage
 */
export const getCart = async () => {
    try {
        const cartData = await AsyncStorage.getItem(CART_STORAGE_KEY);
        return cartData ? JSON.parse(cartData) : [];
    } catch (error) {
        console.log('Error getting cart:', error);
        return [];
    }
};

/**
 * Save cart to AsyncStorage
 */
export const saveCart = async (cart) => {
    try {
        await AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
        if (!Array.isArray(cart) || cart.length === 0) {
            await AsyncStorage.removeItem(APPLIED_COUPON_STORAGE_KEY);
        }
        return true;
    } catch (error) {
        console.log('Error saving cart:', error);
        return false;
    }
};

export const getAppliedCoupon = async () => {
    try {
        const raw = await AsyncStorage.getItem(APPLIED_COUPON_STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (error) {
        console.log('Error getting applied coupon:', error);
        return null;
    }
};

export const saveAppliedCoupon = async (couponObj) => {
    try {
        if (!couponObj || !couponObj.couponcode) {
            await AsyncStorage.removeItem(APPLIED_COUPON_STORAGE_KEY);
        } else {
            await AsyncStorage.setItem(APPLIED_COUPON_STORAGE_KEY, JSON.stringify(couponObj));
        }
        return true;
    } catch (error) {
        console.log('Error saving applied coupon:', error);
        return false;
    }
};

export const clearAppliedCoupon = async () => {
    try {
        await AsyncStorage.removeItem(APPLIED_COUPON_STORAGE_KEY);
        return true;
    } catch (error) {
        console.log('Error clearing applied coupon:', error);
        return false;
    }
};

/**
 * Extract item ID from various possible property names
 */
const getItemId = (item) => {
    if (!item) return '';
    const rawId = item.itemId ?? item.id ?? item.itemid ?? item._id ?? '';
    return String(rawId).trim();
};

/**
 * Check if two items have the same ID
 */
const areItemIdsEqual = (item1, item2) => {
    const id1 = getItemId(item1);
    const id2 = getItemId(item2);
    return id1.length > 0 && id1 === id2;
};

/**
 * Extract unique identifier for an addon
 */
const getAddonIdentifier = (addon) => {
    if (!addon) return '';
    const id = addon.addonid ?? addon.id ?? addon._id ?? addon.addonname ?? addon.name ?? '';
    return String(id).trim();
};

/**
 * Determine if an addon is selected
 */
const isAddonSelected = (addon) => {
    if (!addon) return false;
    if (typeof addon.selected === 'boolean') {
        return addon.selected;
    }
    return addon.selected !== undefined ? Boolean(addon.selected) : true;
};

/**
 * Get sorted array of selected addon identifiers for comparison
 */
const getSelectedAddonIdentifiers = (addons) => {
    if (!Array.isArray(addons) || addons.length === 0) return [];
    return addons
        .filter(isAddonSelected)
        .map(getAddonIdentifier)
        .filter(id => id.length > 0)
        .sort();
};

/**
 * Check if two sets of addons are identical (matching selected addons)
 */
const areAddonsEqual = (addons1, addons2) => {
    const list1 = getSelectedAddonIdentifiers(addons1);
    const list2 = getSelectedAddonIdentifiers(addons2);
    if (list1.length !== list2.length) return false;
    for (let i = 0; i < list1.length; i++) {
        if (list1[i] !== list2[i]) return false;
    }
    return true;
};

/**
 * Check if special instructions match (case-insensitive, trimmed)
 */
const areSpecialInstructionsEqual = (instr1, instr2) => {
    const s1 = (instr1 ?? '').toString().trim().toLowerCase();
    const s2 = (instr2 ?? '').toString().trim().toLowerCase();
    return s1 === s2;
};

/**
 * Check if two cart items match:
 * 1. Same item ID or Deal ID
 * 2. Same selected addons
 * 3. Same special instructions
 */
const areCartItemsMatching = (item1, item2) => {
    if (!item1 || !item2) return false;
    if (item1.pricingMode === 'weight' || item2.pricingMode === 'weight') {
        return false;
    }
    if (item1.isDeal || item2.isDeal) {
        const dealId1 = String(item1.dealsbundlesid ?? item1.itemId ?? item1.id ?? '');
        const dealId2 = String(item2.dealsbundlesid ?? item2.itemId ?? item2.id ?? '');
        return (
            Boolean(item1.isDeal) === Boolean(item2.isDeal) &&
            dealId1.length > 0 &&
            dealId1 === dealId2 &&
            areAddonsEqual(item1.addons, item2.addons) &&
            areSpecialInstructionsEqual(item1.specialInstructions, item2.specialInstructions)
        );
    }
    return (
        areItemIdsEqual(item1, item2) &&
        areAddonsEqual(item1.addons, item2.addons) &&
        areSpecialInstructionsEqual(item1.specialInstructions, item2.specialInstructions)
    );
};

/**
 * Merge matching items in a cart array (summing their quantities)
 */
export const mergeMatchingCartItems = (cart) => {
    if (!Array.isArray(cart) || cart.length <= 1) {
        return Array.isArray(cart) ? [...cart] : [];
    }

    const merged = [];

    for (const item of cart) {
        if (!item) continue;
        const existingIndex = merged.findIndex(existing => areCartItemsMatching(existing, item));
        if (existingIndex !== -1) {
            const existing = merged[existingIndex];
            const combinedQty = (Number(existing.quantity) || 1) + (Number(item.quantity) || 1);
            merged[existingIndex] = {
                ...existing,
                quantity: combinedQty,
            };
        } else {
            merged.push({
                ...item,
                quantity: Number(item.quantity) || 1,
            });
        }
    }

    return merged;
};

/**
 * Add item to cart
 * Checks for matching item (same ID, same addons, same special instructions):
 * - If found: increments quantity
 * - If not found: creates new cart entry with unique cartItemId
 */
export const addItemToCart = async (item, options = {}) => {
    try {
        const {
            addons = [],
            image = null,
            description = null,
            showToast = null,
            getTranslation = null,
            eventEmitter = null,
            quantity = 1,
            specialInstructions = '',
            scannedBarcode = '',
            scaleEmbeddedPrice = null,
        } = options;

        // Get existing cart
        const existingCart = await getCart();
        const isWeighted = item.pricingMode === 'weight';
        const rawQty = Number(quantity);
        const quantityToAdd = Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 1;
        const incomingInstructions = specialInstructions || item.specialInstructions || '';
        const incomingAddons = (addons && addons.length > 0) ? addons : (item.addons || []);

        // Candidate object for matching check
        const candidateItem = {
            itemId: item.id || item.itemId || item.itemid,
            pricingMode: isWeighted ? 'weight' : 'fixed',
            isDeal: Boolean(item.isDeal),
            dealsbundlesid: item.dealsbundlesid,
            addons: incomingAddons,
            specialInstructions: incomingInstructions,
        };

        const existingIndex = existingCart.findIndex(existing =>
            areCartItemsMatching(existing, candidateItem)
        );

        let newCart;
        let savedCartItem;

        if (existingIndex !== -1) {
            // Matching item found: increase quantity
            newCart = existingCart.map((cartEntry, idx) => {
                if (idx === existingIndex) {
                    const newQty = (Number(cartEntry.quantity) || 1) + quantityToAdd;
                    savedCartItem = {
                        ...cartEntry,
                        quantity: newQty,
                    };
                    return savedCartItem;
                }
                return cartEntry;
            });
        } else {
            // No match found: create new cart entry
            savedCartItem = {
                cartItemId: generateCartItemId(),
                itemId: item.id || item.itemId || item.itemid,
                name: item.name || item.itemname || item.dealsbundlesname,
                price: item.price,
                rawPrice: item.rawPrice !== undefined ? item.rawPrice : item.price,
                taxes: Array.isArray(item.taxes) ? item.taxes : (Array.isArray(options.taxes) ? options.taxes : []),
                pricingMode: isWeighted ? 'weight' : 'fixed',
                weightUnit: ['kg', 'g', 'lb'].includes(item.weightUnit) ? item.weightUnit : 'kg',
                scannedBarcode: scannedBarcode || item.scannedBarcode || '',
                scaleEmbeddedPrice:
                    isWeighted &&
                    (scaleEmbeddedPrice ?? item.scaleEmbeddedPrice) != null &&
                    Number.isFinite(Number(scaleEmbeddedPrice ?? item.scaleEmbeddedPrice))
                        ? Number(scaleEmbeddedPrice ?? item.scaleEmbeddedPrice)
                        : null,
                quantity: quantityToAdd,
                image: image || item.image || item.imageUrl,
                description: description || item.description,
                itemtype: item.itemtype || item.itemType,
                addons: incomingAddons,
                specialInstructions: incomingInstructions,
                isDeal: Boolean(item.isDeal),
                dealsbundlesid: item.dealsbundlesid != null ? Number(item.dealsbundlesid) : undefined,
                bundletype: item.bundletype || (item.isDeal ? 'Combo' : undefined),
                bundleItems: Array.isArray(item.bundleItems) ? item.bundleItems : (Array.isArray(item.items) ? item.items : []),
            };
            newCart = [...existingCart, savedCartItem];
        }

        // Save cart
        const saved = await saveCart(newCart);

        if (saved) {
            // Emit cart update event
            notifyCartUpdated(eventEmitter);

            // Show success toast
            if (showToast && getTranslation) {
                showToast('success', getTranslation('success'), getTranslation('itemaddedtocart'));
            }

            return { success: true, cart: newCart, cartItem: savedCartItem };
        }

        return { success: false, cart: existingCart };
    } catch (error) {
        console.log('Error adding item to cart:', error);

        // Show error toast
        if (options.showToast && options.getTranslation) {
            options.showToast('error', options.getTranslation('error'), options.getTranslation('somethingWentWrong'));
        }

        return { success: false, error };
    }
};