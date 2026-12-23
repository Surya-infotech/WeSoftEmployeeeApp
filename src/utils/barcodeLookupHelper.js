import { Platform, Vibration } from 'react-native';
import { addItemToCart } from './cartService';
import { resolveMenuImageUri } from './menuImageUri';
import { calculateItemPrice } from './priceCalculator';
import {
  formatScaleWeightValue,
  isWeightedOrderItem,
  normalizeScaleBarcodeConfig,
  normalizeScalePluCode,
  parseScaleBarcode,
} from './scaleBarcodeParser';

let webAudioCtx = null;

/**
 * Normalizes a SKU or barcode code string by trimming whitespace.
 */
export const normalizeBarcodeCode = (raw) => String(raw ?? '').trim();

/**
 * Normalizes addon array returned from catalog/lookup APIs.
 */
const normalizeAddonsList = (rawAddons) => {
  if (!Array.isArray(rawAddons)) return [];
  return rawAddons
    .map((a) => ({
      addonid: a.addonid ?? a._id ?? a.id,
      addonname: a.addonname ?? a.name ?? '',
      price: Number(a.price) || 0,
      currency: a.currency || null,
      currencysymbol: a.currencysymbol || null,
      selected: false,
    }))
    .filter((a) => a.addonid != null && a.addonname !== '');
};

/**
 * Builds an O(1) barcode lookup Map from loaded menuItems:
 * Priority: primary barcode -> secondary pack barcode -> scale PLU map -> exact SKU -> case-insensitive SKU.
 */
export const buildBarcodeIndexMap = (items = [], scaleBarcodeConfig = null) => {
  const indexMap = new Map();
  const scalePluMap = new Map();
  indexMap._scalePluMap = scalePluMap;
  indexMap._scaleConfig = normalizeScaleBarcodeConfig(scaleBarcodeConfig || {});
  if (!Array.isArray(items)) return indexMap;

  // 1) Primary barcode
  for (const item of items) {
    if (!item) continue;
    const primary = normalizeBarcodeCode(item.barcode);
    if (primary && !indexMap.has(primary)) {
      indexMap.set(primary, {
        item,
        matchedBy: 'barcode',
        matchedCode: primary,
        packQty: 1,
        label: '',
      });
    }
    const normalizedPlu = normalizeScalePluCode(item.scalePluCode);
    if (normalizedPlu && !scalePluMap.has(normalizedPlu)) {
      scalePluMap.set(normalizedPlu, item);
    }
  }

  // 2) Secondary / Multi-pack barcodes
  for (const item of items) {
    if (!item || !Array.isArray(item.secondaryBarcodes)) continue;
    for (const sec of item.secondaryBarcodes) {
      const code = normalizeBarcodeCode(sec?.code);
      if (code && !indexMap.has(code)) {
        const packNum = Number(sec?.packQty);
        indexMap.set(code, {
          item,
          matchedBy: 'secondary_barcode',
          matchedCode: code,
          packQty: Number.isFinite(packNum) && packNum >= 1 ? Math.round(packNum) : 1,
          label: normalizeBarcodeCode(sec?.label),
        });
      }
    }
  }

  // 3) SKU fallback
  for (const item of items) {
    if (!item) continue;
    const sku = normalizeBarcodeCode(item.sku);
    if (!sku) continue;
    const entry = {
      item,
      matchedBy: 'sku',
      matchedCode: sku,
      packQty: 1,
      label: '',
    };
    if (!indexMap.has(sku)) {
      indexMap.set(sku, entry);
    }
    const ciKey = `sku_ci:${sku.toLowerCase()}`;
    if (!indexMap.has(ciKey)) {
      indexMap.set(ciKey, entry);
    }
  }

  return indexMap;
};

/**
 * Looks up a scanned or entered code in the memoized barcodeIndexMap,
 * including configured GS1/EAN-13 weighing-scale PLU barcodes.
 */
