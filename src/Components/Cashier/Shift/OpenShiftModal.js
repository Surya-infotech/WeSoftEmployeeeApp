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

const OpenShiftModal = ({ visible, onClose }) => {
    const { getTranslation } = useTranslation();
    const { selectedStation, openShift, actionLoading } = useShift();
    const { currencySettings } = useCurrency();

    const [openingFloat, setOpeningFloat] = useState('');
    const [openingNotes, setOpeningNotes] = useState('');
    const [errorMsg, setErrorMsg] = useState('');

    const handleOpenShift = async () => {
        setErrorMsg('');
        const floatVal = openingFloat === '' ? 0 : parseFloat(openingFloat);
        if (isNaN(floatVal) || floatVal < 0) {
            setErrorMsg(getTranslation('pleaseentervalidopeningfloat'));
            return;
        }

        const res = await openShift({
            openingFloat: floatVal,
            openingNotes,
        });

        if (res.success) {
            setOpeningFloat('');
            setOpeningNotes('');
            onClose();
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
                            <View style={styles.iconCircle}>
                                <MaterialIcons name="point-of-sale" size={22} color="#fff" />
                            </View>
                            <View>
                                <Text style={styles.title}>
                                    {getTranslation('openregistershift')}
                                </Text>
                                <Text style={styles.subtitle}>
                                    {selectedStation?.posstationname || getTranslation('posstation')}
                                    {selectedStation?.stationcode ? ` [${selectedStation.stationcode}]` : ''}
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

                        <Text style={styles.label}>
                            {getTranslation('openingfloat')} ({currencySettings.currencySymbol || '$'}){' '}
                            <Text style={styles.req}>*</Text>
                        </Text>
                        <View style={styles.inputRow}>
                            <Text style={styles.currencyPrefix}>{currencySettings.currencySymbol || '$'}</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="0.00"
                                placeholderTextColor={theme.colors.placeholder}
                                keyboardType="numeric"
                                value={openingFloat}
                                onChangeText={setOpeningFloat}
                            />
                        </View>
                        <Text style={styles.helpText}>
                            {getTranslation('openingfloathelp')}
                        </Text>

                        <Text style={[styles.label, styles.notesLabelSpacer]}>
                            {getTranslation('openingnotes')} ({getTranslation('optional')})
                        </Text>
                        <TextInput
                            style={[styles.input, styles.textArea]}
                            placeholder={getTranslation('openingnotesplaceholder')}
                            placeholderTextColor={theme.colors.placeholder}
                            multiline
                            numberOfLines={3}
                            value={openingNotes}
                            onChangeText={setOpeningNotes}
                        />
                    </ScrollView>

                    <View style={styles.footer}>
                        <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={actionLoading}>
                            <Text style={styles.cancelText}>{getTranslation('cancel')}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.submitBtn, actionLoading && styles.btnDisabled]}
                            onPress={handleOpenShift}
                            disabled={actionLoading}
                        >
                            {actionLoading ? (
                                <ActivityIndicator size="small" color="#fff" />
                            ) : (
                                <>
                                    <MaterialIcons name="lock-open" size={18} color="#fff" />
                                    <Text style={styles.submitText}>{getTranslation('openshift')}</Text>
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
        backgroundColor: theme.colors.primary,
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
    notesLabelSpacer: {
        marginTop: 16,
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
        minHeight: 70,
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

export default OpenShiftModal;
