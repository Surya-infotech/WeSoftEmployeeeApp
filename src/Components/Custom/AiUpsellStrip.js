import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import Constants from 'expo-constants';
import { addItemToCart } from '../../utils/cartService';
import { showToast } from './Toast';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';

const AiUpsellStrip = ({
  ownerId,
  branchId,
  hasAiAccess = false,
  cartItems = [],
  formatPrice,
  onItemAdded,
}) => {
  const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL;
  const { getTranslation } = useTranslation();
  const [suggestions, setSuggestions] = useState([]);

  const itemIdsKey = useMemo(
    () =>
      Array.from(
        new Set(
          (cartItems || [])
            .filter((it) => !it.isDeal && (it.itemId || it.itemid || it.id))
            .map((it) => Number(it.itemId || it.itemid || it.id))
            .filter((n) => Number.isFinite(n) && n > 0)
        )
      )
        .sort((a, b) => a - b)
        .join(','),
    [cartItems]
  );

  useEffect(() => {
    if (!hasAiAccess || !ownerId || !branchId || !itemIdsKey) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const loadUpsells = async () => {
      try {
        const res = await fetch(
          `${BACKEND_URL}/Employee/Home/AiUpsells/${ownerId}/${branchId}?itemIds=${encodeURIComponent(itemIdsKey)}&limit=5`,
          {
            method: 'GET',
            headers: { 'Content-Type': 'application/json', 'x-user': 'employee' },
          }
        );
        if (!res.ok) {
          if (!cancelled) setSuggestions([]);
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!cancelled) {
          setSuggestions(Array.isArray(data?.suggestions) ? data.suggestions : []);
        }
      } catch {
        if (!cancelled) setSuggestions([]);
      }
    };

    loadUpsells();
    return () => {
      cancelled = true;
    };
  }, [BACKEND_URL, branchId, hasAiAccess, itemIdsKey, ownerId]);

  if (!hasAiAccess || !Array.isArray(suggestions) || suggestions.length === 0) {
    return null;
  }

  const handleQuickAdd = async (sug) => {
    const catalog = sug.catalogItem || sug;
    const branchMatch = Array.isArray(catalog.branches)
      ? catalog.branches.find((b) => String(b.branchid) === String(branchId))
      : null;

    const itemPayload = {
      id: sug.itemid,
      itemId: sug.itemid,
      itemid: sug.itemid,
      name: sug.itemname,
      itemname: sug.itemname,
      price: Number(branchMatch?.price ?? sug.price ?? 0),
      rawPrice: Number(branchMatch?.price ?? sug.price ?? 0),
      taxes: Array.isArray(branchMatch?.taxes) ? branchMatch.taxes : [],
      image: sug.imageUrl || catalog.imageUrl || '',
      itemtype: sug.itemtype || catalog.itemtype || 'Veg',
      pricingMode: sug.pricingMode || 'fixed',
      addons: [],
    };

    const res = await addItemToCart(itemPayload, {
      showToast,
      getTranslation,
      eventEmitter: global.eventEmitter,
      quantity: 1,
    });
    if (res?.success && typeof onItemAdded === 'function') {
      onItemAdded();
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <MaterialIcons name="auto-awesome" size={15} color={theme.colors.primary} />
        <Text style={styles.headerText}>{getTranslation('suggestedpairings')}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollRow}>
        {suggestions.map((sug) => (
          <TouchableOpacity
            key={sug.itemid}
            style={styles.chip}
            onPress={() => handleQuickAdd(sug)}
            activeOpacity={0.75}
          >
            <Text style={styles.chipName} numberOfLines={1}>
              {sug.itemname}
            </Text>
            <Text style={styles.chipPrice}>
              + {typeof formatPrice === 'function' ? formatPrice(sug.price) : sug.price}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 0,
    marginBottom: theme.spacing.sm,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.lg,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    ...theme.shadows.small,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  headerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
  },
  scrollRow: {
    gap: 8,
    paddingRight: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  chipName: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#1E293B',
    maxWidth: 150,
  },
  chipPrice: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
  },
});

export default AiUpsellStrip;