const lookupBarcodeFromIndex = (barcodeIndexMap, rawCode, scaleConfigOverride = null) => {
  if (!(barcodeIndexMap instanceof Map)) return null;
  const clean = normalizeBarcodeCode(rawCode);
  if (!clean) return null;

  const direct = barcodeIndexMap.get(clean);
  if (direct) return direct;

  const effectiveConfig = scaleConfigOverride
    ? normalizeScaleBarcodeConfig(scaleConfigOverride)
    : barcodeIndexMap._scaleConfig;

  if (effectiveConfig?.enabled && barcodeIndexMap._scalePluMap instanceof Map) {
    const parsed = parseScaleBarcode(clean, effectiveConfig);
    if (parsed.isScaleBarcode && parsed.normalizedPlu) {
      const weightItem = barcodeIndexMap._scalePluMap.get(parsed.normalizedPlu);
      if (weightItem) {
        return {
          item: weightItem,
          matchedBy: 'scale_barcode',
          matchedCode: parsed.pluCode,
          packQty: 1,
          label: '',
          scaleData: parsed,
        };
      }
    }
  }

  return barcodeIndexMap.get(`sku_ci:${clean.toLowerCase()}`) || null;
};

/**
 * Maps a `/Employee/Home/LookupBarcode` server response item into the app's menu item format.
 */
const mapLookupResponseToMenuItem = (
  serverItem,
  posPayload = null,
  selectedOrderType = null,
  backendUrl = '',
) => {
  if (!serverItem) return null;
  const imageUri = resolveMenuImageUri(
    [serverItem.imageUrl, serverItem.ImageUrl, serverItem.image],
    backendUrl,
  );
  const rawPrice = Number(serverItem.price) || 0;
  const baseItem = {
    id: String(serverItem.itemid ?? serverItem.itemId ?? serverItem.id ?? ''),
    name: serverItem.itemname || serverItem.itemName || serverItem.name || '',
    sku: normalizeBarcodeCode(serverItem.sku),
    barcode: normalizeBarcodeCode(serverItem.barcode),
    secondaryBarcodes: Array.isArray(serverItem.secondaryBarcodes) ? serverItem.secondaryBarcodes : [],
    pricingMode: serverItem.pricingMode === 'weight' ? 'weight' : 'fixed',
    weightUnit: ['kg', 'g', 'lb'].includes(serverItem.weightUnit) ? serverItem.weightUnit : 'kg',
    scalePluCode: normalizeBarcodeCode(serverItem.scalePluCode),
    allowManualWeightEntry: serverItem.allowManualWeightEntry !== false,
    itemtype: serverItem.itemtype || serverItem.itemType || '',
    description: serverItem.description || '',
    price: rawPrice,
    rawPrice,
    taxes: Array.isArray(serverItem.taxes) ? serverItem.taxes : [],
    currency: serverItem.currency || posPayload?.currency || null,
    currencysymbol: serverItem.currencysymbol || posPayload?.currencysymbol || null,
    image: imageUri,
    imageUrl: imageUri,
    menuid: serverItem.menuid ?? null,
    addons: normalizeAddonsList(serverItem.addons),
  };

  if (posPayload) {
    baseItem.price = calculateItemPrice(baseItem, posPayload, selectedOrderType);
  }
  return baseItem;
};

/**
 * Triggers non-blocking haptic vibration (native) and audio beep (web) on scan.
 * @param {'success' | 'addon' | 'error'} kind
 */
export const triggerScanFeedback = (kind = 'success') => {
  try {
    if (Platform.OS !== 'web') {
      if (kind === 'error') {
        Vibration.vibrate([0, 70, 60, 90]);
      } else if (kind === 'addon') {
        Vibration.vibrate(65);
      } else {
        Vibration.vibrate(45);
      }
    }
  } catch {
    /* ignore vibration failure */
  }

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!webAudioCtx) webAudioCtx = new AudioCtx();
      if (webAudioCtx.state === 'suspended') {
        webAudioCtx.resume().catch(() => { });
      }
      const now = webAudioCtx.currentTime;
      const playTone = (freq, offset, dur) => {
        const osc = webAudioCtx.createOscillator();
        const gain = webAudioCtx.createGain();
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.075, now + offset + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
        osc.connect(gain);
        gain.connect(webAudioCtx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.01);
      };
      if (kind === 'error') {
        playTone(230, 0, 0.11);
        playTone(170, 0.13, 0.14);
      } else if (kind === 'addon') {
        playTone(880, 0, 0.08);
        playTone(1175, 0.09, 0.12);
      } else {
        playTone(1245, 0, 0.06);
        playTone(1660, 0.065, 0.09);
      }
    } catch {
      /* ignore audio error */
    }
  }
};

