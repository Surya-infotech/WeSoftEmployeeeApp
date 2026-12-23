import { useEffect, useState } from 'react';
import { BlurView } from 'expo-blur';
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import { formatScaleWeightValue } from '../../utils/scaleBarcodeParser';

const QUICK_PRESETS_KG_LB = [0.25, 0.5, 1.0, 2.0];
const QUICK_PRESETS_GRAM = [100, 250, 500, 1000];

const WeightEntryModal = ({
  visible,
  item,
  unitPrice = null,
  initialWeight = '',
  isEdit = false,
  onClose,
  onConfirm,
}) => {
  const { getTranslation } = useTranslation();
  const { formatPrice } = useCurrency();
  const unit = ['kg', 'g', 'lb'].includes(item?.weightUnit) ? item.weightUnit : 'kg';
  const presets = unit === 'g' ? QUICK_PRESETS_GRAM : QUICK_PRESETS_KG_LB;

  const [grossWeight, setGrossWeight] = useState('');
  const [tareWeight, setTareWeight] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (visible) {
      setGrossWeight(initialWeight ? String(initialWeight) : '');
      setTareWeight('');
      setErrorMsg('');
    }
  }, [visible, initialWeight]);

  if (!visible || !item) return null;

  const grossNum = parseFloat(grossWeight) || 0;
  const tareNum = Math.max(0, parseFloat(tareWeight) || 0);
  const netRaw = grossNum - tareNum;
  const netWeight =
    unit === 'g'
      ? parseFloat(Math.max(0, netRaw).toFixed(2))
      : parseFloat(Math.max(0, netRaw).toFixed(3));
  const rate = Number(unitPrice ?? item.price) || 0;
  const estimatedTotal = netWeight * rate;

  const handleConfirm = () => {
    if (!Number.isFinite(netWeight) || netWeight <= 0) {
      setErrorMsg(getTranslation('invalidweightwarning'));
      return;
    }
    onConfirm?.(netWeight);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose}>
        {visible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
        <TouchableOpacity style={styles.card} activeOpacity={1} onPress={() => { }}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.iconBadge}>
                <MaterialIcons name="scale" size={20} color={theme.colors.primary} />
              </View>
              <View style={styles.headerTextWrap}>
                <Text style={styles.title} numberOfLines={1}>
                  {item.name || item.itemname}
                </Text>
                <Text style={styles.subtitle}>
                  {formatPrice(rate)}/{unit}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <MaterialIcons name="close" size={20} color="#6B7280" />
            </TouchableOpacity>
          </View>

          <View style={styles.inputsRow}>
            <View style={styles.inputCol}>
              <Text style={styles.label}>
                {getTranslation('grossweight')} ({unit})
              </Text>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                placeholder={unit === 'g' ? '350' : '0.350'}
                value={grossWeight}
                onChangeText={(txt) => {
                  setGrossWeight(txt);
                  setErrorMsg('');
                }}
                autoFocus
              />
            </View>

            <View style={styles.inputCol}>
              <Text style={styles.label}>
                {getTranslation('tareweight')} ({unit})
              </Text>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                placeholder="0"
                value={tareWeight}
                onChangeText={(txt) => {
                  setTareWeight(txt);
                  setErrorMsg('');
                }}
              />
            </View>
          </View>

          <View style={styles.presetsRow}>
            {presets.map((val) => (
              <TouchableOpacity
                key={val}
                style={styles.presetChip}
                onPress={() => {
                  setGrossWeight(String(unit === 'g' ? val : val.toFixed(3)));
                  setErrorMsg('');
                }}
              >
                <Text style={styles.presetText}>
                  {unit === 'g' ? `${val} g` : `${val.toFixed(2)} ${unit}`}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.summaryBox}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>{getTranslation('netweight')}</Text>
              <Text style={styles.summaryVal}>{formatScaleWeightValue(netWeight, unit)}</Text>
            </View>
            <View style={[styles.summaryRow, styles.summaryRowTotal]}>
              <Text style={styles.summaryLabelTotal}>{getTranslation('estimatedtotal')}</Text>
              <Text style={styles.summaryValTotal}>{formatPrice(estimatedTotal)}</Text>
            </View>
          </View>

          {Boolean(errorMsg) && <Text style={styles.errorText}>{errorMsg}</Text>}

          <View style={styles.actionsRow}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>{getTranslation('cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirm}>
              <Text style={styles.confirmBtnText}>
                {isEdit ? getTranslation('updateweight') : getTranslation('addtocart')}
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: theme.colors.card,
    borderRadius: 24,
    padding: 20,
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
    marginBottom: 14,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: `${theme.colors.primary}18`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTextWrap: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.textDark,
  },
  subtitle: {
    fontSize: 12.5,
    fontWeight: '600',
    color: theme.colors.primary,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  inputCol: {
    flex: 1,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.textDark,
    marginBottom: 6,
  },
  input: {
    height: 42,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 15,
    fontWeight: '600',
    color: theme.colors.textDark,
    backgroundColor: theme.colors.backgroundLight,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    backgroundColor: theme.colors.backgroundLight,
  },
  presetText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.textDark,
  },
  summaryBox: {
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: 10,
    padding: 12,
    backgroundColor: theme.colors.backgroundLight,
    gap: 6,
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryRowTotal: {
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  summaryLabel: {
    fontSize: 13,
    color: theme.colors.textLight,
  },
  summaryVal: {
    fontSize: 13.5,
    fontWeight: '700',
    color: theme.colors.textDark,
  },
  summaryLabelTotal: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.textDark,
  },
  summaryValTotal: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.colors.primary,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: theme.colors.error,
    marginBottom: 10,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  cancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#374151',
  },
  confirmBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

export default WeightEntryModal;
