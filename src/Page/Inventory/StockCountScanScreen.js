import NetInfo from '@react-native-community/netinfo';
import { useFocusEffect, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import { BlurView } from 'expo-blur';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppToast from '../../Components/Custom/AppToast';
import StockCountShimmer from '../../Components/Custom/Shimmer/Inventory/StockCountShimmer';
import { showToast } from '../../Components/Custom/Toast';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import {
  normalizeBarcodeCode,
  triggerScanFeedback,
} from '../../utils/barcodeLookupHelper';
import {
  applyOptimisticScanToSession,
  approveBranchStockCount,
  cacheStockCountSession,
  enqueuePendingScan,
  fetchStockCountDetail,
  generateClientScanId,
  getCachedStockCountSession,
  getPendingScans,
  matchBarcodeInStockCountItems,
  replacePendingScans,
  scanStockCountItemApi,
  submitBranchStockCount,
  syncStockCountScansApi,
} from '../../utils/stockCountService';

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

const DEBOUNCE_LOCK_MS = 1300;

const StockCountScanScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const isFocused = useIsFocused();
  const { getTranslation } = useTranslation();
  const countId = route.params?.countId;

  const [permission, requestPermission, getCameraPermissions] = useCameraPermissions();
  const [isPermissionReady, setIsPermissionReady] = useState(false);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [cameraCollapsed, setCameraCollapsed] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [autoIncrementMode, setAutoIncrementMode] = useState(true);

  const [loading, setLoading] = useState(true);
  const [stockCount, setStockCount] = useState(null);
  const [permissions, setPermissions] = useState({});
  const [isOnline, setIsOnline] = useState(true);
  const [pendingScans, setPendingScans] = useState([]);
  const [syncingQueue, setSyncingQueue] = useState(false);

  const [activeTab, setActiveTab] = useState('ALL'); // ALL | UNCOUNTED | COUNTED
  const [searchQuery, setSearchQuery] = useState('');
  const [manualBarcode, setManualBarcode] = useState('');
  const [lastScannedId, setLastScannedId] = useState(null);
  const [statusBanner, setStatusBanner] = useState(null); // { ok: boolean, text: string }
  const [submitting, setSubmitting] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // 'SUBMIT' | 'APPROVE' | null

  // Scan Action Sheet Modal state
  const [sheetData, setSheetData] = useState(null); // { item, matchedPack, barcode, qtyText, unitSymbol, mode, notes }

  const lastScanRef = useRef({ code: '', time: 0 });
  const sheetOpenRef = useRef(false);
  sheetOpenRef.current = Boolean(sheetData);
  const flushingRef = useRef(false);

  const isEditable =
    stockCount?.status === 'DRAFT' || stockCount?.status === 'IN_PROGRESS';

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: stockCount?.countNo
        ? `${getTranslation('stockcount')} · ${stockCount.countNo}`
        : getTranslation('stockcount'),
      headerTitleAlign: 'left',
      headerBackVisible: false,
      headerLeft: () => (
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerBackBtn}>
          <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, stockCount?.countNo, getTranslation]);

  const flushOfflineQueue = useCallback(
    async (explicitQueue = null, silent = false) => {
      if (!countId || flushingRef.current) return false;
      const queue = explicitQueue ?? (await getPendingScans(countId));
      if (!queue || queue.length === 0) return true;

      flushingRef.current = true;
      setSyncingQueue(true);
      try {
        const res = await syncStockCountScansApi(countId, queue);
        if (res.ok && res.data?.stockCount) {
          const errorIndices = new Set((res.data?.errors || []).map((e) => e.index));
          const sentIds = new Set(queue.map((q) => q.clientScanId).filter(Boolean));
          const errorIds = new Set(
            queue
              .filter((_, idx) => errorIndices.has(idx))
              .map((q) => q.clientScanId)
              .filter(Boolean)
          );
          const latestQueue = await getPendingScans(countId);
          const remaining = latestQueue.filter(
            (q) => !sentIds.has(q.clientScanId) || errorIds.has(q.clientScanId)
          );
          await replacePendingScans(countId, remaining);
          setPendingScans(remaining);

          let syncedDoc = res.data.stockCount;
          await cacheStockCountSession(countId, syncedDoc);
          for (const op of remaining) {
            syncedDoc = applyOptimisticScanToSession(syncedDoc, op);
          }
          setStockCount(syncedDoc);
          if (!silent) {
            showToast('success', getTranslation('success'), getTranslation('offlinescanssynced'));
          }
          return remaining.length === 0;
        }
        return false;
      } catch {
        return false;
      } finally {
        flushingRef.current = false;
        setSyncingQueue(false);
      }
    },
    [countId, getTranslation]
  );

  const loadSession = useCallback(async () => {
    if (!countId) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const localQueue = await getPendingScans(countId);
      setPendingScans(localQueue);

      const res = await fetchStockCountDetail(countId);
      if (res.ok && res.data?.stockCount) {
        let doc = res.data.stockCount;
        await cacheStockCountSession(countId, doc);
        setPermissions(res.data.permissions || {});
        if (localQueue.length > 0) {
          for (const op of localQueue) {
            doc = applyOptimisticScanToSession(doc, op);
          }
          setStockCount(doc);
          flushOfflineQueue(localQueue, true);
        } else {
          setStockCount(doc);
        }
      } else {
        const cached = await getCachedStockCountSession(countId);
        if (cached) {
          let doc = cached;
          for (const op of localQueue) {
            doc = applyOptimisticScanToSession(doc, op);
          }
          setStockCount(doc);
        } else {
          showToast('error', getTranslation('error'), res.data?.message || getTranslation('norecordfound'));
        }
      }
    } catch {
      const cached = await getCachedStockCountSession(countId);
      const localQueue = await getPendingScans(countId);
      setPendingScans(localQueue);
      if (cached) {
        let doc = cached;
        for (const op of localQueue) {
          doc = applyOptimisticScanToSession(doc, op);
        }
        setStockCount(doc);
      } else {
        showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
      }
    } finally {
      setLoading(false);
    }
  }, [countId, flushOfflineQueue, getTranslation]);

  useFocusEffect(
    useCallback(() => {
      loadSession();

      let cancelled = false;
      setIsCameraReady(false);
      const readyFallback = setTimeout(() => {
        if (!cancelled) setIsCameraReady(true);
      }, 1000);

      (async () => {
        try {
          const current = await getCameraPermissions();
          if (!cancelled && !current.granted) {
            await requestPermission();
          }
        } catch {
          /* ignore */
        } finally {
          if (!cancelled) setIsPermissionReady(true);
        }
      })();

      return () => {
        cancelled = true;
        clearTimeout(readyFallback);
        setTorchEnabled(false);
        setIsCameraReady(false);
      };
    }, [loadSession, getCameraPermissions, requestPermission])
  );

  // Monitor Wi-Fi / freezer drop & auto-flush pending queue on reconnect
  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      const connected = Boolean(state.isConnected) && state.isInternetReachable !== false;
      setIsOnline(connected);
      if (connected) {
        flushOfflineQueue(null, true);
      }
    });
    return () => unsub();
  }, [flushOfflineQueue]);

  const executeScanOp = useCallback(
    async (opInput) => {
      if (!stockCount || !isEditable) return;

      const scanOp = {
        clientScanId: generateClientScanId(),
        source: 'MOBILE_CAMERA',
        scannedAt: new Date().toISOString(),
        ...opInput,
      };

      const prevSnapshot = stockCount;
      const prevLastScannedId = lastScannedId;

      // Optimistically update local session immediately
      setStockCount((prev) => {
        const next = applyOptimisticScanToSession(prev, scanOp);
        cacheStockCountSession(countId, next);
        return next;
      });
      if (scanOp.ingredientid) {
        setLastScannedId(Number(scanOp.ingredientid));
      }

      const net = await NetInfo.fetch();
      const hasInternet = Boolean(net.isConnected) && net.isInternetReachable !== false;
      if (!hasInternet) {
        const nextQueue = await enqueuePendingScan(countId, scanOp);
        setPendingScans(nextQueue);
        setStatusBanner({
          ok: true,
          text: `${scanOp.ingredientName || scanOp.barcode}: ${getTranslation('savedofflinequeued')}`,
        });
        return;
      }

      try {
        const res = await scanStockCountItemApi(countId, scanOp);
        if (res.ok && res.data?.stockCount) {
          const currentQueue = await getPendingScans(countId);
          if (currentQueue.length === 0) {
            setStockCount(res.data.stockCount);
            await cacheStockCountSession(countId, res.data.stockCount);
          }
          const match = res.data?.lastMatch;
          if (match?.ingredientid) {
            setLastScannedId(Number(match.ingredientid));
          }
          setStatusBanner({
            ok: true,
            text: match
              ? `${match.ingredientname}: ${match.countedStock} ${match.baseunit}`
              : getTranslation('added'),
          });
        } else if (res.status >= 400 && res.status < 500) {
          setStockCount(prevSnapshot);
          setLastScannedId(prevLastScannedId);
          await cacheStockCountSession(countId, prevSnapshot);
          triggerScanFeedback('error');
          setStatusBanner({ ok: false, text: res.data?.message || getTranslation('norecordfound') });
        } else {
          const nextQueue = await enqueuePendingScan(countId, scanOp);
          setPendingScans(nextQueue);
          setStatusBanner({
            ok: true,
            text: `${scanOp.ingredientName || scanOp.barcode}: ${getTranslation('savedofflinequeued')}`,
          });
        }
      } catch {
        const nextQueue = await enqueuePendingScan(countId, scanOp);
        setPendingScans(nextQueue);
        setStatusBanner({
          ok: true,
          text: `${scanOp.ingredientName || scanOp.barcode}: ${getTranslation('savedofflinequeued')}`,
        });
      }
    },
    [stockCount, isEditable, countId, lastScannedId, getTranslation]
  );

  const openActionSheet = useCallback((item, matchedPack = null, barcode = '') => {
    if (!item) return;
    const packUnit = matchedPack?.unitSymbol && String(matchedPack.unitSymbol).trim();
    const packLabel = matchedPack?.label && String(matchedPack.label).trim();
    const hasPackFactor = Number(matchedPack?.conversionFactor) > 1;
    const defaultUnit =
      packUnit ||
      (hasPackFactor ? packLabel || '' : '') ||
      item.baseunit ||
      '';
    setSheetData({
      item,
      matchedPack,
      barcode,
      qtyText: '1',
      unitSymbol: defaultUnit,
      mode: 'ADD',
      notes: item.notes || '',
    });
  }, []);

  const handleResolvedBarcode = useCallback(
    async (rawCode) => {
      if (!isEditable || sheetOpenRef.current) return;
      const cleanCode = normalizeBarcodeCode(rawCode);
      if (!cleanCode) return;

      const now = Date.now();
      if (cleanCode === lastScanRef.current.code && now - lastScanRef.current.time < DEBOUNCE_LOCK_MS) {
        return;
      }
      lastScanRef.current = { code: cleanCode, time: now };

      const match = matchBarcodeInStockCountItems(stockCount?.items || [], cleanCode);
      if (!match) {
        triggerScanFeedback('error');
        setStatusBanner({ ok: false, text: `${getTranslation('norecordfound')}: ${cleanCode}` });
        return;
      }

      const { item, matchedPack } = match;
      setLastScannedId(Number(item.ingredientid));

      // Master box/pack scans or Prompt Mode open the Action Sheet cleanly
      if (matchedPack || !autoIncrementMode) {
        triggerScanFeedback('addon');
        openActionSheet(item, matchedPack, cleanCode);
        return;
      }

      // Auto-Increment single item scan (+1 baseunit)
      triggerScanFeedback('success');
      await executeScanOp({
        ingredientid: item.ingredientid,
        ingredientName: item.ingredientname,
        barcode: cleanCode,
        qty: 1,
        unitSymbol: item.baseunit,
        mode: 'ADD',
      });
    },
    [isEditable, stockCount?.items, autoIncrementMode, openActionSheet, executeScanOp, getTranslation]
  );

  const handleManualBarcodeSubmit = () => {
    const clean = normalizeBarcodeCode(manualBarcode);
    if (!clean) return;
    setManualBarcode('');
    handleResolvedBarcode(clean);
  };

  const handleQuickPackAdd = async (multiplier, unitSymbolOverride) => {
    if (!sheetData?.item) return;
    const unitSym = unitSymbolOverride !== undefined
      ? unitSymbolOverride
      : (sheetData.unitSymbol !== undefined ? sheetData.unitSymbol : sheetData.item.baseunit);
    triggerScanFeedback('success');
    const op = {
      ingredientid: sheetData.item.ingredientid,
      ingredientName: sheetData.item.ingredientname,
      barcode: sheetData.barcode || '',
      qty: multiplier,
      unitSymbol: unitSym,
      mode: 'ADD',
      notes: sheetData.notes,
    };
    setSheetData(null);
    await executeScanOp(op);
  };

  const handleSheetConfirm = async () => {
    if (!sheetData?.item) return;
    const parsedQty = Number(sheetData.qtyText);
    if (!Number.isFinite(parsedQty) || parsedQty < 0) {
      showToast('warning', getTranslation('warning'), getTranslation('invalidweightwarning'));
      return;
    }
    triggerScanFeedback('success');
    const op = {
      ingredientid: sheetData.item.ingredientid,
      ingredientName: sheetData.item.ingredientname,
      barcode: sheetData.barcode || '',
      qty: parsedQty,
      unitSymbol: sheetData.unitSymbol || sheetData.item.baseunit,
      mode: sheetData.mode,
      notes: sheetData.notes,
    };
    setSheetData(null);
    await executeScanOp(op);
  };

  const handleSubmitCount = () => {
    if (!stockCount) return;
    setConfirmAction('SUBMIT');
  };

  const handleApproveCount = () => {
    if (!stockCount) return;
    setConfirmAction('APPROVE');
  };

  const executeConfirmAction = async () => {
    if (!stockCount || !confirmAction || submitting) return;
    const isApprove = confirmAction === 'APPROVE';
    try {
      setSubmitting(true);
      if (pendingScans.length > 0) {
        const synced = await flushOfflineQueue(null, true);
        if (!synced) {
          showToast('error', getTranslation('error'), getTranslation('syncofflinefirst'));
          return;
        }
      }
      const res = isApprove
        ? await approveBranchStockCount(countId)
        : await submitBranchStockCount(countId);
      if (!res.ok) {
        showToast('error', getTranslation('error'), res.data?.message || getTranslation('somethingWentWrong'));
        return;
      }
      setStockCount(res.data.stockCount);
      setConfirmAction(null);
      showToast(
        'success',
        getTranslation('success'),
        getTranslation(isApprove ? 'stockcountapproved' : 'stockcountsubmitted')
      );
    } catch {
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    } finally {
      setSubmitting(false);
    }
  };

  const openSettings = () => {
    if (Platform.OS === 'ios') Linking.openURL('app-settings:');
    else Linking.openSettings();
  };

  const tabCounts = useMemo(() => {
    const items = stockCount?.items || [];
    return {
      all: items.length,
      uncounted: items.filter((i) => i.lineStatus === 'PENDING').length,
      counted: items.filter((i) => i.lineStatus === 'COUNTED').length,
    };
  }, [stockCount?.items]);

  const visibleItems = useMemo(() => {
    const items = stockCount?.items || [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = items.filter((item) => {
      const tab = String(activeTab || 'ALL').toUpperCase();
      if (tab === 'UNCOUNTED' && item.lineStatus !== 'PENDING') return false;
      if (tab === 'COUNTED' && item.lineStatus !== 'COUNTED') return false;
      if (!q) return true;
      const hay = [
        item.ingredientname,
        item.ingredientcode,
        item.barcode,
        ...(item.barcodes || []).map((b) => b.code),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    if (lastScannedId) {
      return [...filtered].sort((a, b) => {
        const ap = Number(a.ingredientid) === Number(lastScannedId) ? 1 : 0;
        const bp = Number(b.ingredientid) === Number(lastScannedId) ? 1 : 0;
        return bp - ap;
      });
    }
    return filtered;
  }, [stockCount?.items, activeTab, searchQuery, lastScannedId]);

  const sheetUnitOptions = useMemo(() => {
    if (!sheetData?.item) return [];
    const it = sheetData.item;
    const map = new Map();
    if (it.baseunit) {
      map.set(it.baseunit.toLowerCase(), {
        symbol: it.baseunit,
        label: `${it.baseunit} (1x)`,
        factor: 1,
      });
    }
    for (const p of it.barcodes || []) {
      const sym = (p.unitSymbol || p.label || '').trim();
      if (sym && !map.has(sym.toLowerCase())) {
        map.set(sym.toLowerCase(), {
          symbol: sym,
          label: `${p.label || sym} (${p.conversionFactor || 1}x ${it.baseunit})`,
          factor: Number(p.conversionFactor) || 1,
        });
      }
    }
    for (const c of it.conversions || []) {
      const sym = (c.unitsymbol || '').trim();
      if (sym && !map.has(sym.toLowerCase())) {
        map.set(sym.toLowerCase(), {
          symbol: sym,
          label: `${c.unitname || sym} (${c.conversionfactor || 1}x ${it.baseunit})`,
          factor: Number(c.conversionfactor) || 1,
        });
      }
    }
    return Array.from(map.values());
  }, [sheetData]);

  const renderItemRow = ({ item }) => {
    const isHighlighted = Number(item.ingredientid) === Number(lastScannedId);
    const isCounted = item.lineStatus === 'COUNTED';
    const isSkipped = item.lineStatus === 'SKIPPED';
    const expectedHidden = Boolean(stockCount?.expectedHidden);
    const hasPacks = Array.isArray(item.barcodes) && item.barcodes.length > 0;

    return (
      <TouchableOpacity
        style={[styles.itemCard, isHighlighted && styles.itemCardHighlighted]}
        activeOpacity={0.85}
        delayPressIn={0}
        onPress={() => isEditable && openActionSheet(item)}
        disabled={!isEditable}
      >
        <LinearGradient
          colors={
            isHighlighted || isCounted
              ? [theme.colors.gradientStart, theme.colors.gradientEnd]
              : [theme.colors.gradientStart, theme.colors.gradientEnd]
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.itemCardTopAccent}
        />

        <View style={styles.itemCardBody}>
          <View style={styles.itemTopRow}>
            <View
              style={[
                styles.itemIconContainer,
                isCounted
                  ? styles.itemIconCounted
                  : isSkipped
                    ? styles.itemIconSkipped
                    : styles.itemIconPending,
              ]}
            >
              <MaterialIcons
                name={
                  isCounted
                    ? 'check-circle-outline'
                    : isSkipped
                      ? 'remove-circle-outline'
                      : 'inventory-2'
                }
                size={22}
                color={
                  isCounted
                    ? '#16A34A'
                    : isSkipped
                      ? '#64748B'
                      : theme.colors.primary
                }
              />
            </View>

            <View style={styles.itemHeaderContent}>
              <Text style={styles.itemName} numberOfLines={2}>
                {item.ingredientname}
              </Text>
            </View>

            <View
              style={[
                styles.statusPillBadge,
                isCounted
                  ? styles.countedPill
                  : isSkipped
                    ? styles.skippedPill
                    : styles.pendingPill,
              ]}
            >
              <View
                style={[
                  styles.statusPillDot,
                  isCounted
                    ? styles.countedDot
                    : isSkipped
                      ? styles.skippedDot
                      : styles.pendingDot,
                ]}
              />
              <Text
                style={
                  isCounted
                    ? styles.countedPillText
                    : isSkipped
                      ? styles.skippedPillText
                      : styles.pendingPillText
                }
                numberOfLines={1}
              >
                {isCounted
                  ? `${item.countedStock} ${item.baseunit}`
                  : isSkipped
                    ? getTranslation('skipped')
                    : getTranslation('uncounted')}
              </Text>
            </View>
          </View>

          <View style={styles.itemMetaRow}>
            <View style={styles.itemSkuChip}>
              <MaterialIcons name="label-outline" size={13} color="#6B7280" />
              <Text style={styles.itemSub} numberOfLines={1}>
                {item.ingredientcode || '-'}
              </Text>
            </View>
            {Boolean(item.barcode) && (
              <View style={styles.itemBarcodeChip}>
                <MaterialIcons name="qr-code-scanner" size={13} color="#4B5563" />
                <Text style={styles.itemBarcodeText} numberOfLines={1}>
                  {item.barcode}
                </Text>
              </View>
            )}
          </View>

          {hasPacks && (
            <View style={styles.packChipRow}>
              {item.barcodes.map((b, idx) => (
                <View key={b.code || `${item.ingredientid}-pack-${idx}`} style={styles.packChip}>
                  <MaterialIcons name="layers" size={12} color="#6200EA" />
                  <Text style={styles.packChipText} numberOfLines={1}>
                    {b.label || b.unitSymbol || b.code} ({b.conversionFactor || 1}x)
                  </Text>
                </View>
              ))}
            </View>
          )}

          <View style={styles.itemFooterRow}>
            <View style={styles.expectedWrap}>
              <MaterialIcons
                name={expectedHidden ? 'visibility-off' : 'inventory'}
                size={14}
                color={expectedHidden ? '#6D28D9' : theme.colors.primary}
              />
              {expectedHidden ? (
                <View style={styles.blindChip}>
                  <Text style={styles.blindChipText}>{getTranslation('blindcount')}</Text>
                </View>
              ) : (
                <Text style={styles.expectedText} numberOfLines={1}>
                  {getTranslation('expectedstock')}:{' '}
                  <Text style={styles.expectedValue}>
                    {item.expectedStock ?? 0} {item.baseunit}
                  </Text>
                </Text>
              )}
            </View>

            {isEditable && (
              <TouchableOpacity
                style={styles.quickPlusBtn}
                activeOpacity={0.8}
                onPress={() => {
                  triggerScanFeedback('success');
                  executeScanOp({
                    ingredientid: item.ingredientid,
                    ingredientName: item.ingredientname,
                    qty: 1,
                    unitSymbol: item.baseunit,
                    mode: 'ADD',
                  });
                }}
              >
                <MaterialIcons name="add" size={15} color="#6200EA" />
                <Text style={styles.quickPlusBtnText}>1 {item.baseunit}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView style={styles.flexOne} showsVerticalScrollIndicator={false}>
          <StockCountShimmer />
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!stockCount) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.centeredBox}>
          <LinearGradient
            colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
            style={styles.emptyIconGradient}
          >
            <MaterialIcons name="inventory-2" size={56} color={theme.colors.primary} />
          </LinearGradient>
          <Text style={styles.emptyTitle}>{getTranslation('nostockcountsfound')}</Text>
          <Text style={styles.emptySub}>{getTranslation('nostockcountsdesc')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const countedNum = Number(stockCount?.summary?.countedItems || 0);
  const totalNum = Number(stockCount?.summary?.totalItems || 0);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Top Split Camera View (~38%) */}
      {isEditable && !cameraCollapsed && (
        <View style={styles.cameraSection}>
          {!permission || (!isPermissionReady && !permission.granted) ? (
            <View style={styles.cameraCentered}>
              <ActivityIndicator size="small" color="#FFFFFF" />
              <Text style={styles.cameraHint}>{getTranslation('requestingcamerapermission')}</Text>
            </View>
          ) : !permission.granted ? (
            <View style={styles.cameraCentered}>
              <Text style={styles.cameraHint}>{getTranslation('noaccessforcamerapermission')}</Text>
              <TouchableOpacity style={styles.settingsBtn} onPress={openSettings}>
                <Text style={styles.settingsBtnText}>{getTranslation('settings')}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.cameraWrap}>
              {isFocused && (
                <CameraView
                  facing="back"
                  enableTorch={torchEnabled}
                  onCameraReady={() => setIsCameraReady(true)}
                  onBarcodeScanned={({ data }) => handleResolvedBarcode(data)}
                  barcodeScannerSettings={{ barcodeTypes: BARCODE_SCANNER_TYPES }}
                  style={StyleSheet.absoluteFill}
                />
              )}
              {!isCameraReady && (
                <View style={styles.cameraLoadingOverlay}>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                </View>
              )}

              {/* Camera Top Controls: Torch + Mode + Collapse */}
              <View style={styles.cameraOverlayTop}>
                <TouchableOpacity
                  style={[styles.overlayChipBtn, torchEnabled && styles.overlayChipActive]}
                  onPress={() => setTorchEnabled((p) => !p)}
                >
                  <MaterialIcons
                    name={torchEnabled ? 'flashlight-on' : 'flashlight-off'}
                    size={16}
                    color="#FFFFFF"
                  />
                  <Text style={styles.overlayChipText}>{getTranslation('flashlight')}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.overlayChipBtn}
                  onPress={() => setAutoIncrementMode((p) => !p)}
                >
                  <MaterialIcons name="tune" size={16} color="#FFFFFF" />
                  <Text style={styles.overlayChipText}>
                    {autoIncrementMode ? getTranslation('autoincrement') : getTranslation('promptqty')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.overlayChipBtn}
                  onPress={() => {
                    setTorchEnabled(false);
                    setCameraCollapsed(true);
                  }}
                >
                  <MaterialIcons name="expand-less" size={18} color="#FFFFFF" />
                </TouchableOpacity>
              </View>

              <View style={styles.reticleWrap} pointerEvents="none">
                <View style={styles.reticleBox} />
              </View>
            </View>
          )}
        </View>
      )}

      {/* Collapsed Camera Bar / Offline & Scan Input Bar */}
      <View style={styles.controlsHeader}>
        <View style={styles.statusStrip}>
          <Text style={styles.progressText}>
            {getTranslation('counted')}: {countedNum} / {totalNum}
          </Text>

          <View style={styles.statusPillsRight}>
            {!isOnline && (
              <View style={styles.offlineBadge}>
                <MaterialIcons name="wifi-off" size={13} color="#B91C1C" />
                <Text style={styles.offlineBadgeText}>{getTranslation('offline')}</Text>
              </View>
            )}
            {pendingScans.length > 0 && (
              <TouchableOpacity
                style={styles.syncQueueBtn}
                onPress={() => flushOfflineQueue(null, false)}
                disabled={syncingQueue}
              >
                {syncingQueue ? (
                  <ActivityIndicator size="small" color="#B45309" />
                ) : (
                  <MaterialIcons name="sync" size={14} color="#B45309" />
                )}
                <Text style={styles.syncQueueText}>
                  {getTranslation('syncpending')} ({pendingScans.length})
                </Text>
              </TouchableOpacity>
            )}
            {isEditable && cameraCollapsed && (
              <TouchableOpacity style={styles.expandCamBtn} onPress={() => setCameraCollapsed(false)}>
                <MaterialIcons name="qr-code-scanner" size={15} color="#FFFFFF" />
                <Text style={styles.expandCamText}>{getTranslation('scan')}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {isEditable && (
          <View style={styles.manualScanRow}>
            <TextInput
              style={styles.manualInput}
              value={manualBarcode}
              onChangeText={setManualBarcode}
              placeholder={getTranslation('enterorscanbarcode')}
              placeholderTextColor={theme.colors.placeholder}
              onSubmitEditing={handleManualBarcodeSubmit}
              returnKeyType="search"
            />
            <TouchableOpacity style={styles.manualScanBtn} onPress={handleManualBarcodeSubmit}>
              <Text style={styles.manualScanBtnText}>{getTranslation('scan')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {statusBanner && (
          <View style={[styles.feedbackBanner, statusBanner.ok ? styles.feedbackOk : styles.feedbackErr]}>
            <Text style={[styles.feedbackText, statusBanner.ok ? styles.feedbackOkText : styles.feedbackErrText]}>
              {statusBanner.text}
            </Text>
          </View>
        )}

        {/* Queue Filter Tabs + Search */}
        <View style={styles.queueFilterRow}>
          <View style={styles.tabGroup}>
            {[
              { id: 'ALL', label: `${getTranslation('all')} (${tabCounts.all})` },
              { id: 'UNCOUNTED', label: `${getTranslation('uncounted')} (${tabCounts.uncounted})` },
              { id: 'COUNTED', label: `${getTranslation('counted')} (${tabCounts.counted})` },
            ].map((t) => {
              const active = activeTab === t.id;
              return (
                <TouchableOpacity
                  key={t.id}
                  style={styles.queueTabTouch}
                  onPress={() => setActiveTab(t.id)}
                  activeOpacity={0.8}
                >
                  {active ? (
                    <LinearGradient
                      colors={[theme.colors.gradientPrimaryStart || theme.colors.primary, theme.colors.gradientPrimaryEnd || theme.colors.primaryDark]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.queueTab}
                    >
                      <Text style={[styles.queueTabText, styles.queueTabTextActive]} numberOfLines={1}>
                        {t.label}
                      </Text>
                    </LinearGradient>
                  ) : (
                    <View style={styles.queueTab}>
                      <Text style={styles.queueTabText} numberOfLines={1}>
                        {t.label}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
          <TextInput
            style={styles.searchFilterInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={getTranslation('searchPlaceholder')}
            placeholderTextColor={theme.colors.placeholder}
          />
        </View>
      </View>

      {/* Bottom List (~60%) */}
      <FlatList
        data={visibleItems}
        keyExtractor={(item) => String(item.ingredientid)}
        renderItem={renderItemRow}
        contentContainerStyle={
          visibleItems.length === 0 ? styles.emptyListContent : styles.listContent
        }
        ListEmptyComponent={
          <View style={styles.emptyListBox}>
            <LinearGradient
              colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
              style={styles.emptyIconGradient}
            >
              <MaterialIcons name="inventory-2" size={56} color={theme.colors.primary} />
            </LinearGradient>
            <Text style={styles.emptyTitle}>
              {getTranslation(searchQuery.trim() ? 'noitemfound' : 'norecordfound')}
            </Text>
            <Text style={styles.emptySub}>
              {getTranslation(
                searchQuery.trim() ? 'trysearchingdifferentkeyword' : 'nostockcountitemsdesc'
              )}
            </Text>
          </View>
        }
      />

      {/* Footer Submit / Approve Bar */}
      {(isEditable || (stockCount.status === 'PENDING_APPROVAL' && permissions?.approve_stock_count)) && (
        <View style={styles.footerBar}>
          {isEditable && (
            <TouchableOpacity
              style={[styles.submitBtn, (countedNum < 1 || submitting) && styles.btnDisabled]}
              onPress={handleSubmitCount}
              disabled={countedNum < 1 || submitting}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <MaterialIcons name="check-circle-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.submitBtnText}>{getTranslation('submitforapproval')}</Text>
                </>
              )}
            </TouchableOpacity>
          )}

          {permissions?.approve_stock_count && countedNum > 0 && (
            <TouchableOpacity
              style={[styles.approveBtn, submitting && styles.btnDisabled]}
              onPress={handleApproveCount}
              disabled={submitting}
            >
              <MaterialIcons name="task-alt" size={18} color="#FFFFFF" />
              <Text style={styles.submitBtnText}>{getTranslation('approve')}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Scan Action Sheet Modal (Single item keypad + Pack conversion quick buttons) */}
      <Modal
        visible={Boolean(sheetData)}
        transparent
        animationType="slide"
        onRequestClose={() => setSheetData(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {Boolean(sheetData) && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
          <View style={styles.sheetCard}>
            <View style={styles.sheetHeader}>
              <View style={styles.flexOne}>
                <Text style={styles.sheetTitle}>{sheetData?.item?.ingredientname}</Text>
                <Text style={styles.sheetSub}>
                  {sheetData?.item?.ingredientcode || '-'} · {getTranslation('counted')}:{' '}
                  {sheetData?.item?.countedStock ?? 0} {sheetData?.item?.baseunit}
                </Text>
              </View>
              <TouchableOpacity style={styles.sheetCloseBtn} onPress={() => setSheetData(null)}>
                <MaterialIcons name="close" size={20} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.sheetBody}>
              {/* Matched Pack Banner & One-Tap Buttons */}
              {sheetData?.matchedPack && (
                <View style={styles.packBanner}>
                  <Text style={styles.packBannerTitle}>
                    {sheetData.matchedPack.label || sheetData.matchedPack.unitSymbol || getTranslation('pack')}:{' '}
                    {sheetData.matchedPack.conversionFactor || 1}x {sheetData.item.baseunit}
                  </Text>
                  <View style={styles.quickTapRow}>
                    {[1, 2, 5].map((n) => (
                      <TouchableOpacity
                        key={n}
                        style={styles.packQuickBtn}
                        onPress={() => handleQuickPackAdd(n, sheetData.matchedPack.unitSymbol || '')}
                      >
                        <Text style={styles.packQuickBtnText}>
                          +{n} {sheetData.matchedPack.unitSymbol || getTranslation('pack')} (+
                          {Math.round(n * (Number(sheetData.matchedPack.conversionFactor) || 1) * 100) / 100}{' '}
                          {sheetData.item.baseunit})
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              {/* Unit Picker Chips */}
              <Text style={styles.fieldLabel}>{getTranslation('unit')}</Text>
              <View style={styles.chipRow}>
                {sheetUnitOptions.map((u) => {
                  const selected = String(sheetData?.unitSymbol).toLowerCase() === String(u.symbol).toLowerCase();
                  return (
                    <TouchableOpacity
                      key={u.symbol}
                      style={[styles.unitChip, selected && styles.unitChipActive]}
                      onPress={() => setSheetData((p) => ({ ...p, unitSymbol: u.symbol }))}
                    >
                      <Text style={[styles.unitChipText, selected && styles.unitChipTextActive]}>
                        {u.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Quick +1 / +5 buttons in selected unit */}
              <View style={styles.quickTapRow}>
                {[1, 5, 10].map((val) => (
                  <TouchableOpacity
                    key={val}
                    style={styles.quickAddChip}
                    onPress={() => handleQuickPackAdd(val)}
                  >
                    <Text style={styles.quickAddChipText}>
                      +{val} {sheetData?.unitSymbol || sheetData?.item?.baseunit}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Mode Toggle + Numeric Keypad Input */}
              <Text style={styles.fieldLabel}>{getTranslation('quantity')}</Text>
              <View style={styles.modeSwitchRow}>
                {[
                  { id: 'ADD', label: getTranslation('addtocurrent') },
                  { id: 'SET', label: getTranslation('setexacttotal') },
                ].map((m) => (
                  <TouchableOpacity
                    key={m.id}
                    style={[styles.modeBtn, sheetData?.mode === m.id && styles.modeBtnActive]}
                    onPress={() => setSheetData((p) => ({ ...p, mode: m.id }))}
                  >
                    <Text style={[styles.modeBtnText, sheetData?.mode === m.id && styles.modeBtnTextActive]}>
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TextInput
                style={styles.qtyInput}
                keyboardType="decimal-pad"
                value={sheetData?.qtyText ?? ''}
                onChangeText={(txt) => setSheetData((p) => ({ ...p, qtyText: txt }))}
                placeholder="0.00"
                selectTextOnFocus
              />

              <Text style={styles.fieldLabel}>{getTranslation('notes')}</Text>
              <TextInput
                style={styles.noteInput}
                value={sheetData?.notes ?? ''}
                onChangeText={(txt) => setSheetData((p) => ({ ...p, notes: txt }))}
                placeholder={getTranslation('notes')}
              />

              <View style={styles.skipResetRow}>
                <TouchableOpacity
                  style={styles.secondaryActionBtn}
                  onPress={async () => {
                    const id = sheetData.item.ingredientid;
                    setSheetData(null);
                    await executeScanOp({ ingredientid: id, mode: 'SKIP' });
                  }}
                >
                  <Text style={styles.secondaryActionText}>{getTranslation('skipped')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.secondaryActionBtn}
                  onPress={async () => {
                    const id = sheetData.item.ingredientid;
                    setSheetData(null);
                    await executeScanOp({ ingredientid: id, mode: 'RESET' });
                  }}
                >
                  <Text style={styles.secondaryActionText}>{getTranslation('reset')}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>

            <View style={styles.sheetFooter}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setSheetData(null)}>
                <Text style={styles.cancelBtnText}>{getTranslation('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtnTouch} onPress={handleSheetConfirm} activeOpacity={0.85}>
                <LinearGradient
                  colors={[theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.saveBtnGradient}
                >
                  <Text style={styles.saveBtnText}>{getTranslation('save')}</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Submit / Approve Confirmation Modal */}
      <Modal
        animationType="fade"
        transparent
        visible={Boolean(confirmAction)}
        onRequestClose={() => {
          if (!submitting) setConfirmAction(null);
        }}
      >
        <View style={styles.confirmCenteredView}>
          {Boolean(confirmAction) && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
          <View style={styles.confirmModalView}>
            <View
              style={[
                styles.confirmIconCircle,
                confirmAction === 'SUBMIT' && styles.confirmSubmitIconCircle,
              ]}
            >
              <MaterialIcons
                name={confirmAction === 'APPROVE' ? 'task-alt' : 'check-circle-outline'}
                size={40}
                color={confirmAction === 'APPROVE' ? '#10B981' : theme.colors.accent}
              />
            </View>
            <Text style={styles.confirmModalTitle}>
              {getTranslation(confirmAction === 'APPROVE' ? 'approveandpost' : 'submitforapproval')}
            </Text>
            <Text style={styles.confirmModalText}>
              {confirmAction === 'APPROVE'
                ? `${getTranslation('approvepostconfirm')} ${stockCount?.countNo || ''}?`
                : `${getTranslation('submitforapproval')} (${stockCount?.countNo || ''})?`}
            </Text>

            <View style={styles.confirmButtonRow}>
              <TouchableOpacity
                style={styles.confirmCancelBtn}
                onPress={() => setConfirmAction(null)}
                disabled={submitting}
                activeOpacity={0.8}
              >
                <Text style={styles.confirmCancelText}>{getTranslation('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmApproveTouch, submitting && styles.confirmBtnDisabled]}
                onPress={executeConfirmAction}
                disabled={submitting}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={
                    confirmAction === 'APPROVE'
                      ? ['#10B981', '#059669']
                      : [theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd]
                  }
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.confirmApproveGradient}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.confirmApproveText} numberOfLines={1}>
                      {getTranslation(confirmAction === 'APPROVE' ? 'approve' : 'submit')}
                    </Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
        {Boolean(confirmAction) && <AppToast isInsideModal={true} />}
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  flexOne: {
    flex: 1,
  },
  headerBackBtn: {
    marginRight: 8,
  },
  centeredBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.backgroundLight,
    paddingHorizontal: 32,
  },
  emptyIconGradient: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.lg,
  },
  emptyTitle: {
    fontSize: theme.fontSizes.xl,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textPrimary,
    textAlign: 'center',
    marginBottom: theme.spacing.xs,
  },
  emptySub: {
    fontSize: theme.fontSizes.base,
    color: theme.colors.textTertiary,
    textAlign: 'center',
    lineHeight: 22,
  },
  cameraSection: {
    height: '38%',
    minHeight: 210,
    backgroundColor: '#0F172A',
    position: 'relative',
  },
  cameraWrap: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  cameraLoadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  cameraCentered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    gap: 10,
  },
  cameraHint: {
    color: '#E2E8F0',
    fontSize: 13,
    textAlign: 'center',
  },
  settingsBtn: {
    backgroundColor: theme.colors.accent,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  settingsBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  cameraOverlayTop: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    zIndex: 4,
  },
  overlayChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.68)',
  },
  overlayChipActive: {
    backgroundColor: theme.colors.accent,
  },
  overlayChipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  reticleWrap: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reticleBox: {
    width: '68%',
    height: 110,
    borderWidth: 2,
    borderColor: '#A78BFA',
    borderRadius: 12,
    backgroundColor: 'rgba(98, 0, 234, 0.06)',
  },
  controlsHeader: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
    gap: 8,
  },
  statusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  progressText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textDark,
  },
  statusPillsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FEE2E2',
  },
  offlineBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B91C1C',
  },
  syncQueueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FEF3C7',
  },
  syncQueueText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#B45309',
  },
  expandCamBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: theme.colors.accent,
  },
  expandCamText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  manualScanRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  manualInput: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 13.5,
    backgroundColor: '#F8FAFC',
    color: theme.colors.textPrimary,
  },
  manualScanBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: theme.colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  manualScanBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  feedbackBanner: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  feedbackOk: {
    backgroundColor: '#DCFCE7',
  },
  feedbackErr: {
    backgroundColor: '#FEE2E2',
  },
  feedbackText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  feedbackOkText: {
    color: '#166534',
  },
  feedbackErrText: {
    color: '#B91C1C',
  },
  queueFilterRow: {
    gap: 6,
  },
  tabGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  queueTabTouch: {
    flex: 1,
  },
  queueTab: {
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eee',
    overflow: 'hidden',
  },
  queueTabText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#333',
  },
  queueTabTextActive: {
    color: '#fff',
  },
  searchFilterInput: {
    height: 36,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 13,
    backgroundColor: '#FFFFFF',
    color: theme.colors.textPrimary,
  },
  listContent: {
    padding: 14,
    paddingBottom: 92,
    gap: 12,
  },
  itemCard: {
    backgroundColor: theme.colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    overflow: 'hidden',
    ...theme.shadows.medium,
  },
  itemCardHighlighted: {
    borderColor: theme.colors.accent,
    borderWidth: 1.5,
    backgroundColor: '#EDE5FF',
  },
  itemCardTopAccent: {
    height: 4,
    width: '100%',
  },
  itemCardBody: {
    padding: 15,
    gap: 10,
  },
  itemTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  itemIconContainer: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  itemIconCounted: {
    backgroundColor: '#DCFCE7',
  },
  itemIconSkipped: {
    backgroundColor: '#F1F5F9',
  },
  itemIconPending: {
    backgroundColor: `${theme.colors.primary}15`,
  },
  itemHeaderContent: {
    flex: 1,
    marginRight: 8,
  },
  itemName: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#1F2937',
    lineHeight: 20,
  },
  itemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemSkuChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    flexShrink: 1,
  },
  itemSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
    flexShrink: 1,
  },
  itemBarcodeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    flexShrink: 1,
  },
  itemBarcodeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
    flexShrink: 1,
  },
  statusPillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  countedPill: {
    backgroundColor: '#DCFCE7',
    borderColor: '#BBF7D0',
  },
  countedDot: {
    backgroundColor: '#16A34A',
  },
  countedPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
  },
  skippedPill: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  skippedDot: {
    backgroundColor: '#64748B',
  },
  skippedPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
  },
  pendingPill: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  pendingDot: {
    backgroundColor: '#D97706',
  },
  pendingPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#B45309',
  },
  packChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  packChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EDE5FF',
    borderWidth: 1,
    borderColor: '#C8B6FF',
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  packChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#4B00B5',
  },
  itemFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  expectedWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  expectedText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#6B7280',
    flexShrink: 1,
  },
  expectedValue: {
    fontWeight: '700',
    color: '#1F2937',
  },
  blindChip: {
    backgroundColor: '#EDE9FE',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 20,
  },
  blindChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6D28D9',
  },
  quickPlusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    borderColor: '#C8B6FF',
    borderRadius: 20,
    paddingHorizontal: 11,
    paddingVertical: 5,
    backgroundColor: '#EDE5FF',
  },
  quickPlusBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4B00B5',
  },
  emptyListContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 32,
  },
  emptyListBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  submitBtn: {
    flex: 1.5,
    backgroundColor: theme.colors.accent,
    borderRadius: 10,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  approveBtn: {
    flex: 1,
    backgroundColor: '#0284C7',
    borderRadius: 10,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '86%',
    overflow: 'hidden',
  },
  sheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
    gap: 10,
  },
  sheetTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    color: theme.colors.textDark,
  },
  sheetSub: {
    fontSize: 12.5,
    color: theme.colors.textTertiary,
    marginTop: 2,
  },
  sheetBody: {
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  packBanner: {
    backgroundColor: '#EDE5FF',
    borderWidth: 1,
    borderColor: '#C8B6FF',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    gap: 8,
  },
  packBannerTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#4B00B5',
  },
  quickTapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  packQuickBtn: {
    backgroundColor: theme.colors.accent,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  packQuickBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12.5,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textPrimary,
    marginTop: 8,
    marginBottom: 6,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  unitChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    backgroundColor: '#F8FAFC',
  },
  unitChipActive: {
    backgroundColor: '#EDE5FF',
    borderColor: theme.colors.accent,
  },
  unitChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: theme.colors.textPrimary,
  },
  unitChipTextActive: {
    color: theme.colors.accentDark,
  },
  quickAddChip: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  quickAddChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: theme.colors.textDark,
  },
  modeSwitchRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  modeBtnActive: {
    backgroundColor: '#E0F2FE',
    borderColor: '#0284C7',
  },
  modeBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: theme.colors.textPrimary,
  },
  modeBtnTextActive: {
    color: '#0369A1',
  },
  qtyInput: {
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    color: theme.colors.textDark,
    marginBottom: 8,
  },
  noteInput: {
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    color: theme.colors.textPrimary,
    marginBottom: 10,
  },
  skipResetRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  secondaryActionBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  secondaryActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.textTertiary,
  },
  sheetFooter: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3F4F6',
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#374151',
  },
  saveBtnTouch: {
    flex: 1.4,
    borderRadius: 14,
    overflow: 'hidden',
    ...theme.shadows.small,
  },
  saveBtnGradient: {
    paddingVertical: 15,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  confirmCenteredView: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  confirmModalView: {
    margin: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 28,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 15,
    width: '85%',
    maxWidth: 400,
  },
  confirmIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  confirmSubmitIconCircle: {
    backgroundColor: '#EFF6FF',
  },
  confirmModalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 12,
    textAlign: 'center',
  },
  confirmModalText: {
    marginBottom: 28,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '400',
    color: '#6B7280',
    lineHeight: 22,
  },
  confirmButtonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    gap: 12,
  },
  confirmCancelBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
    minHeight: 52,
    backgroundColor: '#F3F4F6',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelText: {
    color: '#374151',
    fontWeight: '700',
    textAlign: 'center',
    fontSize: 15,
  },
  confirmApproveTouch: {
    flex: 1,
    borderRadius: 14,
    overflow: 'hidden',
    ...theme.shadows.small,
  },
  confirmBtnDisabled: {
    opacity: 0.7,
  },
  confirmApproveGradient: {
    width: '100%',
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmApproveText: {
    color: '#FFFFFF',
    fontWeight: '700',
    textAlign: 'center',
    fontSize: 15,
  },
});

export default StockCountScanScreen;