/**
 * Resolves a barcode first via local O(1) index, then via `/Employee/Home/LookupBarcode` API fallback.
 */
const resolveScannedBarcode = async ({
  rawCode,
  barcodeIndexMap,
  backendUrl,
  ownerId,
  branchId,
  posPayload = null,
  selectedOrderType = null,
}) => {
  const cleanCode = normalizeBarcodeCode(rawCode);
  if (!cleanCode) {
    return { found: false, code: '', reason: 'empty' };
  }

  const localMatch = lookupBarcodeFromIndex(
    barcodeIndexMap,
    cleanCode,
    posPayload?.scaleBarcodeConfig || null,
  );
  if (localMatch?.item) {
    return {
      found: true,
      code: cleanCode,
      matchedBy: localMatch.matchedBy,
      matchedCode: localMatch.matchedCode,
      packQty: Math.max(1, Number(localMatch.packQty) || 1),
      label: localMatch.label || '',
      scaleData: localMatch.scaleData || null,
      item: localMatch.item,
    };
  }

  if (backendUrl && ownerId && branchId) {
    try {
      const response = await fetch(
        `${backendUrl}/Employee/Home/LookupBarcode/${encodeURIComponent(ownerId)}/${encodeURIComponent(branchId)}/${encodeURIComponent(cleanCode)}`,
        {
          method: 'GET',
          headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
        },
      );
      if (response.ok) {
        const data = await response.json();
        if (data?.found && data?.item) {
          const mappedItem = mapLookupResponseToMenuItem(
            data.item,
            posPayload,
            selectedOrderType,
            backendUrl,
          );
          return {
            found: true,
            code: cleanCode,
            matchedBy: data.matchedBy || 'barcode',
            matchedCode: data.matchedCode || cleanCode,
            packQty: Math.max(1, Number(data.packQty) || 1),
            label: data.label || '',
            scaleData: data.scaleData || null,
            item: mappedItem,
          };
        }
      }
    } catch {
      /* fallback network failure treated as unmapped below */
    }
  }

  return { found: false, code: cleanCode, reason: 'not_found' };
};

/**
 * Resolves scanned barcode and adds to cart (or opens addons sheet with packQty).
 */
