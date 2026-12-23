import { useEffect, useState } from 'react';
import { BlurView } from 'expo-blur';
import {
    Modal,
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    ActivityIndicator,
    ScrollView,
    Dimensions,
} from 'react-native';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import theme from '../../../styles/theme';
import { useTranslation } from '../../../context/translation';
import { useShift } from '../../../context/ShiftContext';
import { useCurrency } from '../../../hooks/useCurrency';
import AppToast from '../../Custom/AppToast';

const DrawerSummaryModal = ({ visible, onClose, onOpenMovement, onOpenCloseShift }) => {
    const { getTranslation } = useTranslation();
    const { activeShift, activeShiftMetrics, getShiftSummary } = useShift();
    const { formatPrice } = useCurrency();
    const [loadingSummary, setLoadingSummary] = useState(false);

    useEffect(() => {
        if (!visible) return;
        let isMounted = true;
        setLoadingSummary(true);
        getShiftSummary().finally(() => {
            if (isMounted) {
                setLoadingSummary(false);
            }
        });
        return () => {
            isMounted = false;
        };
    }, [visible]);

    const metrics = activeShiftMetrics || {
        openingFloat: activeShift?.openingFloat || 0,
        expectedCash: activeShift?.expectedCash || 0,
        totalCashSales: activeShift?.totalCashSales || 0,
        totalCardSales: activeShift?.totalCardSales || 0,
        totalOnlineSales: activeShift?.totalOnlineSales || 0,
        totalCashIn: 0,
        totalCashOut: 0,
        totalCashRefunds: 0,
        totalOrdersCount: activeShift?.totalOrdersCount || 0,
    };

    const movements = activeShift?.cashMovements || [];

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.overlay}>
                {visible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
                <View style={styles.card}>
                    {/* Header */}
                    <View style={styles.header}>
                        <View style={styles.headerLeft}>
                            <View style={[styles.iconCircle, styles.summaryIconCircle]}>
                                <MaterialIcons name="account-balance-wallet" size={22} color="#fff" />
                            </View>
                            <View>
                                <Text style={styles.title}>
                                    {getTranslation('cashdrawersummary')}
                                </Text>
                                <Text style={styles.subtitle}>
                                    {getTranslation('shift')} #{activeShift?.shiftNo || 1} • {activeShift?.posstationname || getTranslation('posstation')}
                                </Text>
                            </View>
                        </View>
                        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                            <MaterialIcons name="close" size={20} color="#6B7280" />
                        </TouchableOpacity>
                    </View>

                    <ScrollView
                        style={styles.body}
                        contentContainerStyle={styles.scrollContent}
                        showsVerticalScrollIndicator={true}
                        nestedScrollEnabled={true}
                    >
                        {loadingSummary ? (
                            <View style={styles.loadingBox}>
                                <ActivityIndicator size="small" color={theme.colors.primary} />
                                <Text style={styles.loadingText}>{getTranslation('updatingmetrics')}</Text>
                            </View>
                        ) : null}

                        {/* Big Expected Cash Highlight Card */}
                        <View style={styles.highlightCard}>
                            <Text style={styles.highlightLabel}>
                                {getTranslation('expectedcashindrawer')}
                            </Text>
                            <Text style={styles.highlightValue}>
                                {formatPrice(metrics.expectedCash ?? 0)}
                            </Text>
                            <Text style={styles.highlightSub}>
                                {getTranslation('drawerformula')}
                            </Text>
                        </View>

                        {/* Breakdown Section */}
                        <Text style={styles.sectionHeader}>
                            {getTranslation('cashdrawerreconciliation')}
                        </Text>
                        <View style={styles.tableCard}>
                            <View style={styles.row}>
                                <Text style={styles.rowLabel}>{getTranslation('openingfloat')}</Text>
                                <Text style={styles.rowVal}>{formatPrice(metrics.openingFloat ?? 0)}</Text>
                            </View>
                            <View style={styles.divider} />
                            <View style={styles.row}>
                                <Text style={[styles.rowLabel, styles.positiveText]}>
                                    (+) {getTranslation('cashsales')}
                                </Text>
                                <Text style={[styles.rowVal, styles.positiveText]}>
                                    +{formatPrice(metrics.totalCashSales ?? 0)}
                                </Text>
                            </View>
                            <View style={styles.divider} />
                            <View style={styles.row}>
                                <Text style={[styles.rowLabel, styles.positiveText]}>
                                    (+) {getTranslation('cashin')}
                                </Text>
                                <Text style={[styles.rowVal, styles.positiveText]}>
                                    +{formatPrice(metrics.totalCashIn ?? 0)}
                                </Text>
                            </View>
                            <View style={styles.divider} />
                            <View style={styles.row}>
                                <Text style={[styles.rowLabel, styles.negativeText]}>
                                    (-) {getTranslation('cashout')}
                                </Text>
                                <Text style={[styles.rowVal, styles.negativeText]}>
                                    -{formatPrice(metrics.totalCashOut ?? 0)}
                                </Text>
                            </View>
                            {Number(metrics.totalCashRefunds || 0) > 0 && (
                                <>
                                    <View style={styles.divider} />
                                    <View style={styles.row}>
                                        <Text style={[styles.rowLabel, styles.negativeText]}>
                                            (-) {getTranslation('cashrefunds')}
                                        </Text>
                                        <Text style={[styles.rowVal, styles.negativeText]}>
                                            -{formatPrice(metrics.totalCashRefunds || 0)}
                                        </Text>
                                    </View>
                                </>
                            )}
                            <View style={[styles.divider, styles.strongDivider]} />
                            <View style={styles.row}>
                                <Text style={[styles.rowLabel, styles.expectedTotalText]}>
                                    {getTranslation('expecteddrawerbalance')}
                                </Text>
                                <Text style={[styles.rowVal, styles.expectedTotalText]}>
                                    {formatPrice(metrics.expectedCash ?? 0)}
                                </Text>
                            </View>
                        </View>

                        {/* Non-Cash / Total Sales */}
                        <Text style={[styles.sectionHeader, styles.sectionHeaderSpacer]}>
                            {getTranslation('salesandordersummary')}
                        </Text>
                        <View style={styles.tableCard}>
                            <View style={styles.row}>
                                <Text style={styles.rowLabel}>{getTranslation('cardsales')}</Text>
                                <Text style={styles.rowVal}>{formatPrice(metrics.totalCardSales ?? 0)}</Text>
                            </View>
                            <View style={styles.divider} />
                            <View style={styles.row}>
                                <Text style={styles.rowLabel}>{getTranslation('onlinesales')}</Text>
                                <Text style={styles.rowVal}>{formatPrice(metrics.totalOnlineSales ?? 0)}</Text>
                            </View>
                            <View style={styles.divider} />
                            <View style={styles.row}>
                                <Text style={styles.rowLabel}>{getTranslation('totalpaidorders')}</Text>
                                <Text style={[styles.rowVal, styles.boldVal]}>{metrics.totalOrdersCount || 0}</Text>
                            </View>
                        </View>

                        {/* Cash Movements list */}
                        {movements.length > 0 && (
                            <>
                                <Text style={[styles.sectionHeader, styles.sectionHeaderSpacer]}>
                                    {getTranslation('cashmovements')} ({movements.length})
                                </Text>
                                <View style={styles.movementsList}>
                                    {[...movements].reverse().map((cm, idx, arr) => {
                                        const isLast = idx === arr.length - 1;
                                        return (
                                            <View
                                                key={cm._id || idx}
                                                style={[styles.movementItem, isLast && styles.movementItemLast]}
                                            >
                                                <View style={styles.movementLeft}>
                                                    <View
                                                        style={[
                                                            styles.mDot,
                                                            { backgroundColor: cm.type === 'CASH_IN' ? '#10B981' : '#EF4444' },
                                                        ]}
                                                    />
                                                    <View style={styles.mInfoWrap}>
                                                        <Text style={styles.mReason} numberOfLines={2}>
                                                            {cm.reason || (cm.type === 'CASH_IN' ? getTranslation('cashin') : getTranslation('cashout'))}
                                                        </Text>
                                                        <Text style={styles.mTime}>
                                                            {cm.time
                                                                ? new Date(cm.time).toLocaleTimeString([], {
                                                                    hour: '2-digit',
                                                                    minute: '2-digit',
                                                                })
                                                                : ''}
                                                            {cm.employeeName ? ` • ${cm.employeeName}` : ''}
                                                        </Text>
                                                    </View>
                                                </View>
                                                <Text
                                                    style={[
                                                        styles.mAmt,
                                                        { color: cm.type === 'CASH_IN' ? '#10B981' : '#EF4444' },
                                                    ]}
                                                >
                                                    {cm.type === 'CASH_IN' ? '+' : '-'}{formatPrice(cm.amount)}
                                                </Text>
                                            </View>
                                        );
                                    })}
                                </View>
                            </>
                        )}
                    </ScrollView>

                    {/* Footer Actions */}
                    <View style={styles.footer}>
                        <TouchableOpacity style={styles.movementBtn} onPress={onOpenMovement}>
                            <MaterialIcons name="swap-vert" size={18} color={theme.colors.primary} />
                            <Text style={styles.movementBtnText}>{getTranslation('cashinout')}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity style={styles.closeShiftBtn} onPress={onOpenCloseShift}>
                            <MaterialIcons name="receipt-long" size={18} color="#fff" />
                            <Text style={styles.closeShiftText}>{getTranslation('endshift')}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
            <AppToast isInsideModal={true} />
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.45)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    card: {
        width: '100%',
        maxWidth: 520,
        backgroundColor: '#fff',
        borderRadius: 24,
        overflow: 'hidden',
        height: Math.min(SCREEN_HEIGHT * 0.85, 680),
        maxHeight: '92%',
        flexDirection: 'column',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.35,
        shadowRadius: 20,
        elevation: 15,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#F3F4F6',
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    iconCircle: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    title: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1a1a1a',
    },
    subtitle: {
        fontSize: 12,
        color: '#666',
        marginTop: 2,
    },
    closeBtn: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: '#F3F4F6',
        alignItems: 'center',
        justifyContent: 'center',
    },
    body: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 40,
        flexGrow: 1,
    },
    loadingBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 8,
        backgroundColor: '#F3F4F6',
        borderRadius: 8,
        marginBottom: 10,
    },
    loadingText: {
        fontSize: 12,
        color: '#4B5563',
    },
    highlightCard: {
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
        borderRadius: 12,
        padding: 16,
        alignItems: 'center',
        marginBottom: 14,
    },
    highlightLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: '#166534',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    summaryIconCircle: {
        backgroundColor: '#3B82F6',
    },
    positiveText: {
        color: '#10B981',
    },
    negativeText: {
        color: '#EF4444',
    },
    strongDivider: {
        backgroundColor: '#ddd',
    },
    expectedTotalText: {
        fontWeight: '700',
        color: '#111',
    },
    boldVal: {
        fontWeight: '700',
    },
    sectionHeaderSpacer: {
        marginTop: 16,
    },
    highlightValue: {
        fontSize: 28,
        fontWeight: '800',
        color: '#15803D',
        marginVertical: 4,
    },
    highlightSub: {
        fontSize: 10,
        color: '#15803D',
        textAlign: 'center',
        opacity: 0.8,
    },
    sectionHeader: {
        fontSize: 12,
        fontWeight: '700',
        color: '#4B5563',
        textTransform: 'uppercase',
        marginBottom: 6,
        letterSpacing: 0.5,
    },
    tableCard: {
        backgroundColor: '#F9FAFB',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 4,
    },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 8,
    },
    rowLabel: {
        fontSize: 13,
        color: '#4B5563',
    },
    rowVal: {
        fontSize: 13,
        fontWeight: '600',
        color: '#1F2937',
    },
    divider: {
        height: 1,
        backgroundColor: '#F3F4F6',
    },
    movementsList: {
        backgroundColor: '#F9FAFB',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        borderRadius: 10,
        overflow: 'hidden',
        marginBottom: 16,
    },
    movementItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#F3F4F6',
    },
    movementItemLast: {
        borderBottomWidth: 0,
    },
    mInfoWrap: {
        flex: 1,
        marginRight: 8,
    },
    movementLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
    },
    mDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    mReason: {
        fontSize: 12,
        fontWeight: '600',
        color: '#1F2937',
    },
    mTime: {
        fontSize: 10,
        color: '#6B7280',
    },
    mAmt: {
        fontSize: 13,
        fontWeight: '700',
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderTopColor: '#f0f0f0',
        backgroundColor: '#fff',
        gap: 10,
    },
    movementBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: theme.colors.primary,
        backgroundColor: '#F0FDF4',
    },
    movementBtnText: {
        fontSize: 12.5,
        color: theme.colors.primary,
        fontWeight: '700',
    },
    closeShiftBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 14,
        backgroundColor: '#DC2626',
    },
    closeShiftText: {
        fontSize: 12,
        color: '#fff',
        fontWeight: '700',
    },
});

export default DrawerSummaryModal;
