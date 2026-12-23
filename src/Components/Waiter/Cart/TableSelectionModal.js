import AsyncStorage from '@react-native-async-storage/async-storage';
import { BlurView } from 'expo-blur';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Dimensions,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import { showToast } from '../../Custom/Toast';
import AppToast from '../../Custom/AppToast';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const GENERAL_AREA_KEY = '__general__';

const TableSelectionModal = ({
    visible,
    onClose,
    onScanQR,
    onTableSelected,
    currentTableNo,
    branchId: propBranchId,
    title,
    subtitle,
    autoSaveToStorage = true,
}) => {
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL;

    // 'choice' | 'manual'
    const [viewMode, setViewMode] = useState('choice');

    // Manual table selection states
    const [tables, setTables] = useState([]);
    const [areas, setAreas] = useState([]);
    const [selectedArea, setSelectedArea] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [loadingTables, setLoadingTables] = useState(false);
    const [loadError, setLoadError] = useState(null);

    // Reset viewMode when modal becomes visible
    useEffect(() => {
        if (visible) {
            setViewMode('choice');
            setSearchQuery('');
            setSelectedArea('ALL');
        }
    }, [visible]);

    const fetchBranchTables = useCallback(async () => {
        setLoadingTables(true);
        setLoadError(null);
        try {
            const ownerId = await AsyncStorage.getItem('ownerid');
            const branchId = propBranchId || (await AsyncStorage.getItem('selectedBranchid'));

            if (!ownerId || !branchId) {
                setLoadError(getTranslation('somethingWentWrong'));
                setLoadingTables(false);
                return;
            }

            // Fetch from Host tables endpoint which returns area-wise branch tables
            const response = await fetch(
                `${BACKEND_URL}/Employee/Home/Host/GetTableDetails/${ownerId}/${branchId}`,
                {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                }
            );

            const data = await response.json();

            if (!response.ok) {
                setLoadError(data?.message || getTranslation('somethingWentWrong'));
                setTables([]);
                return;
            }

            const areaList = Array.isArray(data) ? data : (data?.areaWiseTables || []);
            const allExtractedTables = [];
            const areaNames = [];

            areaList.forEach((areaGroup) => {
                const areaName = areaGroup.areaname || GENERAL_AREA_KEY;
                if (!areaNames.includes(areaName)) {
                    areaNames.push(areaName);
                }
                if (Array.isArray(areaGroup.tables)) {
                    areaGroup.tables.forEach((t) => {
                        allExtractedTables.push({
                            ...t,
                            areaname: t.areaname || areaName,
                        });
                    });
                }
            });

            setAreas(areaNames);
            setTables(allExtractedTables);
        } catch (err) {
            console.log('Error fetching tables for manual selection:', err);
            setLoadError(getTranslation('somethingWentWrong'));
            setTables([]);
        } finally {
            setLoadingTables(false);
        }
    }, [BACKEND_URL, getTranslation, propBranchId]);

    // Fetch tables when user navigates to manual mode
    useEffect(() => {
        if (visible && viewMode === 'manual') {
            fetchBranchTables();
        }
    }, [visible, viewMode, fetchBranchTables]);

    const handleSelectManualMode = () => {
        setViewMode('manual');
    };

    const handleScanPress = () => {
        if (onClose) onClose();
        if (onScanQR) onScanQR();
    };

    const handleTablePress = async (table) => {
        const isCurrent = currentTableNo && (
            Array.isArray(currentTableNo)
                ? currentTableNo.some((no) => no?.toString() === table.tableno?.toString())
                : table.tableno?.toString() === currentTableNo?.toString()
        );

        if (isCurrent && !autoSaveToStorage) {
            showToast('error', getTranslation('error'), getTranslation('thistableisalreadyaddedtotheorder'));
            return;
        }

        const avail = (table.availiblity || '').toLowerCase().trim();
        const canSelectSeated = Boolean(table.seatedReservation && !table.hasActiveOrder);

        if (avail === 'occupied' && !canSelectSeated) {
            showToast('error', getTranslation('error'), getTranslation('tableisoccupied'));
            return;
        }

        if (avail === 'reserved' && !canSelectSeated) {
            showToast('error', getTranslation('error'), getTranslation('tableisreserved'));
            return;
        }

        if (!autoSaveToStorage) {
            if (table.upcomingReservationWarning && !table.seatedReservation) {
                const w = table.upcomingReservationWarning;
                showToast(
                    'info',
                    getTranslation('upcomingres'),
                    `#${w.reservationid} @ ${w.reservationtime}${w.minutesUntil > 0 ? ` (${w.minutesUntil}m)` : ''}`
                );
            }
            if (onClose) {
                onClose();
            }
            if (onTableSelected) {
                onTableSelected(table);
            }
            return;
        }

        try {
            const expiryTime = Date.now() + 2 * 60 * 60 * 1000;
            await AsyncStorage.setItem('selectedTableId', table._id || table.tableid?.toString());
            await AsyncStorage.setItem('selectedTableNo', table.tableno?.toString());
            await AsyncStorage.setItem('selectionExpiry', expiryTime.toString());
            const dep = table.seatedReservation?.deposit;
            if (dep?.status === 'paid' && Number(dep.amount || 0) > 0) {
                await AsyncStorage.setItem('selectedTableDeposit', JSON.stringify({
                    reservationId: table.seatedReservation?._id || null,
                    reservationid: table.seatedReservation?.reservationid || null,
                    amount: Number(dep.amount || 0),
                    currencySymbol: dep.currencySymbol || '',
                }));
            } else {
                await AsyncStorage.removeItem('selectedTableDeposit');
            }
            await AsyncStorage.removeItem('currentOrderId');
            await AsyncStorage.removeItem('currentOrderNo');

            const warn = table.upcomingReservationWarning;
            if (warn && !table.seatedReservation) {
                showToast(
                    'info',
                    getTranslation('upcomingres'),
                    `${table.tableno}: #${warn.reservationid} @ ${warn.reservationtime}${warn.minutesUntil > 0 ? ` (${warn.minutesUntil}m)` : ''}`
                );
            } else {
                showToast(
                    'success',
                    getTranslation('success'),
                    `${getTranslation('tableselectedsuccessfully')}: ${table.tableno}`
                );
            }

            if (onTableSelected) {
                onTableSelected(table);
            }
            if (onClose) {
                onClose();
            }
        } catch (error) {
            console.log('Error saving selected table:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        }
    };

    // Filter tables by search query and area
    const filteredTables = useMemo(() => {
        return tables.filter((t) => {
            const matchesArea = selectedArea === 'ALL' || t.areaname === selectedArea;
            const query = searchQuery.trim().toLowerCase();
            const matchesQuery =
                !query ||
                (t.tableno && t.tableno.toString().toLowerCase().includes(query)) ||
                (t.areaname && t.areaname.toString().toLowerCase().includes(query));
            return matchesArea && matchesQuery;
        });
    }, [tables, selectedArea, searchQuery]);

    // Table availability summary
    const statusCounts = useMemo(() => {
        let available = 0;
        let occupied = 0;
        let reserved = 0;
        tables.forEach((t) => {
            const s = (t.availiblity || '').toLowerCase();
            if (s === 'occupied') occupied++;
            else if (s === 'reserved') reserved++;
            else available++;
        });
        return { available, occupied, reserved };
    }, [tables]);

    const getStatusDetails = (availiblity, seatedReservation = null, hasActiveOrder = false) => {
        const s = (availiblity || '').toLowerCase().trim();
        if (seatedReservation && !hasActiveOrder) {
            return {
                label: `${getTranslation('seated')} · #${seatedReservation.reservationid}`,
                color: '#0D9488',
                bg: '#CCFBF1',
                border: '#5EEAD4',
                isClickable: true,
                icon: 'event-seat',
            };
        }
        switch (s) {
            case 'occupied':
                return {
                    label: getTranslation('occupied'),
                    color: '#E53935',
                    bg: '#FDEDED',
                    border: '#EF9A9A',
                    isClickable: false,
                    icon: 'people',
                };
            case 'reserved':
                return {
                    label: getTranslation('Reserved'),
                    color: '#1976D2',
                    bg: '#E3F2FD',
                    border: '#90CAF9',
                    isClickable: false,
                    icon: 'event-seat',
                };
            default:
                return {
                    label: getTranslation('available'),
                    color: '#2E7D32',
                    bg: '#E8F5E9',
                    border: '#A5D6A7',
                    isClickable: true,
                    icon: 'check-circle',
                };
        }
    };

    return (
        <Modal
            animationType="slide"
            transparent={true}
            visible={visible}
            onRequestClose={onClose}
        >
            <Pressable style={styles.backdrop} onPress={onClose}>
                {visible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
                <Pressable
                    style={[
                        styles.modalContainer,
                        viewMode === 'manual' ? styles.manualModalContainer : styles.choiceModalContainer,
                    ]}
                    onPress={(e) => e.stopPropagation()}
                >
                    {/* Top Drag Indicator */}
                    <View style={styles.dragIndicatorWrap}>
                        <View style={styles.dragIndicator} />
                    </View>

                    {viewMode === 'choice' ? (
                        /* ================== CHOICE VIEW ================== */
                        <View style={styles.choiceBody}>
                            {/* Header */}
                            <View style={styles.choiceHeader}>
                                <View style={styles.badgeIconWrapper}>
                                    <MaterialIcons name="table-restaurant" size={32} color={theme.colors.primary} />
                                </View>
                                <Text style={styles.choiceTitle}>
                                    {title || getTranslation('notableselected')}
                                </Text>
                                <Text style={styles.choiceSubtitle}>
                                    {subtitle || getTranslation('pleaseselecttabletoorder')}
                                </Text>
                            </View>

                            {/* Options */}
                            <View style={styles.optionsList}>
                                {/* Option 1: Scan QR Code */}
                                <TouchableOpacity
                                    style={styles.optionCard}
                                    activeOpacity={0.8}
                                    onPress={handleScanPress}
                                >
                                    <LinearGradient
                                        colors={[theme.colors.primary, theme.colors.primaryDark || '#6F9A61']}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 1 }}
                                        style={styles.optionIconContainer}
                                    >
                                        <MaterialIcons name="qr-code-scanner" size={26} color="#FFFFFF" />
                                    </LinearGradient>

                                    <View style={styles.optionTextContainer}>
                                        <View style={styles.optionTitleRow}>
                                            <Text style={styles.optionTitle}>
                                                {getTranslation('scantableqrcode')}
                                            </Text>
                                            <View style={styles.fastBadge}>
                                                <Text style={styles.fastBadgeText}>{getTranslation('instant')}</Text>
                                            </View>
                                        </View>
                                        <Text style={styles.optionDescription}>
                                            {getTranslation('fastscantableqr')}
                                        </Text>
                                    </View>

                                    <MaterialIcons name="chevron-right" size={24} color={theme.colors.textLight} />
                                </TouchableOpacity>

                                {/* Option 2: Select Manually */}
                                <TouchableOpacity
                                    style={styles.optionCard}
                                    activeOpacity={0.8}
                                    onPress={handleSelectManualMode}
                                >
                                    <View style={[styles.optionIconContainer, styles.manualIconContainer]}>
                                        <MaterialIcons name="touch-app" size={26} color={theme.colors.primary} />
                                    </View>

                                    <View style={styles.optionTextContainer}>
                                        <Text style={styles.optionTitle}>
                                            {getTranslation('selecttablemanually')}
                                        </Text>
                                        <Text style={styles.optionDescription}>
                                            {getTranslation('browsebranchtables')}
                                        </Text>
                                    </View>

                                    <MaterialIcons name="chevron-right" size={24} color={theme.colors.textLight} />
                                </TouchableOpacity>
                            </View>

                            {/* Cancel Button */}
                            <TouchableOpacity
                                style={styles.cancelButton}
                                activeOpacity={0.7}
                                onPress={onClose}
                            >
                                <Text style={styles.cancelButtonText}>
                                    {getTranslation('cancel')}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        /* ================== MANUAL SELECTION VIEW ================== */
                        <View style={styles.manualBody}>
                            {/* Manual Header */}
                            <View style={styles.manualHeader}>
                                <TouchableOpacity
                                    style={styles.headerIconButton}
                                    onPress={() => setViewMode('choice')}
                                    activeOpacity={0.7}
                                >
                                    <MaterialIcons name="arrow-back" size={24} color={theme.colors.textDark} />
                                </TouchableOpacity>

                                <View style={styles.manualHeaderTitleBox}>
                                    <Text style={styles.manualHeaderTitle}>
                                        {getTranslation('selecttablemanually')}
                                    </Text>
                                    <Text style={styles.manualHeaderSubtitle}>
                                        {statusCounts.available} {getTranslation('available')}
                                    </Text>
                                </View>

                                <View style={styles.headerActionsRight}>
                                    <TouchableOpacity
                                        style={styles.headerIconButton}
                                        onPress={fetchBranchTables}
                                        activeOpacity={0.7}
                                    >
                                        <MaterialIcons name="refresh" size={22} color={theme.colors.primary} />
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.headerIconButton}
                                        onPress={onClose}
                                        activeOpacity={0.7}
                                    >
                                        <MaterialIcons name="close" size={24} color={theme.colors.textDark} />
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {/* Search bar */}
                            <View style={styles.searchBarWrapper}>
                                <MaterialIcons name="search" size={22} color={theme.colors.textLight} style={styles.searchIcon} />
                                <TextInput
                                    style={styles.searchInput}
                                    placeholder={getTranslation('searchtables')}
                                    placeholderTextColor={theme.colors.placeholder}
                                    value={searchQuery}
                                    onChangeText={setSearchQuery}
                                    autoCorrect={false}
                                />
                                {searchQuery.length > 0 && (
                                    <TouchableOpacity onPress={() => setSearchQuery('')} activeOpacity={0.7}>
                                        <MaterialIcons name="cancel" size={20} color={theme.colors.textLight} />
                                    </TouchableOpacity>
                                )}
                            </View>

                            {/* Area filter tabs */}
                            {areas.length > 0 && (
                                <View style={styles.areaTabsContainer}>
                                    <ScrollView
                                        horizontal
                                        showsHorizontalScrollIndicator={false}
                                        contentContainerStyle={styles.areaTabsContent}
                                    >
                                        <TouchableOpacity
                                            style={[
                                                styles.areaTabPill,
                                                selectedArea === 'ALL' && styles.areaTabPillActive,
                                            ]}
                                            activeOpacity={0.8}
                                            onPress={() => setSelectedArea('ALL')}
                                        >
                                            <Text
                                                style={[
                                                    styles.areaTabText,
                                                    selectedArea === 'ALL' && styles.areaTabTextActive,
                                                ]}
                                            >
                                                {getTranslation('allareas')} ({tables.length})
                                            </Text>
                                        </TouchableOpacity>

                                        {areas.map((area) => {
                                            const areaCount = tables.filter((t) => t.areaname === area).length;
                                            const isActive = selectedArea === area;
                                            return (
                                                <TouchableOpacity
                                                    key={area}
                                                    style={[
                                                        styles.areaTabPill,
                                                        isActive && styles.areaTabPillActive,
                                                    ]}
                                                    activeOpacity={0.8}
                                                    onPress={() => setSelectedArea(area)}
                                                >
                                                    <Text
                                                        style={[
                                                            styles.areaTabText,
                                                            isActive && styles.areaTabTextActive,
                                                        ]}
                                                    >
                                                        {area === GENERAL_AREA_KEY ? getTranslation('general') : area} ({areaCount})
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </ScrollView>
                                </View>
                            )}

                            {/* Tables Grid Content */}
                            {loadingTables ? (
                                <View style={styles.centerLoading}>
                                    <ActivityIndicator size="large" color={theme.colors.primary} />
                                    <Text style={styles.loadingMessage}>
                                        {getTranslation('loading')}
                                    </Text>
                                </View>
                            ) : loadError ? (
                                <View style={styles.centerEmpty}>
                                    <MaterialIcons name="error-outline" size={48} color={theme.colors.error} />
                                    <Text style={styles.emptyTitle}>{getTranslation('error')}</Text>
                                    <Text style={styles.emptySubtitle}>{loadError}</Text>
                                    <TouchableOpacity
                                        style={styles.retryButton}
                                        activeOpacity={0.8}
                                        onPress={fetchBranchTables}
                                    >
                                        <Text style={styles.retryButtonText}>
                                            {getTranslation('tryagain')}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            ) : filteredTables.length === 0 ? (
                                <View style={styles.centerEmpty}>
                                    <MaterialIcons name="table-restaurant" size={48} color={theme.colors.textLight} />
                                    <Text style={styles.emptyTitle}>
                                        {getTranslation('notablesfounds')}
                                    </Text>
                                    <Text style={styles.emptySubtitle}>
                                        {searchQuery
                                            ? getTranslation('trysearchingdifferentkeyword')
                                            : getTranslation('notablesavailableinthisarea')}
                                    </Text>
                                </View>
                            ) : (
                                <ScrollView
                                    style={styles.tablesScrollView}
                                    contentContainerStyle={styles.tablesGridContainer}
                                    showsVerticalScrollIndicator={false}
                                >
                                    {filteredTables.map((table) => {
                                        const status = getStatusDetails(table.availiblity, table.seatedReservation, table.hasActiveOrder);
                                        const isCurrent = currentTableNo && (
                                            Array.isArray(currentTableNo)
                                                ? currentTableNo.some((no) => no?.toString() === table.tableno?.toString())
                                                : table.tableno?.toString() === currentTableNo?.toString()
                                        );

                                        return (
                                            <TouchableOpacity
                                                key={table._id || table.tableid}
                                                style={[
                                                    styles.tableCard,
                                                    { borderColor: isCurrent ? theme.colors.primary : status.border },
                                                    !status.isClickable && styles.tableCardDisabled,
                                                    isCurrent && styles.tableCardCurrent,
                                                ]}
                                                activeOpacity={status.isClickable ? 0.7 : 0.9}
                                                onPress={() => handleTablePress(table)}
                                            >
                                                {/* Card Header: Table No & Status */}
                                                <View style={styles.tableCardTopRow}>
                                                    <View style={styles.tableNoBadge}>
                                                        <MaterialIcons
                                                            name="table-bar"
                                                            size={18}
                                                            color={status.isClickable ? theme.colors.primaryDark : status.color}
                                                        />
                                                        <Text style={styles.tableNoText}>
                                                            {table.tableno}
                                                        </Text>
                                                    </View>

                                                    {isCurrent && (
                                                        <View style={styles.currentBadge}>
                                                            <Text style={styles.currentBadgeText}>{getTranslation('current')}</Text>
                                                        </View>
                                                    )}
                                                </View>

                                                {/* Meta: Area & Capacity */}
                                                <View style={styles.tableMetaRow}>
                                                    <View style={styles.metaItem}>
                                                        <MaterialIcons name="place" size={13} color={theme.colors.textLight} />
                                                        <Text style={styles.metaText} numberOfLines={1}>
                                                            {table.areaname === GENERAL_AREA_KEY ? getTranslation('general') : (table.areaname || getTranslation('area'))}
                                                        </Text>
                                                    </View>

                                                    <View style={styles.metaItem}>
                                                        <MaterialIcons name="group" size={13} color={theme.colors.textLight} />
                                                        <Text style={styles.metaText}>
                                                            {table.capacity || 2} {getTranslation('seats')}
                                                        </Text>
                                                    </View>
                                                </View>

                                                {/* Status Pill */}
                                                <View style={[styles.statusPill, { backgroundColor: status.bg }]}>
                                                    <View style={[styles.statusDot, { backgroundColor: status.color }]} />
                                                    <Text style={[styles.statusLabel, { color: status.color }]}>
                                                        {status.label}
                                                    </Text>
                                                </View>

                                                {/* Upcoming Reservation Warning Pill (POS Walk-in Warning Window) */}
                                                {table.upcomingReservationWarning && !table.seatedReservation && (
                                                    <View style={styles.warningPill}>
                                                        <MaterialIcons name="schedule" size={12} color="#B45309" />
                                                        <Text style={styles.warningPillText} numberOfLines={1}>
                                                            {getTranslation('res')} #{table.upcomingReservationWarning.reservationid} @ {table.upcomingReservationWarning.reservationtime}
                                                            {table.upcomingReservationWarning.minutesUntil > 0
                                                                ? ` (${table.upcomingReservationWarning.minutesUntil}m)`
                                                                : ` (${getTranslation('gracewindowleft')})`}
                                                        </Text>
                                                    </View>
                                                )}

                                                {table.seatedReservation?.deposit?.status === 'paid' && Number(table.seatedReservation.deposit.amount || 0) > 0 && (
                                                    <View style={styles.depositPaidPill}>
                                                        <MaterialIcons name="payments" size={12} color="#15803D" />
                                                        <Text style={styles.depositPaidPillText} numberOfLines={1}>
                                                            {getTranslation('depositpaid')} · {table.seatedReservation.deposit.currencySymbol || ''}{Number(table.seatedReservation.deposit.amount).toFixed(2)}
                                                        </Text>
                                                    </View>
                                                )}
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>
                            )}
                        </View>
                    )}
                </Pressable>
            </Pressable>
            <AppToast isInsideModal={true} />
        </Modal>
    );
};

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.45)',
        justifyContent: 'flex-end',
    },
    modalContainer: {
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingBottom: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.2,
        shadowRadius: 10,
        elevation: 16,
    },
    choiceModalContainer: {
        maxHeight: SCREEN_HEIGHT * 0.6,
    },
    manualModalContainer: {
        height: SCREEN_HEIGHT * 0.85,
    },
    dragIndicatorWrap: {
        alignItems: 'center',
        paddingVertical: 10,
    },
    dragIndicator: {
        width: 44,
        height: 5,
        borderRadius: 3,
        backgroundColor: '#E0E0E0',
    },

    /* Choice View Styles */
    choiceBody: {
        paddingHorizontal: 20,
        paddingBottom: 10,
    },
    choiceHeader: {
        alignItems: 'center',
        marginTop: 6,
        marginBottom: 20,
    },
    badgeIconWrapper: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: '#EEF6EC',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
    },
    choiceTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: theme.colors.textDark,
        marginBottom: 6,
        textAlign: 'center',
    },
    choiceSubtitle: {
        fontSize: 14,
        color: theme.colors.textTertiary,
        textAlign: 'center',
        paddingHorizontal: 16,
        lineHeight: 20,
    },
    optionsList: {
        gap: 12,
        marginBottom: 16,
    },
    optionCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FAFAFA',
        borderWidth: 1.5,
        borderColor: '#EFEFEF',
        borderRadius: 16,
        padding: 16,
    },
    optionIconContainer: {
        width: 48,
        height: 48,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 14,
    },
    manualIconContainer: {
        backgroundColor: '#EEF6EC',
    },
    optionTextContainer: {
        flex: 1,
    },
    optionTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    optionTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: theme.colors.textDark,
        marginBottom: 3,
    },
    fastBadge: {
        backgroundColor: '#E8F5E9',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
    },
    fastBadgeText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#2E7D32',
    },
    optionDescription: {
        fontSize: 13,
        color: theme.colors.textTertiary,
        lineHeight: 18,
    },
    cancelButton: {
        marginTop: 6,
        paddingVertical: 14,
        alignItems: 'center',
        borderRadius: 12,
        backgroundColor: '#F5F5F5',
    },
    cancelButtonText: {
        fontSize: 15,
        fontWeight: '600',
        color: theme.colors.textTertiary,
    },

    /* Manual View Styles */
    manualBody: {
        flex: 1,
        paddingHorizontal: 16,
    },
    manualHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#F0F0F0',
    },
    headerIconButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: '#F7F7F7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerActionsRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    manualHeaderTitleBox: {
        flex: 1,
        marginLeft: 10,
    },
    manualHeaderTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: theme.colors.textDark,
    },
    manualHeaderSubtitle: {
        fontSize: 12,
        fontWeight: '600',
        color: theme.colors.primaryDark,
        marginTop: 2,
    },
    searchBarWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F5F5F5',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 8,
        marginTop: 12,
        marginBottom: 8,
    },
    searchIcon: {
        marginRight: 8,
    },
    searchInput: {
        flex: 1,
        fontSize: 14,
        color: theme.colors.textDark,
        padding: 0,
    },
    areaTabsContainer: {
        marginVertical: 6,
    },
    areaTabsContent: {
        gap: 8,
        paddingRight: 10,
    },
    areaTabPill: {
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 20,
        backgroundColor: '#F5F5F5',
        borderWidth: 1,
        borderColor: '#E8E8E8',
    },
    areaTabPillActive: {
        backgroundColor: theme.colors.primary,
        borderColor: theme.colors.primaryDark,
    },
    areaTabText: {
        fontSize: 13,
        fontWeight: '600',
        color: theme.colors.textTertiary,
    },
    areaTabTextActive: {
        color: '#FFFFFF',
    },
    centerLoading: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 40,
    },
    loadingMessage: {
        marginTop: 12,
        fontSize: 14,
        color: theme.colors.textTertiary,
    },
    centerEmpty: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 40,
        paddingHorizontal: 20,
    },
    emptyTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: theme.colors.textDark,
        marginTop: 10,
    },
    emptySubtitle: {
        fontSize: 13,
        color: theme.colors.textLight,
        textAlign: 'center',
        marginTop: 4,
    },
    retryButton: {
        marginTop: 14,
        backgroundColor: theme.colors.primary,
        paddingHorizontal: 18,
        paddingVertical: 9,
        borderRadius: 8,
    },
    retryButtonText: {
        color: '#FFFFFF',
        fontWeight: '600',
        fontSize: 13,
    },
    tablesScrollView: {
        flex: 1,
        marginTop: 6,
    },
    tablesGridContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        paddingBottom: 20,
        gap: 10,
    },
    tableCard: {
        width: '48%',
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1.5,
        padding: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 2,
    },
    tableCardDisabled: {
        backgroundColor: '#FAFAFA',
        opacity: 0.8,
    },
    tableCardCurrent: {
        backgroundColor: '#F8FCF7',
        borderWidth: 2,
    },
    tableCardTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    tableNoBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    tableNoText: {
        fontSize: 17,
        fontWeight: '700',
        color: theme.colors.textDark,
    },
    currentBadge: {
        backgroundColor: theme.colors.primary,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
    },
    currentBadgeText: {
        fontSize: 9,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    tableMetaRow: {
        gap: 4,
        marginBottom: 10,
    },
    metaItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    metaText: {
        fontSize: 12,
        color: theme.colors.textTertiary,
    },
    statusPill: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        gap: 6,
    },
    statusDot: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
    },
    statusLabel: {
        fontSize: 11,
        fontWeight: '700',
    },
    warningPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginTop: 6,
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: 6,
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#F59E0B',
    },
    warningPillText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#92400E',
        flex: 1,
    },
    depositPaidPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginTop: 6,
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: 6,
        backgroundColor: '#DCFCE7',
        borderWidth: 1,
        borderColor: '#86EFAC',
    },
    depositPaidPillText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#15803D',
        flex: 1,
    },
});

export default TableSelectionModal;
