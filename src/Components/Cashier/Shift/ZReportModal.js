import {
    Modal,
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    ScrollView,
    Dimensions,
} from 'react-native';
import { BlurView } from 'expo-blur';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import theme from '../../../styles/theme';
import { useTranslation } from '../../../context/translation';
import { useShift } from '../../../context/ShiftContext';
import { useCurrency } from '../../../hooks/useCurrency';
import { useDateFormat } from '../../../hooks/useDateFormat';
import AppToast from '../../Custom/AppToast';

const ZReportModal = ({ visible, onClose }) => {
    const { getTranslation } = useTranslation();
    const { zReportData } = useShift();
    const { formatPrice } = useCurrency();
    const { formatOrderDate } = useDateFormat();

    if (!zReportData) return null;

    const data = zReportData;
    const grossSales = data.sales?.grossSales ?? 0;
    const refunds = data.refunds?.totalRefunds ?? 0;
    const netSales = Math.max(0, grossSales - refunds);
    const discrepancy = data.discrepancy ?? (data.cashDrawer?.discrepancy ?? 0);

    const formatDateTime = (dateVal) => {
        if (!dateVal) return '-';
        try {
            if (typeof formatOrderDate === 'function') {
                const formatted = formatOrderDate(dateVal);
                if (formatted && formatted !== 'Invalid date') return formatted;
            }
        } catch {
            // fallback to local date formatting
        }

        try {
            const d = new Date(dateVal);
            if (isNaN(d.getTime())) return String(dateVal);
            const datePart = d.toLocaleDateString([], { day: '2-digit', month: '2-digit', year: 'numeric' });
            const timePart = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            return `${datePart} ${timePart}`;
        } catch {
            return String(dateVal);
        }
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.overlay}>
                {visible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
                <View style={styles.card}>
                    {/* Header */}
                    <View style={styles.header}>
                        <View style={styles.headerLeft}>
                            <View style={[styles.iconCircle, styles.zReportIconCircle]}>
                                <MaterialIcons name="receipt-long" size={22} color="#fff" />
                            </View>
                            <View>
                                <Text style={styles.title}>{getTranslation('zreport')}</Text>
                                <Text style={styles.subtitle}>
                                    {getTranslation('shift')} #{data.shiftNo} • {data.stationName}
                                </Text>
                            </View>
                        </View>
                        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                            <MaterialIcons name="close" size={20} color="#6B7280" />
                        </TouchableOpacity>
                    </View>

                    {/* Receipt Body */}
                    <ScrollView
                        style={styles.body}
                        contentContainerStyle={styles.scrollContent}
                        showsVerticalScrollIndicator={true}
                        nestedScrollEnabled={true}
                    >
                        <View style={styles.receiptSlip}>
                            <Text style={styles.slipHeader}>*** {getTranslation('zreport')} ***</Text>
                            <Text style={styles.slipSub}>{getTranslation('endofdaysummary')}</Text>
                            <Text style={styles.slipStation}>{data.stationName}</Text>

                            <View style={styles.dashedDivider} />

                            <View style={styles.slipRow}>
                                <Text style={styles.slipLabel}>{getTranslation('shift')}:</Text>
                                <Text style={styles.slipValBold}>#{data.shiftNo}</Text>
                            </View>

                            <View style={styles.slipRow}>
                                <Text style={styles.slipLabel}>{getTranslation('opened')}:</Text>
                                <View style={styles.slipRightBlock}>
                                    <Text style={styles.slipValBold}>{formatDateTime(data.openedAt)}</Text>
                                    <Text style={styles.slipSubVal}>({data.openedBy || getTranslation('cashier')})</Text>
                                </View>
                            </View>

                            <View style={styles.slipRow}>
                                <Text style={styles.slipLabel}>{getTranslation('closed')}:</Text>
                                <View style={styles.slipRightBlock}>
                                    <Text style={styles.slipValBold}>{formatDateTime(data.closedAt)}</Text>
                                    <Text style={styles.slipSubVal}>({data.closedBy || getTranslation('cashier')})</Text>
                                </View>
                            </View>

                            <View style={styles.dashedDivider} />

                            {/* Sales Breakdown */}
                            <Text style={styles.sectionTitle}>
                                {getTranslation('salesbreakdown')}:
                            </Text>
                            <View style={styles.slipRow}>
                                <Text style={styles.slipLabel}>{getTranslation('cashsales')}:</Text>
                                <Text style={styles.slipValBold}>{formatPrice(data.sales?.cash ?? 0)}</Text>
                            </View>
                            <View style={styles.slipRow}>
                                <Text style={styles.slipLabel}>{getTranslation('cardsales')}:</Text>
                                <Text style={styles.slipValBold}>{formatPrice(data.sales?.card ?? 0)}</Text>
                            </View>
                            <View style={styles.slipRow}>
                                <Text style={styles.slipLabel}>{getTranslation('onlinesales')}:</Text>
                                <Text style={styles.slipValBold}>{formatPrice(data.sales?.online ?? 0)}</Text>
                            </View>
                            {Number(data.sales?.other || 0) > 0 && (
                                <View style={styles.slipRow}>
                                    <Text style={styles.slipLabel}>{getTranslation('othersales')}:</Text>
                                    <Text style={styles.slipValBold}>{formatPrice(data.sales?.other ?? 0)}</Text>
                                </View>
                            )}
                            <View style={styles.subtotalRow}>
                                <Text style={styles.subtotalLabel}>{getTranslation('grosssales')}:</Text>
                                <Text style={styles.subtotalVal}>{formatPrice(grossSales)}</Text>
                            </View>

                            {refunds > 0 && (
                                <>
                                    <View style={styles.slipRow}>
                                        <Text style={[styles.slipLabel, styles.refundText]}>(-) {getTranslation('refunds')}:</Text>
                                        <Text style={[styles.slipValBold, styles.refundText]}>-{formatPrice(refunds)}</Text>
                                    </View>
                                    <View style={styles.subtotalRow}>
                                        <Text style={styles.subtotalLabel}>{getTranslation('netsales')}:</Text>
                                        <Text style={styles.subtotalVal}>{formatPrice(netSales)}</Text>
                                    </View>
                                </>
                            )}

                            <View style={styles.slipRow}>
                                <Text style={styles.slipLabel}>{getTranslation('totalpaidorders')}:</Text>
                                <Text style={styles.slipVal}>{data.totalOrders || 0}</Text>
                            </View>

                            <View style={styles.dashedDivider} />

                            {/* Drawer Reconciliation */}
                            <Text style={styles.sectionTitle}>
                                {getTranslation('cashdrawerreconciliation')}:
                            </Text>
                            <View style={styles.slipRow}>
                                <Text style={styles.slipLabel}>{getTranslation('openingfloat')}:</Text>
                                <Text style={styles.slipVal}>{formatPrice(data.cashDrawer?.openingFloat ?? 0)}</Text>
                            </View>
                            <View style={styles.slipRow}>
                                <Text style={styles.slipLabel}>(+) {getTranslation('cashsales')}:</Text>
                                <Text style={styles.slipVal}>+{formatPrice(data.cashDrawer?.cashSales ?? 0)}</Text>
                            </View>
                            <View style={styles.slipRow}>
                                <Text style={styles.slipLabel}>(+) {getTranslation('cashin')}:</Text>
                                <Text style={styles.slipVal}>+{formatPrice(data.cashDrawer?.cashIn ?? 0)}</Text>
                            </View>
                            <View style={styles.slipRow}>
                                <Text style={styles.slipLabel}>(-) {getTranslation('cashout')}:</Text>
                                <Text style={styles.slipVal}>-{formatPrice(data.cashDrawer?.cashOut ?? 0)}</Text>
                            </View>
                            {Number(data.cashDrawer?.cashRefunds || 0) > 0 && (
                                <View style={styles.slipRow}>
                                    <Text style={styles.slipLabel}>(-) {getTranslation('cashrefunds')}:</Text>
                                    <Text style={styles.slipVal}>-{formatPrice(data.cashDrawer.cashRefunds)}</Text>
                                </View>
                            )}

                            <View style={styles.subtotalRow}>
                                <Text style={styles.subtotalLabel}>{getTranslation('expectedcash')}:</Text>
                                <Text style={styles.subtotalVal}>{formatPrice(data.cashDrawer?.expectedCash ?? 0)}</Text>
                            </View>

                            <View style={styles.slipRow}>
                                <Text style={styles.slipLabelBold}>{getTranslation('actualcountedcashlabel')}:</Text>
                                <Text style={styles.slipValBold}>{formatPrice(data.cashDrawer?.actualCountedCash ?? 0)}</Text>
                            </View>

                            {/* Discrepancy Highlight */}
                            <View style={[
                                styles.discBox,
                                discrepancy === 0 ? styles.discBalanced : discrepancy > 0 ? styles.discSurplus : styles.discShort
                            ]}>
                                <Text style={styles.discLabel}>{getTranslation('discrepancy')}:</Text>
                                <Text style={styles.discVal}>
                                    {discrepancy === 0 && `${formatPrice(0)} (${getTranslation('balanced')})`}
                                    {discrepancy > 0 && `+${formatPrice(discrepancy)} (${getTranslation('surplus')})`}
                                    {discrepancy < 0 && `-${formatPrice(Math.abs(discrepancy))} (${getTranslation('shortage')})`}
                                </Text>
                            </View>

                            {data.closingNotes ? (
                                <View style={styles.notesBox}>
                                    <Text style={styles.notesLabel}>{getTranslation('notes')}:</Text>
                                    <Text style={styles.notesText}>{data.closingNotes}</Text>
                                </View>
                            ) : null}

                            <View style={styles.dashedDivider} />
                            <Text style={styles.slipFooter}>*** {getTranslation('endofreport')} ***</Text>
                        </View>
                    </ScrollView>

                    {/* Footer */}
                    <View style={styles.footer}>
                        <TouchableOpacity style={styles.doneBtn} onPress={onClose}>
                            <MaterialIcons name="check" size={18} color="#fff" />
                            <Text style={styles.doneText}>{getTranslation('done')}</Text>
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
        maxWidth: 480,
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
    zReportIconCircle: {
        backgroundColor: '#10B981',
    },
    refundText: {
        color: '#EF4444',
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
        backgroundColor: '#F3F4F6',
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 40,
        flexGrow: 1,
    },
    receiptSlip: {
        backgroundColor: '#fff',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#E5E7EB',
        padding: 16,
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 2,
    },
    slipHeader: {
        fontSize: 15,
        fontWeight: '800',
        textAlign: 'center',
        letterSpacing: 1.5,
        color: '#111',
    },
    slipSub: {
        fontSize: 11,
        textAlign: 'center',
        color: '#666',
        marginTop: 2,
    },
    slipStation: {
        fontSize: 12,
        fontWeight: '700',
        textAlign: 'center',
        color: '#333',
        marginTop: 4,
    },
    dashedDivider: {
        height: 1,
        borderWidth: 0.8,
        borderColor: '#9CA3AF',
        borderStyle: 'dashed',
        marginVertical: 10,
    },
    sectionTitle: {
        fontSize: 11,
        fontWeight: '800',
        color: '#4B5563',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginVertical: 4,
    },
    slipRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        paddingVertical: 3,
    },
    slipRightBlock: {
        alignItems: 'flex-end',
        flex: 1,
        marginLeft: 12,
    },
    slipLabel: {
        fontSize: 12,
        color: '#4B5563',
    },
    slipVal: {
        fontSize: 12,
        color: '#1F2937',
    },
    slipSubVal: {
        fontSize: 11,
        color: '#6B7280',
        marginTop: 1,
    },
    slipLabelBold: {
        fontSize: 12,
        fontWeight: '700',
        color: '#111',
    },
    slipValBold: {
        fontSize: 12,
        fontWeight: '700',
        color: '#111',
    },
    subtotalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 5,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: '#E5E7EB',
        marginVertical: 4,
    },
    subtotalLabel: {
        fontSize: 13,
        fontWeight: '700',
        color: '#111',
    },
    subtotalVal: {
        fontSize: 13,
        fontWeight: '800',
        color: '#111',
    },
    discBox: {
        padding: 10,
        borderRadius: 8,
        marginVertical: 8,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    discBalanced: {
        backgroundColor: '#DCFCE7',
    },
    discSurplus: {
        backgroundColor: '#DBEAFE',
    },
    discShort: {
        backgroundColor: '#FEE2E2',
    },
    discLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#111',
    },
    discVal: {
        fontSize: 12,
        fontWeight: '800',
        color: '#111',
    },
    notesBox: {
        marginTop: 6,
        padding: 8,
        backgroundColor: '#F9FAFB',
        borderRadius: 6,
    },
    notesLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: '#6B7280',
        textTransform: 'uppercase',
    },
    notesText: {
        fontSize: 11,
        color: '#374151',
        marginTop: 2,
    },
    slipFooter: {
        fontSize: 10,
        textAlign: 'center',
        color: '#9CA3AF',
        letterSpacing: 1,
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
    doneBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 12,
        paddingHorizontal: 24,
        borderRadius: 14,
        backgroundColor: theme.colors.primary,
    },
    doneText: {
        fontSize: 13,
        color: '#fff',
        fontWeight: '700',
    },
});

export default ZReportModal;
