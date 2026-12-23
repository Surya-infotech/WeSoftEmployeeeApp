import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import moment from "moment-timezone";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppToast from "../../Components/Custom/AppToast";
import CustomInput from "../../Components/Custom/CustomInput";
import { registerLogoutCacheClearer } from "../../utils/employeeAuthSession";
import { getEmployeeToken } from "../../utils/secureTokenStorage";
import TimeClockShimmer from "../../Components/Custom/Shimmer/Profile/TimeClockShimmer";
import { showToast } from "../../Components/Custom/Toast";
import { useTranslation } from "../../context/translation";
import { useDateFormat } from "../../hooks/useDateFormat";
import theme from "../../styles/theme";
import {
  getDeviceGeoCoordinates,
  getHrmsBackendUrl,
  isHrmsLockedError,
} from "../../utils/hrmsClientHelper";

const formatDurationText = (minutes = 0) => {
  const safe = Math.max(0, Math.round(Number(minutes) || 0));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${hrs}h ${String(mins).padStart(2, "0")}m`;
};

const formatAttendanceTime = (utcStr, timeZone = "UTC", timeFormat = "hh:mm A") => {
  if (!utcStr) return "--:--";
  try {
    return moment.tz(utcStr, timeZone).format(timeFormat || "hh:mm A");
  } catch {
    return String(utcStr).slice(11, 16) || "--:--";
  }
};

const formatShiftDate = (shiftDateLocal, dateFormat = "DD/MM/YYYY") => {
  if (!shiftDateLocal) return "";
  const parsed = moment(shiftDateLocal, "YYYY-MM-DD", true);
  if (parsed.isValid()) {
    return parsed.format(dateFormat || "DD/MM/YYYY");
  }
  return String(shiftDateLocal);
};

const formatLocalTimeStr = (hhmm, timeFormat = "hh:mm A") => {
  if (!hhmm) return "";
  const parsed = moment(String(hhmm).trim(), ["HH:mm", "H:mm"], true);
  return parsed.isValid() ? parsed.format(timeFormat || "hh:mm A") : String(hhmm);
};

const getAttendanceBadge = (status) => {
  switch (status) {
    case "on_break":
      return {
        bg: "#FFF3E0",
        text: "#F57C00",
        border: "#FFE0B2",
        labelKey: "statusonbreak",
      };
    case "clocked_in":
      return {
        bg: "#E8F5E9",
        text: "#2E7D32",
        border: "#C8E6C9",
        labelKey: "statusclockedin",
      };
    case "clocked_out":
      return {
        bg: "#F3F4F6",
        text: "#6B7280",
        border: "#E5E7EB",
        labelKey: "statusclockedout",
      };
    case "needs_review":
      return {
        bg: "#FEF3C7",
        text: "#B45309",
        border: "#FDE68A",
        labelKey: "statusneedsreview",
      };
    case "approved":
      return {
        bg: "#DBEAFE",
        text: "#1D4ED8",
        border: "#BFDBFE",
        labelKey: "statusapproved",
      };
    case "locked":
      return {
        bg: "#EDE9FE",
        text: "#6D28D9",
        border: "#DDD6FE",
        labelKey: "statuslocked",
      };
    default:
      return {
        bg: "#F3F4F6",
        text: "#6B7280",
        border: "#E5E7EB",
        labelKey: "notclockedin",
      };
  }
};

const ACTION_BUTTON_GRADIENTS = {
  clockIn: [theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd],
  startBreak: ["#F59E0B", "#D97706"],
  endBreak: [theme.colors.gradientStart, theme.colors.gradientEnd],
  clockOut: ["#DC2626", "#B91C1C"],
};

let cachedTimeClockStatus = null;
registerLogoutCacheClearer(() => {
  cachedTimeClockStatus = null;
});

const TimeClockScreen = () => {
  const navigation = useNavigation();
  const { getTranslation } = useTranslation();
  const { dateFormat: userDateFormat, timeFormat: userTimeFormat, refreshFormatSettings } = useDateFormat();
  const BACKEND_URL = getHrmsBackendUrl();
  const hasInitialCache = Boolean(cachedTimeClockStatus);

  const [loading, setLoading] = useState(!hasInitialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [submittingAction, setSubmittingAction] = useState(null);
  const submitting = Boolean(submittingAction);
  const [statusPayload, setStatusPayload] = useState(cachedTimeClockStatus);
  const [hrmsLocked, setHrmsLocked] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isPaidBreak, setIsPaidBreak] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const [clockOutConfirmOpen, setClockOutConfirmOpen] = useState(false);
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [overrideEndpoint, setOverrideEndpoint] = useState("ClockIn");
  const [overrideReasonMsg, setOverrideReasonMsg] = useState("");
  const [managerPin, setManagerPin] = useState("");
  const hasLoadedOnceRef = useRef(hasInitialCache);
  const prefetchedGeoRef = useRef(null);
  const lastGeoRef = useRef(null);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: getTranslation("timeclockandattendance"),
      headerTitleAlign: "left",
      headerBackVisible: false,
      headerLeft: () => (
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, getTranslation]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const loadMyStatus = useCallback(
    async (isPull = false) => {
      if (isPull) setRefreshing(true);
      else if (!hasLoadedOnceRef.current) setLoading(true);
      try {
        const employeeToken = await getEmployeeToken();
        if (!employeeToken) return;
        const res = await fetch(`${BACKEND_URL}/Employee/Attendance/MyStatus`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "x-user": "employee",
            Authorization: `Bearer ${employeeToken}`,
          },
        });
        const data = await res.json();
        if (res.ok) {
          cachedTimeClockStatus = data;
          hasLoadedOnceRef.current = true;
          setStatusPayload(data);
          setHrmsLocked(false);
          setLoadFailed(false);
          setNowMs(Date.now());
        } else if (isHrmsLockedError(res.status, data)) {
          cachedTimeClockStatus = null;
          hasLoadedOnceRef.current = true;
          setStatusPayload(null);
          setHrmsLocked(true);
          setLoadFailed(false);
        } else if (!hasLoadedOnceRef.current) {
          setLoadFailed(true);
          showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
        }
      } catch {
        if (!hasLoadedOnceRef.current) {
          setLoadFailed(true);
          showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [BACKEND_URL, getTranslation]
  );

  useFocusEffect(
    useCallback(() => {
      refreshFormatSettings?.();
      loadMyStatus(false);
    }, [loadMyStatus, refreshFormatSettings])
  );

  // Pre-warm device GPS silently when geofence is enabled so Clock In responds immediately
  useEffect(() => {
    const needsGeofence = Boolean(statusPayload?.laborSettings?.enableGpsGeofence);
    if (!needsGeofence) return;
    let activeFlag = true;
    getDeviceGeoCoordinates({ timeoutMs: 4000 }).then((geoRes) => {
      if (activeFlag && geoRes?.coords) {
        prefetchedGeoRef.current = { coords: geoRes.coords, fetchedAt: Date.now() };
      }
    }).catch(() => {});
    return () => {
      activeFlag = false;
    };
  }, [statusPayload?.laborSettings?.enableGpsGeofence]);

  const runPunchAction = async (endpoint, extraBody = {}) => {
    setSubmittingAction(endpoint);
    try {
      let geoPayload = extraBody.geo;
      if (endpoint === "ClockIn" && !geoPayload) {
        const needsGeofence = Boolean(statusPayload?.laborSettings?.enableGpsGeofence);
        const freshPrefetched =
          prefetchedGeoRef.current?.coords &&
          Date.now() - prefetchedGeoRef.current.fetchedAt < 60000
            ? prefetchedGeoRef.current.coords
            : null;
        if (freshPrefetched) {
          geoPayload = freshPrefetched;
        } else if (needsGeofence) {
          const geoRes = await getDeviceGeoCoordinates({ timeoutMs: 4000 });
          if (geoRes.coords) {
            geoPayload = geoRes.coords;
            prefetchedGeoRef.current = { coords: geoRes.coords, fetchedAt: Date.now() };
          } else {
            showToast("error", getTranslation("error"), getTranslation("geofencerequired"));
            return;
          }
        }
      }
      if (geoPayload) {
        lastGeoRef.current = geoPayload;
      }

      const employeeToken = await getEmployeeToken();
      const res = await fetch(`${BACKEND_URL}/Employee/Attendance/${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user": "employee",
          Authorization: `Bearer ${employeeToken}`,
        },
        body: JSON.stringify({
          clockInMethod: "mobile_app",
          ...extraBody,
          ...(geoPayload ? { geo: geoPayload } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.requiresManagerOverride) {
          setClockOutConfirmOpen(false);
          setOverrideEndpoint(endpoint);
          if (!extraBody?.managerPin) {
            setOverrideReasonMsg(data?.message || "");
          }
          setManagerPin("");
          setOverrideModalOpen(true);
          if (extraBody?.managerPin) {
            showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
          }
          return;
        }
        showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
        return;
      }

      setClockOutConfirmOpen(false);
      setOverrideModalOpen(false);
      setOverrideReasonMsg("");
      setManagerPin("");
      const successKeys = {
        ClockIn: "clockedinsuccess",
        StartBreak: "breakstartedsuccess",
        EndBreak: "breakendedsuccess",
        ClockOut: "clockedoutsuccess",
      };
      showToast("success", getTranslation("success"), getTranslation(successKeys[endpoint] || "success"));
      await loadMyStatus(true);
    } catch {
      showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
    } finally {
      setSubmittingAction(null);
    }
  };

  const confirmClockOut = () => {
    setClockOutConfirmOpen(true);
  };

  const active = statusPayload?.activeAttendance || null;
  const allowedActions = statusPayload ? (statusPayload.allowedActions || []) : [];
  const timeZone = statusPayload?.timeZone || "UTC";
  const effectiveDateFormat = userDateFormat || statusPayload?.dateFormat || "DD/MM/YYYY";
  const effectiveTimeFormat = userTimeFormat || statusPayload?.timeFormat || "hh:mm A";
  const weekSummary = statusPayload?.weekSummary || {
    shiftCount: 0,
    totalWorkedMinutes: 0,
    regularMinutes: 0,
    overtimeMinutes: 0,
  };
  const weekHistory = Array.isArray(statusPayload?.weekHistory) ? statusPayload.weekHistory : [];
  const activeBadge = getAttendanceBadge(active?.status);

  let liveWorkedMins = 0;
  if (active?.clockInUtc) {
    const startMs = new Date(active.clockInUtc).getTime();
    let unpaidBreak = Number(active.unpaidBreakMinutes || 0);
    if (active.status === "on_break" && Array.isArray(active.breaks)) {
      const openBreak = [...active.breaks].reverse().find((b) => !b.endUtc);
      if (openBreak && !openBreak.isPaid && openBreak.startUtc) {
        unpaidBreak += Math.max(0, Math.round((nowMs - new Date(openBreak.startUtc).getTime()) / 60000));
      }
    }
    liveWorkedMins = Math.max(0, Math.round((nowMs - startMs) / 60000) - unpaidBreak);
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
      {loading ? (
        <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
          <TimeClockShimmer />
        </ScrollView>
      ) : hrmsLocked ? (
        <View style={[styles.container, styles.lockedContainer]}>
          <View style={styles.lockedCard}>
            <View style={styles.lockedIconCircle}>
              <MaterialIcons name="lock-outline" size={34} color={theme.colors.primaryDark} />
            </View>
            <Text style={styles.lockedTitle}>{getTranslation("hrmslockedtitle")}</Text>
            <Text style={styles.lockedDesc}>{getTranslation("hrmslockeddesc")}</Text>
          </View>
        </View>
      ) : loadFailed && !statusPayload ? (
        <View style={[styles.container, styles.lockedContainer]}>
          <View style={styles.lockedCard}>
            <MaterialIcons name="wifi-off" size={34} color="#6B7280" />
            <Text style={styles.lockedDesc}>{getTranslation("somethingWentWrong")}</Text>
            <TouchableOpacity style={styles.actionBtnTouch} onPress={() => loadMyStatus(false)}>
              <LinearGradient
                colors={ACTION_BUTTON_GRADIENTS.clockIn}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.actionBtnGradient}
              >
                <Text style={styles.actionBtnText}>{getTranslation("retry")}</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadMyStatus(true)}
              {...theme.refreshControl}
            />
          }
        >
          {/* Live Shift Card */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardIconContainer}>
                <MaterialIcons name="access-time" size={22} color={theme.colors.primary} />
              </View>
              <View style={styles.cardHeaderContent}>
                <Text style={styles.cardTitle}>{getTranslation("timeclock")}</Text>
                {statusPayload?.employee?.branchname ? (
                  <Text style={styles.branchSubtext} numberOfLines={1}>
                    {statusPayload.employee.branchname}
                  </Text>
                ) : null}
              </View>
              <View style={[styles.statusBadge, { backgroundColor: activeBadge.bg, borderColor: activeBadge.border }]}>
                <Text style={[styles.statusBadgeText, { color: activeBadge.text }]}>
                  {getTranslation(activeBadge.labelKey)}
                </Text>
              </View>
            </View>

            {statusPayload?.upcomingShift ? (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => navigation.navigate("MySchedule")}
                style={styles.scheduledShiftRow}
              >
                <View style={styles.breakSwitchLabelWrap}>
                  <MaterialIcons name="event-note" size={18} color={theme.colors.primaryDark} />
                  <View>
                    <Text style={styles.scheduledShiftTitle}>{getTranslation("scheduledshift")}</Text>
                    <Text style={styles.scheduledShiftSub}>
                      {formatShiftDate(statusPayload.upcomingShift.shiftDate, effectiveDateFormat)} ·{" "}
                      {formatLocalTimeStr(statusPayload.upcomingShift.startTimeLocal, effectiveTimeFormat)} -{" "}
                      {formatLocalTimeStr(statusPayload.upcomingShift.endTimeLocal, effectiveTimeFormat)}
                      {statusPayload.upcomingShift.endTimeLocal <= statusPayload.upcomingShift.startTimeLocal ? " (+1d)" : ""}
                    </Text>
                  </View>
                </View>
                <MaterialIcons name="chevron-right" size={20} color={theme.colors.primaryDark} />
              </TouchableOpacity>
            ) : null}

            {active ? (
              <View style={styles.liveMetricsRow}>
                <View style={styles.metricBox}>
                  <Text style={styles.metricLabel}>{getTranslation("clockedinAt")}</Text>
                  <Text style={styles.metricValue}>
                    {formatAttendanceTime(active.clockInUtc, timeZone, effectiveTimeFormat)}
                  </Text>
                </View>
                <View style={styles.metricBox}>
                  <Text style={styles.metricLabel}>{getTranslation("workedhours")}</Text>
                  <Text style={styles.metricValue}>{formatDurationText(liveWorkedMins)}</Text>
                </View>
                <View style={styles.metricBox}>
                  <Text style={styles.metricLabel}>{getTranslation("breaks")}</Text>
                  <Text style={styles.metricValue}>{active.breaks?.length || 0}</Text>
                </View>
              </View>
            ) : null}

            {allowedActions.includes("start_break") ? (
              <View style={styles.breakSwitchRow}>
                <View style={styles.breakSwitchLabelWrap}>
                  <MaterialIcons name="free-breakfast" size={18} color={theme.colors.primaryDark} />
                  <Text style={styles.breakSwitchLabel}>{getTranslation("paidbreak")}</Text>
                </View>
                <Switch
                  value={isPaidBreak}
                  onValueChange={setIsPaidBreak}
                  trackColor={{ false: "#D1D5DB", true: theme.colors.primaryLight }}
                  thumbColor={isPaidBreak ? theme.colors.primaryDark : "#F9FAFB"}
                />
              </View>
            ) : null}

            <View style={styles.actionRow}>
              {[
                {
                  action: "clock_in",
                  endpoint: "ClockIn",
                  gradient: ACTION_BUTTON_GRADIENTS.clockIn,
                  icon: "login",
                  labelKey: "clockin",
                  onPress: () => runPunchAction("ClockIn"),
                },
                {
                  action: "start_break",
                  endpoint: "StartBreak",
                  gradient: ACTION_BUTTON_GRADIENTS.startBreak,
                  icon: "free-breakfast",
                  labelKey: "startbreak",
                  onPress: () => runPunchAction("StartBreak", { isPaid: isPaidBreak }),
                },
                {
                  action: "end_break",
                  endpoint: "EndBreak",
                  gradient: ACTION_BUTTON_GRADIENTS.endBreak,
                  icon: "play-arrow",
                  labelKey: "endbreak",
                  onPress: () => runPunchAction("EndBreak"),
                },
                {
                  action: "clock_out",
                  endpoint: "ClockOut",
                  gradient: ACTION_BUTTON_GRADIENTS.clockOut,
                  icon: "logout",
                  labelKey: "clockout",
                  onPress: confirmClockOut,
                },
              ]
                .filter((btn) => allowedActions.includes(btn.action))
                .map((btn) => {
                  const isActionLoading = submittingAction === btn.endpoint;
                  return (
                    <TouchableOpacity
                      key={btn.action}
                      style={[
                        styles.actionBtnTouch,
                        submitting && !isActionLoading && styles.actionBtnDisabled,
                      ]}
                      activeOpacity={0.85}
                      disabled={submitting}
                      onPress={btn.onPress}
                    >
                      <LinearGradient
                        colors={btn.gradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.actionBtnGradient}
                      >
                        {isActionLoading ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <>
                            <MaterialIcons name={btn.icon} size={20} color="#FFFFFF" />
                            <Text style={styles.actionBtnText}>{getTranslation(btn.labelKey)}</Text>
                          </>
                        )}
                      </LinearGradient>
                    </TouchableOpacity>
                  );
                })}
            </View>
          </View>

          {/* Weekly Worked Hours Summary */}
          <View style={styles.card}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.cardIconContainer}>
                <MaterialIcons name="date-range" size={20} color={theme.colors.primary} />
              </View>
              <Text style={styles.sectionTitle}>{getTranslation("thisweeksummary")}</Text>
            </View>

            <View style={styles.liveMetricsRow}>
              <View style={styles.metricBox}>
                <Text style={styles.metricLabel}>{getTranslation("totalshifts")}</Text>
                <Text style={styles.metricValue}>{weekSummary.shiftCount}</Text>
              </View>
              <View style={styles.metricBox}>
                <Text style={styles.metricLabel}>{getTranslation("workedhours")}</Text>
                <Text style={styles.metricValue}>{formatDurationText(weekSummary.totalWorkedMinutes)}</Text>
              </View>
              <View style={styles.metricBox}>
                <Text style={styles.metricLabel}>{getTranslation("overtimehours")}</Text>
                <Text style={styles.metricValue}>{formatDurationText(weekSummary.overtimeMinutes)}</Text>
              </View>
            </View>

            {weekHistory.length === 0 ? (
              <View style={styles.emptyStateBox}>
                <View style={styles.emptyIconCircle}>
                  <MaterialIcons name="event-note" size={32} color="#9CA3AF" />
                </View>
                <Text style={styles.emptyText}>{getTranslation("noshiftsloggedweek")}</Text>
              </View>
            ) : (
              <View style={styles.historyList}>
                {weekHistory.map((item) => {
                  const rowBadge = getAttendanceBadge(item.status);
                  return (
                    <View key={item.attendanceId} style={styles.historyRow}>
                      <View style={styles.historyLeft}>
                        <Text style={styles.historyDate}>
                          {formatShiftDate(item.shiftDateLocal, effectiveDateFormat)}
                        </Text>
                        <Text style={styles.historyTimes}>
                          {formatAttendanceTime(item.clockInUtc, timeZone, effectiveTimeFormat)} →{" "}
                          {item.clockOutUtc
                            ? `${formatAttendanceTime(item.clockOutUtc, timeZone, effectiveTimeFormat)}${moment.tz(item.clockOutUtc, timeZone).format("YYYY-MM-DD") !==
                              moment.tz(item.clockInUtc, timeZone).format("YYYY-MM-DD")
                              ? " (+1d)"
                              : ""
                            }`
                            : getTranslation("active")}
                        </Text>
                      </View>
                      <View style={styles.historyRight}>
                        <Text style={styles.historyHours}>{formatDurationText(item.totalWorkedMinutes)}</Text>
                        <View
                          style={[
                            styles.historyStatusBadge,
                            { backgroundColor: rowBadge.bg, borderColor: rowBadge.border },
                          ]}
                        >
                          <Text style={[styles.historyStatusText, { color: rowBadge.text }]}>
                            {getTranslation(rowBadge.labelKey)}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      )}

      {/* Manager Override PIN Modal */}
      <Modal
        transparent
        visible={overrideModalOpen}
        animationType="fade"
        onRequestClose={() => {
          if (!submitting) {
            setOverrideModalOpen(false);
            setOverrideReasonMsg("");
            setManagerPin("");
          }
        }}
      >
        <KeyboardAvoidingView
          style={confirmModalStyles.centeredView}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {overrideModalOpen && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
          <View style={confirmModalStyles.modalView}>
            <View style={[confirmModalStyles.iconCircle, confirmModalStyles.overrideIconCircle]}>
              <MaterialIcons name="lock-outline" size={38} color="#D97706" />
            </View>
            <Text style={confirmModalStyles.modalTitle}>{getTranslation("manageroverridepin")}</Text>
            {overrideReasonMsg ? (
              <View style={confirmModalStyles.overrideReasonPill}>
                <MaterialIcons name="info-outline" size={16} color="#B45309" />
                <Text style={confirmModalStyles.overrideReasonText}>{overrideReasonMsg}</Text>
              </View>
            ) : null}
            <CustomInput
              label={getTranslation("managerpin")}
              required
              placeholder={getTranslation("enter4digitpin")}
              placeholderTextColor={theme.colors.textLight}
              keyboardType="number-pad"
              maxLength={4}
              secureTextEntry
              value={managerPin}
              onChangeText={(txt) => setManagerPin(txt.replace(/\D/g, "").slice(0, 4))}
              containerStyle={confirmModalStyles.overridePinGroup}
            />
            <View style={confirmModalStyles.buttonContainer}>
              <TouchableOpacity
                style={[confirmModalStyles.button, confirmModalStyles.cancelButton]}
                activeOpacity={0.8}
                disabled={submitting}
                onPress={() => {
                  setOverrideModalOpen(false);
                  setOverrideReasonMsg("");
                  setManagerPin("");
                }}
              >
                <Text style={confirmModalStyles.cancelTextStyle}>{getTranslation("cancel")}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  confirmModalStyles.overrideConfirmTouch,
                  (submitting || managerPin.length !== 4) && confirmModalStyles.overrideConfirmDisabled,
                ]}
                activeOpacity={0.85}
                disabled={submitting || managerPin.length !== 4}
                onPress={() =>
                  runPunchAction(overrideEndpoint, {
                    managerPin,
                    ...(lastGeoRef.current ? { geo: lastGeoRef.current } : {}),
                  })
                }
              >
                <LinearGradient
                  colors={overrideEndpoint === "ClockOut" ? ACTION_BUTTON_GRADIENTS.clockOut : ACTION_BUTTON_GRADIENTS.clockIn}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={confirmModalStyles.overrideConfirmGradient}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={confirmModalStyles.overrideConfirmText} numberOfLines={1}>
                      {getTranslation("authorize")}
                    </Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
        {overrideModalOpen && <AppToast isInsideModal={true} />}
      </Modal>

      {/* Clock Out Confirmation Modal */}
      <Modal
        animationType="fade"
        transparent
        visible={clockOutConfirmOpen}
        onRequestClose={() => {
          if (!submitting) setClockOutConfirmOpen(false);
        }}
      >
        <View style={confirmModalStyles.centeredView}>
          {clockOutConfirmOpen && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
          <View style={confirmModalStyles.modalView}>
            <View style={confirmModalStyles.iconCircle}>
              <MaterialIcons name="logout" size={40} color="#EF4444" />
            </View>
            <Text style={confirmModalStyles.modalTitle}>{getTranslation("confirmclockout")}</Text>
            <Text style={confirmModalStyles.modalText}>{getTranslation("confirmclockoutmsg")}</Text>

            <View style={confirmModalStyles.buttonContainer}>
              <TouchableOpacity
                style={[confirmModalStyles.button, confirmModalStyles.cancelButton]}
                onPress={() => setClockOutConfirmOpen(false)}
                disabled={submitting}
                activeOpacity={0.8}
              >
                <Text style={confirmModalStyles.cancelTextStyle}>{getTranslation("cancel")}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  confirmModalStyles.button,
                  confirmModalStyles.confirmButton,
                  submitting && confirmModalStyles.confirmButtonDisabled,
                ]}
                onPress={() => runPunchAction("ClockOut")}
                disabled={submitting}
                activeOpacity={0.8}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={confirmModalStyles.textStyle}>{getTranslation("clockout")}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
        {clockOutConfirmOpen && <AppToast isInsideModal={true} />}
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  backButton: {
    marginRight: 8,
  },
  container: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 24,
    gap: 16,
  },
  card: {
    backgroundColor: theme.colors.card,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: "#F3F4F6",
    ...theme.shadows.medium,
    gap: 16,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  cardIconContainer: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: `${theme.colors.primary}15`,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  cardHeaderContent: {
    flex: 1,
    marginRight: 8,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1F2937",
  },
  branchSubtext: {
    fontSize: 13,
    color: "#6B7280",
    fontWeight: "500",
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: "600",
  },
  liveMetricsRow: {
    flexDirection: "row",
    gap: 10,
  },
  metricBox: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#F3F4F6",
  },
  metricLabel: {
    fontSize: 11,
    color: "#6B7280",
    fontWeight: "500",
    marginBottom: 4,
  },
  metricValue: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1F2937",
  },
  breakSwitchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  scheduledShiftRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  scheduledShiftTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: theme.colors.primaryDark,
  },
  scheduledShiftSub: {
    fontSize: 13.5,
    fontWeight: "700",
    color: theme.colors.textPrimary,
  },
  breakSwitchLabelWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  breakSwitchLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.colors.textPrimary,
  },
  actionRow: {
    flexDirection: "row",
    gap: 12,
  },
  actionBtnTouch: {
    flex: 1,
    borderRadius: 14,
    overflow: "hidden",
    ...theme.shadows.small,
  },
  actionBtnDisabled: {
    opacity: 0.65,
  },
  actionBtnGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  actionBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 15,
  },
  sectionTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "700",
    color: "#1F2937",
  },
  emptyStateBox: {
    alignItems: "center",
    paddingVertical: 20,
    gap: 10,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#F9FAFB",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    textAlign: "center",
    color: "#6B7280",
    fontSize: 14,
    fontWeight: "500",
  },
  historyList: {
    gap: 10,
  },
  historyRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#F3F4F6",
  },
  historyLeft: {
    flex: 1,
    marginRight: 10,
  },
  historyDate: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1F2937",
  },
  historyTimes: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 3,
    fontWeight: "500",
  },
  historyRight: {
    alignItems: "flex-end",
    gap: 4,
  },
  historyHours: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1F2937",
  },
  historyStatusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
  },
  historyStatusText: {
    fontSize: 11,
    fontWeight: "600",
  },
  lockedContainer: {
    padding: 20,
    justifyContent: "center",
  },
  lockedCard: {
    backgroundColor: theme.colors.card,
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    gap: 12,
    ...theme.shadows.medium,
  },
  lockedIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: `${theme.colors.primary}15`,
    alignItems: "center",
    justifyContent: "center",
  },
  lockedTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1F2937",
    textAlign: "center",
  },
  lockedDesc: {
    fontSize: 14,
    color: "#6B7280",
    textAlign: "center",
  },
});

