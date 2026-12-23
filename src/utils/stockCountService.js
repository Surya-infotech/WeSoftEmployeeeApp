import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { normalizeBarcodeCode } from './barcodeLookupHelper';
import { getEmployeeToken } from './secureTokenStorage';

const PENDING_SCANS_PREFIX = 'stockcount_pending_scans_';
const CACHED_SESSION_PREFIX = 'stockcount_session_';

const getEmployeeBackendUrl = () =>
  Constants.expoConfig?.extra?.BACKEND_URL ||
  Constants.manifest?.extra?.BACKEND_URL ||
  process.env.EXPO_PUBLIC_BACKEND_URL ||
  '';

const getAuthHeaders = async () => {
  const token = await getEmployeeToken();
  return {
    'Content-Type': 'application/json',
    'x-user': 'employee',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export const generateClientScanId = () =>
  `mob_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const roundQty = (n) => {
  const val = Number(n);
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 10000) / 10000;
};

const apiRequest = async (path, options = {}) => {
  const backendUrl = getEmployeeBackendUrl();
  const headers = await getAuthHeaders();
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs || 15000;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${backendUrl}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, status: response.status, data };
  } finally {
    clearTimeout(timeoutId);
  }
};

export const fetchStockCountMeta = () => apiRequest('/Employee/Inventory/StockCountMeta');

export const fetchBranchStockCounts = (status = 'all') => {
  const query = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest(`/Employee/Inventory/StockCounts${query}`);
};

export const fetchStockCountDetail = async (countId) => {
  const res = await apiRequest(`/Employee/Inventory/StockCount/${countId}`);
  if (res.ok && res.data?.stockCount) {
    await cacheStockCountSession(countId, res.data.stockCount);
  }
  return res;
};

export const createBranchStockCount = (payload) =>
  apiRequest('/Employee/Inventory/CreateStockCount', {
    method: 'POST',
    body: payload,
  });

export const scanStockCountItemApi = async (countId, scanPayload) => {
  const res = await apiRequest(`/Employee/Inventory/ScanStockCountItem/${countId}`, {
    method: 'POST',
    body: scanPayload,
    timeoutMs: 10000,
  });
  if (res.ok && res.data?.stockCount) {
    await cacheStockCountSession(countId, res.data.stockCount);
  }
  return res;
};

export const syncStockCountScansApi = async (countId, scans = []) => {
  const res = await apiRequest(`/Employee/Inventory/SyncStockCountScans/${countId}`, {
    method: 'POST',
    body: { scans, source: 'MOBILE_CAMERA' },
    timeoutMs: 15000,
  });
  if (res.ok && res.data?.stockCount) {
    await cacheStockCountSession(countId, res.data.stockCount);
  }
  return res;
};

export const submitBranchStockCount = async (countId, notes = '') => {
  const res = await apiRequest(`/Employee/Inventory/SubmitStockCount/${countId}`, {
    method: 'POST',
    body: { notes },
  });
  if (res.ok && res.data?.stockCount) {
    await cacheStockCountSession(countId, res.data.stockCount);
  }
  return res;
};

export const approveBranchStockCount = async (countId, notes = '') => {
  const res = await apiRequest(`/Employee/Inventory/ApproveAndPostStockCount/${countId}`, {
    method: 'POST',
    body: { notes },
  });
  if (res.ok && res.data?.stockCount) {
    await cacheStockCountSession(countId, res.data.stockCount);
  }
  return res;
};

// ================= AsyncStorage Offline Cache & Queue =================

export const cacheStockCountSession = async (countId, doc) => {
  if (!countId || !doc) return;
  try {
    await AsyncStorage.setItem(`${CACHED_SESSION_PREFIX}${countId}`, JSON.stringify(doc));
  } catch {
    /* ignore cache error */
  }
};

export const getCachedStockCountSession = async (countId) => {
  if (!countId) return null;
  try {
    const raw = await AsyncStorage.getItem(`${CACHED_SESSION_PREFIX}${countId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const getPendingScans = async (countId) => {
  if (!countId) return [];
  try {
    const raw = await AsyncStorage.getItem(`${PENDING_SCANS_PREFIX}${countId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const enqueuePendingScan = async (countId, scanOp) => {
  if (!countId || !scanOp) return [];
  const current = await getPendingScans(countId);
  const next = [...current, scanOp];
  try {
    await AsyncStorage.setItem(`${PENDING_SCANS_PREFIX}${countId}`, JSON.stringify(next));
  } catch {
    /* ignore storage error */
  }
  return next;
};

export const replacePendingScans = async (countId, scans = []) => {
  if (!countId) return;
  try {
    if (!scans || scans.length === 0) {
      await AsyncStorage.removeItem(`${PENDING_SCANS_PREFIX}${countId}`);
    } else {
      await AsyncStorage.setItem(`${PENDING_SCANS_PREFIX}${countId}`, JSON.stringify(scans));
    }
  } catch {
    /* ignore storage error */
  }
};

// ================= Local Barcode Matcher & Optimistic Update =================

export const matchBarcodeInStockCountItems = (items = [], rawCode = '') => {
  const clean = normalizeBarcodeCode(rawCode);
  if (!clean || !Array.isArray(items)) return null;

  for (const item of items) {
    if (normalizeBarcodeCode(item?.barcode) === clean) {
      return { item, matchedBy: 'barcode', matchedPack: null };
    }
    const packList = Array.isArray(item?.barcodes) ? item.barcodes : [];
    const matchedPack = packList.find((b) => normalizeBarcodeCode(b?.code) === clean);
    if (matchedPack) {
      return { item, matchedBy: 'pack_barcode', matchedPack };
    }
    const ingCode = normalizeBarcodeCode(item?.ingredientcode);
    if (ingCode && ingCode.toLowerCase() === clean.toLowerCase()) {
      return { item, matchedBy: 'ingredientcode', matchedPack: null };
    }
  }
  return null;
};

const resolveConversionFactorLocal = (item, matchedPack, unitSymbol = '') => {
  const cleanUnit = normalizeBarcodeCode(unitSymbol);
  const baseUnit = normalizeBarcodeCode(item?.baseunit);
  if (cleanUnit) {
    if (!baseUnit || cleanUnit.toLowerCase() === baseUnit.toLowerCase()) {
      return 1;
    }
    const packMatch = (item?.barcodes || []).find(
      (b) => normalizeBarcodeCode(b?.unitSymbol).toLowerCase() === cleanUnit.toLowerCase()
    );
    if (packMatch && Number(packMatch.conversionFactor) > 0) {
      return Number(packMatch.conversionFactor);
    }
    const convMatch = (item?.conversions || []).find(
      (c) => normalizeBarcodeCode(c?.unitsymbol).toLowerCase() === cleanUnit.toLowerCase()
    );
    if (convMatch && Number(convMatch.conversionfactor) > 0) {
      return Number(convMatch.conversionfactor);
    }
  }
  if (matchedPack && Number(matchedPack.conversionFactor) > 0) {
    return Number(matchedPack.conversionFactor);
  }
  return 1;
};

export const applyOptimisticScanToSession = (stockCount, scanOp = {}) => {
  if (!stockCount || !Array.isArray(stockCount.items)) return stockCount;
  const mode = String(scanOp.mode || 'ADD').toUpperCase();

  let matchedItem = null;
  let matchedPack = null;
  if (scanOp.ingredientid) {
    matchedItem = stockCount.items.find((i) => Number(i.ingredientid) === Number(scanOp.ingredientid)) || null;
    if (matchedItem && scanOp.barcode) {
      const match = matchBarcodeInStockCountItems([matchedItem], scanOp.barcode);
      matchedPack = match?.matchedPack || null;
    }
  }
  if (!matchedItem && scanOp.barcode) {
    const match = matchBarcodeInStockCountItems(stockCount.items, scanOp.barcode);
    matchedItem = match?.item || null;
    matchedPack = match?.matchedPack || null;
  }
  if (!matchedItem) return stockCount;

  const updatedItems = stockCount.items.map((it) => {
    if (Number(it.ingredientid) !== Number(matchedItem.ingredientid)) return it;
    const nextItem = { ...it };
    if (scanOp.notes !== undefined) nextItem.notes = scanOp.notes;

    if (mode === 'SKIP') {
      nextItem.lineStatus = 'SKIPPED';
      nextItem.countedStock = null;
      return nextItem;
    }
    if (mode === 'RESET') {
      nextItem.lineStatus = 'PENDING';
      nextItem.countedStock = null;
      return nextItem;
    }

    const rawQty = scanOp.qty !== undefined && scanOp.qty !== null ? Number(scanOp.qty) : 1;
    const factor = resolveConversionFactorLocal(it, matchedPack, scanOp.unitSymbol);
    const delta = roundQty((Number.isFinite(rawQty) ? rawQty : 1) * factor);

    if (mode === 'SET') {
      nextItem.countedStock = Math.max(0, delta);
    } else {
      const cur = nextItem.countedStock !== null && nextItem.countedStock !== undefined
        ? Number(nextItem.countedStock)
        : 0;
      nextItem.countedStock = roundQty(Math.max(0, cur + delta));
    }
    nextItem.lineStatus = 'COUNTED';
    nextItem.scanCount = (Number(nextItem.scanCount) || 0) + 1;
    return nextItem;
  });

  const countedItems = updatedItems.filter((i) => i.lineStatus === 'COUNTED').length;
  const skippedItems = updatedItems.filter((i) => i.lineStatus === 'SKIPPED').length;
  const uncountedItems = updatedItems.length - countedItems - skippedItems;

  return {
    ...stockCount,
    status: stockCount.status === 'DRAFT' ? 'IN_PROGRESS' : stockCount.status,
    items: updatedItems,
    summary: {
      ...(stockCount.summary || {}),
      totalItems: updatedItems.length,
      countedItems,
      skippedItems,
      uncountedItems,
    },
  };
};
