import { LinearGradient } from 'expo-linear-gradient';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import RBSheet from 'react-native-raw-bottom-sheet';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import { addItemToCart } from '../../../utils/cartService';
import { formatDealSchedule, formatMealSessions } from '../../../utils/dealItemFormatter';
import { showToast } from '../../Custom/Toast';
import AppToast from '../../Custom/AppToast';

const ItemModificationSheet = forwardRef(({ formatPrice, onCartUpdate, eventEmitter, onAddonUpdate }, ref) => {
    const bottomSheetRef = useRef();
    const { getTranslation } = useTranslation();
    const [currentItem, setCurrentItem] = useState(null);
    const [selectedAddons, setSelectedAddons] = useState({});
    const [isEditMode, setIsEditMode] = useState(false);

    useImperativeHandle(ref, () => ({
        open: (item) => {
            setCurrentItem(item);
            const isEdit = !!item.cartItemId;
            setIsEditMode(isEdit);

            setSelectedAddons((prev) => ({
                ...prev,
                [item.id]: item.addons ? item.addons.filter(addon => addon.selected).map(addon => addon.addonid) : [],
            }));
            bottomSheetRef.current.open();
        },
        close: () => {
            bottomSheetRef.current.close();
            setCurrentItem(null);
            setIsEditMode(false);
        }
    }));

    const handleAddonSelect = (addonId) => {
        setSelectedAddons((prev) => {
            const currentItemId = currentItem.id;
            const wasSelected = prev[currentItemId] && prev[currentItemId].includes(addonId);
            if (wasSelected) {
                return {
                    ...prev,
                    [currentItemId]: prev[currentItemId].filter(id => id !== addonId),
                };
            } else {
                return {
                    ...prev,
                    [currentItemId]: [...(prev[currentItemId] || []), addonId],
                };
            }
        });
    };

    const handleAddToCart = async () => {
        if (!currentItem) return;

        if (currentItem.isDeal && (currentItem.isAvailable === false || currentItem.isOrderTypeAllowed === false)) {
            showToast({
                type: 'error',
                title: currentItem.bundletype || getTranslation('deal'),
                message: currentItem.isOrderTypeAllowed === false
                    ? (getTranslation('unlimiteddealorderrestriction'))
                    : (currentItem.sessionBadge || currentItem.availabilityBadge || getTranslation('dealcurrentlyunavailable')),
            });
            return;
        }

        const allItemAddons = currentItem.addons ? currentItem.addons.map(addon => ({
            addonid: addon.addonid,
            addonname: addon.addonname,
            price: addon.price,
            selected: selectedAddons[currentItem.id]?.includes(addon.addonid) || false,
        })) : [];

        if (isEditMode && onAddonUpdate) {
            await onAddonUpdate(allItemAddons);
            bottomSheetRef.current.close();
            setCurrentItem(null);
            setIsEditMode(false);
        } else {
            const rawPackQty = Number(currentItem.packQty);
            const effectiveQty = currentItem.pricingMode === 'weight'
                ? (Number.isFinite(rawPackQty) && rawPackQty > 0 ? rawPackQty : 1)
                : Math.max(1, rawPackQty || 1);
            const result = await addItemToCart(currentItem, {
                addons: allItemAddons,
                image: currentItem.image,
                description: currentItem.description,
                quantity: effectiveQty,
                scannedBarcode: currentItem.scannedBarcode || '',
                scaleEmbeddedPrice: currentItem.scaleEmbeddedPrice ?? null,
                showToast,
                getTranslation,
                eventEmitter: eventEmitter || global.eventEmitter,
            });

            if (result.success) {
                if (onCartUpdate) {
                    onCartUpdate();
                }

                bottomSheetRef.current.close();
                setCurrentItem(null);
            }
        }
    };

    const closeDrawer = () => {
        bottomSheetRef.current.close();
        setCurrentItem(null);
    };

    const isDealDisabled = Boolean(currentItem?.isDeal && (currentItem?.isAvailable === false || currentItem?.isOrderTypeAllowed === false));

    return (
        <RBSheet
            ref={bottomSheetRef}
            height={500}
            openDuration={250}
            closeOnDragDown
            closeOnPressMask
            customStyles={{
                container: styles.bottomSheetContainer,
                draggableIcon: styles.draggableIcon
            }}
        >
            <SafeAreaView style={styles.drawerContent} edges={['bottom', 'left', 'right']}>
                <View style={styles.drawerHeader}>
                    <View style={styles.drawerHeaderTitleContainer}>
                        <MaterialIcons name="restaurant-menu" size={24} color={theme.colors.accent} />
                        <Text style={styles.drawerHeaderText}>{getTranslation('itemdetails')}</Text>
                    </View>
                    <TouchableOpacity onPress={closeDrawer} style={styles.closeButton}>
                        <MaterialIcons name="close" size={24} color={theme.colors.textTertiary} />
                    </TouchableOpacity>
                </View>

                {currentItem && (
                    <>
                        <ScrollView
                            contentContainerStyle={styles.sheetScrollContent}
                            showsVerticalScrollIndicator={false}
                            style={styles.flexOne}
                        >
                            <View style={styles.itemInfoSection}>
                                <View style={styles.titleRow}>
                                    <Text style={styles.itemName}>{currentItem.name}</Text>
                                    {currentItem.isDeal && (
                                        <View style={[
                                            styles.dealTypeBadge,
                                            String(currentItem.bundletype || '').toLowerCase() === 'unlimited'
                                                ? styles.unlimitedTypeBadge
                                                : styles.comboTypeBadge,
                                        ]}>
                                            <Text style={[
                                                styles.dealTypeBadgeText,
                                                String(currentItem.bundletype || '').toLowerCase() === 'unlimited'
                                                    ? styles.unlimitedTypeBadgeText
                                                    : styles.comboTypeBadgeText,
                                            ]}>
                                                {currentItem.bundletype || getTranslation('combo')}
                                            </Text>
                                        </View>
                                    )}
                                </View>

                                {/* Badges row for Deal Availability & Session */}
                                {currentItem.isDeal && (
                                    <View style={styles.sheetDealBadgeRow}>
                                        {Boolean(currentItem.availabilityBadge) && (
                                            <View style={[
                                                styles.sheetStatusBadge,
                                                styles[`sheetStatusBadge_${currentItem.statusColor || (currentItem.isAvailable ? 'success' : 'danger')}`],
                                            ]}>
                                                <Text style={[
                                                    styles.sheetStatusBadgeText,
                                                    styles[`sheetStatusBadgeText_${currentItem.statusColor || (currentItem.isAvailable ? 'success' : 'danger')}`],
                                                ]}>
                                                    {currentItem.availabilityBadge}
                                                </Text>
                                            </View>
                                        )}
                                        {Boolean(currentItem.sessionBadge) && (
                                            <View style={styles.sheetSessionTag}>
                                                <MaterialIcons name="schedule" size={12} color="#7E22CE" />
                                                <Text style={styles.sheetSessionText}>
                                                    {currentItem.sessionBadge}
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                )}

                                <View style={styles.itemPriceBadgeDrawer}>
                                    <Text style={styles.itemBasePrice}>
                                        {formatPrice(currentItem.price)}
                                    </Text>
                                </View>
                                {currentItem.description ? (
                                    <Text style={styles.itemDescription}>
                                        {currentItem.description}
                                    </Text>
                                ) : null}

                                {/* Deal Availability Schedule & Meal Sessions */}
                                {currentItem.isDeal && (Boolean(currentItem.availability) || (Array.isArray(currentItem.mealsessions) && currentItem.mealsessions.length > 0)) && (
                                    <View style={styles.dealScheduleCard}>
                                        {Boolean(currentItem.availability) && (
                                            <View style={styles.scheduleRow}>
                                                <MaterialIcons name="event" size={14} color="#64748B" />
                                                <Text style={styles.scheduleLabel}>{getTranslation('availability')}:</Text>
                                                <Text style={styles.scheduleValue}>
                                                    {formatDealSchedule(currentItem.availability, getTranslation)}
                                                </Text>
                                            </View>
                                        )}
                                        {Array.isArray(currentItem.mealsessions) && currentItem.mealsessions.length > 0 && (
                                            <View style={[styles.scheduleRow, styles.mealSessionsRow]}>
                                                <MaterialIcons name="schedule" size={14} color="#64748B" />
                                                <Text style={styles.scheduleLabel}>{getTranslation('mealsessions')}:</Text>
                                                <Text style={styles.scheduleValue}>
                                                    {formatMealSessions(currentItem.mealsessions)}
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                )}

                                {/* If deal is currently not available, show warning banner */}
                                {currentItem.isDeal && currentItem.isAvailable === false && (
                                    <View style={styles.unavailableWarningBanner}>
                                        <MaterialIcons name="info-outline" size={16} color="#DC2626" />
                                        <Text style={styles.unavailableWarningText}>
                                            {currentItem.isOrderTypeAllowed === false
                                                ? (getTranslation('unlimiteddealorderrestriction'))
                                                : (currentItem.sessionBadge || currentItem.availabilityBadge || getTranslation('dealcurrentlyunavailable'))}
                                        </Text>
                                    </View>
                                )}
                            </View>

                            {currentItem.isDeal && Array.isArray(currentItem.bundleItems) && currentItem.bundleItems.length > 0 && (
                                <View style={styles.bundleItemsSection}>
                                    <View style={styles.addonsSectionHeader}>
                                        <MaterialIcons
                                            name="restaurant"
                                            size={20}
                                            color={theme.colors.accent}
                                        />
                                        <Text style={styles.addonTitle}>
                                            {getTranslation('includes')}
                                        </Text>
                                    </View>
                                    <View style={styles.bundleItemsCard}>
                                        {currentItem.bundleItems.map((bi, index) => {
                                            const isUnlimitedDeal = String(currentItem.bundletype || '').toLowerCase() === 'unlimited';
                                            const isItemUnlimited = isUnlimitedDeal && Boolean(bi.isunlimited ?? bi.isUnlimited);
                                            const qty = bi.quantity ?? bi.qty ?? 1;
                                            const name = bi.itemname || bi.name || '';
                                            return (
                                                <View key={`${bi.itemid || index}-${index}`} style={[
                                                    styles.bundleItemRow,
                                                    index > 0 && styles.bundleItemRowBorder
                                                ]}>
                                                    <View style={styles.bundleItemLeft}>
                                                        <MaterialIcons name="check-circle" size={18} color={theme.colors.accent} />
                                                        <Text style={styles.bundleItemText}>
                                                            {isItemUnlimited ? name : `${qty}x ${name}`}
                                                        </Text>
                                                    </View>
                                                    {isItemUnlimited && (
                                                        <View style={styles.unlimitedTag}>
                                                            <Text style={styles.unlimitedTagText}>{getTranslation('unlimited')}</Text>
                                                        </View>
                                                    )}
                                                </View>
                                            );
                                        })}
                                    </View>
                                </View>
                            )}

                            {currentItem.addons && currentItem.addons.length > 0 && (
                                <View style={styles.addonsSection}>
                                    <View style={styles.addonsSectionHeader}>
                                        <MaterialIcons
                                            name="add-circle-outline"
                                            size={20}
                                            color={theme.colors.accent}
                                        />
                                        <Text style={styles.addonTitle}>
                                            {getTranslation('addons')}
                                        </Text>
                                    </View>
                                    {currentItem.addons.map((addon, index) => {
                                        const isFirst = index === 0;
                                        const isLast = index === currentItem.addons.length - 1;
                                        const isSelected = selectedAddons[currentItem.id]?.includes(addon.addonid);

                                        return (
                                            <TouchableOpacity
                                                key={addon.addonid}
                                                style={[
                                                    styles.addonItem,
                                                    isSelected && styles.selectedAddonItem,
                                                    isFirst && styles.addonItemFirst,
                                                    isLast && styles.addonItemLast
                                                ]}
                                                onPress={() => handleAddonSelect(addon.addonid)}
                                                activeOpacity={0.7}
                                            >
                                                <View style={styles.flexOne}>
                                                    <Text style={styles.addonName}>
                                                        {addon.addonname}
                                                    </Text>
                                                    <Text style={styles.addonPrice}>
                                                        + {formatPrice(addon.price)}
                                                    </Text>
                                                </View>
                                                <MaterialIcons
                                                    name={isSelected ? "check-circle" : "add-circle-outline"}
                                                    size={26}
                                                    color={isSelected ? theme.colors.accent : theme.colors.border}
                                                />
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            )}
                        </ScrollView>

                        <View style={styles.addToCartButtonContainer}>
                            <SafeAreaView edges={['bottom']} style={styles.footerSafeArea}>
                                <TouchableOpacity
                                    style={[
                                        styles.addToCartButtonDrawer,
                                        isDealDisabled && styles.disabledButtonDrawer
                                    ]}
                                    onPress={isDealDisabled ? undefined : handleAddToCart}
                                    activeOpacity={isDealDisabled ? 1 : 0.8}
                                    disabled={isDealDisabled}
                                >
                                    <LinearGradient
                                        colors={isDealDisabled ? ['#94A3B8', '#64748B'] : [theme.colors.accent, theme.colors.accentDark]}
                                        style={styles.addButtonGradient}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                    >
                                        <MaterialIcons
                                            name={isDealDisabled ? "block" : (isEditMode ? "check" : "restaurant-menu")}
                                            size={22}
                                            color="#FFFFFF"
                                        />
                                        <Text style={[styles.addToCartTextDrawer, isDealDisabled && styles.disabledButtonText]}>
                                            {isDealDisabled 
                                                ? (currentItem.availabilityBadge || getTranslation('unavailable'))
                                                : (isEditMode ? getTranslation('update') : getTranslation('addtocart'))
                                            }
                                        </Text>
                                    </LinearGradient>
                                </TouchableOpacity>
                            </SafeAreaView>
                        </View>
                    </>
                )}
            </SafeAreaView>
            <AppToast isInsideModal={true} />
        </RBSheet>
    );
});

const styles = StyleSheet.create({
    bottomSheetContainer: {
        borderTopLeftRadius: theme.borderRadius.xxl + 4,
        borderTopRightRadius: theme.borderRadius.xxl + 4,
        ...theme.shadows.xl,
    },
    draggableIcon: {
        backgroundColor: theme.colors.border,
        width: 40,
        height: 5,
        borderRadius: theme.borderRadius.xs - 1,
    },
    drawerContent: {
        flex: 1,
        backgroundColor: theme.colors.card,
        position: 'relative',
    },
    flexOne: {
        flex: 1,
    },
    sheetScrollContent: {
        paddingBottom: 140,
    },
    mealSessionsRow: {
        marginTop: 4,
    },
    footerSafeArea: {
        backgroundColor: theme.colors.card,
    },
    drawerHeader: {
        paddingTop: theme.spacing.base,
        paddingHorizontal: theme.spacing.lg,
        paddingBottom: theme.spacing.md,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottomWidth: 2,
        borderBottomColor: theme.colors.backgroundGray,
        backgroundColor: theme.colors.card,
    },
    drawerHeaderTitleContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm + 2,
    },
    drawerHeaderText: {
        fontSize: theme.fontSizes.xl,
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.textDark,
        letterSpacing: -0.2,
    },
    closeButton: {
        padding: theme.spacing.xs,
    },
    itemInfoSection: {
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.base,
        marginBottom: theme.spacing.base,
        borderBottomWidth: 2,
        borderBottomColor: theme.colors.backgroundGray,
        paddingBottom: theme.spacing.base,
    },
    itemName: {
        fontSize: theme.fontSizes.xxl - 2,
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.textDark,
        lineHeight: 28,
        flex: 1,
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: theme.spacing.md,
    },
    dealTypeBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    comboTypeBadge: {
        backgroundColor: '#E0F2FE',
    },
    unlimitedTypeBadge: {
        backgroundColor: '#F3E8FF',
    },
    dealTypeBadgeText: {
        fontSize: 12,
        fontWeight: '700',
    },
    comboTypeBadgeText: {
        color: '#0284C7',
    },
    unlimitedTypeBadgeText: {
        color: '#7E22CE',
    },
    bundleItemsSection: {
        paddingHorizontal: theme.spacing.lg,
        marginBottom: theme.spacing.lg,
    },
    bundleItemsCard: {
        backgroundColor: theme.colors.backgroundGray,
        borderRadius: theme.borderRadius.lg,
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.xs,
    },
    bundleItemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: theme.spacing.sm + 2,
    },
    bundleItemRowBorder: {
        borderTopWidth: 1,
        borderTopColor: '#E2E8F0',
    },
    bundleItemLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
    },
    bundleItemText: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textDark,
        fontWeight: '600',
        flex: 1,
    },
    unlimitedTag: {
        backgroundColor: '#F3E8FF',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    unlimitedTagText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#7E22CE',
    },
    itemPriceBadgeDrawer: {
        backgroundColor: '#e8f5e9',
        paddingHorizontal: theme.spacing.md + 2,
        paddingVertical: theme.spacing.sm,
        borderRadius: theme.borderRadius.lg,
        alignSelf: 'flex-start',
        marginBottom: theme.spacing.md,
    },
    itemBasePrice: {
        fontSize: theme.fontSizes.lg,
        color: theme.colors.accent,
        fontWeight: theme.fontWeights.extrabold,
    },
    itemDescription: {
        fontSize: theme.fontSizes.body,
        color: theme.colors.textTertiary,
        lineHeight: 22,
        fontStyle: 'italic',
    },
    addonsSection: {
        paddingHorizontal: theme.spacing.lg,
        marginBottom: theme.spacing.lg,
    },
    addonsSectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        marginBottom: theme.spacing.md,
    },
    addonTitle: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.textDark,
    },
    addonItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.md + 2,
        backgroundColor: theme.colors.backgroundGray,
    },
    addonItemFirst: {
        borderTopLeftRadius: theme.borderRadius.lg,
        borderTopRightRadius: theme.borderRadius.lg,
    },
    addonItemLast: {
        borderBottomLeftRadius: theme.borderRadius.lg,
        borderBottomRightRadius: theme.borderRadius.lg,
    },
    selectedAddonItem: {
        backgroundColor: '#e8f5e9',
        borderColor: theme.colors.accent,
    },
    addonName: {
        fontSize: theme.fontSizes.base + 1,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.bold,
        marginBottom: theme.spacing.xs,
    },
    addonPrice: {
        fontSize: theme.fontSizes.sm + 1,
        color: theme.colors.accent,
        fontWeight: theme.fontWeights.extrabold,
    },
    addToCartButtonContainer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: theme.colors.card,
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.md,
        paddingBottom: theme.spacing.base + 10,
        borderTopWidth: 1,
        borderTopColor: theme.colors.borderLight,
        ...theme.shadows.large,
        zIndex: 1000,
        elevation: 10,
    },
    addToCartButtonDrawer: {
        borderRadius: theme.borderRadius.lg + 2,
        overflow: 'hidden',
        shadowColor: theme.colors.accent,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
        elevation: 6,
    },
    addButtonGradient: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: theme.spacing.md + 2,
        paddingHorizontal: theme.spacing.xl,
        gap: theme.spacing.sm + 2,
    },
    addToCartTextDrawer: {
        color: theme.colors.text,
        fontSize: theme.fontSizes.md + 1,
        fontWeight: theme.fontWeights.bold,
        letterSpacing: 0.3,
    },
    sheetDealBadgeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: theme.spacing.sm,
    },
    sheetStatusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
        alignSelf: 'flex-start',
    },
    sheetStatusBadge_success: {
        backgroundColor: '#DCFCE7',
    },
    sheetStatusBadge_warning: {
        backgroundColor: '#FEF3C7',
    },
    sheetStatusBadge_danger: {
        backgroundColor: '#FEE2E2',
    },
    sheetStatusBadge_info: {
        backgroundColor: '#E0F2FE',
    },
    sheetStatusBadgeText: {
        fontSize: 11,
        fontWeight: '700',
    },
    sheetStatusBadgeText_success: {
        color: '#16A34A',
    },
    sheetStatusBadgeText_warning: {
        color: '#D97706',
    },
    sheetStatusBadgeText_danger: {
        color: '#DC2626',
    },
    sheetStatusBadgeText_info: {
        color: '#0284C7',
    },
    sheetSessionTag: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#F3E8FF',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    sheetSessionText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#7E22CE',
    },
    dealScheduleCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: theme.borderRadius.md,
        padding: theme.spacing.sm + 2,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        marginBottom: theme.spacing.sm + 2,
    },
    scheduleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    scheduleLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#475569',
    },
    scheduleValue: {
        fontSize: 12,
        fontWeight: '500',
        color: '#334155',
        flex: 1,
    },
    unavailableWarningBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm,
        borderRadius: theme.borderRadius.md,
        marginTop: theme.spacing.xs,
        marginBottom: theme.spacing.sm,
    },
    unavailableWarningText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#DC2626',
        flex: 1,
    },
    disabledButtonDrawer: {
        shadowOpacity: 0,
        elevation: 0,
    },
    disabledButtonText: {
        color: '#F1F5F9',
    },
});

export default ItemModificationSheet;

