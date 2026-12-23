import { useEffect, useState } from 'react';
import { BlurView } from 'expo-blur';
import {
    Modal,
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    ActivityIndicator,
    FlatList,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import theme from '../../../styles/theme';
import { useTranslation } from '../../../context/translation';
import { useShift } from '../../../context/ShiftContext';
import { useCurrency } from '../../../hooks/useCurrency';
import { useDateFormat } from '../../../hooks/useDateFormat';
import AppToast from '../../Custom/AppToast';

const ShiftHistoryModal = ({ visible, onClose, onViewZReport }) => {
    const { getTranslation } = useTranslation();
    const { fetchShiftHistory, selectedStation } = useShift();
    const { formatPrice } = useCurrency();
    const { formatOrderDate } = useDateFormat();

    const [shifts, setShifts] = useState([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!visible) return;
        let isMounted = true;
        setLoading(true);
        fetchShiftHistory()
            .then((list) => {
                if (isMounted) setShifts(list);
            })
            .finally(() => {
                if (isMounted) setLoading(false);
            });
        return () => {
            isMounted = false;
        };
    }, [visible]);

    const handleSelectShiftForZReport = (st) => {
        const payload = {
            shiftNo: st.shiftNo,
            stationName: st.posstationname || selectedStation?.posstationname || getTranslation('posstation'),
            openedBy: st.openedByEmployeeName || getTranslation('cashier'),
            openedAt: st.openedAt,
            closedBy: st.closedByEmployeeName || st.openedByEmployeeName || getTranslation('cashier'),
            closedAt: st.closedAt || st.updatedAt || new Date().toISOString(),
            openingFloat: st.openingFloat || 0,
            totalOrders: st.totalOrdersCount || 0,
            sales: {
                cash: st.totalCashSales || 0,
                card: st.totalCardSales || 0,
                online: st.totalOnlineSales || 0,
                other: st.totalOtherSales || 0,
                grossSales: Number(
                    (
                        (st.totalCashSales || 0) +
                        (st.totalCardSales || 0) +
                        (st.totalOnlineSales || 0) +
                        (st.totalOtherSales || 0)
                    ).toFixed(2)
                ),
            },
            refunds: {
                totalRefunds: st.totalRefunds || 0,
                cashRefunds: st.totalCashRefunds || 0,
            },
            cashDrawer: {
                openingFloat: st.openingFloat || 0,
                cashSales: st.totalCashSales || 0,
                cashIn: (st.cashMovements || [])
                    .filter((cm) => cm.type === 'CASH_IN')
                    .reduce((sum, cm) => sum + (Number(cm.amount) || 0), 0),
                cashOut: (st.cashMovements || [])
                    .filter((cm) => cm.type === 'CASH_OUT')
                    .reduce((sum, cm) => sum + (Number(cm.amount) || 0), 0),
                cashRefunds: st.totalCashRefunds || 0,
                expectedCash: st.expectedCash || 0,
                actualCountedCash: st.actualCountedCash !== undefined ? st.actualCountedCash : 0,
            },
            discrepancy: st.discrepancy !== undefined ? st.discrepancy : 0,
            closingNotes: st.closingNotes || '',
        };
        onViewZReport(payload);
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.overlay}>
                {visible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
                <View style={styles.card}>
                    {/* Header */}
                    <View style={styles.header}>
                        <View style={styles.headerLeft}>
                            <View style={[styles.iconCircle, styles.historyIconCircle]}>
                                <MaterialIcons name="history" size={22} color="#fff" />
                            </View>
                            <View>
                                <Text style={styles.title}>{getTranslation('shifthistory')}</Text>
                                <Text style={styles.subtitle}>
                                    {selectedStation?.posstationname || getTranslation('posstation')} ({shifts.length}{' '}
                                    {getTranslation('shifts')})
                                </Text>
                            </View>
                        </View>
                        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                            <MaterialIcons name="close" size={20} color="#6B7280" />
                        </TouchableOpacity>
                    </View>

                    {/* Content */}
                    <View style={styles.body}>
                        {loading ? (
                            <View style={styles.centerBox}>
                                <ActivityIndicator size="large" color={theme.colors.primary} />
                                <Text style={styles.loadingText}>
                                    {getTranslation('loadingshifts')}
                                </Text>
                            </View>
                        ) : shifts.length === 0 ? (
                            <View style={styles.centerBox}>
                                <MaterialIcons name="inbox" size={48} color="#D1D5DB" />
                                <Text style={styles.emptyText}>
                                    {getTranslation('noshifthistoryfound')}
                                </Text>
                            </View>
                        ) : (
                            <FlatList
                                data={shifts}
                                keyExtractor={(item) => String(item._id || item.shiftNo)}
                                showsVerticalScrollIndicator={false}
                                renderItem={({ item }) => {
                                    const isOpen = String(item.status || '').toLowerCase() === 'open';
                                    const disc = item.discrepancy ?? 0;
                                    return (
                                        <View style={styles.shiftCard}>
                                            <View style={styles.shiftCardHeader}>
                                                <View style={styles.shiftNoRow}>
                                                    <Text style={styles.shiftNoText}>
                                                        {getTranslation('shift')} #{item.shiftNo}
                                                    </Text>
                                                    <View
                                                        style={[
                                                            styles.statusBadge,
                                                            isOpen ? styles.statusOpen : styles.statusClosed,
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.statusText,
                                                                isOpen ? styles.textOpen : styles.textClosed,
                                                            ]}
                                                        >
                                                            {isOpen
                                                                ? (getTranslation('open'))
                                                                : (getTranslation('closed'))}
                                                        </Text>
                                                    </View>
                                                </View>
                                                <Text style={styles.dateText}>
                                                    {item.openedAt
                                                        ? (typeof formatOrderDate === 'function' && formatOrderDate(item.openedAt) && formatOrderDate(item.openedAt) !== 'Invalid date'
                                                            ? formatOrderDate(item.openedAt)
                                                            : `${new Date(item.openedAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} ${new Date(item.openedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`)
                                                        : ''}
                                                </Text>
                                            </View>

                                            <View style={styles.detailsRow}>
                                                <Text style={styles.detailLabel}>
                                                    {getTranslation('operator')}:
                                                </Text>
                                                <Text style={styles.detailVal}>
                                                    {item.openedByEmployeeName || getTranslation('cashier')}
                                                </Text>
                                            </View>

                                            <View style={styles.detailsRow}>
                                                <Text style={styles.detailLabel}>
                                                    {getTranslation('cashsales')}:
                                                </Text>
                                                <Text style={styles.detailVal}>{formatPrice(item.totalCashSales ?? 0)}</Text>
                                            </View>

                                            {!isOpen && (
                                                <View style={styles.detailsRow}>
                                                    <Text style={styles.detailLabel}>
                                                        {getTranslation('discrepancy')}:
                                                    </Text>
                                                    <Text
                                                        style={[
                                                            styles.detailVal,
                                                            styles.discrepancyValue,
                                                            {
                                                                color:
                                                                    disc === 0
                                                                        ? '#15803D'
                                                                        : disc > 0
                                                                            ? '#1D4ED8'
                                                                            : '#DC2626',
                                                            },
                                                        ]}
                                                    >
                                                        {disc === 0
                                                            ? `${formatPrice(0)} (${getTranslation('balanced')})`
                                                            : disc > 0
                                                                ? `+${formatPrice(disc)} (${getTranslation('over')})`
                                                                : `-${formatPrice(Math.abs(disc))} (${getTranslation('short')})`}
                                                    </Text>
                                                </View>
                                            )}

                                            <View style={styles.shiftCardFooter}>
                                                <TouchableOpacity
                                                    style={styles.zReportBtn}
                                                    onPress={() => handleSelectShiftForZReport(item)}
                                                >
                                                    <MaterialIcons name="receipt-long" size={16} color={theme.colors.primary} />
                                                    <Text style={styles.zReportBtnText}>
                                                        {getTranslation('viewzreport')}
                                                    </Text>
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    );
                                }}
                            />
                        )}
                    </View>

                    {/* Footer */}
                    <View style={styles.footer}>
                        <TouchableOpacity style={styles.closeActionBtn} onPress={onClose}>
                            <Text style={styles.closeActionText}>{getTranslation('close')}</Text>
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
        maxHeight: '92%',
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
    historyIconCircle: {
        backgroundColor: '#6B7280',
    },
    discrepancyValue: {
        fontWeight: '700',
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
        padding: 16,
        maxHeight: 480,
    },
    centerBox: {
        paddingVertical: 40,
        alignItems: 'center',
        justifyContent: 'center',
    },
    loadingText: {
        fontSize: 13,
        color: '#666',
        marginTop: 10,
    },
    emptyText: {
        fontSize: 13,
        color: '#9CA3AF',
        marginTop: 8,
    },
    shiftCard: {
        backgroundColor: '#F9FAFB',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        borderRadius: 12,
        padding: 14,
        marginBottom: 10,
    },
    shiftCardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    shiftNoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    shiftNoText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#111',
    },
    statusBadge: {
        paddingVertical: 2,
        paddingHorizontal: 8,
        borderRadius: 12,
    },
    statusOpen: {
        backgroundColor: '#DCFCE7',
    },
    statusClosed: {
        backgroundColor: '#F3F4F6',
    },
    statusText: {
        fontSize: 10,
        fontWeight: '700',
    },
    textOpen: {
        color: '#15803D',
    },
    textClosed: {
        color: '#6B7280',
    },
    dateText: {
        fontSize: 11,
        color: '#6B7280',
    },
    detailsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 2,
    },
    detailLabel: {
        fontSize: 12,
        color: '#6B7280',
    },
    detailVal: {
        fontSize: 12,
        color: '#1F2937',
    },
    shiftCardFooter: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        marginTop: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#E5E7EB',
    },
    zReportBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingVertical: 4,
        paddingHorizontal: 8,
    },
    zReportBtnText: {
        fontSize: 12,
        fontWeight: '600',
        color: theme.colors.primary,
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        paddingHorizontal: 20,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderTopColor: '#f0f0f0',
        backgroundColor: '#fff',
    },
    closeActionBtn: {
        paddingVertical: 10,
        paddingHorizontal: 20,
        borderRadius: 14,
        backgroundColor: '#F3F4F6',
        borderWidth: 1.5,
        borderColor: '#E5E7EB',
    },
    closeActionText: {
        fontSize: 13.5,
        color: '#374151',
        fontWeight: '700',
    },
});

export default ShiftHistoryModal;
