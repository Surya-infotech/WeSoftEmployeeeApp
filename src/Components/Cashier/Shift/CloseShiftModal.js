import { useState } from 'react';
import { BlurView } from 'expo-blur';
import {
    Modal,
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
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

const CloseShiftModal = ({ visible, onClose, onBackToSummary }) => {
    const { getTranslation } = useTranslation();
    const { activeShift, activeShiftMetrics, closeShift, actionLoading } = useShift();
    const { currencySettings, formatPrice } = useCurrency();

    const [countedCash, setCountedCash] = useState('');
    const [closingNotes, setClosingNotes] = useState('');
    const [errorMsg, setErrorMsg] = useState('');

    const expectedCash = activeShiftMetrics?.expectedCash ?? activeShift?.expectedCash ?? 0;
    const parsedCountedCash = parseFloat(countedCash) || 0;
    const liveDiscrepancy = Number((parsedCountedCash - expectedCash).toFixed(2));

    const handleCloseShift = async () => {
        setErrorMsg('');
        const counted = parseFloat(countedCash);
        if (isNaN(counted) || counted < 0) {
            setErrorMsg(getTranslation('pleaseentercountedcash'));
            return;
        }

        const res = await closeShift({
            actualCountedCash: counted,
            closingNotes,
        });

        if (res.success) {
            setCountedCash('');
            setClosingNotes('');
            // Shift is closed! ShiftContext switches modal to 'Z_REPORT'
        } else if (res.message) {
            setErrorMsg(res.message);
        }
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={styles.overlay}
            >
                {visible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
                <View style={styles.card}>
                    {/* Header */}
                    <View style={styles.header}>
                        <View style={styles.headerLeft}>
                            <View style={[styles.iconCircle, styles.closeShiftIconCircle]}>
                                <MaterialIcons name="lock" size={22} color="#fff" />
                            </View>
                            <View>
                                <Text style={styles.title}>
                                    {getTranslation('closeshiftandreconcile')}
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
                        keyboardShouldPersistTaps="handled"
                    >
                        {errorMsg ? (
                            <View style={styles.errorBox}>
                                <MaterialIcons name="error-outline" size={16} color={theme.colors.error} />
                                <Text style={styles.errorText}>{errorMsg}</Text>
                            </View>
                        ) : null}

                        {/* Live Reconciliation Card */}
                        <View style={styles.reconCard}>
                            <View style={styles.reconRow}>
                                <Text style={styles.reconLabel}>{getTranslation('operator')}:</Text>
                                <Text style={styles.reconVal}>{activeShift?.openedByEmployeeName || getTranslation('cashier')}</Text>
                            </View>

                            <View style={styles.reconRow}>
                                <Text style={styles.reconLabel}>{getTranslation('expectedcashindrawer')}:</Text>
                                <Text style={[styles.reconVal, styles.boldText]}>{formatPrice(expectedCash)}</Text>
                            </View>

                            <View style={styles.reconRow}>
                                <Text style={styles.reconLabel}>{getTranslation('actualcountedcashlabel')}:</Text>
                                <Text style={[styles.reconVal, styles.actualCashVal]}>
                                    {formatPrice(parsedCountedCash)}
                                </Text>
                            </View>

                            <View style={styles.reconDivider} />

                            <View style={styles.reconRow}>
                                <Text style={[styles.reconLabel, styles.boldText]}>
                                    {getTranslation('discrepancy')}:
                                </Text>
                                <View
                                    style={[
                                        styles.discrepancyBadge,
                                        liveDiscrepancy === 0
                                            ? styles.badgeBalanced
                                            : liveDiscrepancy > 0
                                            ? styles.badgeSurplus
                                            : styles.badgeShort,
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.discrepancyText,
                                            liveDiscrepancy === 0
                                                ? styles.textBalanced
                                                : liveDiscrepancy > 0
                                                ? styles.textSurplus
                                                : styles.textShort,
                                        ]}
                                    >
                                        {liveDiscrepancy === 0 && `${getTranslation('balanced')} (${formatPrice(0)})`}
                                        {liveDiscrepancy > 0 && `+${formatPrice(liveDiscrepancy)} (${getTranslation('oversurplus')})`}
                                        {liveDiscrepancy < 0 && `-${formatPrice(Math.abs(liveDiscrepancy))} (${getTranslation('shortdeficit')})`}
                                    </Text>
                                </View>
                            </View>
                        </View>

                        {/* Counted Cash Input */}
                        <Text style={styles.label}>
                            {getTranslation('actualcountedcash')} ({currencySettings.currencySymbol || '$'}){' '}
                            <Text style={styles.req}>*</Text>
                        </Text>
                        <View style={styles.inputRow}>
                            <Text style={styles.currencyPrefix}>{currencySettings.currencySymbol || '$'}</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="0.00"
                                placeholderTextColor={theme.colors.placeholder}
                                keyboardType="numeric"
                                autoFocus
                                value={countedCash}
                                onChangeText={setCountedCash}
                            />
                        </View>
                        <Text style={styles.helpText}>
                            {getTranslation('countedcashhelp')}
                        </Text>

                        {/* Closing Notes */}
                        <Text style={[styles.label, styles.notesLabelSpacer]}>
                            {getTranslation('closingnotes')} ({getTranslation('optional')})
                        </Text>
                        <TextInput
                            style={[styles.input, styles.textArea]}
                            placeholder={getTranslation('closingnotesplaceholder')}
                            placeholderTextColor={theme.colors.placeholder}
                            multiline
                            numberOfLines={2}
                            value={closingNotes}
                            onChangeText={setClosingNotes}
                        />
                    </ScrollView>

                    {/* Footer */}
                    <View style={styles.footer}>
                        <TouchableOpacity style={styles.cancelBtn} onPress={onBackToSummary || onClose} disabled={actionLoading}>
                            <Text style={styles.cancelText}>{getTranslation('back')}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.submitBtn, actionLoading && styles.btnDisabled]}
                            onPress={handleCloseShift}
                            disabled={actionLoading}
                        >
                            {actionLoading ? (
                                <ActivityIndicator size="small" color="#fff" />
                            ) : (
                                <>
                                    <MaterialIcons name="lock" size={18} color="#fff" />
                                    <Text style={styles.submitText}>
                                        {getTranslation('closeshiftandgeneratezreport')}
                                    </Text>
                                </>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>
            </KeyboardAvoidingView>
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
        maxWidth: 500,
        backgroundColor: '#fff',
        borderRadius: 24,
        overflow: 'hidden',
        height: Math.min(SCREEN_HEIGHT * 0.82, 580),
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
        paddingHorizontal: 20,
        paddingTop: 14,
        paddingBottom: 40,
        flexGrow: 1,
    },
    errorBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FEE2E2',
        padding: 10,
        borderRadius: 8,
        marginBottom: 12,
    },
    errorText: {
        color: theme.colors.error,
        fontSize: 12,
        flex: 1,
    },
    reconCard: {
        backgroundColor: '#F9FAFB',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        borderRadius: 12,
        padding: 14,
        marginBottom: 16,
    },
    reconRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 4,
    },
    reconLabel: {
        fontSize: 13,
        color: '#4B5563',
    },
    reconVal: {
        fontSize: 13,
        color: '#111',
    },
    closeShiftIconCircle: {
        backgroundColor: '#DC2626',
    },
    boldText: {
        fontWeight: '700',
    },
    actualCashVal: {
        fontWeight: '700',
        color: theme.colors.primary,
    },
    notesLabelSpacer: {
        marginTop: 14,
    },
    reconDivider: {
        height: 1,
        backgroundColor: '#E5E7EB',
        marginVertical: 8,
    },
    discrepancyBadge: {
        paddingVertical: 4,
        paddingHorizontal: 10,
        borderRadius: 20,
    },
    badgeBalanced: {
        backgroundColor: '#DCFCE7',
    },
    badgeSurplus: {
        backgroundColor: '#DBEAFE',
    },
    badgeShort: {
        backgroundColor: '#FEE2E2',
    },
    discrepancyText: {
        fontSize: 12,
        fontWeight: '700',
    },
    textBalanced: {
        color: '#166534',
    },
    textSurplus: {
        color: '#1E40AF',
    },
    textShort: {
        color: '#991B1B',
    },
    label: {
        fontSize: 13,
        fontWeight: '600',
        color: '#333',
        marginBottom: 6,
    },
    req: {
        color: theme.colors.error,
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#ddd',
        borderRadius: 10,
        paddingHorizontal: 12,
        backgroundColor: '#FAFAFA',
    },
    currencyPrefix: {
        fontSize: 16,
        fontWeight: '700',
        color: theme.colors.primary,
        marginRight: 6,
    },
    input: {
        flex: 1,
        fontSize: 15,
        color: '#111',
        paddingVertical: 10,
    },
    textArea: {
        borderWidth: 1,
        borderColor: '#ddd',
        borderRadius: 10,
        padding: 12,
        backgroundColor: '#FAFAFA',
        textAlignVertical: 'top',
        minHeight: 60,
    },
    helpText: {
        fontSize: 11,
        color: '#888',
        marginTop: 4,
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 14,
        borderTopWidth: 1,
        borderTopColor: '#f0f0f0',
        gap: 10,
    },
    cancelBtn: {
        paddingVertical: 12,
        paddingHorizontal: 18,
        borderRadius: 14,
        backgroundColor: '#F3F4F6',
        borderWidth: 1.5,
        borderColor: '#E5E7EB',
    },
    cancelText: {
        fontSize: 14,
        color: '#374151',
        fontWeight: '700',
    },
    submitBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 12,
        paddingHorizontal: 18,
        borderRadius: 14,
        backgroundColor: '#DC2626',
    },
    btnDisabled: {
        opacity: 0.6,
    },
    submitText: {
        fontSize: 13,
        color: '#fff',
        fontWeight: '700',
    },
});

export default CloseShiftModal;
