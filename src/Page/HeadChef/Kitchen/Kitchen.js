import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import Constants from "expo-constants";
import { useCallback, useLayoutEffect, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import AppToast from '../../../Components/Custom/AppToast';
import { showToast } from '../../../Components/Custom/Toast';
import { useTranslation } from '../../../context/translation';
import KitchenShimmer from '../../../Components/Custom/Shimmer/Kitchen/KitchenShimmer';
import { getItemStatusColor, getKotStatusColor, getOrderTypeIcon, getOrderTypeBackgroundColor } from '../../../utils/statusUtils';
import { useDateFormat } from '../../../hooks/useDateFormat';
import SearchBar from '../../../Components/Custom/SearchBar/SearchBar';
import LoadingModal from '../../../Components/Custom/LoadingModal';
import theme from '../../../styles/theme';
import useEmployeeDetails from '../../../hooks/useEmployeeDetails';
import { formatOrderItemQtyLabel } from '../../../utils/scaleBarcodeParser';

const hasKotTableDetails = (kot) => {
  if (kot.areaTableList?.length) {
    return kot.areaTableList.some(
      (item) => item.tableNos != null && String(item.tableNos).trim().length > 0
    );
  }
  const tableStr = kot.table != null ? String(kot.table).trim() : '';
  return tableStr.length > 0;
};

const getTableDisplayFromKot = (kot) => {
  if (kot.areatabledetails && Array.isArray(kot.areatabledetails) && kot.areatabledetails.length > 0) {
    const list = kot.areatabledetails
      .map((area) => {
        const tableNos = area.tables && area.tables.length ? area.tables.map((t) => t.tableno).join(', ') : '';
        if (!tableNos) return '';
        return area.areaname ? `${tableNos} (${area.areaname})` : tableNos;
      })
      .filter(Boolean);
    if (list.length > 0) return list.join(', ');
  }
  if (kot.tableNo && kot.areaname) return `${kot.tableNo} (${kot.areaname})`;
  if (kot.tableNo) return `${kot.tableNo}`;
  if (kot.table) return `${kot.table}`;
  if (kot.areaname) return `${kot.areaname}`;
  return '';
};

const getKotElapsedSeconds = (kot, nowMs = Date.now()) => {
  const rawDate = kot.kotGeneratedAt || kot.kotGeneratedDate || kot.createdAt || kot.created_at;
  if (!rawDate) return 0;
  const timeMs = new Date(rawDate).getTime();
  if (isNaN(timeMs)) return 0;

  const isCancelled = kot.kotStatus === 'Cancelled' || kot.status === 'Cancelled' || kot.orderstatus === 'Cancelled' || kot.orderStatus === 'Cancelled';
  const isCompleted = kot.kotStatus === 'Completed' || kot.status === 'Completed' || kot.orderstatus === 'Completed' || kot.orderStatus === 'Completed';

  if (isCancelled || isCompleted) {
    let stopTimeStr = kot.cancelledat || kot.cancelledAt;
    if (!stopTimeStr && Array.isArray(kot.kotstatusLogs)) {
      const targetStatus = isCancelled ? 'Cancelled' : 'Completed';
      const matchLog = [...kot.kotstatusLogs].reverse().find(l => l.newkotStatus === targetStatus);
      if (matchLog) stopTimeStr = matchLog.updatedAt;
    }
    if (!stopTimeStr) {
      stopTimeStr = kot.updatedAt || kot.updated_at;
    }

    if (stopTimeStr) {
      const stopMs = new Date(stopTimeStr).getTime();
      if (!isNaN(stopMs) && stopMs >= timeMs) {
        return Math.max(0, Math.floor((stopMs - timeMs) / 1000));
      }
    }
  }

  return Math.max(0, Math.floor((nowMs - timeMs) / 1000));
};

const getTimerUrgency = (seconds, kotStatus = "") => {
  if (kotStatus === "Cancelled") return "cancelled";
  if (seconds >= 1200) return "delayed";
  if (seconds >= 600) return "warning";
  return "normal";
};

const getTimerTheme = (seconds, kotStatus = "") => {
  const urgency = getTimerUrgency(seconds, kotStatus);
  switch (urgency) {
    case "delayed":
      return {
        bg: "#FEF2F2",
        border: "#FECACA",
        text: "#B91C1C",
        icon: "#DC2626",
      };
    case "warning":
      return {
        bg: "#FFFBEB",
        border: "#FDE68A",
        text: "#B45309",
        icon: "#D97706",
      };
    case "cancelled":
      return {
        bg: "#F1F5F9",
        border: "#CBD5E1",
        text: "#64748B",
        icon: "#94A3B8",
      };
    case "normal":
    default:
      return {
        bg: "#ECFDF5",
        border: "#A7F3D0",
        text: "#047857",
        icon: "#059669",
      };
  }
};

const formatElapsedTimer = (seconds) => {
  const safeSeconds = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${remMins}m`;
  }
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

const cardKey = (kot) =>
  kot._id ? String(kot._id) : `${kot.orderNo ?? ''}-${kot.kotNo ?? ''}-${kot.kotGeneratedAt ?? ''}`;

const renderDietIcon = (item) => {
  const itemTypeStr = item.itemtype || item.itemType || (item.isVeg === true ? 'veg' : item.isVeg === false ? 'non-veg' : '');
  if (!itemTypeStr) return null;
  const isVeg = String(itemTypeStr).trim().toLowerCase() === 'veg';
  return (
    <View style={[styles.dietBadge, isVeg ? styles.dietBadgeVeg : styles.dietBadgeNonVeg]}>
      <View style={[styles.dietDot, isVeg ? styles.dietDotVeg : styles.dietDotNonVeg]} />
    </View>
  );
};

const Kitchen_HeadChef = () => {
  const navigation = useNavigation();
  const { getTranslation } = useTranslation();
  const route = useRoute();
  const { initialTab } = route.params || {};
  const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
  const [selectedTab, setSelectedTab] = useState(initialTab || 'All');
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showShimmer, setShowShimmer] = useState(false);
  const [isEmployeeDetailsLoaded, setIsEmployeeDetailsLoaded] = useState(Boolean(ownerId && branchId));
  const [kitchenKOTs, setKitchenKOTs] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isUpdatingKOT, setIsUpdatingKOT] = useState(false);
  const [assignToChef, setAssignToChef] = useState(false);
  const { formatOrderDate } = useDateFormat();
  const { ownerId, branchId, hasAiAccess, loadingEmployeeDetails, fetchEmployeeDetails } = useEmployeeDetails();
  const [aiKdsLoad, setAiKdsLoad] = useState(null);

  const [showRecallModal, setShowRecallModal] = useState(false);
  const [recentCompletedKots, setRecentCompletedKots] = useState([]);
  const [loadingCompleted, setLoadingCompleted] = useState(false);
  const [restoringKotKey, setRestoringKotKey] = useState(null);

  const [showCancelledModal, setShowCancelledModal] = useState(false);
  const [recentCancelledKots, setRecentCancelledKots] = useState([]);
  const [loadingCancelled, setLoadingCancelled] = useState(false);

  const [nowMs, setNowMs] = useState(Date.now());
  const serverTimeOffsetRef = useRef(0);

  const syncServerTime = useCallback((serverTimeVal, requestStart, responseEnd) => {
    if (!serverTimeVal) return;
    const serverMs = new Date(serverTimeVal).getTime();
    if (!isNaN(serverMs)) {
      const end = responseEnd || Date.now();
      const start = requestStart || end;
      const latency = Math.max(0, Math.floor((end - start) / 2));
      const adjustedServerMs = serverMs + latency;
      const offset = adjustedServerMs - end;
      serverTimeOffsetRef.current = offset;
      setNowMs(Date.now() + offset);
    }
  }, []);

  // Live interval for running elapsed timers, synced with server time (throttled to 3s to save mobile CPU)
  useEffect(() => {
    const timerId = setInterval(() => {
      setNowMs(Date.now() + serverTimeOffsetRef.current);
    }, 3000);
    return () => clearInterval(timerId);
  }, []);

  useEffect(() => {
    if (ownerId && branchId) {
      setIsEmployeeDetailsLoaded(true);
      return;
    }
    const loadEmployeeDetails = async () => {
      const result = await fetchEmployeeDetails();
      if (result.success) {
        setIsEmployeeDetailsLoaded(true);
      } else {
        setIsEmployeeDetailsLoaded(false);
      }
    };
    loadEmployeeDetails();
  }, [ownerId, branchId, fetchEmployeeDetails]);

  useEffect(() => {
    const loadCachedBranchSetting = async () => {
      try {
        const stored = await AsyncStorage.getItem("selectedBranchAssignToChef");
        if (stored !== null) {
          setAssignToChef(stored === "true");
        }
      } catch (err) {
        console.log("Error reading cached assignToChef:", err);
      }
    };
    loadCachedBranchSetting();
  }, []);

  const getGradientColors = (baseColor) => {
    if (!baseColor) return ['#9E9E9E', '#757575'];

    const colorMap = {
      'green': '#4CAF50',
      'red': '#F44336',
      'blue': '#2196F3',
      'purple': '#9C27B0',
      'orange': '#FF9800',
      'gray': '#9E9E9E',
      'teal': '#009688',
    };

    const hexColor = colorMap[baseColor] || baseColor;
    return [hexColor, hexColor + 'CC'];
  };

  const getItemTypeColor = (itemType) => {
    switch (itemType) {
      case 'Veg': return '#4CAF50';
      case 'Non-Veg': return '#F44336';
      default: return '#4CAF50';
    }
  };

  useEffect(() => {
    if (initialTab) setSelectedTab(initialTab);
    else setSelectedTab('All');
  }, [initialTab]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: getTranslation("kitchen"),
      headerTitleStyle: { fontWeight: '700', fontSize: 20, },
      headerTitleAlign: "left",
    });
  }, [navigation]);

  const fetchKitchenOrders = useCallback(async (isSilent = false) => {
    if (!isSilent) {
      setLoadingOrders(true);
      setRefreshing(true);
    }
    try {
      const currentBranchId = branchId || await AsyncStorage.getItem("selectedBranchid");
      const currentOwnerId = ownerId || await AsyncStorage.getItem("ownerid");
      const requestStart = Date.now();

      if (!currentOwnerId || !currentBranchId) {
        if (!isSilent) {
          setLoadingOrders(false);
          setRefreshing(false);
        }
        return;
      }

      const response = await fetch(`${BACKEND_URL}/Employee/Kitchen/HeadChef/KitchenOrder/${currentOwnerId}/${currentBranchId}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
      });

      const aiEnabledFlag = hasAiAccess || (await AsyncStorage.getItem("selectedBranchAiEnabled")) === "true";
      if (aiEnabledFlag) {
        fetch(`${BACKEND_URL}/Employee/Kitchen/HeadChef/AiKdsLoad/${currentOwnerId}/${currentBranchId}`, {
          method: 'GET',
          headers: { 'Content-Type': 'application/json', 'x-user': 'employee' },
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((loadJson) => {
            if (loadJson && typeof loadJson === 'object') {
              setAiKdsLoad(loadJson);
            }
          })
          .catch(() => {});
      }

      const responseEnd = Date.now();
      if (!response.ok) showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
      const responseData = await response.json();

      // Synchronize client clock with server timestamp to eliminate device clock skew
      const serverDateHeader = response.headers?.get?.('date') || response.headers?.get?.('Date');
      const serverTimeVal = responseData?.serverTime || serverDateHeader;
      syncServerTime(serverTimeVal, requestStart, responseEnd);

      if (responseData) {
        let isAssignToChef = false;
        if (responseData.assignToChef !== undefined) {
          isAssignToChef = Boolean(responseData.assignToChef);
        } else if (responseData.branchSetting && responseData.branchSetting.assigntochef !== undefined) {
          isAssignToChef = Boolean(responseData.branchSetting.assigntochef);
        } else {
          const stored = await AsyncStorage.getItem("selectedBranchAssignToChef");
          if (stored !== null) {
            isAssignToChef = stored === "true";
          }
        }
        setAssignToChef(isAssignToChef);
        await AsyncStorage.setItem("selectedBranchAssignToChef", isAssignToChef ? "true" : "false");
      }

      let transformedKOTs = [];

      if (responseData && Array.isArray(responseData.allOrders)) {
        responseData.allOrders.forEach(posOrder => {
          let tableDisplay = posOrder.tableno != null ? String(posOrder.tableno) : '';
          let areanameDisplay = posOrder.areaname || '';
          let areaTableList = [];
          if (posOrder.areatabledetails && posOrder.areatabledetails.length > 0) {
            areaTableList = posOrder.areatabledetails
              .map((area) => {
                const tableNos =
                  area.tables && area.tables.length
                    ? area.tables.map((t) => t.tableno).join(', ')
                    : '';
                return { areaName: area.areaname || '', tableNos };
              })
              .filter((entry) => entry.tableNos && String(entry.tableNos).trim().length > 0);
            const parts = areaTableList.map(
              (a) => a.tableNos + (a.areaName ? ` (${a.areaName})` : '')
            );
            tableDisplay = parts.join(', ');
            areanameDisplay = '';
          } else if (posOrder.tableno != null) {
            areaTableList = [
              { areaName: posOrder.areaname || '', tableNos: String(posOrder.tableno) },
            ];
          }
          const tableAreaDisplay = areanameDisplay ? `${tableDisplay} (${areanameDisplay})` : tableDisplay;
          if (posOrder.kotDetails && Array.isArray(posOrder.kotDetails)) {
            posOrder.kotDetails.forEach(kot => {
              if (kot.kotItems && Array.isArray(kot.kotItems)) {
                transformedKOTs.push({
                  id: `${posOrder._id}-${kot.kotNo}`,
                  orderId: posOrder._id,
                  orderNo: posOrder.orderno,
                  kotNo: kot.kotNo,
                  kotStationId: kot.kotStationId || null,
                  kotStationName: kot.kotStationName || '',
                  kotStationCode: kot.kotStationCode || '',
                  status: kot.kotStatus,
                  kotStatus: kot.kotStatus,
                  table: tableAreaDisplay,
                  areaname: areanameDisplay,
                  areaTableList,
                  employeeName: posOrder.employeename,
                  kotGeneratedDate: kot.kotGeneratedAt || posOrder.createdAt,
                  kotGeneratedAt: kot.kotGeneratedAt || posOrder.createdAt,
                  createdAt: posOrder.createdAt,
                  created_at: posOrder.createdAt,
                  orderstatus: posOrder.orderstatus,
                  orderStatus: posOrder.orderstatus,
                  kotstatusLogs: Array.isArray(kot.kotstatusLogs) ? kot.kotstatusLogs : [],
                  cancelledat: kot.cancelledat || posOrder.cancelledat || null,
                  cancelledAt: kot.cancelledat || posOrder.cancelledat || null,
                  updatedAt: kot.updatedAt || posOrder.updatedAt || null,
                  orderType: posOrder.ordertype,
                  items: (kot.kotItems || []).map(item => {
                    const rawBundleItems = Array.isArray(item?.bundleItems) && item.bundleItems.length > 0
                      ? item.bundleItems
                      : (Array.isArray(item?.bundleitems) && item.bundleitems.length > 0
                        ? item.bundleitems
                        : (Array.isArray(item?.items) && item.items.length > 0 ? item.items : []));

                    const isDeal = Boolean(
                      item?.isDeal ||
                      item?.isdeal ||
                      item?.bundletype ||
                      item?.bundleType ||
                      rawBundleItems.length > 0
                    );

                    const bundletype = item?.bundletype || item?.bundleType || (isDeal ? (rawBundleItems.length > 0 ? 'Combo' : 'Deal') : null);

                    const bundleItems = rawBundleItems.map((bi, biIdx) => ({
                      itemid: bi?.itemid || bi?._id || biIdx,
                      itemname: typeof bi === 'string' ? bi : (bi?.itemname || bi?.name || ''),
                      qty: bi?.qty || bi?.quantity || 1,
                      isunlimited: Boolean(bi?.isunlimited ?? bi?.isUnlimited),
                    }));

                    return {
                      ...item,
                      itemName: typeof item?.itemname === 'object' ? (item?.itemname?.en || item?.itemname?.name || JSON.stringify(item.itemname)) : String(item?.itemname || item?.itemName || ''),
                      quantity: item?.qty ?? item?.quantity ?? 1,
                      specialInstructions: item?.specialInstructions || '',
                      addons: Array.isArray(item?.addons) ? item.addons : [],
                      itemStatus: item?.itemStatus || item?.status || '',
                      itemId: item?._id || item?.itemId,
                      itemAssignedToEmployeeName: item?.assignedToEmployeeName || 'Unassigned',
                      itemAssignedToEmployeeId: item?.assignedToEmployeeId || null,
                      itemType: item?.itemtype || item?.itemType,
                      isDeal,
                      bundletype,
                      bundleItems,
                    };
                  })
                });
              }
            });
          }
        });
        setKitchenKOTs(transformedKOTs);
      } else {
        showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        setKitchenKOTs([]);
      }
    } catch (error) {
      console.log("Error fetching kitchen orders:", error);
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
      setKitchenKOTs([]);
    } finally {
      if (!isSilent) {
        setLoadingOrders(false);
        setRefreshing(false);
      }
    }
  }, [BACKEND_URL, ownerId, branchId, syncServerTime, getTranslation]);

  const handleUpdateKOTStatus = useCallback(async (orderId, kotNo, newStatus) => {
    setIsUpdatingKOT(true);

    let originalKot = null;
    setKitchenKOTs(prevKOTs => {
      const match = prevKOTs.find(k => k.orderId === orderId && k.kotNo === kotNo);
      if (match) {
        originalKot = { ...match };
      }
      return prevKOTs.map(kot =>
        kot.orderId === orderId && kot.kotNo === kotNo
          ? { ...kot, status: newStatus, kotStatus: newStatus }
          : kot
      );
    });

    try {
      const currentOwnerId = ownerId || await AsyncStorage.getItem("ownerid");
      const currentBranchId = branchId || await AsyncStorage.getItem("selectedBranchid");

      if (!currentOwnerId || !currentBranchId) {
        showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        if (originalKot) {
          setKitchenKOTs(prevKOTs =>
            prevKOTs.map(kot =>
              kot.orderId === orderId && kot.kotNo === kotNo ? originalKot : kot
            )
          );
        }
        return;
      }

      const response = await fetch(`${BACKEND_URL}/Employee/Kitchen/HeadChef/UpdateKotStatus/${currentOwnerId}/${currentBranchId}/${orderId}/${kotNo}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
        body: JSON.stringify({ newStatus }),
      });

      if (!response.ok) {
        if (originalKot) {
          setKitchenKOTs(prevKOTs =>
            prevKOTs.map(kot =>
              kot.orderId === orderId && kot.kotNo === kotNo ? originalKot : kot
            )
          );
        }
        const responseText = await response.text();
        console.log('Backend raw response text:', responseText);
        showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        return;
      }

      const resData = await response.json().catch(() => null);
      if (resData?.updatedKot) {
        const finalStatus = resData.updatedKot.kotStatus || newStatus;
        setKitchenKOTs(prevKOTs =>
          prevKOTs.map(kot => {
            if (kot.orderId === orderId && kot.kotNo === kotNo) {
              return {
                ...kot,
                status: finalStatus,
                kotStatus: finalStatus,
                kotstatusLogs: resData.updatedKot.kotstatusLogs || kot.kotstatusLogs,
              };
            }
            return kot;
          })
        );
      }

      showToast("success", getTranslation('success'), `${getTranslation("kot")} #${kotNo} ${getTranslation("statusupdatedto")} ${getTranslation(newStatus)}.`);
    } catch (error) {
      if (originalKot) {
        setKitchenKOTs(prevKOTs =>
          prevKOTs.map(kot =>
            kot.orderId === orderId && kot.kotNo === kotNo ? originalKot : kot
          )
        );
      }
      console.log(`Error updating KOT to ${newStatus}:`, error);
      showToast("error", getTranslation('error'), `${getTranslation("failedtoupdatedkot")} #${kotNo}.`);
    } finally {
      setIsUpdatingKOT(false);
    }
  }, [BACKEND_URL, ownerId, branchId, getTranslation]);

  const fetchRecentCompletedKots = useCallback(async () => {
    setLoadingCompleted(true);
    try {
      const currentOwnerId = ownerId || await AsyncStorage.getItem("ownerid");
      const currentBranchId = branchId || await AsyncStorage.getItem("selectedBranchid");
      if (!currentOwnerId || !currentBranchId) {
        setRecentCompletedKots([]);
        return;
      }
      const requestStart = Date.now();
      const res = await fetch(`${BACKEND_URL}/Owner/Home/PublicRecentCompletedKots/${currentOwnerId}/${currentBranchId}`, {
        method: "GET",
        headers: { "Content-Type": "application/json", "x-user": "admin" },
      });
      const responseEnd = Date.now();
      const data = await res.json();
      const serverDateHeader = res.headers?.get?.('date') || res.headers?.get?.('Date');
      syncServerTime(data?.serverTime || serverDateHeader, requestStart, responseEnd);

      if (res.ok && (data.completedKots || data.recentCompleted)) {
        setRecentCompletedKots(data.completedKots || data.recentCompleted || []);
      } else {
        setRecentCompletedKots([]);
      }
    } catch (err) {
      console.log("Failed to fetch completed KOTs:", err);
      setRecentCompletedKots([]);
    } finally {
      setLoadingCompleted(false);
    }
  }, [BACKEND_URL, ownerId, branchId, syncServerTime]);

  const fetchRecentCancelledKots = useCallback(async () => {
    setLoadingCancelled(true);
    try {
      const currentOwnerId = ownerId || await AsyncStorage.getItem("ownerid");
      const currentBranchId = branchId || await AsyncStorage.getItem("selectedBranchid");
      if (!currentOwnerId || !currentBranchId) {
        setRecentCancelledKots([]);
        return;
      }
      const requestStart = Date.now();
      const res = await fetch(`${BACKEND_URL}/Owner/Home/PublicRecentCancelledKots/${currentOwnerId}/${currentBranchId}`, {
        method: "GET",
        headers: { "Content-Type": "application/json", "x-user": "admin" },
      });
      const responseEnd = Date.now();
      const data = await res.json();
      const serverDateHeader = res.headers?.get?.('date') || res.headers?.get?.('Date');
      syncServerTime(data?.serverTime || serverDateHeader, requestStart, responseEnd);

      if (res.ok && (data.cancelledKots || data.recentCancelled)) {
        setRecentCancelledKots(data.cancelledKots || data.recentCancelled || []);
      } else {
        setRecentCancelledKots([]);
      }
    } catch (err) {
      console.log("Failed to fetch cancelled KOTs:", err);
      setRecentCancelledKots([]);
    } finally {
      setLoadingCancelled(false);
    }
  }, [BACKEND_URL, ownerId, branchId, syncServerTime]);

  const handleRestoreKot = useCallback(async (kot) => {
    const kKey = cardKey(kot);
    setRestoringKotKey(kKey);
    try {
      const currentOwnerId = ownerId || await AsyncStorage.getItem("ownerid");
      const currentBranchId = branchId || await AsyncStorage.getItem("selectedBranchid");
      const res = await fetch(`${BACKEND_URL}/Owner/Home/PublicBumpKotStatus/${currentOwnerId}/${currentBranchId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-user": "admin" },
        body: JSON.stringify({
          kotId: kot._id,
          orderId: kot.orderId,
          kotNo: kot.kotNo,
          orderNo: kot.orderNo,
          targetStatus: "Ready to Serve",
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast("success", getTranslation("success"), `${getTranslation("kot")} #${kot.kotNo} ${getTranslation("kotrestoredsuccessfully")}`);
        setRecentCompletedKots((prev) => prev.filter((k) => cardKey(k) !== kKey));
        fetchKitchenOrders(true);
      } else {
        showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
      }
    } catch (err) {
      console.log("Failed to restore KOT:", err);
      showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
    } finally {
      setRestoringKotKey(null);
    }
  }, [BACKEND_URL, ownerId, branchId, fetchKitchenOrders, getTranslation]);

  const navigateToAssignEmployee = useCallback((kotDetails) => {
    navigation.navigate('Cheflist', {
      assignmentType: 'KOT',
      orderId: kotDetails.orderId,
      kotNo: kotDetails.kotNo,
      displayInfo: `${getTranslation("kot")} #${kotDetails.kotNo}`
    });
  }, [navigation]);

  const navigateToAssignEmployeeitem = useCallback((kotDetails, item) => {
    navigation.navigate('Cheflist', {
      assignmentType: 'ITEM',
      orderId: kotDetails.orderId,
      kotNo: kotDetails.kotNo,
      itemId: item.itemId,
      displayInfo: `${getTranslation("item")}: ${item.itemName} (${getTranslation("kot")} #${kotDetails.kotNo})`
    });
  }, [navigation]);

  useFocusEffect(
    useCallback(() => {
      if (isEmployeeDetailsLoaded) {
        fetchKitchenOrders();
        const interval = setInterval(() => {
          fetchKitchenOrders(true);
        }, 10000);
        return () => clearInterval(interval);
      } else {
        setLoadingOrders(true);
      }
    }, [isEmployeeDetailsLoaded, fetchKitchenOrders])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    setShowShimmer(true);
    setIsEmployeeDetailsLoaded(false);
    const result = await fetchEmployeeDetails();
    if (result.success) {
      setIsEmployeeDetailsLoaded(true);
    }
    await fetchKitchenOrders();
    setShowShimmer(false);
  }, [fetchKitchenOrders, fetchEmployeeDetails]);

  const filteredKOTs = kitchenKOTs.filter(kot => {
    let matchesTab;
    if (selectedTab === 'All') matchesTab = true;
    else if (selectedTab === 'Open') matchesTab = kot.status === 'Open';
    else matchesTab = kot.status === selectedTab;

    let matchesSearch = true;
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      matchesSearch =
        kot.orderNo.toString().toLowerCase().includes(query) ||
        kot.kotNo.toString().toLowerCase().includes(query) ||
        (kot.kotStationName && kot.kotStationName.toLowerCase().includes(query)) ||
        (kot.kotStationCode && kot.kotStationCode.toLowerCase().includes(query)) ||
        kot.table.toString().toLowerCase().includes(query) ||
        (kot.areaname && kot.areaname.toLowerCase().includes(query)) ||
        kot.orderType.toLowerCase().includes(query) ||
        (kot.employeeName && kot.employeeName.toLowerCase().includes(query)) ||
        kot.items.some(item =>
          (item?.itemName && item.itemName.toLowerCase().includes(query)) ||
          (item?.specialInstructions && item.specialInstructions.toLowerCase().includes(query)) ||
          (item?.addons && item.addons.some(addon => (addon?.addonname || addon?.name || '').toLowerCase().includes(query))) ||
          (item?.bundleItems && item.bundleItems.some(bi => (bi?.itemname || bi?.name || '').toLowerCase().includes(query)))
        );
    }

    return matchesTab && matchesSearch;
  });

  const getActiveKotItems = (kot) =>
    (Array.isArray(kot?.items) ? kot.items : []).filter(
      (item) => String(item?.itemStatus || '').trim().toLowerCase() !== 'cancelled'
    );
  const isAnyItemAssigned = (kot) => { return getActiveKotItems(kot).some(item => item?.itemAssignedToEmployeeName !== 'Unassigned'); };
  const areAllItemsAssigned = (kot) => {
    const active = getActiveKotItems(kot);
    return active.length > 0 && active.every(item => item?.itemAssignedToEmployeeName !== 'Unassigned');
  };
  const areAllItemsPreparedOrReady = (kot) => {
    const active = getActiveKotItems(kot);
    return active.length > 0 && active.every(item => item?.itemStatus === 'Prepared' || item?.itemStatus === 'Ready to Serve');
  };

  const tabs = ['All', 'Open', 'Confirmed', 'Running', 'Ready to Serve'];

  const renderKOTCard = (kot) => {
    const uniqueItemCount = kot.items.length;
    const hasAnyItemAssigned = isAnyItemAssigned(kot);
    const canSetToRunning = !assignToChef || areAllItemsAssigned(kot);
    const canSetToReadyToServe = !assignToChef || areAllItemsPreparedOrReady(kot);
    const elapsedSecs = getKotElapsedSeconds(kot, nowMs);
    const timerTheme = getTimerTheme(elapsedSecs, kot.status);
    const isDelayed = elapsedSecs >= 1200 && kot.status !== 'Cancelled';
    const aiPred = aiKdsLoad?.kotPredictions?.[`${kot.orderId}_${kot.kotNo}`] || null;

    return (
      <LinearGradient key={kot.id} colors={['#ffffff', '#f8f9fa']} style={styles.card} >
        <View style={styles.cardHeader}>
          <View style={styles.kotTitleContainer}>
            <View style={styles.kotTitleRow}>
              <Text style={styles.cardTitle}>{getTranslation('kot')} #{kot.kotNo}</Text>
              {Boolean(kot.kotStationName) && (
                <View style={styles.kotStationBadge}>
                  <MaterialIcons name="soup-kitchen" size={12} color="#4338CA" style={styles.kotStationIcon} />
                  <Text style={styles.kotStationBadgeText}>{kot.kotStationName}</Text>
                </View>
              )}
            </View>
            <View style={styles.orderTypeDateRow}>
              <View style={[styles.orderTypeBadge, { backgroundColor: getOrderTypeBackgroundColor(kot.orderType) }]}>
                <MaterialIcons
                  name={getOrderTypeIcon(kot.orderType)}
                  size={16}
                  color="#FFFFFF"
                  style={styles.orderTypeIcon}
                />
                <Text style={styles.orderTypeText}>
                  {getTranslation(kot.orderType)}
                </Text>
              </View>
            </View>
          </View>
          <View style={styles.kotStatusDateColumn}>
            <LinearGradient colors={getGradientColors(getKotStatusColor(kot.status))} style={styles.kotStatusBadge} >
              <Text style={styles.kotStatusText}>
                {getTranslation(kot.status)}
              </Text>
            </LinearGradient>

            {/* Live KOT Running Time Badge same as Owner Panel */}
            <View
              style={[
                styles.kdsTimerBadge,
                { backgroundColor: timerTheme.bg, borderColor: timerTheme.border }
              ]}
            >
              <MaterialIcons name="timer" size={13} color={timerTheme.icon} style={styles.kdsTimerIcon} />
              <Text style={[styles.kdsTimerText, { color: timerTheme.text }]}>
                {formatElapsedTimer(elapsedSecs)}
              </Text>
              {isDelayed && (
                <View style={styles.kdsDelayedFlag}>
                  <Text style={styles.kdsDelayedFlagText}>{getTranslation("delayed")}</Text>
                </View>
              )}
            </View>

            <Text style={styles.kotGeneratedDateText}>{formatOrderDate(kot.kotGeneratedDate)}</Text>
            {aiPred && kot.status !== 'Cancelled' && (
              <View
                style={[
                  styles.aiPrepBadge,
                  aiPred.stationLoadLevel === 'High' || aiPred.likelyDelayed
                    ? styles.aiPrepBadgeHigh
                    : aiPred.stationLoadLevel === 'Medium'
                      ? styles.aiPrepBadgeMed
                      : styles.aiPrepBadgeLow,
                ]}
              >
                <MaterialIcons
                  name="auto-awesome"
                  size={11}
                  color={aiPred.stationLoadLevel === 'High' || aiPred.likelyDelayed ? '#B91C1C' : aiPred.stationLoadLevel === 'Medium' ? '#B45309' : '#0369A1'}
                />
                <Text
                  style={[
                    styles.aiPrepBadgeText,
                    { color: aiPred.stationLoadLevel === 'High' || aiPred.likelyDelayed ? '#B91C1C' : aiPred.stationLoadLevel === 'Medium' ? '#B45309' : '#0369A1' },
                  ]}
                >
                  {`${getTranslation('est')}: ~${aiPred.estimatedPrepMinutes} ${getTranslation('min')}${aiPred.stationLoadLevel ? ` · ${getTranslation('load')}: ${getTranslation(String(aiPred.stationLoadLevel).toLowerCase())}` : ''}`}
                </Text>
              </View>
            )}
          </View>
        </View>

        <View>
          <View style={styles.infoRow}>
            <View style={styles.infoItem}>
              <MaterialIcons name="receipt" size={18} color="#6200EA" style={styles.iconStyle} />
              <View style={styles.infoContent}>
                <Text style={styles.infoValue}>#{kot.orderNo}</Text>
              </View>
            </View>
            {kot.employeeName && (
              <View style={styles.infoItem}>
                <MaterialIcons name="person" size={18} color="#6200EA" style={styles.iconStyle} />
                <View style={styles.infoContent}>
                  <Text style={styles.infoValue}>{kot.employeeName}</Text>
                </View>
              </View>
            )}
          </View>

          {hasKotTableDetails(kot) && (
            <View style={styles.infoRow}>
              <View style={styles.infoItem}>
                <MaterialIcons name="table-bar" size={18} color="#6200EA" style={styles.iconStyle} />
                <View style={styles.infoContent}>
                  {kot.areaTableList && kot.areaTableList.length > 0 ? (
                    kot.areaTableList
                      .filter(
                        (areaItem) =>
                          areaItem.tableNos != null && String(areaItem.tableNos).trim().length > 0
                      )
                      .map((areaItem, idx) => (
                        <Text key={idx} style={[styles.infoValue, idx > 0 && styles.areaTableLineSpacing]}>
                          {areaItem.areaName
                            ? `${areaItem.areaName}: ${areaItem.tableNos}`
                            : areaItem.tableNos}
                        </Text>
                      ))
                  ) : (
                    <Text style={styles.infoValue}>
                      {kot.areaname ? `${kot.table} (${kot.areaname})` : kot.table}
                    </Text>
                  )}
                </View>
              </View>
            </View>
          )}
        </View>

        <View style={styles.itemsContainer}>
          <View style={styles.itemsHeaderContainer}>
            <MaterialIcons name="restaurant-menu" size={20} color="#6200EA" />
            <Text style={styles.itemsHeader}>{getTranslation("items")} ({uniqueItemCount})</Text>
          </View>

          {kot.items.map((item, index) => {
            const rawBundleItems = Array.isArray(item?.bundleItems) && item.bundleItems.length > 0
              ? item.bundleItems
              : (Array.isArray(item?.bundleitems) && item.bundleitems.length > 0
                ? item.bundleitems
                : (Array.isArray(item?.items) && item.items.length > 0 ? item.items : []));

            const isDeal = Boolean(
              item?.isDeal ||
              item?.isdeal ||
              item?.bundletype ||
              item?.bundleType ||
              rawBundleItems.length > 0
            );

            const bundletype = item?.bundletype || item?.bundleType || (isDeal ? (rawBundleItems.length > 0 ? 'Combo' : 'Deal') : null);
            const isUnlimitedDeal = String(bundletype || '').toLowerCase() === 'unlimited';

            const dealTypeLabel = bundletype
              ? getTranslation(String(bundletype).toLowerCase())
              : getTranslation("deal");

            const bundleItems = rawBundleItems.map((bi, biIdx) => ({
              itemid: bi?.itemid || bi?._id || biIdx,
              itemname: typeof bi === 'string' ? bi : (bi?.itemname || bi?.name || ''),
              qty: bi?.qty || bi?.quantity || 1,
              isunlimited: Boolean(bi?.isunlimited ?? bi?.isUnlimited),
            }));

            const safeItemName = typeof item?.itemName === 'object'
              ? (item?.itemName?.en || item?.itemName?.name || JSON.stringify(item.itemName))
              : String(item?.itemName || item?.itemname || '');

            return (
              <View key={item?.itemId || item?._id || index} style={[styles.itemCard, { borderColor: getItemTypeColor(item.itemType) }]}>
                <View style={styles.itemHeader}>
                  <View style={styles.itemInfo}>
                    <View style={styles.itemNameRow}>
                      {renderDietIcon(item)}
                      <Text style={styles.itemName}>{safeItemName} ({formatOrderItemQtyLabel(item)})</Text>
                    </View>
                    {isDeal && (
                      <View style={styles.dealBadgeContainer}>
                        <View style={styles.dealBadge}>
                          <Text style={styles.dealBadgeText}>
                            {String(dealTypeLabel)}
                          </Text>
                        </View>
                      </View>
                    )}
                  </View>
                  <LinearGradient colors={getGradientColors(getItemStatusColor(item.itemStatus))} style={styles.itemStatusBadge} >
                    <Text style={styles.itemStatusText}>
                      {getTranslation(item.itemStatus)}
                    </Text>
                  </LinearGradient>
                </View>

                {isDeal && bundleItems.length > 0 && (
                  <View style={styles.bundleIncludesSection}>
                    <View style={styles.bundleIncludesHeader}>
                      <MaterialIcons name="restaurant" size={13} color="#6200EA" />
                      <Text style={styles.bundleIncludesHeaderText}>
                        {(getTranslation("includeditems")).toUpperCase()}
                      </Text>
                      <View style={styles.bundleCountPill}>
                        <Text style={styles.bundleCountPillText}>
                          {bundleItems.length}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.bundleItemsFlow}>
                      {bundleItems.map((bi, biIdx) => {
                        const isItemUnlim = isUnlimitedDeal && Boolean(bi?.isunlimited ?? bi?.isUnlimited);
                        const biName = typeof bi?.itemname === 'object'
                          ? (bi?.itemname?.en || bi?.itemname?.name || JSON.stringify(bi.itemname))
                          : String(bi?.itemname || '');
                        return (
                          <View key={bi?.itemid || bi?._id || biIdx} style={styles.bundleItemRow}>
                            <View style={[styles.bundlePillQty, isItemUnlim && styles.bundlePillUnlimited]}>
                              {isItemUnlim ? (
                                <MaterialIcons name="all-inclusive" size={13} color="#7E22CE" />
                              ) : (
                                <Text style={styles.bundlePillQtyText}>
                                  {`${bi?.qty || 1}x`}
                                </Text>
                              )}
                            </View>
                            <Text style={styles.bundleItemName}>{biName}</Text>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                )}

                {item.addons && item.addons.length > 0 && (
                  <View style={styles.addonsContainer}>
                    <Text style={styles.addonHeaderText}>{getTranslation("addons")}:</Text>
                    <View style={styles.addonsList}>
                      {item.addons.map((addon, addonIndex) => {
                        const aName = typeof addon === 'string' ? addon : (addon?.addonname || addon?.name || '');
                        return (
                          <View key={addonIndex} style={styles.addonItem}>
                            <Text style={styles.addonBullet}>•</Text>
                            <Text style={styles.addonText}>{String(aName)}</Text>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                )}

                {item.specialInstructions && item.specialInstructions.trim() !== "" && (
                  <View style={styles.instructionContainer}>
                    <MaterialIcons name="note" size={16} color="#FF9800" style={styles.instructionIcon} />
                    <View style={styles.instructionContent}>
                      <Text style={styles.instructionLabel}>{getTranslation("specialinstructions")}</Text>
                      <Text style={styles.instructionText}>{item.specialInstructions}</Text>
                    </View>
                  </View>
                )}

                {item.itemAssignedToEmployeeName && item.itemAssignedToEmployeeName !== 'Unassigned' && (
                  <View style={styles.assignmentInfo}>
                    <MaterialIcons name="person" size={16} color="#4CAF50" style={styles.assignmentIcon} />
                    <Text style={styles.assignmentText}>
                      {getTranslation("Assignedto")}: {item.itemAssignedToEmployeeName}
                    </Text>
                  </View>
                )}

                {assignToChef && kot.status === 'Confirmed' && item.itemAssignedToEmployeeName === 'Unassigned' && (
                  <LinearGradient colors={['#673AB7', '#512DA8']} style={styles.itemAssignButton} >
                    <TouchableOpacity style={styles.itemAssignButtonInner} onPress={() => navigateToAssignEmployeeitem(kot, item)} >
                      <MaterialIcons name="person-add" size={16} color="#FFFFFF" style={styles.buttonIcon} />
                      <Text style={styles.itemAssignButtonText}>{getTranslation("assignitem")}</Text>
                    </TouchableOpacity>
                  </LinearGradient>
                )}
              </View>
            );
          })}
        </View>

        <View style={styles.buttonRow}>
          {kot.status === 'Open' && (
            <LinearGradient colors={getGradientColors(getKotStatusColor('Confirmed'))} style={styles.actionButton} >
              <TouchableOpacity style={styles.actionButtonInner} onPress={() => handleUpdateKOTStatus(kot.orderId, kot.kotNo, 'Confirmed')} >
                <Text style={styles.buttonText}>{getTranslation("confirmkot")}</Text>
              </TouchableOpacity>
            </LinearGradient>
          )}

          {kot.status === 'Confirmed' && (
            <>
              {canSetToRunning && (
                <LinearGradient colors={getGradientColors(getKotStatusColor('Running'))} style={styles.actionButton} >
                  <TouchableOpacity style={styles.actionButtonInner} onPress={() => handleUpdateKOTStatus(kot.orderId, kot.kotNo, 'Running')} >
                    <Text style={styles.buttonText}>{getTranslation("settorunning")}</Text>
                  </TouchableOpacity>
                </LinearGradient>
              )}
              {assignToChef && !hasAnyItemAssigned && (
                <LinearGradient colors={['#9C27B0', '#7B1FA2']} style={styles.actionButton} >
                  <TouchableOpacity style={styles.actionButtonInner} onPress={() => navigateToAssignEmployee(kot)} >
                    <Text style={styles.buttonText}>{getTranslation("assignkot")}</Text>
                  </TouchableOpacity>
                </LinearGradient>
              )}
            </>
          )}

          {kot.status === 'Running' && canSetToReadyToServe && (
            <LinearGradient colors={['#4CAF50', '#388E3C']} style={styles.actionButton} >
              <TouchableOpacity style={styles.actionButtonInner} onPress={() => handleUpdateKOTStatus(kot.orderId, kot.kotNo, 'Ready to Serve')} >
                <Text style={styles.buttonText}>{getTranslation("Ready to Serve")}</Text>
              </TouchableOpacity>
            </LinearGradient>
          )}
        </View>
      </LinearGradient>
    )
  };

  return (
    <View style={styles.container} >
      <SearchBar
        search={searchQuery}
        onSearchChange={setSearchQuery}
        placeholder="searchorders"
        showClearButton={true}
        disabled={loadingEmployeeDetails}
      />

      {/* Top action toolbar for Recall and Cancelled KOTs */}
      <View style={styles.topToolbar}>
        <TouchableOpacity
          style={styles.toolbarRecallBtn}
          activeOpacity={0.8}
          onPress={() => {
            setShowRecallModal(true);
            fetchRecentCompletedKots();
          }}
        >
          <MaterialIcons name="history" size={18} color="#2563EB" />
          <Text style={styles.toolbarRecallText}>{getTranslation("recall")}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolbarCancelledBtn}
          activeOpacity={0.8}
          onPress={() => {
            setShowCancelledModal(true);
            fetchRecentCancelledKots();
          }}
        >
          <MaterialIcons name="cancel" size={18} color="#DC2626" />
          <Text style={styles.toolbarCancelledText}>{getTranslation("cancelledkots")}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.tabContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {tabs.map((tab) => (
            <TouchableOpacity key={tab} onPress={() => setSelectedTab(tab)}>
              {selectedTab === tab ? (
                <LinearGradient
                  colors={tab === 'All' ? ['#607D8B', '#455A64'] : getGradientColors(getKotStatusColor(tab))}
                  style={styles.tabButton}
                >
                  <Text style={[styles.tabButtonText, styles.selectedTabButtonText]}>
                    {getTranslation(tab)}
                  </Text>
                </LinearGradient>
              ) : (
                <View style={styles.tabButton}>
                  <Text style={styles.tabButtonText}>
                    {getTranslation(tab)}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.scrollViewContent} refreshControl={!loadingEmployeeDetails && !loadingOrders && !showShimmer ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} {...theme.refreshControl} /> : null}  >
        {(loadingEmployeeDetails || loadingOrders || showShimmer) && kitchenKOTs.length === 0 ? (
          <KitchenShimmer />
        ) : filteredKOTs.length > 0 ? (
          <View style={styles.cardsContainer}>
            {filteredKOTs.map(renderKOTCard)}
          </View>
        ) : (
          !loadingEmployeeDetails && (
            <View style={styles.centered}>
              <MaterialIcons name="restaurant-menu" size={80} color="#ccc" style={styles.emptyStateIcon} />
              {selectedTab === 'All' ? (
                <Text style={styles.emptyStateText}>{getTranslation("nokitchenorderavailable")}</Text>
              ) : (
                <Text style={styles.emptyStateText}>{getTranslation("nokitchenavailablefor")} {getTranslation(selectedTab)} {getTranslation("status")}.</Text>
              )}
            </View>
          )
        )}
      </ScrollView>

      <LoadingModal
        visible={isUpdatingKOT}
        loadingText={getTranslation("updatingkotstatus")}
      />

      {/* Recall Modal for Recently Completed KOTs */}
      <Modal
        visible={showRecallModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowRecallModal(false)}
      >
        <View style={styles.modalBackdrop}>
          {showRecallModal && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <View style={[styles.modalHeaderIconBadge, styles.recallModalIconBadge]}>
                  <MaterialIcons name="history" size={22} color="#2563EB" />
                </View>
                <Text style={styles.modalTitleText}>{getTranslation("recentlycompleted")}</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setShowRecallModal(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <MaterialIcons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalBodyScroll} showsVerticalScrollIndicator={false}>
              {loadingCompleted ? (
                <View style={styles.modalCenterContainer}>
                  <ActivityIndicator size="large" color="#2563EB" />
                </View>
              ) : recentCompletedKots.length === 0 ? (
                <View style={styles.modalCenterContainer}>
                  <MaterialIcons name="history" size={48} color="#CBD5E1" />
                  <Text style={styles.modalEmptyText}>{getTranslation("norecentkots")}</Text>
                </View>
              ) : (
                <View style={styles.modalListContainer}>
                  {recentCompletedKots.map((kot) => {
                    const tableDisplay = getTableDisplayFromKot(kot);
                    const kKey = cardKey(kot);
                    const isRestoring = restoringKotKey === kKey;
                    return (
                      <View key={kKey} style={styles.recallItemCard}>
                        <View style={styles.recallItemHeader}>
                          <View style={styles.recallTitleGroup}>
                            <View style={styles.recallNoRow}>
                              <Text style={styles.recallKotNo}>{getTranslation("kot")} #{kot.kotNo}</Text>
                              <Text style={styles.recallOrderNo}>{getTranslation("order")} #{kot.orderNo}</Text>
                            </View>
                            {kot.ordertype ? (
                              <View style={[styles.orderTypeBadgeSmall, { backgroundColor: getOrderTypeBackgroundColor(kot.ordertype) }]}>
                                <MaterialIcons name={getOrderTypeIcon(kot.ordertype)} size={13} color="#FFFFFF" />
                                <Text style={styles.orderTypeBadgeSmallText}>{getTranslation(kot.ordertype)}</Text>
                              </View>
                            ) : null}
                          </View>

                          <TouchableOpacity
                            style={[styles.restoreBtn, isRestoring && styles.restoreBtnDisabled]}
                            onPress={() => handleRestoreKot(kot)}
                            disabled={isRestoring}
                            activeOpacity={0.7}
                          >
                            {isRestoring ? (
                              <ActivityIndicator size="small" color="#2563EB" />
                            ) : (
                              <MaterialIcons name="restore" size={17} color="#2563EB" />
                            )}
                            <Text style={styles.restoreBtnText}>{getTranslation("restorekot")}</Text>
                          </TouchableOpacity>
                        </View>

                        <View style={styles.recallMetaRow}>
                          {kot.customername ? (
                            <View style={styles.recallMetaItem}>
                              <MaterialIcons name="person" size={14} color="#64748B" />
                              <Text style={styles.recallMetaText} numberOfLines={1}>{kot.customername}</Text>
                            </View>
                          ) : null}
                          {tableDisplay ? (
                            <View style={styles.recallMetaItem}>
                              <MaterialIcons name="table-restaurant" size={14} color="#64748B" />
                              <Text style={styles.recallMetaText} numberOfLines={1}>{tableDisplay}</Text>
                            </View>
                          ) : null}
                          {kot.kotItems && Array.isArray(kot.kotItems) ? (
                            <View style={styles.recallMetaItem}>
                              <MaterialIcons name="restaurant-menu" size={14} color="#64748B" />
                              <Text style={styles.recallMetaText}>{kot.kotItems.length} {getTranslation(kot.kotItems.length === 1 ? "item" : "items")}</Text>
                            </View>
                          ) : null}
                          {(kot.kotGeneratedAtFormatted || kot.kotGeneratedAt) ? (
                            <View style={styles.recallMetaItem}>
                              <MaterialIcons name="schedule" size={14} color="#64748B" />
                              <Text style={styles.recallMetaText}>
                                {kot.kotGeneratedAtFormatted || formatOrderDate(kot.kotGeneratedAt)}
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        {kot.kotItems && Array.isArray(kot.kotItems) && kot.kotItems.length > 0 && (
                          <View style={styles.recallItemsBox}>
                            {kot.kotItems.map((item, idx) => {
                              const rawBI = Array.isArray(item?.bundleItems) && item.bundleItems.length > 0
                                ? item.bundleItems
                                : (Array.isArray(item?.bundleitems) && item.bundleitems.length > 0
                                  ? item.bundleitems
                                  : (Array.isArray(item?.items) && item.items.length > 0 ? item.items : []));
                              const itemIsDeal = Boolean(item?.isDeal || item?.isdeal || item?.bundletype || item?.bundleType || rawBI.length > 0);
                              const itemBType = item?.bundletype || item?.bundleType || (itemIsDeal ? (rawBI.length > 0 ? 'Combo' : 'Deal') : null);
                              const isUnlimDeal = String(itemBType || '').toLowerCase() === 'unlimited';
                              const dealLbl = itemBType ? getTranslation(String(itemBType).toLowerCase()) : getTranslation("deal");
                              const bItems = rawBI.map((bi) => ({
                                itemname: typeof bi === 'string' ? bi : (bi?.itemname || bi?.name || ''),
                                qty: bi?.qty || bi?.quantity || 1,
                                isunlimited: Boolean(bi?.isunlimited ?? bi?.isUnlimited),
                              }));
                              const sName = typeof (item?.itemname || item?.itemName) === 'object'
                                ? ((item.itemname || item.itemName)?.en || (item.itemname || item.itemName)?.name || '')
                                : String(item?.itemname || item?.itemName || '');

                              return (
                                <View key={idx} style={styles.recallItemWrapper}>
                                  <View style={styles.recallItemRow}>
                                    <View style={styles.recallItemLeft}>
                                      {renderDietIcon(item)}
                                      <Text style={styles.recallItemName} numberOfLines={1}>
                                        {sName}
                                      </Text>
                                      {itemIsDeal && (
                                        <View style={styles.dealBadge}>
                                          <Text style={styles.dealBadgeText}>{String(dealLbl)}</Text>
                                        </View>
                                      )}
                                    </View>
                                    <Text style={styles.recallItemQty}>{formatOrderItemQtyLabel(item)}</Text>
                                  </View>
                                  {itemIsDeal && bItems.length > 0 && (
                                    <View style={styles.bundleIncludesContainerRecall}>
                                      <Text style={styles.bundleIncludesTextRecall}>
                                        <Text style={styles.bundleIncludesLabelRecall}>{getTranslation("includes")}: </Text>
                                        {bItems.map(bi => {
                                          const isItemUnlim = isUnlimDeal && Boolean(bi.isunlimited);
                                          const qtyPrefix = isItemUnlim ? '∞' : `${bi.qty || 1}x`;
                                          const nameStr = typeof bi.itemname === 'object' ? (bi.itemname?.en || bi.itemname?.name || '') : String(bi.itemname || '');
                                          return `${qtyPrefix} ${nameStr}`;
                                        }).join(", ")}
                                      </Text>
                                    </View>
                                  )}
                                </View>
                              );
                            })}
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
        <AppToast isInsideModal={true} />
      </Modal>

      {/* Cancelled Modal for Cancelled KOTs */}
      <Modal
        visible={showCancelledModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowCancelledModal(false)}
      >
        <View style={styles.modalBackdrop}>
          {showCancelledModal && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <View style={[styles.modalHeaderIconBadge, styles.cancelledModalIconBadge]}>
                  <MaterialIcons name="cancel" size={22} color="#DC2626" />
                </View>
                <Text style={styles.modalTitleText}>{getTranslation("cancelledkots")}</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setShowCancelledModal(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <MaterialIcons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalBodyScroll} showsVerticalScrollIndicator={false}>
              {loadingCancelled ? (
                <View style={styles.modalCenterContainer}>
                  <ActivityIndicator size="large" color="#DC2626" />
                </View>
              ) : recentCancelledKots.length === 0 ? (
                <View style={styles.modalCenterContainer}>
                  <MaterialIcons name="cancel" size={48} color="#CBD5E1" />
                  <Text style={styles.modalEmptyText}>{getTranslation("nocancelledkots")}</Text>
                </View>
              ) : (
                <View style={styles.modalListContainer}>
                  {recentCancelledKots.map((kot) => {
                    const elapsedSecs = getKotElapsedSeconds(kot, nowMs);
                    const tableDisplay = getTableDisplayFromKot(kot);
                    const kKey = cardKey(kot);
                    const totalQty = kot.kotItems && Array.isArray(kot.kotItems)
                      ? kot.kotItems.reduce((acc, item) => acc + (item.qty || item.quantity || 0), 0)
                      : 0;

                    return (
                      <View key={kKey} style={styles.cancelledCard}>
                        {/* Header */}
                        <View style={styles.cancelledCardHeader}>
                          <View style={styles.cancelledHeaderTop}>
                            <Text style={styles.cancelledKotNo}>{getTranslation("kot")} #{kot.kotNo}</Text>
                            <View style={styles.cancelledBadgeRow}>
                              {kot.ordertype ? (
                                <View style={[styles.orderTypeBadgeSmall, { backgroundColor: getOrderTypeBackgroundColor(kot.ordertype) }]}>
                                  <MaterialIcons name={getOrderTypeIcon(kot.ordertype)} size={13} color="#FFFFFF" />
                                  <Text style={styles.orderTypeBadgeSmallText}>{getTranslation(kot.ordertype)}</Text>
                                </View>
                              ) : null}
                              <View style={styles.cancelledStatusBadge}>
                                <Text style={styles.cancelledStatusText}>{getTranslation("cancelled")}</Text>
                              </View>
                            </View>
                          </View>

                          <View style={styles.cancelledHeaderBottom}>
                            <Text style={styles.cancelledOrderNo}>{getTranslation("order")} #{kot.orderNo}</Text>
                            <View style={styles.cancelledTimerBadge}>
                              <MaterialIcons name="timer" size={13} color="#64748B" />
                              <Text style={styles.cancelledTimerText}>{formatElapsedTimer(elapsedSecs)}</Text>
                            </View>
                          </View>
                        </View>

                        {/* Order Details Info */}
                        <View style={styles.cancelledInfoGrid}>
                          {kot.customername ? (
                            <View style={styles.cancelledInfoItem}>
                              <MaterialIcons name="person" size={14} color="#64748B" />
                              <Text style={styles.cancelledInfoText} numberOfLines={1}>{kot.customername}</Text>
                            </View>
                          ) : null}
                          {kot.employeename ? (
                            <View style={styles.cancelledInfoItem}>
                              <MaterialIcons name="badge" size={14} color="#64748B" />
                              <Text style={styles.cancelledInfoText} numberOfLines={1}>{kot.employeename}</Text>
                            </View>
                          ) : null}
                          {(kot.kotGeneratedAtFormatted || kot.kotGeneratedAt) ? (
                            <View style={styles.cancelledInfoItem}>
                              <MaterialIcons name="schedule" size={14} color="#64748B" />
                              <Text style={styles.cancelledInfoText}>
                                {kot.kotGeneratedAtFormatted || formatOrderDate(kot.kotGeneratedAt)}
                              </Text>
                            </View>
                          ) : null}
                          {tableDisplay ? (
                            <View style={styles.cancelledInfoItem}>
                              <MaterialIcons name="table-restaurant" size={14} color="#64748B" />
                              <Text style={styles.cancelledInfoText} numberOfLines={1}>{tableDisplay}</Text>
                            </View>
                          ) : null}
                        </View>

                        {/* Cancellation Meta Box */}
                        {(kot.cancelledAtFormatted || kot.cancelledat || kot.cancelledby || kot.cancelreason) ? (
                          <View style={styles.cancellationMetaBox}>
                            {(kot.cancelledAtFormatted || kot.cancelledat) ? (
                              <View style={styles.cancellationMetaLine}>
                                <MaterialIcons name="event-note" size={14} color="#B91C1C" />
                                <Text style={styles.cancellationMetaLabel}>
                                  {getTranslation("cancelledat")}:{' '}
                                  <Text style={styles.cancellationMetaVal}>
                                    {kot.cancelledAtFormatted || formatOrderDate(kot.cancelledat)}
                                  </Text>
                                </Text>
                              </View>
                            ) : null}

                            {kot.cancelledby ? (
                              <View style={styles.cancellationMetaLine}>
                                <MaterialIcons name="badge" size={14} color="#B91C1C" />
                                <Text style={styles.cancellationMetaLabel}>
                                  {getTranslation("cancelledby")}:{' '}
                                  <Text style={styles.cancellationMetaVal}>{kot.cancelledby}</Text>
                                </Text>
                              </View>
                            ) : null}

                            {kot.cancelreason ? (
                              <View style={styles.cancellationReasonBox}>
                                <Text style={styles.cancellationReasonLabel}>{getTranslation("cancelreason")}:</Text>
                                <Text style={styles.cancellationReasonText}>{kot.cancelreason}</Text>
                              </View>
                            ) : null}
                          </View>
                        ) : null}

                        {/* Items Section */}
                        {kot.kotItems && Array.isArray(kot.kotItems) && kot.kotItems.length > 0 ? (
                          <View style={styles.cancelledItemsSection}>
                            <View style={styles.cancelledItemsHeaderRow}>
                              <Text style={styles.cancelledItemsCountText}>
                                {kot.kotItems.length} {getTranslation("item")}{kot.kotItems.length !== 1 ? '(s)' : ''}
                              </Text>
                              <Text style={styles.cancelledItemsCountText}>
                                {totalQty} {getTranslation("qty")}{totalQty !== 1 ? '(s)' : ''}
                              </Text>
                            </View>

                            <View style={styles.cancelledItemsList}>
                              {kot.kotItems.map((item, idx) => {
                                const rawBI = Array.isArray(item?.bundleItems) && item.bundleItems.length > 0
                                  ? item.bundleItems
                                  : (Array.isArray(item?.bundleitems) && item.bundleitems.length > 0
                                    ? item.bundleitems
                                    : (Array.isArray(item?.items) && item.items.length > 0 ? item.items : []));
                                const itemIsDeal = Boolean(item?.isDeal || item?.isdeal || item?.bundletype || item?.bundleType || rawBI.length > 0);
                                const itemBType = item?.bundletype || item?.bundleType || (itemIsDeal ? (rawBI.length > 0 ? 'Combo' : 'Deal') : null);
                                const isUnlimDeal = String(itemBType || '').toLowerCase() === 'unlimited';
                                const dealLbl = itemBType ? getTranslation(String(itemBType).toLowerCase()) : getTranslation("deal");
                                const bItems = rawBI.map((bi) => ({
                                  itemname: typeof bi === 'string' ? bi : (bi?.itemname || bi?.name || ''),
                                  qty: bi?.qty || bi?.quantity || 1,
                                  isunlimited: Boolean(bi?.isunlimited ?? bi?.isUnlimited),
                                }));
                                const sName = typeof (item?.itemname || item?.itemName) === 'object'
                                  ? ((item.itemname || item.itemName)?.en || (item.itemname || item.itemName)?.name || '')
                                  : String(item?.itemname || item?.itemName || '');

                                return (
                                  <View key={idx} style={styles.cancelledItemRow}>
                                    <View style={styles.cancelledItemLeft}>
                                      <View style={styles.cancelledItemNameRow}>
                                        {renderDietIcon(item)}
                                        <Text style={styles.cancelledItemNameText} numberOfLines={1}>
                                          {sName}
                                        </Text>
                                        {itemIsDeal && (
                                          <View style={styles.dealBadge}>
                                            <Text style={styles.dealBadgeText}>{String(dealLbl)}</Text>
                                          </View>
                                        )}
                                      </View>
                                      {itemIsDeal && bItems.length > 0 && (
                                        <Text style={styles.cancelledBundleIncludesText}>
                                          {getTranslation("includes")}: {bItems.map(bi => {
                                            const isItemUnlim = isUnlimDeal && Boolean(bi.isunlimited);
                                            const qtyPrefix = isItemUnlim ? '∞' : `${bi.qty || 1}x`;
                                            const nameStr = typeof bi.itemname === 'object' ? (bi.itemname?.en || bi.itemname?.name || '') : String(bi.itemname || '');
                                            return `${qtyPrefix} ${nameStr}`;
                                          }).join(", ")}
                                        </Text>
                                      )}
                                      {item.addons && Array.isArray(item.addons) && item.addons.length > 0 ? (
                                        <Text style={styles.cancelledItemAddonsText}>
                                          + {item.addons.map((a) => typeof a === 'string' ? a : (a.addonname || a.addonName || a.name || '')).join(', ')}
                                        </Text>
                                      ) : null}
                                      {item.specialInstructions ? (
                                        <Text style={styles.cancelledItemNotesText}>
                                          {item.specialInstructions}
                                        </Text>
                                      ) : null}
                                    </View>
                                    <Text style={styles.cancelledItemQtyBadge}>
                                      {formatOrderItemQtyLabel(item)}
                                    </Text>
                                  </View>
                                );
                              })}
                            </View>
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
        <AppToast isInsideModal={true} />
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  kotStationIcon: {
    marginRight: 3,
  },
  recallModalIconBadge: {
    backgroundColor: '#EFF6FF',
  },
  cancelledModalIconBadge: {
    backgroundColor: '#FEE2E2',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyStateIcon: {
    marginBottom: 20,
  },
  emptyStateText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    paddingHorizontal: 20,
    lineHeight: 24,
  },
  tabContainer: {
    flexDirection: 'row',
    paddingVertical: 10,
    width: "96%",
    marginLeft: "2%",
    marginRight: "2%"
  },
  tabButton: {
    paddingVertical: 10,
    paddingHorizontal: 15,
    marginHorizontal: 5,
    borderRadius: 20,
    backgroundColor: '#eee',
    overflow: 'hidden',
  },
  tabButtonText: {
    color: '#333',
    fontWeight: 'bold',
  },
  selectedTabButtonText: {
    color: '#fff',
  },
  scrollViewContent: {
    flexGrow: 1,
    padding: 10,
  },
  cardsContainer: {
    flexDirection: 'column',
  },
  card: {
    width: "100%",
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#E8F4FD',
  },
  kotTitleContainer: {
    flex: 1,
  },
  kotTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  kotStationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  kotStationBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4338CA',
  },
  cardTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 4,
  },
  orderTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
    alignSelf: 'flex-start',
    marginTop: 6,
  },
  orderTypeIcon: {
    marginRight: 6,
  },
  orderTypeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  orderTypeDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    flexWrap: 'wrap',
  },
  kdsTimerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 6,
    gap: 4,
    alignSelf: 'flex-end',
  },
  kdsTimerIcon: {
    marginRight: 2,
  },
  kdsTimerText: {
    fontSize: 12,
    fontWeight: '700',
  },
  kdsDelayedFlag: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
    marginLeft: 3,
  },
  kdsDelayedFlagText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  kotGeneratedDateText: {
    fontSize: 12,
    marginTop: 5,
    color: '#666',
    fontWeight: '500',
  },
  aiPrepBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 5,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    alignSelf: 'flex-end',
  },
  aiPrepBadgeLow: {
    backgroundColor: '#F0F9FF',
    borderColor: '#BAE6FD',
  },
  aiPrepBadgeMed: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  aiPrepBadgeHigh: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  aiPrepBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  iconStyle: {
    marginRight: 5,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  infoItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 10,
  },
  infoContent: {
    marginLeft: 8,
    flex: 1,
  },
  infoValue: {
    fontSize: 14,
    color: '#2C3E50',
    fontWeight: '600',
  },
  areaTableLineSpacing: {
    marginTop: 4,
  },
  itemsContainer: {
    marginTop: 15,
    borderTopWidth: 1,
    borderTopColor: '#E8F4FD',
    paddingTop: 15,
  },
  itemsHeaderContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },
  itemsHeader: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginLeft: 8,
  },
  itemCard: {
    backgroundColor: '#F8F9FA',
    borderRadius: 12,
    padding: 15,
    marginBottom: 12,
    borderWidth: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  itemInfo: {
    flex: 1,
    marginRight: 10,
  },
  itemNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  itemName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2C3E50',
    flex: 1,
  },
  itemStatusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 15,
    minWidth: 80,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  itemStatusText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 12,
  },
  dealBadgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 2,
  },
  dealBadge: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  dealBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#D97706',
    textTransform: 'capitalize',
    letterSpacing: 0.3,
  },
  bundleIncludesSection: {
    marginTop: 8,
    backgroundColor: '#EDE5FF',
    borderWidth: 1,
    borderColor: '#C8B6FF',
    borderRadius: 8,
    padding: 8,
  },
  bundleIncludesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 6,
  },
  bundleIncludesHeaderText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#4B00B5',
    letterSpacing: 0.5,
  },
  bundleCountPill: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
    marginLeft: 2,
  },
  bundleCountPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#6200EA',
  },
  bundleItemsFlow: {
    flexDirection: 'column',
    gap: 5,
  },
  bundleItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  bundlePillQty: {
    backgroundColor: '#EDE5FF',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 20,
  },
  bundlePillQtyText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#4B00B5',
  },
  bundlePillUnlimited: {
    backgroundColor: '#F3E8FF',
    borderWidth: 1,
    borderColor: '#D8B4FE',
  },
  bundleItemName: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#1F2937',
  },
  recallItemWrapper: {
    paddingVertical: 2,
  },
  bundleIncludesContainerRecall: {
    marginTop: 2,
    paddingLeft: 20,
  },
  bundleIncludesTextRecall: {
    fontSize: 11.5,
    color: '#64748B',
    fontStyle: 'italic',
    lineHeight: 16,
  },
  bundleIncludesLabelRecall: {
    fontWeight: '700',
    color: '#334155',
    fontStyle: 'normal',
  },
  cancelledBundleIncludesText: {
    fontSize: 11.5,
    color: '#94A3B8',
    marginLeft: 20,
    marginTop: 2,
    fontStyle: 'italic',
    lineHeight: 16,
  },
  addonsContainer: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E9ECEF',
  },
  addonHeaderText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 4,
  },
  addonsList: {
    flexDirection: 'column',
    gap: 2,
  },
  addonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 1,
  },
  addonBullet: {
    fontSize: 14,
    color: '#475569',
    fontWeight: 'bold',
    marginRight: 4,
  },
  addonText: {
    fontSize: 12.5,
    color: '#334155',
    fontWeight: '500',
  },
  instructionContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E9ECEF',
  },
  instructionIcon: {
    marginRight: 8,
    marginTop: 2,
  },
  instructionContent: {
    flex: 1,
  },
  instructionLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#FF9800',
    marginBottom: 4,
  },
  instructionText: {
    fontSize: 13,
    color: '#495057',
    fontStyle: 'italic',
    lineHeight: 18,
  },
  assignmentInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E9ECEF',
  },
  assignmentIcon: {
    marginRight: 8,
  },
  assignmentText: {
    fontSize: 13,
    color: '#4CAF50',
    fontWeight: '600',
    flex: 1,
  },
  kotStatusDateColumn: {
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: 4,
  },
  kotStatusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    minWidth: 100,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  kotStatusText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 14,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  actionButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    overflow: 'hidden',
  },
  actionButtonInner: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 15,
  },
  itemAssignButton: {
    marginTop: 12,
    alignSelf: 'flex-end',
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#673AB7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  itemAssignButtonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  itemAssignButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 13,
    marginLeft: 6,
  },
  buttonIcon: {
    marginRight: 4,
  },
  // Top Action Toolbar
  topToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 8,
  },
  toolbarRecallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    gap: 6,
  },
  toolbarRecallText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1D4ED8',
  },
  toolbarCancelledBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    gap: 6,
  },
  toolbarCancelledText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#DC2626',
  },

  // Modal Backdrop & Base Card
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxHeight: '88%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    backgroundColor: '#FFFFFF',
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalHeaderIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitleText: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1F2937',
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBodyScroll: {
    padding: 14,
    flexGrow: 1,
  },
  modalCenterContainer: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  modalEmptyText: {
    fontSize: 15,
    color: '#64748B',
    textAlign: 'center',
    fontWeight: '500',
  },
  modalListContainer: {
    gap: 12,
  },

  // Recall Item Card
  recallItemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
    gap: 10,
  },
  recallItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recallTitleGroup: {
    gap: 4,
  },
  recallNoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  recallKotNo: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
  },
  recallOrderNo: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  orderTypeBadgeSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    gap: 4,
  },
  orderTypeBadgeSmallText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  restoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 5,
  },
  restoreBtnDisabled: {
    opacity: 0.6,
  },
  restoreBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  recallMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  recallMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  recallMetaText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  recallItemsBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 10,
    gap: 6,
  },
  recallItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recallItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    marginRight: 8,
  },
  recallItemName: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '600',
    flex: 1,
  },
  recallItemQty: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },

  // Cancelled KOT Card
  cancelledCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderLeftWidth: 4,
    borderLeftColor: '#DC2626',
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
    gap: 10,
  },
  cancelledCardHeader: {
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#FEE2E2',
    paddingBottom: 8,
  },
  cancelledHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cancelledKotNo: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
  },
  cancelledBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cancelledStatusBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  cancelledStatusText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
  },
  cancelledHeaderBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cancelledOrderNo: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  cancelledTimerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    gap: 4,
  },
  cancelledTimerText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  cancelledInfoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  cancelledInfoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  cancelledInfoText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },

  // Cancellation Meta Box
  cancellationMetaBox: {
    backgroundColor: '#FEF2F2',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: 10,
    gap: 6,
  },
  cancellationMetaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cancellationMetaLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#991B1B',
  },
  cancellationMetaVal: {
    fontWeight: '500',
    color: '#7F1D1D',
  },
  cancellationReasonBox: {
    borderLeftWidth: 3,
    borderLeftColor: '#DC2626',
    paddingLeft: 8,
    marginTop: 2,
  },
  cancellationReasonLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#991B1B',
    marginBottom: 2,
  },
  cancellationReasonText: {
    fontSize: 12,
    fontStyle: 'italic',
    color: '#B91C1C',
  },

  // Cancelled Items Section
  cancelledItemsSection: {
    borderTopWidth: 1,
    borderTopColor: '#FEE2E2',
    paddingTop: 8,
    gap: 6,
  },
  cancelledItemsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cancelledItemsCountText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
  },
  cancelledItemsList: {
    gap: 8,
  },
  cancelledItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FAFAFA',
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  cancelledItemLeft: {
    flex: 1,
    marginRight: 8,
    gap: 2,
  },
  cancelledItemNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cancelledItemNameText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
    textDecorationLine: 'line-through',
    flex: 1,
  },
  cancelledItemAddonsText: {
    fontSize: 11,
    color: '#94A3B8',
    marginLeft: 20,
    fontStyle: 'italic',
  },
  cancelledItemNotesText: {
    fontSize: 11,
    color: '#94A3B8',
    marginLeft: 20,
  },
  cancelledItemQtyBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },

  // Diet Badges (Veg / Non-Veg)
  dietBadge: {
    width: 14,
    height: 14,
    borderRadius: 3,
    borderWidth: 1.2,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  dietBadgeVeg: {
    borderColor: '#2E7D32',
  },
  dietBadgeNonVeg: {
    borderColor: '#C62828',
  },
  dietDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dietDotVeg: {
    backgroundColor: '#2E7D32',
  },
  dietDotNonVeg: {
    backgroundColor: '#C62828',
  },
});

export default Kitchen_HeadChef;