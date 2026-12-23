import { useState } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    ScrollView,
    ActivityIndicator,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import theme from '../../../styles/theme';
import { useTranslation } from '../../../context/translation';
import { useShift } from '../../../context/ShiftContext';
import { useCurrency } from '../../../hooks/useCurrency';
import { showToast } from '../../Custom/Toast';
import PosStationModal from './PosStationModal';

const CashierShiftBar = () => {
    const { getTranslation } = useTranslation();
    const {
        selectedStation,
        activeShift,
        activeShiftMetrics,
        isLoadingShift,
        openModal,
    } = useShift();
    const { formatPrice } = useCurrency();

    const [stationModalOpen, setStationModalOpen] = useState(false);

    const isOpen = Boolean(activeShift && String(activeShift.status || '').toLowerCase() === 'open');
    const drawerBalance = activeShiftMetrics?.expectedCash ?? activeShift?.expectedCash ?? 0;

    return (
        <>
            <View style={styles.container}>
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.scrollContent}
                >
                    {/* 1. Open Shift Button (Shown FIRST when shift is closed) */}
                    {!isOpen && (
                        <TouchableOpacity
                            style={styles.openShiftBtn}
                            onPress={() => openModal('OPEN')}
                        >
                            <MaterialIcons name="lock-open" size={15} color="#fff" />
                            <Text style={styles.openShiftBtnText}>
                                {getTranslation('openshift')}
                            </Text>
                        </TouchableOpacity>
                    )}

                    {/* 2. Station Selector Button */}
                    <TouchableOpacity
                        style={styles.stationBadge}
                        onPress={() => setStationModalOpen(true)}
                    >
                        <MaterialIcons
                            name="point-of-sale"
                            size={16}
                            color={isOpen ? '#10B981' : '#6B7280'}
                        />
                        <Text style={styles.stationText} numberOfLines={1}>
                            {selectedStation?.posstationname || getTranslation('posstation')}
                            {selectedStation?.stationcode ? ` [${selectedStation.stationcode}]` : ''}
                        </Text>
                        <MaterialIcons name="arrow-drop-down" size={16} color="#6B7280" />
                    </TouchableOpacity>

                    {/* 3. Operator info */}
                    <View style={styles.operatorBadge}>
                        <MaterialIcons name="person-outline" size={15} color="#4B5563" />
                        <Text style={styles.operatorText} numberOfLines={1}>
                            {activeShift?.openedByEmployeeName || getTranslation('cashier')}
                        </Text>
                    </View>

                    {/* 4. Shift Status Badge */}
                    {isLoadingShift ? (
                        <View style={styles.loadingPill}>
                            <ActivityIndicator size="small" color={theme.colors.primary} />
                        </View>
                    ) : isOpen ? (
                        <View style={styles.shiftOpenPill}>
                            <View style={styles.greenDot} />
                            <Text style={styles.shiftOpenText}>
                                {getTranslation('shift')} #{activeShift?.shiftNo || 1} {getTranslation('open')}
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.shiftClosedPill}>
                            <View style={styles.grayDot} />
                            <Text style={styles.shiftClosedText}>
                                {getTranslation('shiftclosed')}
                            </Text>
                        </View>
                    )}

                    {/* Divider */}
                    <View style={styles.divider} />

                    {/* 5. Action Buttons */}
                    {/* Cash In / Out */}
                    <TouchableOpacity
                        style={[styles.actionBtnOutline, !isOpen && styles.btnInactive]}
                        onPress={() => {
                            if (!isOpen) {
                                showToast('info', getTranslation('shiftclosed'), getTranslation('pleaseopenshiftfirst'));
                                openModal('OPEN');
                            } else {
                                openModal('MOVEMENT');
                            }
                        }}
                    >
                        <Text style={[styles.dollarSign, !isOpen && styles.textInactive]}>$</Text>
                        <Text style={[styles.actionBtnOutlineText, !isOpen && styles.textInactive]}>
                            {getTranslation('cashinout')}
                        </Text>
                    </TouchableOpacity>

                    {/* Drawer Balance (Clickable) */}
                    <TouchableOpacity
                        style={[styles.drawerBalanceBtn, !isOpen && styles.drawerBalanceInactive]}
                        onPress={() => {
                            if (!isOpen) {
                                showToast('info', getTranslation('shiftclosed'), getTranslation('pleaseopenshiftfirst'));
                                openModal('OPEN');
                            } else {
                                openModal('SUMMARY');
                            }
                        }}
                    >
                        <MaterialIcons
                            name="account-balance-wallet"
                            size={15}
                            color={isOpen ? '#15803D' : '#9CA3AF'}
                        />
                        <Text style={[styles.drawerBalanceText, !isOpen && styles.textInactive]}>
                            {getTranslation('drawerbalance')}:{' '}
                            <Text style={[styles.drawerBalanceAmount, !isOpen && styles.textInactive]}>
                                {formatPrice(drawerBalance)}
                            </Text>
                        </Text>
                    </TouchableOpacity>

                    {/* End Shift (Z-Report) */}
                    <TouchableOpacity
                        style={[styles.endShiftBtn, !isOpen && styles.endShiftInactive]}
                        onPress={() => {
                            if (!isOpen) {
                                showToast('info', getTranslation('shiftclosed'), getTranslation('shiftalreadyclosed'));
                            } else {
                                openModal('CLOSE');
                            }
                        }}
                    >
                        <MaterialIcons
                            name="receipt-long"
                            size={15}
                            color={isOpen ? '#fff' : '#9CA3AF'}
                        />
                        <Text style={[styles.endShiftBtnText, !isOpen && styles.endShiftTextInactive]}>
                            {getTranslation('endshiftzreport')}
                        </Text>
                    </TouchableOpacity>
                </ScrollView>
            </View>

            {/* Station Switcher Modal */}
            <PosStationModal
                visible={stationModalOpen}
                onClose={() => setStationModalOpen(false)}
            />
        </>
    );
};

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#E5E7EB',
        paddingVertical: 8,
        paddingHorizontal: 8,
    },
    scrollContent: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 4,
    },
    stationBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#F3F4F6',
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#E5E7EB',
    },
    stationText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1F2937',
        maxWidth: 130,
    },
    operatorBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#F9FAFB',
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#E5E7EB',
    },
    operatorText: {
        fontSize: 12,
        fontWeight: '500',
        color: '#4B5563',
        maxWidth: 110,
    },
    loadingPill: {
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    shiftOpenPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#ECFDF5',
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#A7F3D0',
    },
    greenDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#10B981',
    },
    shiftOpenText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#065F46',
    },
    shiftClosedPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#F3F4F6',
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#E5E7EB',
    },
    grayDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#9CA3AF',
    },
    shiftClosedText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#6B7280',
    },
    divider: {
        width: 1,
        height: 20,
        backgroundColor: '#E5E7EB',
        marginHorizontal: 2,
    },
    openShiftBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#10B981',
        paddingVertical: 7,
        paddingHorizontal: 14,
        borderRadius: 8,
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3,
        elevation: 3,
    },
    openShiftBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    actionBtnOutline: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#F9FAFB',
        borderWidth: 1,
        borderColor: '#D1D5DB',
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 8,
    },
    dollarSign: {
        fontSize: 13,
        fontWeight: '800',
        color: '#374151',
    },
    actionBtnOutlineText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#374151',
    },
    drawerBalanceBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 8,
    },
    drawerBalanceText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#166534',
    },
    drawerBalanceAmount: {
        fontWeight: '800',
        color: '#15803D',
    },
    endShiftBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#DC2626',
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 8,
    },
    endShiftBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    btnInactive: {
        borderColor: '#E5E7EB',
        backgroundColor: '#F9FAFB',
        opacity: 0.85,
    },
    textInactive: {
        color: '#9CA3AF',
    },
    drawerBalanceInactive: {
        backgroundColor: '#F9FAFB',
        borderColor: '#E5E7EB',
        opacity: 0.85,
    },
    endShiftInactive: {
        backgroundColor: '#F9FAFB',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        opacity: 0.85,
    },
    endShiftTextInactive: {
        color: '#9CA3AF',
        fontWeight: '600',
    },
});

export default CashierShiftBar;
