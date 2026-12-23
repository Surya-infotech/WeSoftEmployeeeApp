import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from '../../../context/translation';
import { useCurrency } from '../../../hooks/useCurrency';
import theme from '../../../styles/theme';
import { showToast } from '../Toast';
import {
    checkEmployeeGiftCardBalance,
    extractGiftCardQrToken,
} from '../../../utils/giftCardService';

const roundMoney = (v) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100;

const GiftCardCheckoutCard = ({
    backendUrl,
    ownerId,
    branchId,
    giftCardsEnabled = false,
    grossDue = 0,
    appliedGiftCards = [],
    onChangeGiftCards,
    disabled = false,
}) => {
    const { getTranslation } = useTranslation();
    const { formatPrice } = useCurrency();
    const [checking, setChecking] = useState(false);
    const [scannerVisible, setScannerVisible] = useState(false);
    const [permission, requestPermission] = useCameraPermissions();
    const scanLockRef = useRef(false);

    const gcTotal = useMemo(
        () => roundMoney(appliedGiftCards.reduce((s, c) => s + Math.max(0, Number(c.amount || 0)), 0)),
        [appliedGiftCards]
    );
    const afterGc = roundMoney(Math.max(0, Number(grossDue || 0) - gcTotal));

    if (!giftCardsEnabled) return null;

    const handleLookupAndAdd = async (scannedRaw) => {
        const qrToken = extractGiftCardQrToken(scannedRaw);
        if (!qrToken) {
            showToast('error', getTranslation('error'), getTranslation('invalidqrcode'));
            return;
        }
        setChecking(true);
        try {
            const { ok, data } = await checkEmployeeGiftCardBalance({
                backendUrl,
                ownerId,
                branchId,
                qrToken,
            });
            const gc = data?.giftCard;
            const gcStatus = String(gc?.status || 'active').trim().toLowerCase();
            if (!ok || data?.valid === false || !gc || gcStatus !== 'active') {
                showToast(
                    'error',
                    getTranslation('error'),
                    data?.message || (gcStatus !== 'active' ? getTranslation(gcStatus) : getTranslation('servererror'))
                );
                return;
            }
            const avail = Number(gc.currentBalance || 0);
            if (avail <= 0) {
                showToast('error', getTranslation('error'), getTranslation('gczerobalance'));
                return;
            }
            if (appliedGiftCards.some((x) => Number(x.giftCardId) === Number(gc.giftCardId))) {
                showToast('info', getTranslation('error'), getTranslation('gcalreadyapplied'));
                return;
            }
            onChangeGiftCards?.([
                ...appliedGiftCards,
                {
                    giftCardId: gc.giftCardId,
                    maskedCode: gc.maskedCode,
                    qrToken,
                    availableBalance: avail,
                    amount: roundMoney(Math.min(avail, afterGc)),
                },
            ]);
        } finally {
            setChecking(false);
        }
    };

    const handleCardAmountChange = (giftCardId, rawAmount) => {
        const numeric = Math.max(0, Number(String(rawAmount || '').replace(/[^0-9.]/g, '') || 0));
        const otherGc = appliedGiftCards
            .filter((c) => Number(c.giftCardId) !== Number(giftCardId))
            .reduce((s, c) => s + Math.max(0, Number(c.amount || 0)), 0);
        const maxRemaining = Math.max(0, Number(grossDue || 0) - otherGc);
        onChangeGiftCards?.(
            appliedGiftCards.map((c) => {
                if (Number(c.giftCardId) !== Number(giftCardId)) return c;
                const cap = Math.min(Number(c.availableBalance || 0), maxRemaining);
                return { ...c, amount: roundMoney(Math.min(numeric, cap)) };
            })
        );
    };

    const handleOpenQrScan = async () => {
        if (!permission?.granted) {
            const res = await requestPermission();
            if (!res?.granted) {
                showToast('error', getTranslation('error'), getTranslation('noaccessforcamerapermission'));
                return;
            }
        }
        scanLockRef.current = false;
        setScannerVisible(true);
    };

    return (
        <View style={styles.container}>
            <View style={styles.headerRow}>
                <MaterialIcons name="card-giftcard" size={18} color={theme.colors.primary} />
                <Text style={styles.title}>{getTranslation('giftcards')}</Text>
            </View>

            <TouchableOpacity
                style={[styles.scanQrBtn, (disabled || checking || afterGc <= 0) && styles.scanQrBtnDisabled]}
                onPress={handleOpenQrScan}
                disabled={disabled || checking || afterGc <= 0}
            >
                {checking ? (
                    <ActivityIndicator size="small" color={theme.colors.primary} />
                ) : (
                    <>
                        <MaterialIcons name="qr-code-scanner" size={20} color={theme.colors.primary} />
                        <Text style={styles.scanQrText}>{getTranslation('scanqrcode')}</Text>
                    </>
                )}
            </TouchableOpacity>

            {appliedGiftCards.map((gc) => (
                <View key={gc.giftCardId} style={styles.chipRow}>
                    <View style={styles.flexOne}>
                        <Text style={styles.chipCodeText}>
                            {gc.maskedCode} ({formatPrice(gc.availableBalance)})
                        </Text>
                    </View>
                    <View style={styles.chipActionsRow}>
                        <TextInput
                            style={styles.amountInput}
                            keyboardType="decimal-pad"
                            value={String(gc.amount ?? '')}
                            onChangeText={(val) => handleCardAmountChange(gc.giftCardId, val)}
                            editable={!disabled}
                        />
                        <TouchableOpacity
                            onPress={() =>
                                onChangeGiftCards?.(appliedGiftCards.filter((c) => Number(c.giftCardId) !== Number(gc.giftCardId)))
                            }
                        >
                            <MaterialIcons name="close" size={18} color="#dc2626" />
                        </TouchableOpacity>
                    </View>
                </View>
            ))}

            {gcTotal > 0 && (
                <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>{getTranslation('posremainingtopay')}</Text>
                    <Text style={styles.summaryValue}>{formatPrice(afterGc)}</Text>
                </View>
            )}

            <Modal visible={scannerVisible} animationType="slide">
                <SafeAreaView style={styles.scannerSafeArea}>
                    <View style={styles.scannerHeader}>
                        <Text style={styles.scannerTitle}>
                            {getTranslation('scanqrcode')}
                        </Text>
                        <TouchableOpacity onPress={() => setScannerVisible(false)}>
                            <MaterialIcons name="close" size={26} color="#fff" />
                        </TouchableOpacity>
                    </View>
                    <CameraView
                        style={styles.flexOne}
                        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                        onBarcodeScanned={({ data }) => {
                            if (scanLockRef.current || !data) return;
                            scanLockRef.current = true;
                            setScannerVisible(false);
                            handleLookupAndAdd(String(data).trim());
                        }}
                    />
                </SafeAreaView>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 12,
        gap: 8,
    },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    title: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
    scanQrBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: theme.colors.primary,
        borderRadius: 8,
        paddingVertical: 10,
        paddingHorizontal: 12,
        backgroundColor: '#f8fafc',
    },
    scanQrBtnDisabled: {
        opacity: 0.55,
    },
    scanQrText: {
        color: theme.colors.primary,
        fontWeight: '700',
        fontSize: 13.5,
    },
    chipRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc', padding: 8, borderRadius: 8, gap: 8 },
    flexOne: { flex: 1 },
    chipCodeText: { fontWeight: '700', fontSize: 13 },
    chipActionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    scannerSafeArea: { flex: 1, backgroundColor: '#000' },
    scannerHeader: { padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    scannerTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
    amountInput: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, fontSize: 12.5, fontWeight: '700', minWidth: 68, textAlign: 'right', backgroundColor: '#fff' },
    summaryRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#e2e8f0', paddingTop: 6 },
    summaryLabel: { fontWeight: '700', color: theme.colors.primary, fontSize: 13.5 },
    summaryValue: { fontWeight: '800', color: theme.colors.primary, fontSize: 13.5 },
});

export default GiftCardCheckoutCard;
