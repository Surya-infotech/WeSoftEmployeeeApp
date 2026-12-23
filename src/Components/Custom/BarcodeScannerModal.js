import { CameraView, useCameraPermissions } from 'expo-camera';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import { normalizeBarcodeCode } from '../../utils/barcodeLookupHelper';

const BARCODE_SCANNER_TYPES = [
  'ean13',
  'ean8',
  'upc_a',
  'upc_e',
  'code128',
  'code39',
  'itf14',
  'qr',
];

const DEBOUNCE_LOCK_MS = 1200;

/**
 * Reusable Camera Barcode Scanner modal following QRScannerScreen expo-camera lifecycle.
 * Includes 1200ms debounce lock, Continuous Scan toggle with bottom status pill, Torch toggle,
 * and manual/HID fallback entry.
 */
const BarcodeScannerModal = ({
  visible,
  onClose,
  onBarcodeDetected,
  initialContinuous = false,
}) => {
  const { getTranslation } = useTranslation();
  const [permission, requestPermission, getCameraPermissions] = useCameraPermissions();
  const [isPermissionReady, setIsPermissionReady] = useState(false);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [layoutSize, setLayoutSize] = useState(null);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [continuousScan, setContinuousScan] = useState(initialContinuous);
  const [manualCode, setManualCode] = useState('');
  const [statusPill, setStatusPill] = useState(null); // { type: 'added' | 'addon' | 'error', text: string }

  const lastScanRef = useRef({ code: '', time: 0 });
  const processingRef = useRef(false);
  const continuousRef = useRef(continuousScan);
  continuousRef.current = continuousScan;

  useEffect(() => {
    if (!visible) {
      setIsCameraReady(false);
      setTorchEnabled(false);
      setManualCode('');
      setStatusPill(null);
      processingRef.current = false;
      lastScanRef.current = { code: '', time: 0 };
      return undefined;
    }

    let cancelled = false;
    setIsCameraReady(false);
    setStatusPill(null);
    setManualCode('');
    processingRef.current = false;
    lastScanRef.current = { code: '', time: 0 };

    const readyFallback = setTimeout(() => {
      if (!cancelled) setIsCameraReady(true);
    }, 1000);

    (async () => {
      try {
        const current = await getCameraPermissions();
        if (cancelled) return;
        if (!current.granted) {
          await requestPermission();
        }
      } catch (err) {
        console.log('Camera permission prompt failed:', err);
      } finally {
        if (!cancelled) setIsPermissionReady(true);
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(readyFallback);
      setIsCameraReady(false);
    };
  }, [visible, getCameraPermissions, requestPermission]);

  const cameraStyle = useMemo(() => {
    if (layoutSize) {
      return { width: layoutSize.width, height: layoutSize.height };
    }
    return styles.cameraFallback;
  }, [layoutSize]);

  const handleLayout = useCallback((event) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setLayoutSize({ width, height });
    }
  }, []);

  const openSettings = useCallback(() => {
    if (Platform.OS === 'ios') {
      Linking.openURL('app-settings:');
    } else {
      Linking.openSettings();
    }
  }, []);

  const handleResolvedCode = useCallback(
    async (rawCode) => {
      const clean = normalizeBarcodeCode(rawCode);
      if (!clean || processingRef.current) return;

      const now = Date.now();
      if (
        clean === lastScanRef.current.code &&
        now - lastScanRef.current.time < DEBOUNCE_LOCK_MS
      ) {
        return;
      }

      lastScanRef.current = { code: clean, time: now };
      processingRef.current = true;

      try {
        const res = await onBarcodeDetected?.(clean, {
          continuous: continuousRef.current,
        });

        if (res?.message) {
          setStatusPill({
            type: res.status === 'not_found' || res.status === 'error' ? 'error' : 'success',
            text: res.message,
          });
        }

        if (!continuousRef.current) {
          onClose?.();
        } else if (res?.status === 'addon') {
          // Close scanner sheet cleanly so addon bottom sheet is immediately visible
          onClose?.();
        }
      } finally {
        processingRef.current = false;
      }
    },
    [onBarcodeDetected, onClose],
  );

  const handleBarCodeScanned = useCallback(
    ({ data }) => {
      if (!data || processingRef.current) return;
      handleResolvedCode(data);
    },
    [handleResolvedCode],
  );

  const handleManualSubmit = useCallback(() => {
    const clean = normalizeBarcodeCode(manualCode);
    if (!clean) return;
    setManualCode('');
    handleResolvedCode(clean);
  }, [manualCode, handleResolvedCode]);

  const renderCameraSection = () => {
    if (!permission || (!isPermissionReady && !permission.granted)) {
      return (
        <View style={styles.permissionContainer}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={styles.permissionMessage}>{getTranslation('requestingcamerapermission')}</Text>
        </View>
      );
    }

    if (!permission.granted) {
      return (
        <View style={styles.permissionContainer}>
          <View style={styles.permissionIconWrap}>
            <MaterialIcons name="qr-code-scanner" size={44} color={theme.colors.primary} />
          </View>
          <Text style={styles.permissionTitle}>{getTranslation('camerapermission')}</Text>
          <Text style={styles.permissionMessage}>{getTranslation('noaccessforcamerapermission')}</Text>
          <TouchableOpacity style={styles.settingsBtn} onPress={openSettings}>
            <Text style={styles.settingsBtnText}>{getTranslation('settings')}</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <View style={styles.cameraWrap} onLayout={handleLayout} collapsable={false}>
        <CameraView
          facing="back"
          enableTorch={torchEnabled}
          onCameraReady={() => setIsCameraReady(true)}
          onMountError={(e) => console.log('Barcode camera mount error:', e?.message)}
          onBarcodeScanned={handleBarCodeScanned}
          barcodeScannerSettings={{ barcodeTypes: BARCODE_SCANNER_TYPES }}
          style={cameraStyle}
        />

        {!isCameraReady && (
          <View style={styles.cameraLoadingOverlay} pointerEvents="none">
            <ActivityIndicator size="large" color={theme.colors.primary} />
          </View>
        )}

        {/* Scan Target Reticle */}
        <View style={styles.reticleOverlay} pointerEvents="none">
          <View style={styles.reticleBox} />
          <Text style={styles.reticleHint}>{getTranslation('camerascanhint')}</Text>
        </View>

        {/* Continuous Scan Floating Status Pill */}
        {statusPill ? (
          <View
            style={[
              styles.floatingPill,
              statusPill.type === 'error' ? styles.floatingPillError : styles.floatingPillSuccess,
            ]}
            pointerEvents="none"
          >
            <MaterialIcons
              name={statusPill.type === 'error' ? 'error-outline' : 'check-circle'}
              size={18}
              color="#FFFFFF"
            />
            <Text style={styles.floatingPillText} numberOfLines={2}>
              {statusPill.text}
            </Text>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="fullScreen"
    >
      <SafeAreaView style={styles.modalContainer} edges={['top', 'bottom']}>
        {/* Top Scanner Header */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={onClose}
            style={styles.headerIconBtn}
            accessibilityLabel={getTranslation('close')}
          >
            <MaterialIcons name="close" size={24} color={theme.colors.textDark} />
          </TouchableOpacity>

          <Text style={styles.headerTitle} numberOfLines={1}>
            {getTranslation('scanbarcode')}
          </Text>

          <TouchableOpacity
            onPress={() => setTorchEnabled((prev) => !prev)}
            style={[styles.headerIconBtn, torchEnabled && styles.headerIconBtnActive]}
            accessibilityLabel={getTranslation('flashlight')}
          >
            <MaterialIcons
              name={torchEnabled ? 'flash-on' : 'flash-off'}
              size={22}
              color={torchEnabled ? '#FFFFFF' : theme.colors.textDark}
            />
          </TouchableOpacity>
        </View>

        {/* Camera Viewport */}
        <View style={styles.body}>{renderCameraSection()}</View>

        {/* Bottom Controls: Continuous Scan + Manual/HID fallback */}
        <View style={styles.footer}>
          <View style={styles.continuousRow}>
            <View style={styles.continuousTextWrap}>
              <Text style={styles.continuousLabel}>{getTranslation('continuousscan')}</Text>
              <Text style={styles.continuousSub}>{getTranslation('continuousscanhint')}</Text>
            </View>
            <Switch
              value={continuousScan}
              onValueChange={setContinuousScan}
              trackColor={{ false: '#CBD5E1', true: theme.colors.primaryLight }}
              thumbColor={continuousScan ? theme.colors.accent : '#F8FAFC'}
            />
          </View>

          <View style={styles.manualRow}>
            <TextInput
              style={styles.manualInput}
              placeholder={getTranslation('enterorscanbarcode')}
              placeholderTextColor={theme.colors.placeholder}
              value={manualCode}
              onChangeText={setManualCode}
              onSubmitEditing={handleManualSubmit}
              returnKeyType="done"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity
              style={styles.manualAddBtn}
              onPress={handleManualSubmit}
              activeOpacity={0.85}
            >
              <Text style={styles.manualAddBtnText}>{getTranslation('add')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.card,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.backgroundGray,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconBtnActive: {
    backgroundColor: theme.colors.accent,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
    color: theme.colors.textDark,
    marginHorizontal: 8,
  },
  body: {
    flex: 1,
    backgroundColor: '#000000',
    overflow: 'hidden',
  },
  cameraWrap: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#000000',
  },
  cameraFallback: {
    flex: 1,
    width: '100%',
  },
  cameraLoadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 2,
  },
  reticleOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  reticleBox: {
    width: 240,
    height: 150,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#4ADE80',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  reticleHint: {
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.62)',
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  floatingPill: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    ...theme.shadows.medium,
  },
  floatingPillSuccess: {
    backgroundColor: 'rgba(21, 128, 61, 0.94)',
  },
  floatingPillError: {
    backgroundColor: 'rgba(185, 28, 28, 0.94)',
  },
  floatingPillText: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.backgroundLight,
    paddingHorizontal: 24,
  },
  permissionIconWrap: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: 'rgba(138, 177, 125, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  permissionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.colors.textPrimary,
    textAlign: 'center',
    marginBottom: 8,
  },
  permissionMessage: {
    fontSize: 14,
    color: theme.colors.textTertiary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
  },
  settingsBtn: {
    backgroundColor: theme.colors.primary,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 10,
  },
  settingsBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  footer: {
    backgroundColor: theme.colors.card,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
    gap: 10,
  },
  continuousRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  continuousTextWrap: {
    flex: 1,
  },
  continuousLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.textDark,
  },
  continuousSub: {
    fontSize: 11.5,
    color: theme.colors.textTertiary,
    marginTop: 1,
  },
  manualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  manualInput: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    backgroundColor: theme.colors.backgroundGray,
    paddingHorizontal: 12,
    fontSize: 14,
    color: theme.colors.textDark,
  },
  manualAddBtn: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: theme.colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  manualAddBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});

export default BarcodeScannerModal;
