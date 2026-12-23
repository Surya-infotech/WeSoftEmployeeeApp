import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import moment from "moment-timezone";
import { useEffect, useMemo, useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useTranslation } from "../../context/translation";
import theme from "../../styles/theme";

const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const HOURS_24 = Array.from({ length: 24 }, (_, idx) => idx);
const MINUTES_STEP_5 = Array.from({ length: 12 }, (_, idx) => idx * 5);

const pad2 = (n) => String(n).padStart(2, "0");

const buildCalendarCells = (monthStr, minimumDateStr) => {
  const monthStart = moment(monthStr, "YYYY-MM", true).startOf("month");
  const startWeekday = monthStart.day();
  const daysInMonth = monthStart.daysInMonth();
  const minDate = minimumDateStr || moment().format("YYYY-MM-DD");
  const cells = [];

  for (let i = 0; i < startWeekday; i += 1) {
    cells.push({ key: `empty-start-${i}`, empty: true });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateStr = monthStart.clone().date(day).format("YYYY-MM-DD");
    cells.push({
      key: dateStr,
      empty: false,
      day,
      dateStr,
      disabled: dateStr < minDate,
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ key: `empty-end-${cells.length}`, empty: true });
  }
  return cells;
};

const parseTime24 = (timeStr = "19:00") => {
  const parsed = moment(timeStr, ["HH:mm", "H:mm"], true);
  if (!parsed.isValid()) return { hour24: 19, minute: 0 };
  return { hour24: parsed.hour(), minute: parsed.minute() };
};

const formatTime24 = (hour24, minute) => `${pad2(hour24)}:${pad2(minute)}`;

