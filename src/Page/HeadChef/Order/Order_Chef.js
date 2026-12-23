import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import Constants from "expo-constants";
import { useCallback, useLayoutEffect, useEffect, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { showToast } from '../../../Components/Custom/Toast';
import { useTranslation } from '../../../context/translation';
import { getItemStatusColor } from '../../../utils/statusUtils';
import useEmployeeDetails from '../../../hooks/useEmployeeDetails';
import OrderChefShimmer from '../../../Components/Custom/Shimmer/Order/OrderChefShimmer';
import LoadingModal from '../../../Components/Custom/LoadingModal';
import SearchBar from '../../../Components/Custom/SearchBar/SearchBar';
import theme from '../../../styles/theme';
import { formatOrderItemQtyLabel, isWeightedOrderItem } from '../../../utils/scaleBarcodeParser';

const Order_Chef = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const route = useRoute();
    const { initialTab } = route.params || {};
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    const getGradientColors = (status) => {
        try {
            const baseColor = getItemStatusColor(status);
            if (!baseColor) {
                return ['#6C757D', '#5A6268'];
            }

            let hexColor = baseColor;
            if (typeof baseColor === 'string' && !baseColor.startsWith('#')) {
                const colorMap = {
                    'green': '#4CAF50',
                    'red': '#F44336',
                    'blue': '#2196F3',
                    'yellow': '#FFC107',
                    'orange': '#FF9800',
                    'purple': '#8A2BE2',
                    'gray': '#6C757D',
                    'teal': '#009688'
                };
                hexColor = colorMap[baseColor.toLowerCase()] || '#6C757D';
            }

            if (!hexColor || typeof hexColor !== 'string' || !hexColor.startsWith('#')) {
                return ['#6C757D', '#5A6268'];
            }

            return [hexColor, hexColor + 'CC'];
        } catch (error) {
            console.log('Error in getGradientColors:', error);
            return ['#6C757D', '#5A6268'];
        }
    };

    const getItemTypeColor = (itemType) => {
        switch (itemType) {
            case 'Veg': return '#4CAF50';
            case 'Non-Veg': return '#F44336';
            default: return '#4CAF50';
        }
    };
    const [selectedTab, setSelectedTab] = useState(initialTab || 'All');
    const [refreshing, setRefreshing] = useState(false);
    const [chefId, setChefId] = useState(null);
    const [chefOrders, setChefOrders] = useState([]);
    const [loadingOrders, setLoadingOrders] = useState(true);
    const [isEmployeeDetailsLoaded, setIsEmployeeDetailsLoaded] = useState(false);
    const [isUpdatingItemStatus, setIsUpdatingItemStatus] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [showShimmer, setShowShimmer] = useState(false);
    const tabs = ['All', 'Assigned', 'Preparing', 'Ready to Serve', 'Completed'];
    const { ownerId, loadingEmployeeDetails, fetchEmployeeDetails, setLoadingEmployeeDetails } = useEmployeeDetails();

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation("orders"),
            headerTitleStyle: { fontWeight: '700', fontSize: 20, },
            headerTitleAlign: "left",
        });
    }, [navigation]);

    const getChefId = useCallback(async () => {
        try {
            const employeeId = await AsyncStorage.getItem("employeeId");
            if (employeeId) {
                setChefId(Number(employeeId));
            } else {
                console.log("employeeId not found in AsyncStorage for chef.");
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                navigation.navigate('SignIn');
            }
        } catch (error) {
            console.log("Error fetching employeeId from AsyncStorage:", error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setLoadingEmployeeDetails(false);
        }
    }, [navigation]);

    const fetchChefOrders = useCallback(async () => {
        setLoadingOrders(true);
        setRefreshing(true);
        try {
            const employeeId = await AsyncStorage.getItem("employeeId");

            if (!ownerId || !employeeId) {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                setLoadingOrders(false);
                setRefreshing(false);
                return;
            }

            const response = await fetch(`${BACKEND_URL}/Employee/Kitchen/Chef/GetAssignedItem/${ownerId}/${employeeId}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin' }
            });

            if (!response.ok) {
                showToast('error', getTranslation('error'), getTranslation('failedtofetchcheforder'));
                setChefOrders([]);
                return;
            }
            const data = await response.json();
            setChefOrders(Array.isArray(data?.orders) ? data.orders : []);
        } catch (error) {
            console.log("Error fetching chef orders:", error);
            showToast('error', getTranslation('error'), getTranslation('failedtofetchorder'));
            setChefOrders([]);
        } finally {
            setLoadingOrders(false);
            setRefreshing(false);
        }
    }, [BACKEND_URL, ownerId]);

    const updateItemStatus = useCallback(async (orderId, kotNo, itemId, currentStatus, newStatus) => {
        setIsUpdatingItemStatus(true);

        setChefOrders(prevOrders =>
            prevOrders.map(order =>
                order._id === orderId
                    ? {
                        ...order, kotDetails: order.kotDetails.map(kot =>
                            kot.kotNo === kotNo ? { ...kot, kotItems: kot.kotItems.map(item => item._id === itemId ? { ...item, itemStatus: newStatus } : item) } : kot
                        )
                    }
                    : order
            )
        );

        try {
            if (!ownerId) {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                setChefOrders(prevOrders =>
                    prevOrders.map(order =>
                        order._id === orderId ? {
                            ...order, kotDetails: order.kotDetails.map(kot => kot.kotNo === kotNo ?
                                { ...kot, kotItems: kot.kotItems.map(item => item._id === itemId ? { ...item, itemStatus: currentStatus } : item) }
                                : kot
                            )
                        }
                            : order
                    )
                );
                return;
            }

            const response = await fetch(`${BACKEND_URL}/Employee/Kitchen/Chef/UpdateItemStatus/${ownerId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                body: JSON.stringify({ orderId: orderId, kotNo: kotNo, itemId: itemId, newStatus: newStatus }),
            });

            if (!response.ok) {
                setChefOrders(prevOrders =>
                    prevOrders.map(order =>
                        order._id === orderId ? {
                            ...order, kotDetails: order.kotDetails.map(kot => kot.kotNo === kotNo ?
                                { ...kot, kotItems: kot.kotItems.map(item => item._id === itemId ? { ...item, itemStatus: currentStatus } : item) }
                                : kot
                            )
                        }
                            : order
                    )
                );
                showToast('error', getTranslation('error'), getTranslation('failedtoupdatestatus'));
                return;
            }

            showToast("success", getTranslation('success'), `${getTranslation("itemstatusupdatedto")} ${newStatus}`);
        } catch (error) {
            console.log("Error updating item status:", error);
            showToast('error', getTranslation('error'), getTranslation('failedtoupdatestatus'));
        } finally {
            setIsUpdatingItemStatus(false);
        }
    }, [BACKEND_URL, ownerId]);

    useEffect(() => {
        const loadEmployeeDetails = async () => {
            const result = await fetchEmployeeDetails();
            if (result.success) {
                setIsEmployeeDetailsLoaded(true);
            } else {
                setIsEmployeeDetailsLoaded(false);
            }
        };
        loadEmployeeDetails();
    }, [fetchEmployeeDetails]);

    useEffect(() => {
        if (initialTab) {
            setSelectedTab(initialTab);
        }
    }, [initialTab]);

    useFocusEffect(
        useCallback(() => {
            if (isEmployeeDetailsLoaded) {
                getChefId();
                fetchChefOrders();
            } else {
                setLoadingOrders(true);
            }
        }, [isEmployeeDetailsLoaded, getChefId, fetchChefOrders])
    );

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        setShowShimmer(true);
        setIsEmployeeDetailsLoaded(false);
        const result = await fetchEmployeeDetails();
        if (result.success) {
            setIsEmployeeDetailsLoaded(true);
        }
        await fetchChefOrders();
        setShowShimmer(false);
    }, [fetchChefOrders, fetchEmployeeDetails]);

    const getAllRelevantKOTs = useCallback(() => {
        let allKOTs = [];
        chefOrders.forEach(order => {
            (order.kotDetails || []).forEach(kot => {
                const assignedItemsToChef = (kot.kotItems || []).filter(item =>
                    (item.assignedToEmployeeId === chefId || kot.assignedToEmployeeId === chefId) &&
                    (selectedTab === 'All' || item.itemStatus === selectedTab)
                );
                if (assignedItemsToChef.length > 0) {
                    allKOTs.push({
                        orderId: order._id,
                        kotNo: kot.kotNo,
                        kotItems: assignedItemsToChef,
                        orderCreatedDate: order.ordercreatedDate || order.createdAt
                    });
                }
            });
        });
        return allKOTs;
    }, [chefOrders, chefId, selectedTab]);

    const allKOTs = getAllRelevantKOTs();

    const filteredKOTs = allKOTs.filter(kot => {
        if (!searchQuery.trim()) return true;
        const query = searchQuery.toLowerCase();
        return (
            kot.kotNo.toString().toLowerCase().includes(query) ||
            kot.kotItems.some(item => {
                const nameStr = (typeof item.itemname === 'object' ? JSON.stringify(item.itemname) : String(item.itemname || '')).toLowerCase();
                const instructionsMatch = item.specialInstructions && item.specialInstructions.toLowerCase().includes(query);
                const addonsMatch = item.addons && item.addons.some(addon => (addon.addonname || addon.name || '').toLowerCase().includes(query));
                const rawBI = item.bundleItems || item.bundleitems || item.items || [];
                const bundleMatch = Array.isArray(rawBI) && rawBI.some(bi => (typeof bi === 'string' ? bi : (bi?.itemname || bi?.name || '')).toLowerCase().includes(query));
                return nameStr.includes(query) || instructionsMatch || addonsMatch || bundleMatch;
            })
        );
    });

    const displayKOTs = filteredKOTs;

    const renderKOTCard = (kotDetail) => {
        return (
            <LinearGradient
                key={`${kotDetail.orderId}-${kotDetail.kotNo}`}
                colors={['#FFFFFF', '#F8F9FA']}
                style={styles.card}
            >
                <Text style={styles.kotHeader}>{getTranslation("kot")} #{kotDetail.kotNo}</Text>
                {kotDetail.kotItems.map((item) => {
                    const rawBundleItems = Array.isArray(item?.bundleItems) && item.bundleItems.length > 0
                        ? item.bundleItems
                        : (Array.isArray(item?.bundleitems) && item.bundleitems.length > 0
                            ? item.bundleitems
                            : (Array.isArray(item?.items) && item.items.length > 0 ? item.items : []));

                    const isDeal = Boolean(
                        item?.isDeal ||
                        item?.isdeal ||
                        item?.bundletype ||
                        item?.bundleType ||
                        rawBundleItems.length > 0
                    );

                    const bundletype = item?.bundletype || item?.bundleType || (isDeal ? (rawBundleItems.length > 0 ? 'Combo' : 'Deal') : null);

                    const dealTypeLabel = bundletype
                        ? getTranslation(String(bundletype).toLowerCase())
                        : getTranslation("deal");

                    const isUnlimitedDeal = String(bundletype || '').toLowerCase() === 'unlimited';

                    const bundleItems = rawBundleItems.map((bi, biIdx) => ({
                        itemid: bi?.itemid || bi?._id || biIdx,
                        itemname: typeof bi === 'string' ? bi : (bi?.itemname || bi?.name || ''),
                        qty: bi?.qty || bi?.quantity || 1,
                        isunlimited: Boolean(bi?.isunlimited ?? bi?.isUnlimited),
                    }));

                    const safeItemName = typeof item?.itemname === 'object'
                        ? (item?.itemname?.en || item?.itemname?.name || JSON.stringify(item.itemname))
                        : String(item?.itemname || item?.itemName || '');

                    return (
                        <View key={item._id} style={[styles.itemCard, { borderColor: getItemTypeColor(item.itemtype) }]}>
                            <View style={styles.itemHeader}>
                                <View style={styles.itemInfo}>
                                    <View style={styles.itemNameRow}>
                                        <View style={[styles.itemTypeDot, { backgroundColor: getItemTypeColor(item.itemtype) }]} />
                                        <Text style={styles.itemName}>{safeItemName}</Text>
                                        {isDeal && (
                                            <View style={[
                                                styles.dealTypeBadge,
                                                isUnlimitedDeal ? styles.dealTypeBadgeUnlimited : styles.dealTypeBadgeCombo
                                            ]}>
                                                <Text style={[
                                                    styles.dealTypeBadgeText,
                                                    isUnlimitedDeal ? styles.dealTypeBadgeTextUnlimited : styles.dealTypeBadgeTextCombo
                                                ]}>
                                                    {String(dealTypeLabel).toUpperCase()}
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                    <Text style={styles.itemQuantity}>{isWeightedOrderItem(item) ? formatOrderItemQtyLabel(item) : `${getTranslation("qty")}: ${item.qty}`}</Text>
                                </View>
                                <LinearGradient
                                    colors={getGradientColors(item.itemStatus)}
                                    style={styles.itemStatusBadge}
                                >
                                    <Text style={styles.itemStatusText}>{getTranslation(item.itemStatus)}</Text>
                                </LinearGradient>
                            </View>

                            {/* Included Items Details for Combo & Unlimited Meals */}
                            {isDeal && bundleItems.length > 0 && (
                                <View style={styles.bundleIncludesSection}>
                                    <View style={styles.bundleIncludesHeader}>
                                        <MaterialIcons name="restaurant" size={13} color="#15803D" />
                                        <Text style={styles.bundleIncludesHeaderText}>
                                            {(getTranslation("includeditems")).toUpperCase()}
                                        </Text>
                                        <View style={styles.bundleCountPill}>
                                            <Text style={styles.bundleCountPillText}>
                                                {bundleItems.length}
                                            </Text>
                                        </View>
                                    </View>
                                    <View style={styles.bundleItemsFlow}>
                                        {bundleItems.map((bi, biIdx) => {
                                            const isItemUnlim = isUnlimitedDeal && Boolean(bi.isunlimited);
                                            const biName = typeof bi?.itemname === 'object'
                                                ? (bi?.itemname?.en || bi?.itemname?.name || JSON.stringify(bi.itemname))
                                                : String(bi?.itemname || '');
                                            return (
                                                <View key={bi?.itemid || bi?._id || biIdx} style={styles.bundleItemRow}>
                                                    <View style={[styles.bundlePillQty, isItemUnlim && styles.bundlePillUnlimited]}>
                                                        {isItemUnlim ? (
                                                            <MaterialIcons name="all-inclusive" size={13} color="#7E22CE" />
                                                        ) : (
                                                            <Text style={styles.bundlePillQtyText}>
                                                                {`${bi?.qty || 1}x`}
                                                            </Text>
                                                        )}
                                                    </View>
                                                    <Text style={styles.bundleItemName}>{biName}</Text>
                                                </View>
                                            );
                                        })}
                                    </View>
                                </View>
                            )}

                            {item.addons && item.addons.length > 0 && (
                                <View style={styles.addonsContainer}>
                                    <Text style={styles.addonHeaderText}>{getTranslation("addons")}</Text>
                                    <View style={styles.addonsList}>
                                        {item.addons.map((addon, addonIndex) => (
                                            <View key={addonIndex} style={styles.addonItem}>
                                                <Text style={styles.addonText}>+ {addon.addonname || addon.name}</Text>
                                            </View>
                                        ))}
                                    </View>
                                </View>
                            )}
                            {item.specialInstructions && item.specialInstructions.trim() !== "" && (
                                <View style={styles.instructionContainer}>
                                    <MaterialIcons name="note" size={16} color="#FF9800" style={styles.instructionIcon} />
                                    <View style={styles.instructionContent}>
                                        <Text style={styles.instructionLabel}>{getTranslation("specialinstructions")}</Text>
                                        <Text style={styles.instructionText}>{item.specialInstructions}</Text>
                                    </View>
                                </View>
                            )}

                            <View style={styles.buttonRow}>
                                {item.itemStatus === 'Assigned' && (
                                    <LinearGradient colors={getGradientColors('Preparing')} style={styles.actionButton}   >
                                        <TouchableOpacity
                                            style={styles.actionButtonInner}
                                            onPress={() => updateItemStatus(kotDetail.orderId, kotDetail.kotNo, item._id, 'Assigned', 'Preparing')}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={styles.buttonText}>{getTranslation("settopreparing")}</Text>
                                        </TouchableOpacity>
                                    </LinearGradient>
                                )}
                                {item.itemStatus === 'Preparing' && (
                                    <LinearGradient colors={getGradientColors('Ready to Serve')} style={styles.actionButton}  >
                                        <TouchableOpacity
                                            style={styles.actionButtonInner}
                                            onPress={() => updateItemStatus(kotDetail.orderId, kotDetail.kotNo, item._id, 'Preparing', 'Ready to Serve')}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={styles.buttonText}>{getTranslation("settoreadytoserve")}</Text>
                                        </TouchableOpacity>
                                    </LinearGradient>
                                )}
                            </View>
                        </View>
                    );
                })}
            </LinearGradient>
        );
    };

    return (
        <View style={styles.container}>
            <SearchBar
                search={searchQuery}
                onSearchChange={setSearchQuery}
                placeholder="searchorders"
                showClearButton={true}
                disabled={loadingEmployeeDetails}
            />

            <View style={styles.tabContainer}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {tabs.map((tab) => (
                        <TouchableOpacity key={tab} onPress={() => setSelectedTab(tab)} activeOpacity={0.7} >
                            <LinearGradient
                                colors={selectedTab === tab
                                    ? (tab === 'All' ? ['#607D8B', '#455A64'] : getGradientColors(tab))
                                    : ['#F5F5F5', '#EEEEEE']
                                }
                                style={styles.tabButton}
                            >
                                <Text style={[styles.tabButtonText, selectedTab === tab && styles.selectedTabButtonText]}>
                                    {getTranslation(tab)}
                                </Text>
                            </LinearGradient>
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            </View>

            <ScrollView
                contentContainerStyle={styles.scrollViewContent}
                refreshControl={!loadingEmployeeDetails && !loadingOrders && !showShimmer ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} {...theme.refreshControl} /> : null}
            >
                {(loadingEmployeeDetails || loadingOrders || showShimmer) && displayKOTs.length === 0 ? (
                    <OrderChefShimmer />
                ) : displayKOTs.length > 0 ? (
                    <View style={styles.cardsContainer}>
                        {displayKOTs.map(renderKOTCard)}
                    </View>
                ) : (
                    !loadingEmployeeDetails && (
                        <View style={styles.centered}>
                            <MaterialIcons name="receipt-long" size={60} color="#ccc" style={styles.noDataIcon} />
                            {selectedTab === 'All' ? (
                                <Text style={styles.noDataText}>{getTranslation("noorderavailable")}</Text>
                            ) : (
                                <Text style={styles.noDataText}>{getTranslation("noorderavailablefor")} {getTranslation(selectedTab)} {getTranslation("status")}.</Text>
                            )}
                        </View>
                    )
                )}
            </ScrollView>

            <LoadingModal
                visible={isUpdatingItemStatus}
                loadingText={getTranslation("updatingitemstatus")}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    tabContainer: {
        flexDirection: 'row',
        paddingVertical: 10,
        width: "96%",
        marginLeft: "2%",
        marginRight: "2%"
    },
    tabButton: {
        paddingVertical: 10,
        paddingHorizontal: 15,
        marginHorizontal: 5,
        borderRadius: 20,
    },
    tabButtonText: {
        color: '#333',
        fontWeight: 'bold',
    },
    selectedTabButtonText: {
        color: '#fff',
    },
    scrollViewContent: {
        flexGrow: 1,
        padding: 10,
    },
    cardsContainer: {
        flexDirection: 'column',
    },
    card: {
        width: "100%",
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: 15,
        marginBottom: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
        elevation: 6,
    },
    kotHeader: {
        fontSize: 18,
        fontWeight: 'bold',
        marginBottom: 10,
        color: '#333',
    },
    itemCard: {
        backgroundColor: '#F8F9FA',
        borderRadius: 12,
        padding: 15,
        marginBottom: 12,
        borderWidth: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 2,
    },
    itemHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 10,
    },
    itemInfo: {
        flex: 1,
        marginRight: 10,
    },
    itemNameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 4,
    },
    itemTypeDot: {
        width: 12,
        height: 12,
        borderRadius: 6,
        marginRight: 8,
        marginTop: 2,
    },
    itemName: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#2C3E50',
        flex: 1,
    },
    itemQuantity: {
        fontSize: 14,
        color: '#7F8C8D',
        fontWeight: '500',
    },
    itemStatusBadge: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 15,
        minWidth: 80,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    itemStatusText: {
        color: '#FFFFFF',
        fontWeight: 'bold',
        fontSize: 12,
    },
    dealTypeBadge: {
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 4,
        alignSelf: 'center',
        marginLeft: 6,
    },
    dealTypeBadgeCombo: {
        backgroundColor: '#FEF3C7',
        borderWidth: 1,
        borderColor: '#FDE68A',
    },
    dealTypeBadgeUnlimited: {
        backgroundColor: '#F3E8FF',
        borderWidth: 1,
        borderColor: '#E9D5FF',
    },
    dealTypeBadgeText: {
        fontSize: 10.5,
        fontWeight: '700',
        letterSpacing: 0.3,
    },
    dealTypeBadgeTextCombo: {
        color: '#D97706',
    },
    dealTypeBadgeTextUnlimited: {
        color: '#7E22CE',
    },
    bundleIncludesSection: {
        marginTop: 8,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#DCFCE7',
        borderRadius: 8,
        padding: 8,
    },
    bundleIncludesHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginBottom: 6,
    },
    bundleIncludesHeaderText: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#15803D',
        letterSpacing: 0.5,
    },
    bundleCountPill: {
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: 10,
        marginLeft: 2,
    },
    bundleCountPillText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#16A34A',
    },
    bundleItemsFlow: {
        flexDirection: 'column',
        gap: 5,
    },
    bundleItemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingVertical: 4,
        paddingHorizontal: 8,
        borderRadius: 6,
    },
    bundlePillQty: {
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 5,
        paddingVertical: 1,
        borderRadius: 4,
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 20,
    },
    bundlePillQtyText: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#16A34A',
    },
    bundlePillUnlimited: {
        backgroundColor: '#F3E8FF',
        borderWidth: 1,
        borderColor: '#D8B4FE',
    },
    bundleItemName: {
        flex: 1,
        fontSize: 12,
        fontWeight: '600',
        color: '#1F2937',
    },
    addonsContainer: {
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#E9ECEF',
    },
    addonHeaderText: {
        fontSize: 14,
        fontWeight: 'bold',
        color: '#495057',
        marginBottom: 8,
    },
    addonsList: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    addonItem: {
        backgroundColor: '#E3F2FD',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        marginRight: 6,
        marginBottom: 6,
    },
    addonText: {
        fontSize: 12,
        color: '#1976D2',
        fontWeight: '500',
    },
    instructionContainer: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#E9ECEF',
    },
    instructionIcon: {
        marginRight: 8,
        marginTop: 2,
    },
    instructionContent: {
        flex: 1,
    },
    instructionLabel: {
        fontSize: 12,
        fontWeight: 'bold',
        color: '#FF9800',
        marginBottom: 4,
    },
    instructionText: {
        fontSize: 13,
        color: '#495057',
        fontStyle: 'italic',
        lineHeight: 18,
    },
    buttonRow: {
        flexDirection: 'row',
        justifyContent: 'flex-start',
        gap: 10,
        marginTop: 10,
    },
    actionButton: {
        flex: 1,
        paddingVertical: 12,
        borderRadius: 8,
        alignItems: 'center',
        overflow: 'hidden',
    },
    actionButtonInner: {
        flex: 1,
        width: '100%',
        alignItems: 'center',
        justifyContent: 'center',
    },
    buttonText: {
        color: '#FFFFFF',
        fontWeight: 'bold',
        fontSize: 15,
    },
    noDataIcon: {
        marginBottom: 15,
    },
    noDataText: {
        fontSize: 16,
        color: '#888',
        textAlign: 'center',
    },
});

export default Order_Chef;