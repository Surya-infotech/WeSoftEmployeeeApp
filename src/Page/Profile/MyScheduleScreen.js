import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import moment from "moment-timezone";
import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Dropdown } from "react-native-element-dropdown";
import { SafeAreaView } from "react-native-safe-area-context";
import AppToast from "../../Components/Custom/AppToast";
import CustomInput from "../../Components/Custom/CustomInput";
import { registerLogoutCacheClearer } from "../../utils/employeeAuthSession";
import TimeClockShimmer from "../../Components/Custom/Shimmer/Profile/TimeClockShimmer";
import { showToast } from "../../Components/Custom/Toast";
import { DatePickerModal } from "../../Components/Host/ReservationDateTimePickers";
import { getEmployeeToken } from "../../utils/secureTokenStorage";
import { useTranslation } from "../../context/translation";
import { useDateFormat } from "../../hooks/useDateFormat";
import theme from "../../styles/theme";
import { getHrmsBackendUrl, isHrmsLockedError } from "../../utils/hrmsClientHelper";

const formatDurationText = (minutes = 0) => {
  const safe = Math.max(0, Math.round(Number(minutes) || 0));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${hrs}h ${String(mins).padStart(2, "0")}m`;
};

const formatShiftDate = (dateStr, dateFormat = "DD/MM/YYYY") => {
  if (!dateStr) return "";
  const parsed = moment(dateStr, "YYYY-MM-DD", true);
  return parsed.isValid() ? parsed.format(dateFormat || "DD/MM/YYYY") : String(dateStr);
};

const toIsoDateForApi = (inputVal, preferredFormat = "DD/MM/YYYY") => {
  const raw = String(inputVal || "").trim();
  if (!raw) return "";
  const iso = moment(raw, "YYYY-MM-DD", true);
  if (iso.isValid()) return iso.format("YYYY-MM-DD");
  const parsed = moment(raw, [preferredFormat, "DD/MM/YYYY", "MM/DD/YYYY", "YYYY/MM/DD", "MMMM DD, YYYY"], true);
  return parsed.isValid() ? parsed.format("YYYY-MM-DD") : "";
};

const formatLocalTime = (timeStr, timeFormat = "hh:mm A") => {
  if (!timeStr) return "";
  const parsed = moment(timeStr, ["HH:mm", "H:mm"], true);
  return parsed.isValid() ? parsed.format(timeFormat || "hh:mm A") : String(timeStr);
};

const getStatusBadgeStyle = (status) => {
  switch (status) {
    case "approved":
    case "published":
      return { bg: "#E8F5E9", text: "#2E7D32", border: "#C8E6C9" };
    case "rejected":
    case "cancelled":
      return { bg: "#FEE2E2", text: "#B91C1C", border: "#FECACA" };
    case "swap_requested":
      return { bg: "#F3E8FF", text: "#7E22CE", border: "#E9D5FF" };
    default:
      return { bg: "#FFF3E0", text: "#F57C00", border: "#FFE0B2" };
  }
};

const LEAVE_TYPE_OPTIONS = [
  { key: "paid_leave", labelKey: "paidleave" },
  { key: "unpaid_leave", labelKey: "unpaidleave" },
  { key: "sick_leave", labelKey: "sickleave" },
];

const getLeaveTypeLabelKey = (type) => {
  const matched = LEAVE_TYPE_OPTIONS.find((opt) => opt.key === type);
  return matched ? matched.labelKey : "unpaidleave";
};

const cachedScheduleByWeek = new Map();
registerLogoutCacheClearer(() => {
  cachedScheduleByWeek.clear();
});
const OPEN_SWAP_VALUE = "__open_swap__";

const renderDropdownArrow = (visible) => (
  <MaterialIcons
    name={visible ? "keyboard-arrow-up" : "keyboard-arrow-down"}
    size={24}
    color={theme.colors.textTertiary}
  />
);

const MyScheduleScreen = () => {
  const navigation = useNavigation();
  const { getTranslation } = useTranslation();
  const { dateFormat: userDateFormat, timeFormat: userTimeFormat, refreshFormatSettings } = useDateFormat();
  const BACKEND_URL = getHrmsBackendUrl();

  const [weekStart, setWeekStart] = useState(() => moment().startOf("isoWeek").format("YYYY-MM-DD"));
  const initialSchedule = cachedScheduleByWeek.get(moment().startOf("isoWeek").format("YYYY-MM-DD")) || null;
  const [loading, setLoading] = useState(!initialSchedule);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [hrmsLocked, setHrmsLocked] = useState(false);
  const [payload, setPayload] = useState(initialSchedule);

  // Request Leave Modal
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [leaveType, setLeaveType] = useState("paid_leave");
  const [startDate, setStartDate] = useState(() => moment().format("YYYY-MM-DD"));
  const [endDate, setEndDate] = useState(() => moment().format("YYYY-MM-DD"));
  const [activeDateField, setActiveDateField] = useState(null);
  const [leaveReason, setLeaveReason] = useState("");

  // Request Swap Modal
  const [swapShift, setSwapShift] = useState(null);
  const [targetEmployeeId, setTargetEmployeeId] = useState(null);
  const [swapReason, setSwapReason] = useState("");

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: getTranslation("myscheduleandrequests"),
      headerTitleAlign: "left",
      headerBackVisible: false,
      headerLeft: () => (
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, getTranslation]);

  const loadSchedule = useCallback(
    async (isPull = false) => {
      const cached = cachedScheduleByWeek.get(weekStart);
      if (isPull) setRefreshing(true);
      else if (!cached) setLoading(true);
      if (cached && !isPull) {
        setPayload(cached);
        setLoading(false);
      }
      try {
        const employeeToken = await getEmployeeToken();
        if (!employeeToken) return;
        const res = await fetch(
          `${BACKEND_URL}/Employee/Shifts/MySchedule?weekStart=${encodeURIComponent(weekStart)}`,
          {
            method: "GET",
            headers: {
              "Content-Type": "application/json",
              "x-user": "employee",
              Authorization: `Bearer ${employeeToken}`,
            },
          }
        );
        const data = await res.json();
        if (res.ok) {
          cachedScheduleByWeek.set(weekStart, data);
          setPayload(data);
          setHrmsLocked(false);
        } else if (isHrmsLockedError(res.status, data)) {
          setPayload(null);
          setHrmsLocked(true);
        } else if (!cached) {
          showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
        }
      } catch {
        if (!cached) {
          showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [BACKEND_URL, weekStart, getTranslation]
  );

  useFocusEffect(
    useCallback(() => {
      refreshFormatSettings?.();
      loadSchedule(false);
    }, [loadSchedule, refreshFormatSettings])
  );

  const handleSubmitLeave = async () => {
    const isoStart = toIsoDateForApi(startDate, dateFormat);
    const isoEnd = toIsoDateForApi(endDate, dateFormat);
    if (!isoStart || !isoEnd) {
      showToast("error", getTranslation("error"), `${getTranslation("invaliddateformat")} (${dateFormat})`);
      return;
    }
    if (isoEnd < isoStart) {
      showToast("error", getTranslation("error"), getTranslation("enddatebeforestart"));
      return;
    }
    setSubmitting(true);
    try {
      const employeeToken = await getEmployeeToken();
      const res = await fetch(`${BACKEND_URL}/Employee/Shifts/RequestLeave`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user": "employee",
          Authorization: `Bearer ${employeeToken}`,
        },
        body: JSON.stringify({
          leaveType,
          startDate: isoStart,
          endDate: isoEnd,
          reason: leaveReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
      } else {
        setActiveDateField(null);
        setLeaveModalOpen(false);
        setLeaveReason("");
        showToast("success", getTranslation("success"), getTranslation("leaverequestsubmitted"));
        loadSchedule(false);
      }
    } catch {
      showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
    } finally {
      setSubmitting(false);
    }
  };

  const closeLeaveModal = useCallback(() => {
    setActiveDateField(null);
    setLeaveModalOpen(false);
  }, []);

  const closeSwapModal = useCallback(() => {
    setSwapShift(null);
  }, []);

  const handleSubmitSwap = async () => {
    if (!swapShift) return;
    setSubmitting(true);
    try {
      const employeeToken = await getEmployeeToken();
      const res = await fetch(`${BACKEND_URL}/Employee/Shifts/RequestSwap`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user": "employee",
          Authorization: `Bearer ${employeeToken}`,
        },
        body: JSON.stringify({
          shiftScheduleId: swapShift.shiftScheduleId,
          targetEmployeeId: targetEmployeeId || null,
          reason: swapReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
      } else {
        closeSwapModal();
        setSwapReason("");
        setTargetEmployeeId(null);
        showToast("success", getTranslation("success"), getTranslation("swaprequestsubmitted"));
        loadSchedule(false);
      }
    } catch {
      showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
    } finally {
      setSubmitting(false);
    }
  };

  const dateFormat = payload?.dateFormat || userDateFormat || "DD/MM/YYYY";
  const timeFormat = payload?.timeFormat || userTimeFormat || "hh:mm A";
  const shifts = payload?.shifts || [];
  const leaves = payload?.leaves || [];
  const swaps = payload?.swaps || [];
  const teammates = payload?.teammates || [];
  const teammateOptions = useMemo(
    () => [
      { label: getTranslation("openswap"), value: OPEN_SWAP_VALUE },
      ...teammates.map((tm) => ({
        label: `${tm.name}${tm.role ? ` (${getTranslation(tm.role)})` : ""}`,
        value: tm.employeeid,
      })),
    ],
    [teammates, getTranslation]
  );

  const dropdownProps = useMemo(
    () => ({
      placeholderStyle: styles.placeholderStyle,
      selectedTextStyle: styles.selectedTextStyle,
      selectedTextProps: { numberOfLines: 1 },
      renderRightIcon: renderDropdownArrow,
      maxHeight: 300,
      labelField: "label",
      valueField: "value",
      autoScroll: false,
    }),
    []
  );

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
      ) : (
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.contentContainer}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadSchedule(true)}
              {...theme.refreshControl}
            />
          }
        >
          {/* Week Navigation & Summary Card */}
          <View style={styles.card}>
            <View style={styles.weekHeaderRow}>
              <TouchableOpacity
                style={styles.navIconBtn}
                activeOpacity={0.75}
                onPress={() =>
                  setWeekStart((prev) => moment(prev, "YYYY-MM-DD").subtract(7, "days").format("YYYY-MM-DD"))
                }
              >
                <MaterialIcons name="chevron-left" size={24} color="#1F2937" />
              </TouchableOpacity>

              <View style={styles.weekCenterWrap}>
                <Text style={styles.weekRangeText}>
                  {formatShiftDate(payload?.weekStart || weekStart, dateFormat)} –{" "}
                  {formatShiftDate(
                    payload?.weekEnd || moment(weekStart, "YYYY-MM-DD").add(6, "days").format("YYYY-MM-DD"),
                    dateFormat
                  )}
                </Text>
                {payload?.branchName ? (
                  <Text style={styles.branchText} numberOfLines={1}>
                    {payload.branchName}
                  </Text>
                ) : null}
              </View>

              <TouchableOpacity
                style={styles.navIconBtn}
                activeOpacity={0.75}
                onPress={() =>
                  setWeekStart((prev) => moment(prev, "YYYY-MM-DD").add(7, "days").format("YYYY-MM-DD"))
                }
              >
                <MaterialIcons name="chevron-right" size={24} color="#1F2937" />
              </TouchableOpacity>
            </View>

            <View style={styles.summaryRow}>
              <View style={styles.metricBox}>
                <Text style={styles.metricLabel}>{getTranslation("totalshifts")}</Text>
                <Text style={styles.metricValue}>{payload?.weekSummary?.shiftCount || 0}</Text>
              </View>
              <View style={styles.metricBox}>
                <Text style={styles.metricLabel}>{getTranslation("totalscheduledhours")}</Text>
                <Text style={styles.metricValue}>
                  {formatDurationText(payload?.weekSummary?.totalMinutes || 0)}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                const todayIso = moment().format("YYYY-MM-DD");
                setStartDate(todayIso);
                setEndDate(todayIso);
                setActiveDateField(null);
                setLeaveModalOpen(true);
              }}
              style={styles.primaryBtnTouch}
            >
              <LinearGradient
                colors={[theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.primaryBtnGradient}
              >
                <MaterialIcons name="event-busy" size={20} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>{getTranslation("requestleave")}</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>

          {/* Shifts List Card */}
          <View style={styles.card}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.cardIconContainer}>
                <MaterialIcons name="calendar-today" size={20} color={theme.colors.primary} />
              </View>
              <Text style={styles.sectionTitle}>{getTranslation("myschedule")}</Text>
            </View>

            {shifts.length === 0 ? (
              <View style={styles.emptyStateBox}>
                <View style={styles.emptyIconCircle}>
                  <MaterialIcons name="event-available" size={32} color="#9CA3AF" />
                </View>
                <Text style={styles.emptyText}>{getTranslation("noupcomingshifts")}</Text>
              </View>
            ) : (
              <View style={styles.listGap}>
                {shifts.map((shift) => {
                  const badge = getStatusBadgeStyle(shift.status);
                  const dayKey = moment(shift.shiftDate, "YYYY-MM-DD").format("ddd").toLowerCase();
                  return (
                    <View
                      key={shift.shiftScheduleId}
                      style={[styles.shiftItem, { borderLeftColor: shift.color || theme.colors.primary }]}
                    >
                      <View style={styles.shiftItemTop}>
                        <View style={styles.shiftInfoCol}>
                          <Text style={styles.shiftDateText}>
                            {getTranslation(dayKey)} · {formatShiftDate(shift.shiftDate, dateFormat)}
                          </Text>
                          <Text style={styles.shiftTimeText}>
                            {formatLocalTime(shift.startTimeLocal, timeFormat)} -{" "}
                            {formatLocalTime(shift.endTimeLocal, timeFormat)}
                            {shift.endTimeLocal <= shift.startTimeLocal ? " (+1d)" : ""}
                            {shift.templateName ? ` (${shift.templateName})` : ""}
                          </Text>
                          {shift.breakMinutes > 0 ? (
                            <Text style={styles.shiftMetaText}>
                              {getTranslation("breaks")}: {shift.breakMinutes}m
                            </Text>
                          ) : null}
                        </View>

                        <View style={styles.shiftActionsCol}>
                          <View style={[styles.statusBadge, { backgroundColor: badge.bg, borderColor: badge.border }]}>
                            <Text style={[styles.statusBadgeText, { color: badge.text }]}>
                              {shift.status === "swap_requested"
                                ? getTranslation("swaprequested")
                                : getTranslation(shift.status)}
                            </Text>
                          </View>

                          {shift.status === "published" ? (
                            <TouchableOpacity
                              style={styles.swapBtn}
                              activeOpacity={0.75}
                              onPress={() => {
                                setTargetEmployeeId(null);
                                setSwapReason("");
                                setSwapShift(shift);
                              }}
                            >
                              <MaterialIcons name="swap-horiz" size={16} color={theme.colors.primaryDark} />
                              <Text style={styles.swapBtnText}>{getTranslation("swapshift")}</Text>
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* Leave & Swap Requests Card */}
          <View style={styles.card}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.cardIconContainer}>
                <MaterialIcons name="pending-actions" size={20} color={theme.colors.primary} />
              </View>
              <Text style={styles.sectionTitle}>{getTranslation("myrequests")}</Text>
            </View>

            {leaves.length === 0 && swaps.length === 0 ? (
              <View style={styles.emptyStateBox}>
                <View style={styles.emptyIconCircle}>
                  <MaterialIcons name="inbox" size={32} color="#9CA3AF" />
                </View>
                <Text style={styles.emptyText}>{getTranslation("norequestsyet")}</Text>
              </View>
            ) : (
              <View style={styles.listGap}>
                {leaves.map((lv) => {
                  const badge = getStatusBadgeStyle(lv.status);
                  return (
                    <View key={lv.leaveRequestId} style={styles.requestRow}>
                      <View style={styles.requestIconCircle}>
                        <MaterialIcons name="event-busy" size={18} color={theme.colors.primaryDark} />
                      </View>
                      <View style={styles.requestContent}>
                        <Text style={styles.reqTitle}>{getTranslation(getLeaveTypeLabelKey(lv.leaveType))}</Text>
                        <Text style={styles.reqSub}>
                          {formatShiftDate(lv.startDate, dateFormat)} → {formatShiftDate(lv.endDate, dateFormat)}
                        </Text>
                        {lv.reason ? <Text style={styles.reqNote}>{lv.reason}</Text> : null}
                        {lv.reviewNote ? <Text style={styles.reqNote}>{lv.reviewNote}</Text> : null}
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: badge.bg, borderColor: badge.border }]}>
                        <Text style={[styles.statusBadgeText, { color: badge.text }]}>
                          {getTranslation(lv.status)}
                        </Text>
                      </View>
                    </View>
                  );
                })}

                {swaps.map((sw) => {
                  const badge = getStatusBadgeStyle(sw.status);
                  return (
                    <View key={sw.swapRequestId} style={styles.requestRow}>
                      <View style={styles.requestIconCircle}>
                        <MaterialIcons name="swap-horiz" size={18} color={theme.colors.primaryDark} />
                      </View>
                      <View style={styles.requestContent}>
                        <Text style={styles.reqTitle}>{getTranslation("swapshift")}</Text>
                        <Text style={styles.reqSub}>
                          {sw.shift
                            ? `${formatShiftDate(sw.shift.shiftDate, dateFormat)} (${formatLocalTime(
                              sw.shift.startTimeLocal,
                              timeFormat
                            )} - ${formatLocalTime(sw.shift.endTimeLocal, timeFormat)}${sw.shift.endTimeLocal <= sw.shift.startTimeLocal ? " +1d" : ""
                            })`
                            : sw.shiftScheduleId}
                          {sw.requesterName || sw.targetName
                            ? ` · ${sw.requesterName || ""}${sw.targetName ? ` → ${sw.targetName}` : ""}`
                            : ""}
                        </Text>
                        {sw.reason ? <Text style={styles.reqNote}>{sw.reason}</Text> : null}
                        {sw.reviewNote ? <Text style={styles.reqNote}>{sw.reviewNote}</Text> : null}
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: badge.bg, borderColor: badge.border }]}>
                        <Text style={[styles.statusBadgeText, { color: badge.text }]}>
                          {getTranslation(sw.status)}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      )}

      {/* Leave Request Modal */}
      <Modal
        visible={leaveModalOpen && (Platform.OS !== "ios" || !activeDateField)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!submitting) closeLeaveModal();
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {leaveModalOpen && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View style={styles.modalTitleGroup}>
                  <View style={styles.modalIconCircle}>
                    <MaterialIcons name="event-busy" size={20} color={theme.colors.primaryDark} />
                  </View>
                  <Text style={styles.modalTitle}>{getTranslation("requestleave")}</Text>
                </View>
                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  disabled={submitting}
                  onPress={closeLeaveModal}
                >
                  <MaterialIcons name="close" size={20} color="#6B7280" />
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>{getTranslation("leavetype")}</Text>
              <View style={styles.chipRow}>
                {LEAVE_TYPE_OPTIONS.map((opt) => (
                  <TouchableOpacity
                    key={opt.key}
                    activeOpacity={0.75}
                    style={[styles.typeChip, leaveType === opt.key && styles.typeChipActive]}
                    onPress={() => setLeaveType(opt.key)}
                  >
                    <Text style={[styles.typeChipText, leaveType === opt.key && styles.typeChipTextActive]}>
                      {getTranslation(opt.labelKey)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {[
                { key: "start", labelKey: "startdate", value: startDate },
                { key: "end", labelKey: "enddate", value: endDate },
              ].map((dateField) => (
                <View key={dateField.key}>
                  <Text style={[styles.fieldLabel, styles.dateFieldLabel]}>{getTranslation(dateField.labelKey)}</Text>
                  <TouchableOpacity
                    style={styles.datePickerTrigger}
                    activeOpacity={0.75}
                    disabled={submitting}
                    onPress={() => setActiveDateField(dateField.key)}
                  >
                    <View style={styles.datePickerIconWrap}>
                      <MaterialIcons name="calendar-today" size={18} color={theme.colors.primary} />
                    </View>
                    <Text style={styles.datePickerText} numberOfLines={1}>
                      {formatShiftDate(dateField.value, dateFormat)}
                    </Text>
                  </TouchableOpacity>
                </View>
              ))}

              <Text style={styles.fieldLabel}>{getTranslation("reason")}</Text>
              <TextInput
                style={[styles.textInput, styles.textInputMultiline]}
                value={leaveReason}
                onChangeText={setLeaveReason}
                placeholder={getTranslation("enterreason")}
                placeholderTextColor={theme.colors.textLight}
                multiline
              />

              <TouchableOpacity
                style={[styles.primaryBtnTouch, styles.modalSubmitWrap, submitting && styles.disabledBtn]}
                activeOpacity={0.85}
                disabled={submitting}
                onPress={handleSubmitLeave}
              >
                <LinearGradient
                  colors={[theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.primaryBtnGradient}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>{getTranslation("submitrequest")}</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
        {leaveModalOpen && <AppToast isInsideModal={true} />}
      </Modal>

      {/* Swap Request Modal */}
      <Modal
        visible={Boolean(swapShift)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!submitting) {
            closeSwapModal();
          }
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {Boolean(swapShift) && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View style={styles.modalTitleGroup}>
                  <View style={styles.modalIconCircle}>
                    <MaterialIcons name="swap-horiz" size={20} color={theme.colors.primaryDark} />
                  </View>
                  <Text style={styles.modalTitle}>{getTranslation("swapshift")}</Text>
                </View>
                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  disabled={submitting}
                  onPress={closeSwapModal}
                >
                  <MaterialIcons name="close" size={20} color="#6B7280" />
                </TouchableOpacity>
              </View>

              {swapShift ? (
                <View style={styles.swapShiftBanner}>
                  <MaterialIcons name="schedule" size={16} color={theme.colors.primaryDark} />
                  <Text style={styles.modalSub}>
                    {formatShiftDate(swapShift.shiftDate, dateFormat)} ·{" "}
                    {formatLocalTime(swapShift.startTimeLocal, timeFormat)} -{" "}
                    {formatLocalTime(swapShift.endTimeLocal, timeFormat)}
                    {swapShift.endTimeLocal <= swapShift.startTimeLocal ? " (+1d)" : ""}
                  </Text>
                </View>
              ) : null}

              <CustomInput
                label={getTranslation("targetteammate")}
                containerStyle={styles.dropdownInputGroup}
                renderCustomInput={() => (
                  <Dropdown
                    {...dropdownProps}
                    style={styles.dropdownElement}
                    data={teammateOptions}
                    search={teammates.length > 0}
                    searchPlaceholder={getTranslation("search")}
                    value={targetEmployeeId || OPEN_SWAP_VALUE}
                    placeholder={getTranslation("openswap")}
                    onChange={(item) =>
                      setTargetEmployeeId(item.value === OPEN_SWAP_VALUE ? null : item.value)
                    }
                  />
                )}
              />

              <Text style={styles.fieldLabel}>{getTranslation("reason")}</Text>
              <TextInput
                style={styles.textInput}
                value={swapReason}
                onChangeText={setSwapReason}
                placeholder={getTranslation("enterreason")}
                placeholderTextColor={theme.colors.textLight}
              />

              <TouchableOpacity
                style={[styles.primaryBtnTouch, styles.modalSubmitWrap, submitting && styles.disabledBtn]}
                activeOpacity={0.85}
                disabled={submitting}
                onPress={handleSubmitSwap}
              >
                <LinearGradient
                  colors={[theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.primaryBtnGradient}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>{getTranslation("submitrequest")}</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
        {Boolean(swapShift) && <AppToast isInsideModal={true} />}
      </Modal>

      <DatePickerModal
        visible={Boolean(activeDateField)}
        value={activeDateField === "end" ? endDate : startDate}
        minimumDate={activeDateField === "end" ? startDate : moment().format("YYYY-MM-DD")}
        onClose={() => setActiveDateField(null)}
        onConfirm={(pickedDate) => {
          if (activeDateField === "start") {
            setStartDate(pickedDate);
            if (pickedDate > endDate) {
              setEndDate(pickedDate);
            }
          } else {
            setEndDate(pickedDate);
          }
          setActiveDateField(null);
        }}
      />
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
  contentContainer: {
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
  weekHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  navIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
  },
  weekCenterWrap: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 10,
  },
  weekRangeText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1F2937",
  },
  branchText: {
    fontSize: 13,
    color: "#6B7280",
    fontWeight: "500",
    marginTop: 2,
  },
  summaryRow: {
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
    color: "#1F2937",
    fontWeight: "700",
  },
  primaryBtnTouch: {
    borderRadius: 14,
    overflow: "hidden",
    ...theme.shadows.small,
  },
  primaryBtnGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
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
    fontSize: 14,
    color: "#6B7280",
    fontWeight: "500",
    textAlign: "center",
  },
  listGap: {
    gap: 10,
  },
  shiftItem: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#F3F4F6",
    borderLeftWidth: 4,
    borderRadius: 12,
    padding: 14,
  },
  shiftItemTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  shiftInfoCol: {
    flex: 1,
  },
  shiftDateText: {
    fontSize: 12.5,
    color: "#6B7280",
    fontWeight: "600",
  },
  shiftTimeText: {
    fontSize: 15,
    color: "#1F2937",
    fontWeight: "700",
    marginTop: 3,
  },
  shiftMetaText: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 4,
    fontWeight: "500",
  },
  shiftActionsCol: {
    alignItems: "flex-end",
    gap: 8,
  },
  statusBadge: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusBadgeText: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  swapBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: `${theme.colors.primary}15`,
    borderWidth: 1,
    borderColor: `${theme.colors.primary}45`,
  },
  swapBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: theme.colors.primaryDark,
  },
  requestRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#F3F4F6",
    borderRadius: 12,
    padding: 12,
  },
  requestIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: `${theme.colors.primary}15`,
    alignItems: "center",
    justifyContent: "center",
  },
  requestContent: {
    flex: 1,
  },
  reqTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1F2937",
  },
  reqSub: {
    fontSize: 12,
    color: "#6B7280",
    fontWeight: "500",
    marginTop: 2,
  },
  reqNote: {
    fontSize: 12,
    color: theme.colors.primaryDark,
    fontWeight: "500",
    marginTop: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: theme.colors.card,
    borderRadius: 24,
    padding: 24,
    ...theme.shadows.xl,
    gap: 10,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  modalTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  modalIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: `${theme.colors.primary}15`,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1F2937",
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
  },
  swapShiftBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: `${theme.colors.primary}15`,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  modalSub: {
    fontSize: 13,
    color: theme.colors.primaryDark,
    fontWeight: "600",
    flex: 1,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: theme.colors.textPrimary,
    marginTop: 4,
  },
  chipRow: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
  },
  typeChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    backgroundColor: "#F9FAFB",
  },
  typeChipActive: {
    borderColor: theme.colors.primary,
    backgroundColor: `${theme.colors.primary}18`,
  },
  typeChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#4B5563",
  },
  typeChipTextActive: {
    color: theme.colors.primaryDark,
  },
  textInput: {
    borderWidth: 1.5,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.borderRadius.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    fontWeight: "500",
    color: theme.colors.textPrimary,
    backgroundColor: theme.colors.backgroundLight,
  },
  textInputMultiline: {
    minHeight: 78,
    textAlignVertical: "top",
  },
  dateFieldLabel: {
    marginBottom: 8,
  },
  datePickerTrigger: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.borderRadius.lg,
    backgroundColor: theme.colors.backgroundLight,
    paddingHorizontal: 10,
    height: 54,
  },
  datePickerIconWrap: {
    width: 34,
    height: 34,
    borderRadius: theme.borderRadius.md,
    backgroundColor: `${theme.colors.primary}15`,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  datePickerText: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
    color: theme.colors.textPrimary,
  },
  dropdownInputGroup: {
    marginBottom: 0,
    marginTop: 4,
  },
  dropdownElement: {
    flex: 1,
    height: "100%",
  },
  placeholderStyle: {
    fontSize: 16,
    color: "#888",
  },
  selectedTextStyle: {
    fontSize: 16,
    color: "#333",
  },
  modalSubmitWrap: {
    marginTop: 8,
  },
  disabledBtn: {
    opacity: 0.6,
  },
  modalScroll: {
    width: "100%",
    maxWidth: 420,
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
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

export default MyScheduleScreen;