export const processScannedBarcodeToCart = async ({
  rawCode,
  barcodeIndexMap,
  backendUrl,
  ownerId,
  branchId,
  posPayload = null,
  selectedOrderType = null,
  onRequireAddons,
  onRequireWeight,
  showToast,
  getTranslation,
  eventEmitter = global.eventEmitter,
  suppressToast = false,
}) => {
  const resolution = await resolveScannedBarcode({
    rawCode,
    barcodeIndexMap,
    backendUrl,
    ownerId,
    branchId,
    posPayload,
    selectedOrderType,
  });

  if (!resolution.found || !resolution.item) {
    triggerScanFeedback('error');
    const tpl = getTranslation('barcodenotmapped');
    const msg = tpl
      ? tpl.replace('${code}', resolution.code || '').replace('{code}', resolution.code || '')
      : resolution.code;
    if (!suppressToast && showToast) {
      showToast('error', getTranslation('error'), msg);
    }
    return { status: 'not_found', code: resolution.code, message: msg };
  }

  const { item, packQty, matchedBy, scaleData } = resolution;
  const normalizedAddons = normalizeAddonsList(item.addons);

  // Embedded weight / price scale barcode
  if (matchedBy === 'scale_barcode' && scaleData) {
    const unit = item.weightUnit || 'kg';
    let resolvedWeight = 1;
    let embeddedPrice = null;

    if (scaleData.mode === 'weight_embedded' && scaleData.parsedWeight > 0) {
      resolvedWeight = scaleData.parsedWeight;
    } else if (scaleData.mode === 'price_embedded' && scaleData.parsedPrice > 0) {
      const rate = Number(item.price) || 0;
      embeddedPrice = scaleData.useExactEmbeddedPrice !== false ? scaleData.parsedPrice : null;
      resolvedWeight = rate > 0
        ? (parseFloat((scaleData.parsedPrice / rate).toFixed(3)) || 0.001)
        : 1;
    }

    const weightSuffix = ` (${formatScaleWeightValue(resolvedWeight, unit)})`;
    if (normalizedAddons.length > 0 && typeof onRequireAddons === 'function') {
      triggerScanFeedback('addon');
      onRequireAddons({
        ...item,
        pricingMode: 'weight',
        addons: normalizedAddons,
        packQty: resolvedWeight,
        scannedBarcode: scaleData.code || '',
        scaleEmbeddedPrice: embeddedPrice,
      });
      const addonMsg = `${item.name}${weightSuffix} - ${getTranslation('addons')}`;
      return { status: 'addon', item, packQty: resolvedWeight, message: addonMsg };
    }

    const res = await addItemToCart(
      { ...item, pricingMode: 'weight' },
      {
        addons: normalizedAddons,
        image: item.image || item.imageUrl,
        description: item.description,
        quantity: resolvedWeight,
        scannedBarcode: scaleData.code || '',
        scaleEmbeddedPrice: embeddedPrice,
        eventEmitter,
      },
    );

    if (!res?.success) {
      triggerScanFeedback('error');
      const errMsg = getTranslation('somethingWentWrong');
      if (!suppressToast && showToast) {
        showToast('error', getTranslation('error'), errMsg);
      }
      return { status: 'error', message: errMsg };
    }

    triggerScanFeedback('success');
    const addedLabel = `${getTranslation('added')}: ${item.name}${weightSuffix}`;
    if (!suppressToast && showToast) {
      showToast('success', getTranslation('success'), addedLabel);
    }
    return { status: 'added', item, packQty: resolvedWeight, message: addedLabel };
  }

  // Non-scale scan matching a weighed item requires weight entry modal
  if (isWeightedOrderItem(item)) {
    if (item.allowManualWeightEntry === false) {
      triggerScanFeedback('error');
      const warnMsg = getTranslation('manualweightdisabledscanbarcode');
      if (!suppressToast && showToast) {
        showToast('error', getTranslation('error'), warnMsg);
      }
      return { status: 'error', message: warnMsg };
    }
    if (typeof onRequireWeight === 'function') {
      triggerScanFeedback('addon');
      onRequireWeight({ ...item, addons: normalizedAddons });
      return { status: 'weight_required', item, message: item.name };
    }
  }

  const qtySuffix = packQty > 1 ? ` (x${packQty})` : '';

  if (normalizedAddons.length > 0 && typeof onRequireAddons === 'function') {
    triggerScanFeedback('addon');
    onRequireAddons({
      ...item,
      addons: normalizedAddons,
      packQty,
    });
    const addonMsg = `${item.name}${qtySuffix} - ${getTranslation('addons')}`;
    return { status: 'addon', item, packQty, message: addonMsg };
  }

  const res = await addItemToCart(item, {
    addons: normalizedAddons,
    image: item.image || item.imageUrl,
    description: item.description,
    quantity: packQty,
    eventEmitter,
  });

  if (!res?.success) {
    triggerScanFeedback('error');
    const errMsg = getTranslation('somethingWentWrong');
    if (!suppressToast && showToast) {
      showToast('error', getTranslation('error'), errMsg);
    }
    return { status: 'error', message: errMsg };
  }

  triggerScanFeedback('success');
  const addedLabel = `${getTranslation('added')}: ${item.name}${qtySuffix}`;
  if (!suppressToast && showToast) {
    showToast('success', getTranslation('success'), addedLabel);
  }
  return { status: 'added', item, packQty, message: addedLabel };
};