const confirmModalStyles = StyleSheet.create({
  centeredView: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.4)",
  },
  modalView: {
    margin: 20,
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 28,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 12,
    },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 15,
    width: "85%",
    maxWidth: 400,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#FEE2E2",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#1F2937",
    marginBottom: 12,
    textAlign: "center",
  },
  modalText: {
    marginBottom: 32,
    textAlign: "center",
    fontSize: 15,
    fontWeight: "400",
    color: "#6B7280",
    lineHeight: 22,
  },
  buttonContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    width: "100%",
    gap: 12,
  },
  button: {
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
    minHeight: 52,
    elevation: 2,
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmButton: {
    backgroundColor: "#EF4444",
  },
  confirmButtonDisabled: {
    opacity: 0.7,
  },
  cancelButton: {
    backgroundColor: "#F3F4F6",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    elevation: 0,
  },
  textStyle: {
    color: "#FFFFFF",
    fontWeight: "700",
    textAlign: "center",
    fontSize: 15,
  },
  cancelTextStyle: {
    color: "#374151",
    fontWeight: "700",
    textAlign: "center",
    fontSize: 15,
  },
  overrideIconCircle: {
    backgroundColor: "#FEF3C7",
  },
  overrideReasonPill: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFFBEB",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#FDE68A",
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
  },
  overrideReasonText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#92400E",
    lineHeight: 18,
  },
  overridePinGroup: {
    marginBottom: 20,
  },
  overrideConfirmTouch: {
    flex: 1,
    borderRadius: 14,
    overflow: "hidden",
    ...theme.shadows.small,
  },
  overrideConfirmDisabled: {
    opacity: 0.55,
    elevation: 0,
  },
  overrideConfirmGradient: {
    width: "100%",
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  overrideConfirmText: {
    color: "#FFFFFF",
    fontWeight: "700",
    textAlign: "center",
    fontSize: 15,
  },
});

export default TimeClockScreen;
