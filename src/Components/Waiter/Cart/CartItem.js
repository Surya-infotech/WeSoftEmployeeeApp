import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import { useCurrency } from '../../../hooks/useCurrency';
import theme from '../../../styles/theme';
import CustomInput from '../../Custom/CustomInput';
import { formatDealItemsSummary } from '../../../utils/dealItemFormatter';
import { formatScaleWeightValue, getOrderItemBaseLineAmount, isWeightedOrderItem } from '../../../utils/scaleBarcodeParser';

const CartItem = ({ item, onIncreaseQuantity, onDecreaseQuantity, onEditWeight, onRemoveItem, onItemTotalChange, onSpecialInstructionsChange, onSpecialInstructionsBlur, onModifyAddons }) => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const { formatPrice, currencySettings } = useCurrency();
    const [showInstructionsInput, setShowInstructionsInput] = useState(false);
    const [specialInstructions, setSpecialInstructions] = useState(item.specialInstructions || '');
    const hasAddons = (item.availableAddons && item.availableAddons.length > 0) || (item.addons && item.addons.length > 0);
    const selectedAddons = (item.addons || []).filter(addon => {
        if (!addon) return false;
        if (typeof addon.selected === 'boolean') return addon.selected;
        return addon.selected !== undefined ? Boolean(addon.selected) : true;
    });

    const isWeightItem = isWeightedOrderItem(item);
    const addonMultiplier = isWeightItem ? 1 : (item.quantity || 1);
    const itemTotalPrice = parseFloat(getOrderItemBaseLineAmount(item)).toFixed(currencySettings.currencyDecimal);
    const selectedAddonsTotalPrice = parseFloat(selectedAddons.reduce((sum, addon) => {
        const addonPriceDecimal = parseFloat(addon.price || 0).toFixed(currencySettings.currencyDecimal);
        return sum + parseFloat(addonPriceDecimal) * addonMultiplier;
    }, 0)).toFixed(currencySettings.currencyDecimal);

    const totalItemPrice = parseFloat(parseFloat(itemTotalPrice) + parseFloat(selectedAddonsTotalPrice)).toFixed(currencySettings.currencyDecimal);

    useEffect(() => {
        if (onItemTotalChange) onItemTotalChange(item.cartItemId || item.itemId, parseFloat(totalItemPrice));
    }, [totalItemPrice, item.cartItemId, item.itemId, onItemTotalChange]);

    useEffect(() => {
        setSpecialInstructions(item.specialInstructions || '');
    }, [item.specialInstructions]);

    const handleInstructionsChange = (text) => {
        setSpecialInstructions(text);
        if (onSpecialInstructionsChange) {
            onSpecialInstructionsChange(item.cartItemId || item.itemId, text);
        }
    };

    const toggleInstructionsInput = () => {
        if (showInstructionsInput && onSpecialInstructionsBlur) {
            onSpecialInstructionsBlur(item.cartItemId || item.itemId);
        }
        setShowInstructionsInput(!showInstructionsInput);
    };

    const handleModifyAddons = () => {
        if (onModifyAddons) {
            onModifyAddons(item);
        }
    };

    const handleItemNamePress = () => {
        if (item.isDeal) return;
        const itemId = item.id || item.itemId;
        if (itemId) {
            navigation.navigate('ItemDetails', { itemId: itemId });
        }
    };

    return (
        <View style={styles.cartItem}>
            <View style={styles.itemDetails}>
                <View style={styles.itemHeader}>
                    <TouchableOpacity style={styles.itemNameContainer} onPress={handleItemNamePress} activeOpacity={item.isDeal ? 1 : 0.7}>
                        <View style={styles.itemNameRow}>
                            {item.itemtype && (
                                <View style={[
                                    styles.itemTypeBadge,
                                    item.itemtype.toLowerCase() === 'veg' ? styles.vegBadge : styles.nonVegBadge
                                ]}>
                                    <View style={[
                                        styles.itemTypeDot,
                                        item.itemtype.toLowerCase() === 'veg' ? styles.vegDot : styles.nonVegDot
                                    ]} />
                                </View>
                            )}
                            <Text style={styles.itemName}>{item.name}</Text>
                            {item.isDeal && (
                                <View style={[
                                    styles.dealBadge,
                                    String(item.bundletype || '').toLowerCase() === 'unlimited' ? styles.unlimitedBadge : styles.comboBadge
                                ]}>
                                    <Text style={[
                                        styles.dealBadgeText,
                                        String(item.bundletype || '').toLowerCase() === 'unlimited' ? styles.unlimitedBadgeText : styles.comboBadgeText
                                    ]}>
                                        {item.bundletype || getTranslation('combo')}
                                    </Text>
                                </View>
                            )}
                        </View>
                        {item.isDeal && Array.isArray(item.bundleItems) && item.bundleItems.length > 0 && (
                            <View style={styles.bundleSummaryRow}>
                                <MaterialIcons name="inventory-2" size={13} color={theme.colors.primary} />
                                <Text style={styles.bundleSummaryText} numberOfLines={2}>
                                    {formatDealItemsSummary(item.bundleItems, item.bundletype)}
                                </Text>
                            </View>
                        )}
                        <Text style={styles.itemPrice}>
                            {formatPrice(item.price)}{isWeightItem ? `/${item.weightUnit || 'kg'}` : ''}
                        </Text>
                    </TouchableOpacity>
                    {isWeightItem ? (
                        <View style={styles.weightActionsRow}>
                            <TouchableOpacity
                                onPress={() => onEditWeight && onEditWeight(item)}
                                style={styles.weightBadgeBtn}
                                activeOpacity={0.8}
                            >
                                <MaterialIcons name="scale" size={15} color={theme.colors.primary} />
                                <Text style={styles.weightBadgeText}>
                                    {formatScaleWeightValue(item.quantity, item.weightUnit)}
                                </Text>
                                <MaterialIcons name="edit" size={14} color={theme.colors.primary} />
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => (onRemoveItem ? onRemoveItem(item.cartItemId || item.itemId) : (onDecreaseQuantity && onDecreaseQuantity(item.cartItemId || item.itemId, item)))}
                                style={styles.weightDeleteBtn}
                            >
                                <MaterialIcons name="delete-outline" size={18} color={theme.colors.error} />
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <View style={styles.quantityControl}>
                            <TouchableOpacity
                                onPress={() => onDecreaseQuantity && onDecreaseQuantity(item.cartItemId || item.itemId, item)}
                                style={styles.quantityButtonContainer}
                            >
                                <MaterialIcons name="remove" size={18} color={theme.colors.error} />
                            </TouchableOpacity>
                            <View style={styles.quantityDisplay}>
                                <Text style={styles.quantityText}>{item.quantity}</Text>
                            </View>
                            <TouchableOpacity
                                onPress={() => onIncreaseQuantity && onIncreaseQuantity(item.cartItemId || item.itemId)}
                                style={styles.quantityButtonContainer}
                            >
                                <MaterialIcons name="add" size={18} color={theme.colors.success} />
                            </TouchableOpacity>
                        </View>
                    )}
                </View>
                {selectedAddons.length > 0 && (
                    <TouchableOpacity
                        style={styles.selectedAddonsContainer}
                        onPress={handleModifyAddons}
                        activeOpacity={0.8}
                    >
                        {selectedAddons.map((addon, index) => (
                            <View key={addon.addonid || addon.id || index} style={styles.selectedAddonRow}>
                                <View style={styles.selectedAddonLeft}>
                                    <Text style={styles.selectedAddonPlus}>+ </Text>
                                    <Text style={styles.selectedAddonName} numberOfLines={1}>
                                        {addon.addonname || addon.name}
                                    </Text>
                                </View>
                                <Text style={styles.selectedAddonPrice}>
                                    +{formatPrice(addon.price || 0)}
                                </Text>
                            </View>
                        ))}
                    </TouchableOpacity>
                )}
                {hasAddons && (
                    <TouchableOpacity style={styles.addonToggle} onPress={handleModifyAddons} activeOpacity={0.7}>
                        <View style={styles.addonToggleContent}>
                            <View style={styles.addonIconBox}>
                                <MaterialIcons name="add-circle-outline" size={18} color={theme.colors.text} />
                            </View>
                            <View style={styles.addonTitleContainer}>
                                <Text style={styles.addonTitle}>{getTranslation("addons")}</Text>
                                <Text style={styles.addonSubtitle}>{getTranslation('customizeyourorder')}</Text>
                            </View>
                        </View>
                        <MaterialIcons
                            name="edit"
                            size={22}
                            color={theme.colors.primary}
                        />
                    </TouchableOpacity>
                )}
                <View style={styles.footerSection}>
                    <View>
                        <TouchableOpacity style={styles.specialInstructionsButton} onPress={toggleInstructionsInput} activeOpacity={0.7}>
                            <MaterialIcons name="note-add" size={16} color={theme.colors.primary} />
                            <Text style={styles.specialInstructionsText}>{getTranslation("specialinstructions")}</Text>
                        </TouchableOpacity>
                        {showInstructionsInput && (
                            <CustomInput
                                placeholder={getTranslation("addspecialinstructions")}
                                value={specialInstructions}
                                onChangeText={handleInstructionsChange}
                                onBlur={() => {
                                    if (onSpecialInstructionsBlur) {
                                        onSpecialInstructionsBlur(item.cartItemId || item.itemId);
                                    }
                                }}
                                multiline
                                inputStyle={styles.instructionsInput}
                                containerStyle={styles.instructionsContainer}
                            />
                        )}
                    </View>
                    <LinearGradient
                        colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.totalPriceGradient}
                    >
                        <Text style={styles.totalPriceLabel}>{getTranslation('total')}</Text>
                        <Text style={styles.totalPrice}>{formatPrice(totalItemPrice)}</Text>
                    </LinearGradient>
                </View>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    cartItem: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.lg,
        marginBottom: theme.spacing.md,
        padding: theme.spacing.base,
        ...theme.shadows.medium,
    },
    itemDetails: {
        flex: 1,
    },
    itemHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: theme.spacing.sm,
    },
    itemNameContainer: {
        flex: 1,
        marginRight: theme.spacing.md,
    },
    itemNameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: theme.spacing.xs,
        gap: theme.spacing.sm,
    },
    itemTypeBadge: {
        width: 18,
        height: 18,
        borderRadius: 4,
        borderWidth: 2,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#fff',
    },
    vegBadge: {
        borderColor: '#2E7D32',
    },
    nonVegBadge: {
        borderColor: '#C62828',
    },
    itemTypeDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    vegDot: {
        backgroundColor: '#2E7D32',
    },
    nonVegDot: {
        backgroundColor: '#C62828',
    },
    itemName: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        flex: 1,
    },
    instructionsInput: {
        textAlignVertical: 'top',
        minHeight: 60,
    },
    instructionsContainer: {
        marginTop: theme.spacing.md,
        marginBottom: theme.spacing.sm,
    },
    itemPrice: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.accent,
        fontWeight: theme.fontWeights.semibold,
    },
    addonToggle: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: theme.colors.backgroundLight,
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        marginBottom: theme.spacing.xs,
        marginTop: theme.spacing.sm,
        ...theme.shadows.small,
    },
    addonToggleContent: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        flex: 1,
    },
    addonIconBox: {
        width: 36,
        height: 36,
        borderRadius: theme.borderRadius.md,
        backgroundColor: theme.colors.primary,
        justifyContent: 'center',
        alignItems: 'center',
    },
    addonTitleContainer: {
        flex: 1,
    },
    addonTitle: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        letterSpacing: -0.2,
        marginBottom: 2,
    },
    addonSubtitle: {
        fontSize: theme.fontSizes.xs,
        color: theme.colors.textLight,
        fontWeight: theme.fontWeights.medium,
    },
    quantityControl: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.colors.backgroundLight,
        borderRadius: theme.borderRadius.md,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    quantityButtonContainer: {
        padding: theme.spacing.sm,
        justifyContent: 'center',
        alignItems: 'center',
    },
    quantityDisplay: {
        minWidth: 40,
        paddingHorizontal: theme.spacing.md,
        justifyContent: 'center',
        alignItems: 'center',
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    quantityText: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
    },
    weightActionsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    weightBadgeBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: theme.borderRadius.md,
        borderWidth: 1,
        borderColor: theme.colors.primary,
        backgroundColor: theme.colors.backgroundLight,
    },
    weightBadgeText: {
        fontSize: 13,
        fontWeight: '700',
        color: theme.colors.primary,
    },
    weightDeleteBtn: {
        padding: 7,
        borderRadius: theme.borderRadius.md,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        backgroundColor: theme.colors.backgroundLight,
    },
    footerSection: {
        marginTop: theme.spacing.sm,
        gap: theme.spacing.md,
    },
    specialInstructionsButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.backgroundLight,
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.borderRadius.md,
        borderWidth: 1,
        borderColor: theme.colors.primary,
        gap: theme.spacing.xs,
    },
    specialInstructionsText: {
        color: theme.colors.primary,
        fontWeight: theme.fontWeights.semibold,
        fontSize: theme.fontSizes.sm,
    },
    totalPriceGradient: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.borderRadius.md,
        ...theme.shadows.small,
    },
    totalPriceLabel: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.text,
    },
    totalPrice: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.text,
    },
    selectedAddonsContainer: {
        backgroundColor: theme.colors.backgroundLight,
        borderRadius: theme.borderRadius.md,
        paddingVertical: theme.spacing.xs + 2,
        paddingHorizontal: theme.spacing.sm,
        marginTop: theme.spacing.xs,
        marginBottom: theme.spacing.xs,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        ...theme.shadows.small,
    },
    selectedAddonRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 3,
    },
    selectedAddonLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        marginRight: theme.spacing.sm,
    },
    selectedAddonPlus: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.primary,
        marginRight: 2,
    },
    selectedAddonName: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.medium,
        flex: 1,
    },
    selectedAddonPrice: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.accent,
        fontWeight: theme.fontWeights.semibold,
    },
    dealBadge: {
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 6,
        marginLeft: theme.spacing.xs,
        alignSelf: 'center',
    },
    comboBadge: {
        backgroundColor: '#E0F2FE',
    },
    unlimitedBadge: {
        backgroundColor: '#F3E8FF',
    },
    dealBadgeText: {
        fontSize: 11,
        fontWeight: '700',
    },
    comboBadgeText: {
        color: '#0284C7',
    },
    unlimitedBadgeText: {
        color: '#7E22CE',
    },
    bundleSummaryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginTop: 4,
        marginBottom: 2,
    },
    bundleSummaryText: {
        fontSize: theme.fontSizes.xs,
        color: theme.colors.textLight,
        flex: 1,
    },
});

export default CartItem;