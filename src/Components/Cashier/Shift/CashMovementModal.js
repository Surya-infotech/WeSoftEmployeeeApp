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
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import theme from '../../../styles/theme';
import { useTranslation } from '../../../context/translation';
import { useShift } from '../../../context/ShiftContext';
import { useCurrency } from '../../../hooks/useCurrency';
import AppToast from '../../Custom/AppToast';

const CashMovementModal = ({ visible, onClose }) => {
    const { getTranslation } = useTranslation();
    const { activeShift, addCashMovement, actionLoading } = useShift();
    const { currencySettings } = useCurrency();

    const [type, setType] = useState('CASH_IN'); // 'CASH_IN' | 'CASH_OUT'
    const [amount, setAmount] = useState('');
    const [reason, setReason] = useState('');
    const [errorMsg, setErrorMsg] = useState('');

    const handleSubmit = async () => {
        setErrorMsg('');
        const numAmt = parseFloat(amount);
        if (isNaN(numAmt) || numAmt <= 0) {
            setErrorMsg(getTranslation('pleaseentervalidamount'));
            return;
        }
        if (!reason.trim()) {
            setErrorMsg(getTranslation('pleasespecifyreason'));
            return;
        }

        const res = await addCashMovement({
            type,
            amount: numAmt,
            reason: reason.trim(),
        });

        if (res.success) {
            setAmount('');
            setReason('');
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
                    <View style={styles.header}>
                        <View style={styles.headerLeft}>
                            <View style={[styles.iconCircle, { backgroundColor: type === 'CASH_IN' ? '#10B981' : '#F59E0B' }]}>
                                <MaterialIcons
                                    name={type === 'CASH_IN' ? 'add-circle-outline' : 'remove-circle-outline'}
                                    size={22}
                                    color="#fff"
                                />
                            </View>
                            <View>
                                <Text style={styles.title}>
                                    {getTranslation('cashinoutmovement')}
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

                    <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
                        {errorMsg ? (
                            <View style={styles.errorBox}>
                                <MaterialIcons name="error-outline" size={16} color={theme.colors.error} />
                                <Text style={styles.errorText}>{errorMsg}</Text>
                            </View>
                        ) : null}

                        {/* Movement Type Toggle */}
                        <Text style={styles.label}>{getTranslation('movementtype')} <Text style={styles.req}>*</Text></Text>
                        <View style={styles.toggleRow}>
                            <TouchableOpacity
                                style={[styles.toggleBtn, type === 'CASH_IN' && styles.toggleActiveCashIn]}
                                onPress={() => setType('CASH_IN')}
                            >
                                <MaterialIcons
                                    name="arrow-downward"
                                    size={16}
                                    color={type === 'CASH_IN' ? '#fff' : '#10B981'}
                                />
                                <Text style={[styles.toggleText, type === 'CASH_IN' && styles.toggleTextActive]}>
                                    {getTranslation('cashinaddtofloat')}
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.toggleBtn, type === 'CASH_OUT' && styles.toggleActiveCashOut]}
                                onPress={() => setType('CASH_OUT')}
                            >
                                <MaterialIcons
                                    name="arrow-upward"
                                    size={16}
                                    color={type === 'CASH_OUT' ? '#fff' : '#EF4444'}
                                />
                                <Text style={[styles.toggleText, type === 'CASH_OUT' && styles.toggleTextActive]}>
                                    {getTranslation('cashoutpayout')}
                                </Text>
                            </TouchableOpacity>
                        </View>

                        {/* Amount */}
                        <Text style={[styles.label, styles.sectionLabelSpacer]}>
                            {getTranslation('amount')} ({currencySettings.currencySymbol || '$'}) <Text style={styles.req}>*</Text>
                        </Text>
                        <View style={styles.inputRow}>
                            <Text style={styles.currencyPrefix}>{currencySettings.currencySymbol || '$'}</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="0.00"
                                placeholderTextColor={theme.colors.placeholder}
                                keyboardType="numeric"
                                value={amount}
                                onChangeText={setAmount}
                            />
                        </View>

                        {/* Reason */}
                        <Text style={[styles.label, styles.sectionLabelSpacer]}>
                            {getTranslation('reason')} <Text style={styles.req}>*</Text>
                        </Text>
                        <TextInput
                            style={[styles.input, styles.textArea]}
                            placeholder={
                                type === 'CASH_IN'
                                    ? (getTranslation('cashinplaceholder'))
                                    : (getTranslation('cashoutplaceholder'))
                            }
                            placeholderTextColor={theme.colors.placeholder}
                            multiline
                            numberOfLines={2}
                            value={reason}
                            onChangeText={setReason}
                        />
                    </ScrollView>

                    <View style={styles.footer}>
                        <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={actionLoading}>
                            <Text style={styles.cancelText}>{getTranslation('cancel')}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.submitBtn, actionLoading && styles.btnDisabled]}
                            onPress={handleSubmit}
                            disabled={actionLoading}
                        >
                            {actionLoading ? (
                                <ActivityIndicator size="small" color="#fff" />
                            ) : (
                                <>
                                    <MaterialIcons name="check" size={18} color="#fff" />
                                    <Text style={styles.submitText}>{getTranslation('recordmovement')}</Text>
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
        maxWidth: 480,
        backgroundColor: '#fff',
        borderRadius: 24,
        overflow: 'hidden',
        maxHeight: '90%',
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
        paddingVertical: 16,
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
        paddingHorizontal: 20,
        paddingVertical: 16,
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
    label: {
        fontSize: 13,
        fontWeight: '600',
        color: '#333',
        marginBottom: 6,
    },
    sectionLabelSpacer: {
        marginTop: 14,
    },
    req: {
        color: theme.colors.error,
    },
    toggleRow: {
        flexDirection: 'row',
        gap: 10,
    },
    toggleBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1.5,
        borderColor: '#E5E7EB',
        backgroundColor: '#F9FAFB',
    },
    toggleActiveCashIn: {
        borderColor: '#10B981',
        backgroundColor: '#10B981',
    },
    toggleActiveCashOut: {
        borderColor: '#EF4444',
        backgroundColor: '#EF4444',
    },
    toggleText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#4B5563',
    },
    toggleTextActive: {
        color: '#fff',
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
        paddingHorizontal: 20,
        borderRadius: 14,
        backgroundColor: theme.colors.primary,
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

export default CashMovementModal;