export const DatePickerModal = ({ visible, value, minimumDate, onClose, onConfirm }) => {
  const { getTranslation } = useTranslation();
  const minDate = minimumDate || moment().format("YYYY-MM-DD");
  const minMonth = minDate.slice(0, 7);
  const todayStr = moment().format("YYYY-MM-DD");

  const [draftDate, setDraftDate] = useState(value || todayStr);
  const [viewMonth, setViewMonth] = useState((value || todayStr).slice(0, 7));

  useEffect(() => {
    if (visible) {
      const initial = value && moment(value, "YYYY-MM-DD", true).isValid() ? value : todayStr;
      const clamped = initial < minDate ? minDate : initial;
      setDraftDate(clamped);
      setViewMonth(clamped.slice(0, 7));
    }
  }, [visible, value, minDate, todayStr]);

  const cells = useMemo(() => buildCalendarCells(viewMonth, minDate), [viewMonth, minDate]);
  const canGoPrev = viewMonth > minMonth;
  const monthLabel = useMemo(() => moment(viewMonth, "YYYY-MM").format("MMMM YYYY"), [viewMonth]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        {visible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <View style={styles.modalTitleGroup}>
              <View style={styles.modalIconCircle}>
                <MaterialIcons name="calendar-today" size={20} color={theme.colors.primaryDark} />
              </View>
              <Text style={styles.modalTitle}>{getTranslation("selectdate")}</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <MaterialIcons name="close" size={20} color="#6B7280" />
            </TouchableOpacity>
          </View>

          <View style={styles.monthBar}>
            <TouchableOpacity
              style={[styles.monthNavBtn, !canGoPrev && styles.monthNavBtnDisabled]}
              disabled={!canGoPrev}
              onPress={() =>
                setViewMonth((prev) => moment(prev, "YYYY-MM").subtract(1, "month").format("YYYY-MM"))
              }
            >
              <MaterialIcons name="chevron-left" size={22} color={canGoPrev ? "#1F2937" : "#D1D5DB"} />
            </TouchableOpacity>

            <Text style={styles.monthTitle}>{monthLabel}</Text>

            <TouchableOpacity
              style={styles.monthNavBtn}
              onPress={() =>
                setViewMonth((prev) => moment(prev, "YYYY-MM").add(1, "month").format("YYYY-MM"))
              }
            >
              <MaterialIcons name="chevron-right" size={22} color="#1F2937" />
            </TouchableOpacity>
          </View>

          <View style={styles.weekdayRow}>
            {WEEKDAY_KEYS.map((wk) => (
              <Text key={wk} style={styles.weekdayLabel}>
                {getTranslation(wk)}
              </Text>
            ))}
          </View>

          <View style={styles.calendarGrid}>
            {cells.map((cell) => {
              if (cell.empty) {
                return <View key={cell.key} style={styles.dayCellWrap} />;
              }
              const isSelected = draftDate === cell.dateStr;
              const isToday = todayStr === cell.dateStr;
              return (
                <View key={cell.key} style={styles.dayCellWrap}>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    disabled={cell.disabled}
                    onPress={() => setDraftDate(cell.dateStr)}
                    style={[
                      styles.dayCell,
                      isToday && !isSelected && styles.dayCellToday,
                      isSelected && styles.dayCellSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayCellText,
                        cell.disabled && styles.dayCellTextDisabled,
                        isToday && !isSelected && styles.dayCellTextToday,
                        isSelected && styles.dayCellTextSelected,
                      ]}
                    >
                      {cell.day}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>

          <View style={styles.modalBtnRow}>
            {todayStr >= minDate && (
              <TouchableOpacity
                style={styles.todayBtn}
                onPress={() => {
                  setDraftDate(todayStr);
                  setViewMonth(todayStr.slice(0, 7));
                }}
              >
                <Text style={styles.todayBtnText}>{getTranslation("today")}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>{getTranslation("cancel")}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.confirmBtnTouch}
              activeOpacity={0.85}
              onPress={() => onConfirm(draftDate)}
            >
              <LinearGradient
                colors={[theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.confirmBtnGradient}
              >
                <Text style={styles.confirmBtnText}>{getTranslation("confirm")}</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export const TimePickerModal = ({ visible, value, timeFormat = "hh:mm A", onClose, onConfirm }) => {
  const { getTranslation } = useTranslation();
  const is24Hour = useMemo(() => !/[aA]/.test(timeFormat || "hh:mm A"), [timeFormat]);

  const initial = parseTime24(value);
  const [hour24, setHour24] = useState(initial.hour24);
  const [minute, setMinute] = useState(initial.minute);

  useEffect(() => {
    if (visible) {
      const parsed = parseTime24(value);
      setHour24(parsed.hour24);
      setMinute(parsed.minute);
    }
  }, [visible, value]);

  const isPm = hour24 >= 12;
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const snappedMinute = Math.round(minute / 5) * 5 >= 60 ? 55 : Math.round(minute / 5) * 5;
  const previewFormatted = moment(formatTime24(hour24, minute), "HH:mm").format(timeFormat || "hh:mm A");

  const handleSelectHour12 = (h12) => {
    if (isPm) setHour24(h12 === 12 ? 12 : h12 + 12);
    else setHour24(h12 === 12 ? 0 : h12);
  };

  const handleTogglePeriod = (nextPm) => {
    if (nextPm && hour24 < 12) setHour24(hour24 + 12);
    else if (!nextPm && hour24 >= 12) setHour24(hour24 - 12);
  };

  const hourChoices = is24Hour ? HOURS_24 : HOURS_12;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        {visible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <View style={styles.modalTitleGroup}>
              <View style={styles.modalIconCircle}>
                <MaterialIcons name="access-time" size={20} color={theme.colors.primaryDark} />
              </View>
              <Text style={styles.modalTitle}>{getTranslation("selecttime")}</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <MaterialIcons name="close" size={20} color="#6B7280" />
            </TouchableOpacity>
          </View>

          <View style={styles.timePreviewBox}>
            <Text style={styles.timePreviewText}>{previewFormatted}</Text>
            {!is24Hour && (
              <View style={styles.periodToggleRow}>
                <TouchableOpacity
                  style={[styles.periodBtn, !isPm && styles.periodBtnActive]}
                  onPress={() => handleTogglePeriod(false)}
                >
                  <Text style={[styles.periodBtnText, !isPm && styles.periodBtnTextActive]}>
                    {getTranslation("am")}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.periodBtn, isPm && styles.periodBtnActive]}
                  onPress={() => handleTogglePeriod(true)}
                >
                  <Text style={[styles.periodBtnText, isPm && styles.periodBtnTextActive]}>
                    {getTranslation("pm")}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          <View style={styles.timeColumnsRow}>
            <View style={styles.timeColumn}>
              <Text style={styles.timeColumnLabel}>{getTranslation("hour")}</Text>
              <ScrollView style={styles.timeColumnScroll} showsVerticalScrollIndicator={false}>
                <View style={styles.timeChipWrap}>
                  {hourChoices.map((h) => {
                    const active = is24Hour ? hour24 === h : hour12 === h;
                    return (
                      <TouchableOpacity
                        key={h}
                        style={[styles.timeChip, active && styles.timeChipActive]}
                        onPress={() => (is24Hour ? setHour24(h) : handleSelectHour12(h))}
                      >
                        <Text style={[styles.timeChipText, active && styles.timeChipTextActive]}>
                          {pad2(h)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
            </View>

            <View style={styles.timeColumn}>
              <Text style={styles.timeColumnLabel}>{getTranslation("minute")}</Text>
              <ScrollView style={styles.timeColumnScroll} showsVerticalScrollIndicator={false}>
                <View style={styles.timeChipWrap}>
                  {MINUTES_STEP_5.map((m) => {
                    const active = snappedMinute === m;
                    return (
                      <TouchableOpacity
                        key={m}
                        style={[styles.timeChip, active && styles.timeChipActive]}
                        onPress={() => setMinute(m)}
                      >
                        <Text style={[styles.timeChipText, active && styles.timeChipTextActive]}>
                          {pad2(m)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
            </View>
          </View>

          <View style={styles.modalBtnRow}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>{getTranslation("cancel")}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.confirmBtnTouch}
              activeOpacity={0.85}
              onPress={() => onConfirm(formatTime24(hour24, minute))}
            >
              <LinearGradient
                colors={[theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.confirmBtnGradient}
              >
                <Text style={styles.confirmBtnText}>{getTranslation("confirm")}</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: theme.colors.card,
    borderRadius: 24,
    padding: 20,
    ...theme.shadows.xl,
    gap: 14,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  modalTitleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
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
    fontSize: 17,
    fontWeight: "700",
    color: "#1F2937",
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
  },
  monthBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  monthNavBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
  },
  monthNavBtnDisabled: {
    opacity: 0.5,
  },
  monthTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1F2937",
  },
  weekdayRow: {
    flexDirection: "row",
  },
  weekdayLabel: {
    width: "14.2857%",
    textAlign: "center",
    fontSize: 11.5,
    fontWeight: "600",
    color: "#6B7280",
  },
  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  dayCellWrap: {
    width: "14.2857%",
    alignItems: "center",
    paddingVertical: 3,
  },
  dayCell: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  dayCellToday: {
    borderWidth: 1.5,
    borderColor: theme.colors.primary,
  },
  dayCellSelected: {
    backgroundColor: theme.colors.primary,
  },
  dayCellText: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#1F2937",
  },
  dayCellTextDisabled: {
    color: "#D1D5DB",
  },
  dayCellTextToday: {
    color: theme.colors.primaryDark,
    fontWeight: "700",
  },
  dayCellTextSelected: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  timePreviewBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F9FAFB",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#F3F4F6",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  timePreviewText: {
    fontSize: 22,
    fontWeight: "700",
    color: theme.colors.primaryDark,
  },
  periodToggleRow: {
    flexDirection: "row",
    gap: 6,
  },
  periodBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    backgroundColor: "#FFFFFF",
  },
  periodBtnActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  periodBtnText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#4B5563",
  },
  periodBtnTextActive: {
    color: "#FFFFFF",
  },
  timeColumnsRow: {
    flexDirection: "row",
    gap: 12,
  },
  timeColumn: {
    flex: 1,
  },
  timeColumnLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#6B7280",
    marginBottom: 6,
    textAlign: "center",
  },
  timeColumnScroll: {
    maxHeight: 196,
    backgroundColor: "#F9FAFB",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#F3F4F6",
    padding: 6,
  },
  timeChipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 6,
  },
  timeChip: {
    width: "44%",
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
  },
  timeChipActive: {
    backgroundColor: `${theme.colors.primary}20`,
    borderColor: theme.colors.primary,
  },
  timeChipText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1F2937",
  },
  timeChipTextActive: {
    color: theme.colors.primaryDark,
    fontWeight: "700",
  },
  modalBtnRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  todayBtn: {
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: `${theme.colors.primary}15`,
    alignItems: "center",
    justifyContent: "center",
  },
  todayBtnText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: theme.colors.primaryDark,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: "#F3F4F6",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#374151",
  },
  confirmBtnTouch: {
    flex: 1,
    borderRadius: 12,
    overflow: "hidden",
    ...theme.shadows.small,
  },
  confirmBtnGradient: {
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
