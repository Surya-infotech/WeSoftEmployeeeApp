import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import moment from "moment-timezone";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppToast from "../../Components/Custom/AppToast";
import MyPayslipsShimmer from "../../Components/Custom/Shimmer/Profile/MyPayslipsShimmer";
import { showToast } from "../../Components/Custom/Toast";
import { registerLogoutCacheClearer, validateEmployeeSessionOrLogout } from "../../utils/employeeAuthSession";
import { getEmployeeToken } from "../../utils/secureTokenStorage";
import { useTranslation } from "../../context/translation";
import { useDateFormat } from "../../hooks/useDateFormat";
import theme from "../../styles/theme";
import { formatPrice } from "../../utils/currencyFormatter";
import { getHrmsBackendUrl, isHrmsLockedError } from "../../utils/hrmsClientHelper";

const formatPeriodDate = (dateStr, dateFormat = "DD/MM/YYYY") => {
  if (!dateStr) return "";
  const parsed = moment(dateStr, "YYYY-MM-DD", true);
  return parsed.isValid() ? parsed.format(dateFormat || "DD/MM/YYYY") : String(dateStr);
};

const formatHoursAndMinutes = (hours = 0) => {
  const totalMinutes = Math.max(0, Math.round((Number(hours) || 0) * 60));
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hrs}h ${String(mins).padStart(2, "0")}m`;
};

const getStatusBadgeStyle = (status) => {
  if (status === "paid") {
    return { bg: "#E8F5E9", text: "#2E7D32", border: "#C8E6C9", dot: "#2E7D32" };
  }
  return { bg: "#DBEAFE", text: "#1D4ED8", border: "#BFDBFE", dot: "#1D4ED8" };
};

let cachedPayslipsState = null;
registerLogoutCacheClearer(() => {
  cachedPayslipsState = null;
});

const MyPayslipsScreen = () => {
  const navigation = useNavigation();
  const { getTranslation } = useTranslation();
  const { dateFormat: userDateFormat, refreshFormatSettings } = useDateFormat();
  const insets = useSafeAreaInsets();
  const BACKEND_URL = getHrmsBackendUrl();
  const hasInitialCache = Boolean(cachedPayslipsState);

  const [loading, setLoading] = useState(!hasInitialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [hrmsLocked, setHrmsLocked] = useState(false);
  const [payslips, setPayslips] = useState(cachedPayslipsState?.payslips || []);
  const [branchName, setBranchName] = useState(cachedPayslipsState?.branchName || "");
  const [currencyDetails, setCurrencyDetails] = useState(cachedPayslipsState?.currencyDetails || {});
  const [branchDateFormat, setBranchDateFormat] = useState(cachedPayslipsState?.branchDateFormat || "");
  const [selectedSlip, setSelectedSlip] = useState(null);
  const hasLoadedOnceRef = useRef(hasInitialCache);
  const dateFormat = userDateFormat || branchDateFormat || "DD/MM/YYYY";

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: getTranslation("mypayslips"),
      headerTitleAlign: "left",
      headerBackVisible: false,
      headerLeft: () => (
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, getTranslation]);

  const fmtAmount = useCallback(
    (amount) =>
      formatPrice(
        Number(amount || 0),
        currencyDetails?.currencysymbol ?? "$",
        currencyDetails?.currencyposition ?? "left",
        currencyDetails?.thousandseparator ?? ",",
        currencyDetails?.decimalseparator ?? ".",
        currencyDetails?.decimal ?? 2
      ),
    [currencyDetails]
  );

  const loadPayslips = useCallback(
    async (isPull = false) => {
      if (isPull) setRefreshing(true);
      else if (!hasLoadedOnceRef.current) setLoading(true);

      try {
        const employeeToken = await getEmployeeToken();
        if (!employeeToken) return;

        const res = await fetch(`${BACKEND_URL}/Employee/Payroll/MyPayslips`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "x-user": "employee",
            Authorization: `Bearer ${employeeToken}`,
          },
        });
        const data = await res.json();
        if (res.ok) {
          const list = Array.isArray(data?.payslips) ? data.payslips : [];
          cachedPayslipsState = {
            payslips: list,
            branchName: data?.branchName || "",
            currencyDetails: data?.currencyDetails || {},
            branchDateFormat: data?.dateFormat || "",
          };
          hasLoadedOnceRef.current = true;
          setPayslips(list);
          setHrmsLocked(false);
          if (data?.branchName) setBranchName(data.branchName);
          if (data?.currencyDetails) setCurrencyDetails(data.currencyDetails);
          if (data?.dateFormat) setBranchDateFormat(data.dateFormat);
        } else if (isHrmsLockedError(res.status, data)) {
          cachedPayslipsState = null;
          hasLoadedOnceRef.current = true;
          setPayslips([]);
          setHrmsLocked(true);
        } else if (!hasLoadedOnceRef.current) {
          showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
        }
      } catch {
        if (!hasLoadedOnceRef.current) {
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
      loadPayslips(false);
    }, [loadPayslips, refreshFormatSettings])
  );

  const handleShareSummary = async (slip) => {
    if (!slip?.entry) return;
    const e = slip.entry;
    const headerLine = branchName
      ? `${getTranslation("mypayslips")} - ${branchName}`
      : getTranslation("mypayslips");
    const lines = [
      headerLine,
      `${slip.periodName} (${formatPeriodDate(slip.periodStartDate, dateFormat)} - ${formatPeriodDate(slip.periodEndDate, dateFormat)})`,
      `${e.employeeName} (${e.role ? getTranslation(e.role) : "-"})`,
      `${getTranslation("regularhours")}: ${formatHoursAndMinutes(e.regularHours)} | ${getTranslation("overtimehours")}: ${formatHoursAndMinutes(e.overtimeHours)}`,
      `${getTranslation("regularpay")}: ${fmtAmount(e.regularPay)}`,
      `${getTranslation("overtimepay")}: ${fmtAmount(e.overtimePay)}`,
      `${getTranslation("bonuses")}: ${fmtAmount(e.bonuses)}${e.bonusNotes ? ` (${e.bonusNotes})` : ""}`,
      `${getTranslation("grosspay")}: ${fmtAmount(e.grossPay)}`,
      ...(Number(e.unpaidLeaveDays || 0) > 0 ? [`${getTranslation("unpaidleavedays")}: ${e.unpaidLeaveDays}`] : []),
      `${getTranslation("taxamount")} (${e.taxPercent || 0}%): -${fmtAmount(e.taxAmount)}`,
      `${getTranslation("otherdeductions")}: -${fmtAmount(e.advanceOrOtherDeduction)}${e.deductionNotes ? ` (${e.deductionNotes})` : ""}`,
      `${getTranslation("netpay")}: ${fmtAmount(e.netPay)}`,
    ];
    try {
      await Share.share({
        message: lines.join("\n"),
        title: `${slip.periodName} - ${getTranslation("mypayslips")}`,
      });
    } catch {
      showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
    }
  };

  const handleDownloadPayslipPdf = async (slip) => {
    if (!slip?.payrollRunId || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const hasValidSession = await validateEmployeeSessionOrLogout();
      if (!hasValidSession) return;
      const employeeToken = await getEmployeeToken();
      if (!employeeToken) return;
      const targetFile = new File(Paths.document, `Payslip_${slip.payrollRunId}.pdf`);
      const downloadedFile = await File.downloadFileAsync(
        `${BACKEND_URL}/Employee/Payroll/PayslipPdf/${slip.payrollRunId}`,
        targetFile,
        {
          headers: {
            "x-user": "employee",
            Authorization: `Bearer ${employeeToken}`,
          },
          idempotent: true,
        }
      );
      if (!downloadedFile?.uri) {
        showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
        return;
      }
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(downloadedFile.uri, {
          mimeType: "application/pdf",
          dialogTitle: `${slip.periodName} - ${getTranslation("payslip")}`,
        });
      } else {
        await Share.share({
          url: downloadedFile.uri,
          title: `${slip.periodName} - ${getTranslation("mypayslips")}`,
        });
      }
    } catch {
      showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
      {loading ? (
        <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
          <MyPayslipsShimmer />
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
          contentContainerStyle={payslips.length === 0 ? styles.emptyScrollContent : styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadPayslips(true)}
              {...theme.refreshControl}
            />
          }
        >
          {payslips.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconContainer}>
                <LinearGradient
                  colors={[theme.colors.primary + "20", theme.colors.primary + "10"]}
                  style={styles.emptyIconGradient}
                >
                  <MaterialIcons name="payments" size={56} color={theme.colors.primary} />
                </LinearGradient>
              </View>
              <Text style={styles.emptyTitle}>{getTranslation("nopayslipsfound")}</Text>
              {branchName ? <Text style={styles.emptySubtitle}>{branchName}</Text> : null}
            </View>
          ) : (
            payslips.map((slip) => {
              const entry = slip.entry || {};
              const badge = getStatusBadgeStyle(slip.status);
              const totalDeductions = (entry.taxAmount || 0) + (entry.advanceOrOtherDeduction || 0);

              return (
                <TouchableOpacity
                  key={slip.payrollRunId}
                  style={styles.slipCard}
                  activeOpacity={0.85}
                  onPress={() => setSelectedSlip(slip)}
                >
                  <LinearGradient
                    colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.cardTopAccent}
                  />
                  <View style={styles.cardBody}>
                    <View style={styles.slipTop}>
                      <View style={styles.cardIconContainer}>
                        <MaterialIcons name="receipt-long" size={22} color={theme.colors.primary} />
                      </View>
                      <View style={styles.slipHeaderContent}>
                        <Text style={styles.periodTitle} numberOfLines={1}>
                          {slip.periodName}
                        </Text>
                        <Text style={styles.periodDates}>
                          {formatPeriodDate(slip.periodStartDate, dateFormat)} -{" "}
                          {formatPeriodDate(slip.periodEndDate, dateFormat)}
                        </Text>
                        {branchName ? (
                          <View style={styles.branchRow}>
                            <MaterialIcons name="location-pin" size={13} color="#FF6B6B" />
                            <Text style={styles.branchSubtext} numberOfLines={1}>
                              {branchName}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <View
                        style={[
                          styles.statusBadge,
                          { backgroundColor: badge.bg, borderColor: badge.border },
                        ]}
                      >
                        <View style={[styles.statusDot, { backgroundColor: badge.dot }]} />
                        <Text style={[styles.statusText, { color: badge.text }]}>
                          {getTranslation(slip.status)}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.metricsRow}>
                      <View style={styles.metricBox}>
                        <Text style={styles.metricLabel} numberOfLines={1}>
                          {getTranslation("grosspay")}
                        </Text>
                        <Text style={styles.metricVal} numberOfLines={1}>
                          {fmtAmount(entry.grossPay)}
                        </Text>
                      </View>
                      <View style={styles.metricBox}>
                        <Text style={styles.metricLabel} numberOfLines={1}>
                          {getTranslation("deductions")}
                        </Text>
                        <Text style={styles.metricValMuted} numberOfLines={1}>
                          -{fmtAmount(totalDeductions)}
                        </Text>
                      </View>
                      <View style={styles.metricBox}>
                        <Text style={styles.metricLabel} numberOfLines={1}>
                          {getTranslation("netpay")}
                        </Text>
                        <Text style={styles.netPayVal} numberOfLines={1}>
                          {fmtAmount(entry.netPay)}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.cardFooter}>
                      <View style={styles.viewLinkPill}>
                        <Text style={styles.viewLinkText}>{getTranslation("payslipdetails")}</Text>
                        <MaterialIcons name="chevron-right" size={16} color={theme.colors.primaryDark} />
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      )}

      {/* Payslip Detail Breakdown Modal */}
      <Modal
        visible={Boolean(selectedSlip)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedSlip(null)}
      >
        <View style={styles.modalBackdrop}>
          {Boolean(selectedSlip) && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <View style={styles.modalTitleGroup}>
                <View style={styles.modalIconCircle}>
                  <MaterialIcons name="receipt-long" size={20} color={theme.colors.primaryDark} />
                </View>
                <View style={styles.modalHeaderText}>
                  <Text style={styles.modalTitle} numberOfLines={1}>
                    {selectedSlip?.periodName}
                  </Text>
                  <Text style={styles.modalSub} numberOfLines={1}>
                    {selectedSlip?.payrollRunId}
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setSelectedSlip(null)} style={styles.closeBtn}>
                <MaterialIcons name="close" size={20} color="#6B7280" />
              </TouchableOpacity>
            </View>

            {selectedSlip?.entry && (
              <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
                <View style={styles.breakdownCard}>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>{getTranslation("regularhours")}</Text>
                    <Text style={styles.detailVal}>
                      {formatHoursAndMinutes(selectedSlip.entry.regularHours)}
                    </Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>{getTranslation("overtimehours")}</Text>
                    <Text style={styles.detailVal}>
                      {formatHoursAndMinutes(selectedSlip.entry.overtimeHours)}
                    </Text>
                  </View>
                </View>

                <View style={styles.breakdownCard}>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>{getTranslation("regularpay")}</Text>
                    <Text style={styles.detailVal}>{fmtAmount(selectedSlip.entry.regularPay)}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>{getTranslation("overtimepay")}</Text>
                    <Text style={styles.detailVal}>{fmtAmount(selectedSlip.entry.overtimePay)}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>{getTranslation("bonuses")}</Text>
                    <Text style={styles.detailVal}>{fmtAmount(selectedSlip.entry.bonuses)}</Text>
                  </View>
                  {selectedSlip.entry.bonusNotes ? (
                    <Text style={styles.noteMeta}>{selectedSlip.entry.bonusNotes}</Text>
                  ) : null}
                  <View style={styles.divider} />
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabelBold}>{getTranslation("grosspay")}</Text>
                    <Text style={styles.detailValBold}>{fmtAmount(selectedSlip.entry.grossPay)}</Text>
                  </View>
                </View>

                <View style={styles.breakdownCard}>
                  {Number(selectedSlip.entry.unpaidLeaveDays || 0) > 0 ? (
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>{getTranslation("unpaidleavedays")}</Text>
                      <Text style={styles.detailDed}>{selectedSlip.entry.unpaidLeaveDays}</Text>
                    </View>
                  ) : null}
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>
                      {getTranslation("taxamount")} ({selectedSlip.entry.taxPercent || 0}%)
                    </Text>
                    <Text style={styles.detailDed}>-{fmtAmount(selectedSlip.entry.taxAmount)}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>{getTranslation("otherdeductions")}</Text>
                    <Text style={styles.detailDed}>
                      -{fmtAmount(selectedSlip.entry.advanceOrOtherDeduction)}
                    </Text>
                  </View>
                  {selectedSlip.entry.deductionNotes ? (
                    <Text style={styles.noteMeta}>{selectedSlip.entry.deductionNotes}</Text>
                  ) : null}
                </View>

                <View style={styles.netBanner}>
                  <Text style={styles.netBannerLabel}>{getTranslation("netpay")}</Text>
                  <Text style={styles.netBannerAmount}>{fmtAmount(selectedSlip.entry.netPay)}</Text>
                </View>
              </ScrollView>
            )}

            <View style={[styles.modalFoot, styles.modalFootRow, { paddingBottom: Math.max(insets.bottom, 16) }]}>
              <TouchableOpacity
                style={styles.pdfBtnTouch}
                activeOpacity={0.85}
                disabled={downloadingPdf}
                onPress={() => handleDownloadPayslipPdf(selectedSlip)}
              >
                {downloadingPdf ? (
                  <ActivityIndicator size="small" color={theme.colors.primaryDark} />
                ) : (
                  <>
                    <MaterialIcons name="picture-as-pdf" size={18} color={theme.colors.primaryDark} />
                    <Text style={styles.pdfBtnText}>{getTranslation("downloadpdf")}</Text>
                  </>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.shareBtnTouch, styles.shareBtnFlex]}
                activeOpacity={0.85}
                onPress={() => handleShareSummary(selectedSlip)}
              >
                <LinearGradient
                  colors={[theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.shareBtnGradient}
                >
                  <MaterialIcons name="share" size={18} color="#FFFFFF" />
                  <Text style={styles.shareBtnText}>{getTranslation("sharepayslip")}</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
        <AppToast isInsideModal={true} />
      </Modal>
      <AppToast />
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
  },
  emptyScrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 32,
    paddingVertical: 40,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
  },
  emptyIconContainer: {
    marginBottom: theme.spacing.lg,
  },
  emptyIconGradient: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: theme.fontSizes.xl,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textPrimary,
    textAlign: "center",
    marginBottom: theme.spacing.xs,
  },
  emptySubtitle: {
    fontSize: theme.fontSizes.base,
    color: theme.colors.textTertiary,
    textAlign: "center",
    lineHeight: 22,
  },
  slipCard: {
    backgroundColor: theme.colors.card,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#F3F4F6",
    overflow: "hidden",
    ...theme.shadows.medium,
  },
  cardTopAccent: {
    height: 4,
    width: "100%",
  },
  cardBody: {
    padding: 20,
    gap: 14,
  },
  slipTop: {
    flexDirection: "row",
    alignItems: "flex-start",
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
  slipHeaderContent: {
    flex: 1,
    marginRight: 8,
  },
  periodTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1F2937",
  },
  periodDates: {
    fontSize: 13,
    color: "#6B7280",
    fontWeight: "500",
    marginTop: 2,
  },
  branchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 3,
  },
  branchSubtext: {
    flex: 1,
    fontSize: 12,
    color: "#6B7280",
    fontWeight: "500",
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
    alignSelf: "flex-start",
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 12,
    fontWeight: "600",
  },
  metricsRow: {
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
  metricVal: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1F2937",
  },
  metricValMuted: {
    fontSize: 14,
    fontWeight: "700",
    color: "#B91C1C",
  },
  netPayVal: {
    fontSize: 14.5,
    fontWeight: "700",
    color: theme.colors.primaryDark,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  viewLinkPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: `${theme.colors.primary}15`,
    borderWidth: 1,
    borderColor: `${theme.colors.primary}40`,
  },
  viewLinkText: {
    fontSize: 12,
    fontWeight: "700",
    color: theme.colors.primaryDark,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: theme.colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "86%",
    ...theme.shadows.xl,
  },
  modalHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  modalTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    marginRight: 10,
  },
  modalIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: `${theme.colors.primary}15`,
    alignItems: "center",
    justifyContent: "center",
  },
  modalHeaderText: {
    flex: 1,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1F2937",
  },
  modalSub: {
    fontSize: 12.5,
    color: "#6B7280",
    fontWeight: "500",
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
  },
  modalBody: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  breakdownCard: {
    backgroundColor: "#F9FAFB",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#F3F4F6",
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
    gap: 12,
  },
  detailLabel: {
    fontSize: 13.5,
    color: "#4B5563",
    fontWeight: "500",
    flex: 1,
  },
  detailLabelBold: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1F2937",
    flex: 1,
  },
  detailVal: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#1F2937",
  },
  detailValBold: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#1F2937",
  },
  detailDed: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#B91C1C",
  },
  divider: {
    height: 1,
    backgroundColor: "#E5E7EB",
    marginVertical: 6,
  },
  netBanner: {
    marginTop: 4,
    marginBottom: 8,
    padding: 16,
    borderRadius: 14,
    backgroundColor: `${theme.colors.primary}15`,
    borderWidth: 1,
    borderColor: `${theme.colors.primary}40`,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  netBannerLabel: {
    fontSize: 15.5,
    fontWeight: "700",
    color: theme.colors.primaryDark,
  },
  netBannerAmount: {
    fontSize: 19,
    fontWeight: "800",
    color: theme.colors.primaryDark,
  },
  modalFoot: {
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  shareBtnTouch: {
    borderRadius: 14,
    overflow: "hidden",
    ...theme.shadows.small,
  },
  shareBtnGradient: {
    paddingVertical: 14,
    minHeight: 48,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  shareBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  modalFootRow: {
    flexDirection: "row",
    gap: 10,
  },
  shareBtnFlex: {
    flex: 1,
  },
  pdfBtnTouch: {
    flex: 1,
    borderRadius: 14,
    minHeight: 48,
    paddingHorizontal: 12,
    backgroundColor: "#F3F4F6",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  pdfBtnText: {
    color: theme.colors.primaryDark,
    fontSize: 14,
    fontWeight: "700",
  },
  noteMeta: {
    fontSize: 12,
    color: "#6B7280",
    fontStyle: "italic",
    marginTop: 2,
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

export default MyPayslipsScreen;
