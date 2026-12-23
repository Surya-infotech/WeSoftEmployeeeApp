import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import { isWeightedOrderItem } from '../../../utils/scaleBarcodeParser';

const usableMenuImageUri = (uri) => {
    if (!uri || typeof uri !== 'string') return null;
    const t = uri.trim();
    if (!t || t.includes('via.placeholder') || t.includes('placeholder.com')) return null;
    return t;
};

const MenuItemCard = ({ item, formatPrice, onItemPress, onModify, onAddToCart, showNoImageFallback = false, displayMenuName = null }) => {
    const { getTranslation } = useTranslation();
    const hasAddons = item.addons && item.addons.length > 0;
    const itemImageUri = usableMenuImageUri(item.image) || usableMenuImageUri(item.imageUrl);

    const renderImageOverlays = () => (
        <>
            <LinearGradient
                colors={['transparent', 'rgba(0,0,0,0.6)']}
                style={styles.imageGradient}
            />
            {displayMenuName && (
                <View style={styles.menuNameBadgeOverlay}>
                    <MaterialIcons name="restaurant-menu" size={10} color={theme.colors.primary} />
                    <Text style={styles.menuNameTextOverlay} numberOfLines={1}>
                        {displayMenuName}
                    </Text>
                </View>
            )}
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
        </>
    );

    return (
        <View style={styles.menuItemColumn}>
            <View style={styles.menuCard}>
                <TouchableOpacity onPress={() => onItemPress(item.id)} activeOpacity={0.95}>
                    {itemImageUri ? (
                        <View style={styles.imageWrapper}>
                            <Image
                                source={{ uri: itemImageUri }}
                                style={styles.itemImageColumn}
                                contentFit="cover"
                                cachePolicy="memory-disk"
                                recyclingKey={itemImageUri}
                                transition={120}
                            />
                            {renderImageOverlays()}
                        </View>
                    ) : showNoImageFallback ? (
                        <View style={styles.noImageContainerColumn}>
                            <MaterialIcons name="restaurant" size={40} color={theme.colors.border} />
                            <Text style={styles.noImageTextColumn}>{getTranslation('noimage')}</Text>
                            {displayMenuName && (
                                <View style={styles.menuNameBadgeOverlay}>
                                    <MaterialIcons name="restaurant-menu" size={10} color={theme.colors.primary} />
                                    <Text style={styles.menuNameTextOverlay} numberOfLines={1}>
                                        {displayMenuName}
                                    </Text>
                                </View>
                            )}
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
                        </View>
                    ) : (
                        <View style={[styles.imageWrapper, styles.imageWrapperPlaceholder]}>
                            {renderImageOverlays()}
                        </View>
                    )}

                    <View style={styles.itemDetailsColumn}>
                        <Text style={styles.itemNameColumn} numberOfLines={2}>
                            {item.name}
                        </Text>
                        {item.price && (
                            <View style={styles.priceRow}>
                                <View style={styles.priceBadge}>
                                    <Text style={styles.itemPriceColumn}>
                                        {formatPrice(item.price)}{isWeightedOrderItem(item) ? `/${item.weightUnit || 'kg'}` : ''}
                                    </Text>
                                </View>
                            </View>
                        )}
                    </View>
                </TouchableOpacity>

                <View style={styles.buttonContainerWrapper}>
                    <View style={styles.buttonContainer}>
                        {hasAddons && (
                            <TouchableOpacity
                                style={styles.modifyButtonColumn}
                                onPress={(e) => {
                                    e.stopPropagation();
                                    onModify(item);
                                }}
                                activeOpacity={0.8}
                            >
                                <MaterialIcons name="edit" size={16} color={theme.colors.text} />
                                <Text style={styles.modifyTextColumn}>
                                    {getTranslation('modify')}
                                </Text>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity
                            style={[
                                styles.addToCartButtonColumn,
                                !hasAddons && styles.addToCartFullWidth
                            ]}
                            onPress={(e) => {
                                e.stopPropagation();
                                onAddToCart(item);
                            }}
                            activeOpacity={0.8}
                        >
                            <MaterialIcons name="add-shopping-cart" size={16} color={theme.colors.text} />
                            <Text style={styles.addToCartTextColumn}>
                                {getTranslation('add')}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    menuItemColumn: {
        width: '48%',
        marginBottom: theme.spacing.base,
        position: 'relative',
    },
    menuCard: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        ...theme.shadows.medium,
        paddingBottom: 54,
    },
    imageWrapper: {
        position: 'relative',
        overflow: 'hidden',
        borderTopLeftRadius: theme.borderRadius.xl,
        borderTopRightRadius: theme.borderRadius.xl,
    },
    imageWrapperPlaceholder: {
        height: 140,
        backgroundColor: theme.colors.backgroundGray,
    },
    itemImageColumn: {
        width: '100%',
        height: 140,
    },
    imageGradient: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: 60,
    },
    noImageContainerColumn: {
        width: '100%',
        height: 140,
        backgroundColor: theme.colors.backgroundDark,
        justifyContent: 'center',
        alignItems: 'center',
        gap: theme.spacing.sm,
        borderTopLeftRadius: theme.borderRadius.xl,
        borderTopRightRadius: theme.borderRadius.xl,
    },
    noImageTextColumn: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textLight,
        fontWeight: theme.fontWeights.medium,
    },
    itemDetailsColumn: {
        padding: theme.spacing.md,
        paddingBottom: theme.spacing.sm,
    },
    menuNameBadgeOverlay: {
        position: 'absolute',
        top: theme.spacing.sm,
        left: theme.spacing.sm,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: theme.spacing.xs - 1,
        borderRadius: theme.borderRadius.md,
        gap: theme.spacing.xs - 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3,
        elevation: 5,
        maxWidth: '85%',
    },
    menuNameTextOverlay: {
        fontSize: theme.fontSizes.xs,
        color: theme.colors.primary,
        fontWeight: theme.fontWeights.bold,
    },
    itemNameColumn: {
        fontSize: theme.fontSizes.base + 1,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        marginBottom: 0,
        minHeight: 30,
        lineHeight: 20,
    },
    priceRow: {
        flexDirection: 'row',
    },
    priceBadge: {
        backgroundColor: '#e8f5e9',
        paddingHorizontal: theme.spacing.sm + 2,
        paddingVertical: theme.spacing.xs,
        borderRadius: theme.borderRadius.md,
    },
    itemPriceColumn: {
        fontSize: theme.fontSizes.body,
        color: theme.colors.accent,
        fontWeight: theme.fontWeights.bold,
    },
    buttonContainerWrapper: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: theme.colors.card,
        padding: theme.spacing.sm + 2,
        borderBottomLeftRadius: theme.borderRadius.xl,
        borderBottomRightRadius: theme.borderRadius.xl,
    },
    buttonContainer: {
        flexDirection: 'row',
        gap: theme.spacing.sm,
    },
    modifyButtonColumn: {
        backgroundColor: theme.colors.warning,
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.sm + 2,
        borderRadius: theme.borderRadius.base,
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: theme.spacing.xs,
        shadowColor: theme.colors.warning,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 3,
        elevation: 3,
    },
    modifyTextColumn: {
        color: theme.colors.text,
        fontSize: theme.fontSizes.sm + 1,
        fontWeight: theme.fontWeights.bold,
    },
    addToCartButtonColumn: {
        backgroundColor: theme.colors.accent,
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.sm + 2,
        borderRadius: theme.borderRadius.base,
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: theme.spacing.xs,
        shadowColor: theme.colors.accent,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 3,
        elevation: 3,
    },
    addToCartTextColumn: {
        color: theme.colors.text,
        fontSize: theme.fontSizes.sm + 1,
        fontWeight: theme.fontWeights.bold,
    },
    addToCartFullWidth: {
        flex: 1,
    },
    itemTypeBadge: {
        position: 'absolute',
        top: theme.spacing.sm,
        right: theme.spacing.sm,
        width: 20,
        height: 20,
        borderRadius: 4,
        borderWidth: 2,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3,
        elevation: 5,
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

export default MenuItemCard;

