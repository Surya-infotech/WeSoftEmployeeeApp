import { useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import { LinearGradient } from "expo-linear-gradient";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import moment from "moment-timezone";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import PhoneInput from "react-native-phone-number-input";
import { SafeAreaView } from "react-native-safe-area-context";
import CustomInput from "../../../Components/Custom/CustomInput";
import PayByQrLinkModal from "../../../Components/Custom/Order/PayByQrLinkModal";
import { DatePickerModal, TimePickerModal } from "../../../Components/Host/ReservationDateTimePickers";
import { showToast } from "../../../Components/Custom/Toast";
import { useTranslation } from "../../../context/translation";
import { useDateFormat } from "../../../hooks/useDateFormat";
import useEmployeeDetails from "../../../hooks/useEmployeeDetails";
import theme from "../../../styles/theme";

const getInitialReservationDate = () => moment().format("YYYY-MM-DD");

const getInitialReservationTime = () => {
  const now = moment();
  const cutoff = now.clone().hour(18).minute(30).second(0);
  if (now.isBefore(cutoff)) return "19:00";
  const mins = now.minute();
  const next = now.clone().add(30 - (mins % 30), "minutes");
  if (next.date() !== now.date()) return "23:30";
  return next.format("HH:mm");
};

const AddReservationScreen = () => {
  const navigation = useNavigation();
  const { getTranslation } = useTranslation();
  const { dateFormat, timeFormat } = useDateFormat();
  const { ownerId, branchId, selectedBranchName, fetchEmployeeDetails } = useEmployeeDetails();
  const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL;

  const phoneInputRef = useRef(null);
  const todayStr = getInitialReservationDate();

  const [custName, setCustName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [formattedPhoneNumber, setFormattedPhoneNumber] = useState("");
  const [countryCode, setCountryCode] = useState("IN");
  const [resDate, setResDate] = useState(todayStr);
  const [resTime, setResTime] = useState(getInitialReservationTime);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [guestCount, setGuestCount] = useState("2");
  const [specialNotes, setSpecialNotes] = useState("");

  const [quoteInfo, setQuoteInfo] = useState({ quote: null, gateways: [], onlineEnabled: false });
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [depositAction, setDepositAction] = useState("collect_desk");
  const [deskMethod, setDeskMethod] = useState("Cash");
  const [selectedProvider, setSelectedProvider] = useState("auto");
  const [managerPin, setManagerPin] = useState("");
  const [waiveReason, setWaiveReason] = useState("");
  const [submittingNew, setSubmittingNew] = useState(false);
  const [qrLinkModalData, setQrLinkModalData] = useState(null);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: getTranslation("addreservation"),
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
    fetchEmployeeDetails();
  }, [fetchEmployeeDetails]);

  useEffect(() => {
    if (!ownerId || !branchId || !resDate.trim() || !resTime.trim()) return undefined;
    let alive = true;
    const quotePhone = (formattedPhoneNumber || phoneNumber).trim();
    const timer = setTimeout(async () => {
      setQuoteLoading(true);
      try {
        const resp = await fetch(`${BACKEND_URL}/Employee/Reservation/DepositQuote/${ownerId}/${branchId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-user": "admin" },
          body: JSON.stringify({
            guestCount: Math.max(1, parseInt(guestCount, 10) || 1),
            reservationDate: resDate.trim(),
            reservationTime: resTime.trim(),
            phone: quotePhone,
          }),
        });
        const data = await resp.json().catch(() => ({}));
        if (alive && resp.ok) {
          const gateways = Array.isArray(data.gateways) ? data.gateways : [];
          setQuoteInfo({
            quote: data.quote || null,
            gateways,
            onlineEnabled: Boolean(data.onlineEnabled),
          });
          if (gateways.length > 0) {
            setSelectedProvider((prev) => (prev === "auto" ? gateways[0].id : prev));
          }
        }
      } catch {
        // Silent quote error
      } finally {
        if (alive) setQuoteLoading(false);
      }
    }, 300);

    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [ownerId, branchId, guestCount, resDate, resTime, phoneNumber, formattedPhoneNumber, BACKEND_URL]);

  const handleCreateHostBooking = async () => {
    const cleanPhoneInput = phoneNumber.trim();
    const finalPhone = (formattedPhoneNumber || cleanPhoneInput).trim();

    if (!custName.trim() || !cleanPhoneInput || !resDate.trim() || !resTime.trim()) {
      showToast("error", getTranslation("error"), getTranslation("bookingrequiredvalidation"));
      return;
    }

    if (phoneInputRef.current && !phoneInputRef.current.isValidNumber(cleanPhoneInput)) {
      showToast("error", getTranslation("error"), getTranslation("invalidphonenumber"));
      return;
    }

    const requiresDeposit = Boolean(quoteInfo.quote?.required);
    if (requiresDeposit && depositAction === "waive") {
      if (!managerPin.trim() || !waiveReason.trim()) {
        showToast("error", getTranslation("error"), getTranslation("waivepinreasonrequired"));
        return;
      }
    }

    setSubmittingNew(true);
    try {
      const resp = await fetch(`${BACKEND_URL}/Employee/Reservation/AddHostReservation/${ownerId}/${branchId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user": "admin" },
        body: JSON.stringify({
          customername: custName.trim(),
          phone: finalPhone,
          reservationdate: resDate.trim(),
          reservationtime: resTime.trim(),
          guest: Math.max(1, parseInt(guestCount, 10) || 1),
          specialnotes: specialNotes.trim(),
          depositAction: requiresDeposit ? depositAction : "none",
          paymentMethod: depositAction === "collect_desk" ? deskMethod : undefined,
          provider: depositAction === "payment_link" ? selectedProvider : undefined,
          managerPin: depositAction === "waive" ? managerPin.trim() : undefined,
          waiveReason: depositAction === "waive" ? waiveReason.trim() : undefined,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
        return;
      }

      if (data?.paymentLink?.transactionRef && data?.reservation?._id) {
        setQrLinkModalData({
          reservationId: data.reservation._id,
          reservationNo: data.reservation.reservationid,
          preGeneratedLinkData: data.paymentLink,
        });
      } else if (data?.paymentLinkError) {
        showToast("error", getTranslation("error"), data.paymentLinkError);
        navigation.goBack();
      } else {
        showToast("success", getTranslation("success"), data?.message || getTranslation("reservationcreated"));
        navigation.goBack();
      }
    } catch {
      showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
    } finally {
      setSubmittingNew(false);
    }
  };

  const handleQrFinished = () => {
    setQrLinkModalData(null);
    navigation.goBack();
  };

  const depositCurrency = quoteInfo.quote?.currencySymbol || quoteInfo.quote?.currency || "$";
  const depositAmountFormatted = Number(quoteInfo.quote?.amount || 0).toFixed(quoteInfo.quote?.decimal ?? 2);

  const displayDateText = moment(resDate, "YYYY-MM-DD", true).isValid()
    ? moment(resDate, "YYYY-MM-DD").format(dateFormat || "DD/MM/YYYY")
    : resDate;
  const displayTimeText = moment(resTime, "HH:mm", true).isValid()
    ? moment(resTime, "HH:mm").format(timeFormat || "hh:mm A")
    : resTime;

  return (
    <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Guest & Reservation Form Card */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardIconContainer}>
                <MaterialIcons name="event-seat" size={22} color={theme.colors.primary} />
              </View>
              <View style={styles.cardHeaderText}>
                <Text style={styles.cardTitle}>{getTranslation("tablereservation")}</Text>
                {selectedBranchName ? (
                  <Text style={styles.branchSubtext} numberOfLines={1}>
                    {selectedBranchName}
                  </Text>
                ) : null}
              </View>
            </View>

            <CustomInput
              label={getTranslation("customername")}
              required
              iconName="user"
              value={custName}
              onChangeText={setCustName}
              placeholder={getTranslation("entercustomername")}
            />

            <CustomInput
              label={getTranslation("phonenumber")}
              required
              inputContainerStyle={styles.phoneCustomInputContainer}
              renderCustomInput={() => (
                <PhoneInput
                  ref={phoneInputRef}
                  defaultValue={phoneNumber}
                  defaultCode={countryCode}
                  layout="first"
                  onChangeText={setPhoneNumber}
                  onChangeFormattedText={setFormattedPhoneNumber}
                  onChangeCountry={(country) => setCountryCode(country.cca2)}
                  withDarkTheme={false}
                  withShadow={false}
                  autoFocus={false}
                  containerStyle={styles.phoneInputContainerNew}
                  textContainerStyle={styles.phoneInputTextContainer}
                  textInputStyle={styles.phoneTextInputStyle}
                  codeTextStyle={styles.phoneCodeTextStyle}
                  flagButtonStyle={styles.phoneFlagButton}
                  countryPickerButtonStyle={styles.phoneCountryPickerButton}
                  placeholder={getTranslation("mobilenumber")}
                  textInputProps={{
                    placeholderTextColor: theme.colors.textLight,
                  }}
                />
              )}
            />

            <View style={styles.rowTwo}>
              <View style={styles.flexOne}>
                <Text style={styles.pickerLabel}>
                  {getTranslation("reservationdate")}
                  <Text style={styles.requiredMark}> *</Text>
                </Text>
                <TouchableOpacity
                  style={styles.dateTimeDropdown}
                  activeOpacity={0.75}
                  onPress={() => setShowDatePicker(true)}
                >
                  <View style={styles.dateTimeIconContainer}>
                    <MaterialIcons name="calendar-today" size={18} color={theme.colors.primary} />
                  </View>
                  <Text style={styles.dateTimeText} numberOfLines={1}>
                    {displayDateText}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={styles.flexOne}>
                <Text style={styles.pickerLabel}>
                  {getTranslation("reservationtime")}
                  <Text style={styles.requiredMark}> *</Text>
                </Text>
                <TouchableOpacity
                  style={styles.dateTimeDropdown}
                  activeOpacity={0.75}
                  onPress={() => setShowTimePicker(true)}
                >
                  <View style={styles.dateTimeIconContainer}>
                    <MaterialIcons name="access-time" size={18} color={theme.colors.primary} />
                  </View>
                  <Text style={styles.dateTimeText} numberOfLines={1}>
                    {displayTimeText}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <CustomInput
              label={getTranslation("guests")}
              required
              iconName="users"
              value={guestCount}
              onChangeText={(txt) => setGuestCount(txt.replace(/\D/g, ""))}
              keyboardType="number-pad"
              placeholder="2"
            />

            <CustomInput
              label={getTranslation("specialnotes")}
              multiline
              containerStyle={styles.lastInputGroup}
              value={specialNotes}
              onChangeText={setSpecialNotes}
              placeholder={getTranslation("specialnotesplaceholder")}
            />
          </View>

          {/* Deposit Policy & Capture Card */}
          <View style={[styles.card, quoteInfo.quote?.required && styles.quoteCardRequired]}>
            <View style={styles.quoteHeaderRow}>
              <View
                style={[
                  styles.quoteIconWrap,
                  quoteInfo.quote?.required && styles.quoteIconWrapRequired,
                ]}
              >
                <MaterialIcons
                  name="payments"
                  size={20}
                  color={quoteInfo.quote?.required ? "#B45309" : theme.colors.primary}
                />
              </View>
              <View style={styles.flexOne}>
                <Text style={styles.quoteTitle}>
                  {quoteLoading
                    ? getTranslation("checkingdepositpolicy")
                    : quoteInfo.quote?.waivedByMembership
                      ? getTranslation("vipdepositwaived")
                      : quoteInfo.quote?.required
                        ? `${getTranslation("depositrequiredlabel")}: ${depositCurrency}${depositAmountFormatted}`
                        : getTranslation("nodepositrequired")}
                </Text>
                {quoteInfo.quote?.policyText ? (
                  <Text style={styles.quoteSub}>{quoteInfo.quote.policyText}</Text>
                ) : null}
              </View>
            </View>

            {quoteInfo.quote?.required && (
              <View style={styles.depositOptionsWrap}>
                <View style={styles.captureTabRow}>
                  {[
                    { id: "collect_desk", label: getTranslation("deskcashcard"), disabled: false },
                    { id: "payment_link", label: getTranslation("paylinkqr"), disabled: !quoteInfo.onlineEnabled },
                    { id: "waive", label: getTranslation("waivepin"), disabled: false },
                  ].map((tab) => (
                    <TouchableOpacity
                      key={tab.id}
                      activeOpacity={tab.disabled ? 1 : 0.75}
                      disabled={tab.disabled}
                      style={[
                        styles.captureTabBtn,
                        depositAction === tab.id && styles.captureTabBtnActive,
                        tab.disabled && styles.captureTabBtnDisabled,
                      ]}
                      onPress={() => {
                        if (!tab.disabled) setDepositAction(tab.id);
                      }}
                    >
                      <Text
                        style={[
                          styles.captureTabText,
                          depositAction === tab.id && styles.captureTabTextActive,
                        ]}
                      >
                        {tab.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {depositAction === "collect_desk" && (
                  <View style={styles.captureTabRow}>
                    {["Cash", "Card"].map((m) => (
                      <TouchableOpacity
                        key={m}
                        activeOpacity={0.75}
                        style={[styles.captureTabBtn, deskMethod === m && styles.captureTabBtnActive]}
                        onPress={() => setDeskMethod(m)}
                      >
                        <Text
                          style={[
                            styles.captureTabText,
                            deskMethod === m && styles.captureTabTextActive,
                          ]}
                        >
                          {getTranslation(m)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {depositAction === "payment_link" && quoteInfo.gateways.length > 1 && (
                  <View style={styles.captureTabRow}>
                    {quoteInfo.gateways.map((gw) => (
                      <TouchableOpacity
                        key={gw.id}
                        activeOpacity={0.75}
                        style={[
                          styles.captureTabBtn,
                          selectedProvider === gw.id && styles.captureTabBtnActive,
                        ]}
                        onPress={() => setSelectedProvider(gw.id)}
                      >
                        <Text
                          style={[
                            styles.captureTabText,
                            selectedProvider === gw.id && styles.captureTabTextActive,
                          ]}
                        >
                          {getTranslation(gw.id)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {depositAction === "waive" && (
                  <View style={styles.waiveInputsWrap}>
                    <CustomInput
                      label={getTranslation("managerpin")}
                      required
                      value={managerPin}
                      onChangeText={(txt) => setManagerPin(txt.replace(/\D/g, "").slice(0, 4))}
                      keyboardType="number-pad"
                      maxLength={4}
                      secureTextEntry
                      placeholder={getTranslation("enter4digitpin")}
                    />
                    <CustomInput
                      label={getTranslation("waivereason")}
                      required
                      containerStyle={styles.lastInputGroup}
                      value={waiveReason}
                      onChangeText={setWaiveReason}
                      placeholder={getTranslation("enterwaivereason")}
                    />
                  </View>
                )}
              </View>
            )}
          </View>

          <TouchableOpacity
            style={[styles.submitBtnTouch, submittingNew && styles.submitBtnDisabled]}
            activeOpacity={0.85}
            onPress={handleCreateHostBooking}
            disabled={submittingNew}
          >
            <LinearGradient
              colors={[theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.submitBtnGradient}
            >
              {submittingNew ? (
                <>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text style={styles.submitBtnText}>{getTranslation("saving")}</Text>
                </>
              ) : (
                <>
                  <MaterialIcons name="check-circle" size={20} color="#FFFFFF" />
                  <Text style={styles.submitBtnText}>{getTranslation("createbooking")}</Text>
                </>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      <DatePickerModal
        visible={showDatePicker}
        value={resDate}
        minimumDate={todayStr}
        onClose={() => setShowDatePicker(false)}
        onConfirm={(pickedDate) => {
          setResDate(pickedDate);
          setShowDatePicker(false);
        }}
      />

      <TimePickerModal
        visible={showTimePicker}
        value={resTime}
        timeFormat={timeFormat}
        onClose={() => setShowTimePicker(false)}
        onConfirm={(pickedTime) => {
          setResTime(pickedTime);
          setShowTimePicker(false);
        }}
      />

      <PayByQrLinkModal
        visible={Boolean(qrLinkModalData)}
        onClose={handleQrFinished}
        mode="reservation_deposit"
        branchId={branchId}
        orderId={qrLinkModalData?.reservationId}
        reservationNo={qrLinkModalData?.reservationNo}
        preGeneratedLinkData={qrLinkModalData?.preGeneratedLinkData}
        backendUrl={BACKEND_URL}
        onPaymentSuccess={handleQrFinished}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  flexOne: {
    flex: 1,
  },
  captureTabBtnDisabled: {
    opacity: 0.45,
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
    paddingBottom: 28,
    gap: 16,
  },
  card: {
    backgroundColor: theme.colors.card,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: "#F3F4F6",
    ...theme.shadows.medium,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 18,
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
  cardHeaderText: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1F2937",
  },
  branchSubtext: {
    fontSize: 13,
    color: "#6B7280",
    fontWeight: "500",
    marginTop: 2,
  },
  phoneCustomInputContainer: {
    paddingHorizontal: 4,
  },
  phoneFlagButton: {
    width: 60,
  },
  phoneCountryPickerButton: {
    paddingLeft: 10,
  },
  phoneInputContainerNew: {
    flex: 1,
    height: 50,
    backgroundColor: "transparent",
  },
  phoneInputTextContainer: {
    backgroundColor: "transparent",
    paddingVertical: 0,
    paddingHorizontal: 0,
    height: 50,
  },
  phoneTextInputStyle: {
    fontFamily: theme.fontFamily.default,
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.medium,
    color: theme.colors.textPrimary,
    height: 50,
  },
  phoneCodeTextStyle: {
    fontFamily: theme.fontFamily.default,
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.medium,
    color: theme.colors.textPrimary,
  },
  rowTwo: {
    flexDirection: "row",
    gap: 12,
    marginBottom: theme.spacing.lg,
  },
  pickerLabel: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.sm,
  },
  requiredMark: {
    color: theme.colors.error,
  },
  dateTimeDropdown: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.backgroundLight,
    borderWidth: 1.5,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.borderRadius.lg,
    paddingHorizontal: 10,
    height: 54,
  },
  dateTimeIconContainer: {
    width: 34,
    height: 34,
    borderRadius: theme.borderRadius.md,
    backgroundColor: `${theme.colors.primary}15`,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  dateTimeText: {
    flex: 1,
    fontFamily: theme.fontFamily.default,
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.medium,
    color: theme.colors.textPrimary,
  },
  lastInputGroup: {
    marginBottom: 0,
  },
  quoteCardRequired: {
    borderColor: "#FBBF24",
    backgroundColor: "#FFFBEB",
  },
  quoteHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  quoteIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: `${theme.colors.primary}15`,
    alignItems: "center",
    justifyContent: "center",
  },
  quoteIconWrapRequired: {
    backgroundColor: "#FEF3C7",
  },
  quoteTitle: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#1F2937",
  },
  quoteSub: {
    fontSize: 12.5,
    color: "#78350F",
    fontWeight: "500",
    marginTop: 2,
  },
  depositOptionsWrap: {
    marginTop: 14,
    gap: 8,
  },
  captureTabRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  captureTabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    backgroundColor: "#FFFFFF",
  },
  captureTabBtnActive: {
    backgroundColor: `${theme.colors.primary}18`,
    borderColor: theme.colors.primary,
  },
  captureTabText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#4B5563",
  },
  captureTabTextActive: {
    color: theme.colors.primaryDark,
    fontWeight: "700",
  },
  waiveInputsWrap: {
    marginTop: 4,
  },
  submitBtnTouch: {
    borderRadius: 14,
    overflow: "hidden",
    ...theme.shadows.small,
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitBtnGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 15,
    minHeight: 50,
  },
  submitBtnText: {
    color: "#FFFFFF",
    fontSize: 15.5,
    fontWeight: "700",
  },
});

export default AddReservationScreen;
