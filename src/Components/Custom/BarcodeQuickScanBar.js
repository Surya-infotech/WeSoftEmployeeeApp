import Constants from 'expo-constants';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { showToast } from './Toast';
import BarcodeScannerModal from './BarcodeScannerModal';
import WeightEntryModal from './WeightEntryModal';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import { addItemToCart } from '../../utils/cartService';
import { formatScaleWeightValue } from '../../utils/scaleBarcodeParser';
import {
  buildBarcodeIndexMap,
  normalizeBarcodeCode,
  processScannedBarcodeToCart,
} from '../../utils/barcodeLookupHelper';

/**
 * Shared Barcode Quick-Scan Toolbar + Bluetooth HID "Laser Mode" input + Camera Scanner trigger.
 * Used in CashierMenuBrowsePanel (Cashier & Waiter), CashierCartScreen, and Waiter CartScreen.
 */
const BarcodeQuickScanBar = ({
  menuItems = [],
  ownerId,
  branchId,
  posPayload = null,
  selectedOrderType = null,
  onRequireAddons,
  onCartChanged,
  searchQuery,
  onSearchQueryChange,
  compact = false,
}) => {
  const { getTranslation } = useTranslation();
  const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL || '';
  const inputRef = useRef(null);
  const refocusTimerRef = useRef(null);

  const [internalQuery, setInternalQuery] = useState('');
  const [laserMode, setLaserMode] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [weightPromptItem, setWeightPromptItem] = useState(null);

  const isControlled = typeof searchQuery === 'string' && typeof onSearchQueryChange === 'function';
  const queryValue = isControlled ? searchQuery : internalQuery;
  const setQueryValue = useCallback(
    (next) => {
      if (isControlled) {
        onSearchQueryChange(next);
      } else {
        setInternalQuery(next);
      }
    },
    [isControlled, onSearchQueryChange],
  );

  const barcodeIndexMap = useMemo(
    () => buildBarcodeIndexMap(menuItems, posPayload?.scaleBarcodeConfig),
    [menuItems, posPayload?.scaleBarcodeConfig],
  );

  const scheduleLaserRefocus = useCallback(() => {
    if (!laserMode || scannerOpen) return;
    if (refocusTimerRef.current) clearTimeout(refocusTimerRef.current);
    refocusTimerRef.current = setTimeout(() => {
      inputRef.current?.focus?.();
    }, 90);
  }, [laserMode, scannerOpen]);

  useEffect(() => {
    if (laserMode && !scannerOpen) {
      scheduleLaserRefocus();
    }
    return () => {
      if (refocusTimerRef.current) clearTimeout(refocusTimerRef.current);
    };
  }, [laserMode, scannerOpen, scheduleLaserRefocus]);

  const handleProcessBarcode = useCallback(
    async (rawCode, { suppressToast = false } = {}) => {
      const clean = normalizeBarcodeCode(rawCode);
      if (!clean) return null;

      const result = await processScannedBarcodeToCart({
        rawCode: clean,
        barcodeIndexMap,
        backendUrl: BACKEND_URL,
        ownerId,
        branchId,
        posPayload,
        selectedOrderType,
        onRequireAddons: (itemWithPack) => {
          setLaserMode(false);
          onRequireAddons?.(itemWithPack);
        },
        onRequireWeight: (weightedItem) => {
          setLaserMode(false);
          setScannerOpen(false);
          setWeightPromptItem(weightedItem);
        },
        showToast,
        getTranslation,
        eventEmitter: global.eventEmitter,
        suppressToast,
      });

      if (result?.status === 'added') {
        onCartChanged?.();
      }
      return result;
    },
    [
      BACKEND_URL,
      barcodeIndexMap,
      branchId,
      getTranslation,
      onCartChanged,
      onRequireAddons,
      ownerId,
      posPayload,
      selectedOrderType,
    ],
  );

  const handleSubmitScanInput = useCallback(async () => {
    const clean = normalizeBarcodeCode(queryValue);
    if (!clean) {
      scheduleLaserRefocus();
      return;
    }
    setQueryValue('');
    await handleProcessBarcode(clean);
    scheduleLaserRefocus();
  }, [queryValue, setQueryValue, handleProcessBarcode, scheduleLaserRefocus]);

  const toggleLaserMode = useCallback(() => {
    setLaserMode((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => inputRef.current?.focus?.(), 60);
      }
      return next;
    });
  }, []);

  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      <View style={[styles.inputBox, laserMode && styles.inputBoxLaser]}>
        <MaterialIcons
          name={laserMode ? 'qr-code-2' : 'search'}
          size={19}
          color={laserMode ? theme.colors.accent : theme.colors.textTertiary}
        />
        <TextInput
          ref={inputRef}
          style={styles.input}
          value={queryValue}
          onChangeText={setQueryValue}
          onSubmitEditing={handleSubmitScanInput}
          onBlur={scheduleLaserRefocus}
          blurOnSubmit={!laserMode}
          showSoftInputOnFocus={!laserMode}
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={
            laserMode
              ? getTranslation('hidlasermodeplaceholder')
              : compact
                ? getTranslation('enterorscanbarcode')
                : getTranslation('scanorsearchbarcode')
          }
          placeholderTextColor={theme.colors.placeholder}
        />
        {queryValue.length > 0 ? (
          <TouchableOpacity
            onPress={() => {
              setQueryValue('');
              scheduleLaserRefocus();
            }}
            style={styles.clearBtn}
            accessibilityLabel={getTranslation('clear')}
          >
            <MaterialIcons name="close" size={16} color={theme.colors.textTertiary} />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Bluetooth HID Laser Mode Toggle Pill */}
      <TouchableOpacity
        activeOpacity={0.82}
        onPress={toggleLaserMode}
        style={[styles.laserPill, laserMode && styles.laserPillActive]}
        accessibilityLabel={getTranslation('lasermode')}
      >
        <View style={[styles.laserDot, laserMode && styles.laserDotActive]} />
        <Text style={[styles.laserPillText, laserMode && styles.laserPillTextActive]} numberOfLines={1}>
          {getTranslation('lasermode')}
        </Text>
      </TouchableOpacity>

      {/* Camera Barcode Scanner Button */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => setScannerOpen(true)}
        style={styles.cameraBtn}
        accessibilityLabel={getTranslation('scanbarcode')}
      >
        <MaterialIcons name="qr-code-scanner" size={20} color="#FFFFFF" />
      </TouchableOpacity>

      <BarcodeScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onBarcodeDetected={(code, meta) =>
          handleProcessBarcode(code, { suppressToast: Boolean(meta?.continuous) })
        }
      />

      <WeightEntryModal
        visible={Boolean(weightPromptItem)}
        item={weightPromptItem}
        onClose={() => setWeightPromptItem(null)}
        onConfirm={async (netWeight) => {
          const targetItem = weightPromptItem;
          setWeightPromptItem(null);
          if (!targetItem) return;
          if (Array.isArray(targetItem.addons) && targetItem.addons.length > 0 && typeof onRequireAddons === 'function') {
            onRequireAddons({
              ...targetItem,
              pricingMode: 'weight',
              packQty: netWeight,
              scannedBarcode: '',
              scaleEmbeddedPrice: null,
            });
            return;
          }
          const res = await addItemToCart(
            { ...targetItem, pricingMode: 'weight' },
            {
              addons: targetItem.addons || [],
              image: targetItem.image || targetItem.imageUrl,
              description: targetItem.description,
              quantity: netWeight,
              eventEmitter: global.eventEmitter,
            },
          );
          if (res?.success) {
            onCartChanged?.();
            showToast(
              'success',
              getTranslation('success'),
              `${getTranslation('added')}: ${targetItem.name} (${formatScaleWeightValue(netWeight, targetItem.weightUnit)})`,
            );
          }
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: theme.colors.card,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  containerCompact: {
    borderRadius: theme.borderRadius.lg,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    marginBottom: theme.spacing.sm,
    ...theme.shadows.small,
  },
  inputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    backgroundColor: theme.colors.backgroundGray,
  },
  inputBoxLaser: {
    borderColor: theme.colors.accent,
    backgroundColor: '#ECFDF5',
  },
  input: {
    flex: 1,
    fontSize: 13,
    color: theme.colors.textDark,
    paddingVertical: 0,
  },
  clearBtn: {
    padding: 2,
  },
  laserPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 38,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    backgroundColor: theme.colors.backgroundGray,
  },
  laserPillActive: {
    borderColor: theme.colors.accent,
    backgroundColor: '#DCFCE7',
  },
  laserDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#94A3B8',
  },
  laserDotActive: {
    backgroundColor: '#16A34A',
  },
  laserPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.textTertiary,
  },
  laserPillTextActive: {
    color: '#15803D',
  },
  cameraBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: theme.colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    ...theme.shadows.small,
  },
});

export default BarcodeQuickScanBar;
