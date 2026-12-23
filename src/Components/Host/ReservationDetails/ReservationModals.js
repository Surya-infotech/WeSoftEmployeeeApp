import { ActivityIndicator, Modal, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import FloorPlanPickerRN from "../FloorPlanPickerRN";
import CustomInput from "../../Custom/CustomInput";
import AppToast from "../../Custom/AppToast";
import PayByQrLinkModal from "../../Custom/Order/PayByQrLinkModal";
import theme from "../../../styles/theme";
import styles from "./reservationDetailsStyles";

const ReasonWithOverrideModal = ({
    visible,
    onClose,
    reservation,
    label,
    placeholder,
    reason,
    setReason,
    inputStyle,
    overrideEnabled,
    setOverrideEnabled,
    overrideAmount,
    setOverrideAmount,
    overridePin,
    setOverridePin,
    isSubmitting,
    onConfirm,
    getTranslation,
}) => (
    <Modal animationType="fade" transparent={true} visible={visible} onRequestClose={onClose}>
        <View style={styles.modalOverlay}>
            {visible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
            <View style={styles.rejectModalView}>
                <View style={styles.rejectIconCircle}>
                    <MaterialIcons name="event-busy" size={40} color="#EF4444" />
                </View>

                <CustomInput
                    label={label}
                    placeholder={placeholder}
                    placeholderTextColor="#999"
                    value={reason}
                    onChangeText={setReason}
                    multiline={true}
                    numberOfLines={4}
                    inputStyle={inputStyle}
                    containerStyle={styles.reasonInputGroup}
                />

                {Boolean(
                    reservation?.deposit?.required &&
                    ["paid", "partially_refunded"].includes(reservation?.deposit?.status) &&
                    Math.max(0, Number(reservation?.deposit?.amount || 0) - Number(reservation?.deposit?.refundedAmount || 0)) > 0
                ) && (
                    <View style={styles.overrideSection}>
                        {reservation.cancellationRefundPreview && (
                            <View style={styles.depositModalSummaryPill}>
                                <Text style={styles.depositModalSummaryText}>
                                    {getTranslation("policyrefund")} ({reservation.cancellationRefundPreview.policyRefundPercent}%):{" "}
                                    {reservation.deposit?.currencySymbol || "$"}
                                    {Number(reservation.cancellationRefundPreview.policyRefundAmount || 0).toFixed(2)}
                                </Text>
                            </View>
                        )}
                        <View style={styles.overrideSwitchRow}>
                            <Text style={styles.overrideSwitchLabel}>
                                {getTranslation("managerpinoverridecustomrefund")}
                            </Text>
                            <Switch
                                value={overrideEnabled}
                                onValueChange={setOverrideEnabled}
                                trackColor={{ false: "#CBD5E1", true: theme.colors.primary }}
                                thumbColor="#FFFFFF"
                            />
                        </View>
                        {overrideEnabled && (
                            <>
                                <CustomInput
                                    label={getTranslation("overriderefundamount")}
                                    keyboardType="decimal-pad"
                                    value={overrideAmount}
                                    onChangeText={setOverrideAmount}
                                    placeholder="0.00"
                                    containerStyle={styles.overrideAmountInputGroup}
                                />
                                <CustomInput
                                    label={getTranslation("managerpin")}
                                    placeholder={getTranslation("enter4digitpin")}
                                    keyboardType="number-pad"
                                    maxLength={4}
                                    secureTextEntry
                                    value={overridePin}
                                    onChangeText={(txt) => setOverridePin(txt.replace(/\D/g, "").slice(0, 4))}
                                    containerStyle={styles.overridePinInputGroup}
                                />
                            </>
                        )}
                    </View>
                )}

                <View style={styles.rejectButtonContainer}>
                    <TouchableOpacity
                        style={[styles.rejectModalButton, styles.rejectModalCancelButton]}
                        onPress={onClose}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.rejectModalCancelText}>{getTranslation("cancel")}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.rejectModalButton, styles.rejectModalConfirmButton, isSubmitting && styles.rejectModalConfirmDisabled]}
                        onPress={onConfirm}
                        activeOpacity={0.8}
                        disabled={isSubmitting}
                    >
                        <Text style={styles.rejectModalConfirmText}>{getTranslation("confirm")}</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
        <AppToast isInsideModal={true} />
    </Modal>
);

const ReservationModals = ({
    reservation,
    branchId,
    reservationId,
    BACKEND_URL,
    getTranslation,
    rejectModalVisible,
    setRejectModalVisible,
    rejectionReason,
    setRejectionReason,
    rejectOverrideEnabled,
    setRejectOverrideEnabled,
    rejectOverrideAmount,
    setRejectOverrideAmount,
    rejectOverridePin,
    setRejectOverridePin,
    isRejecting,
    handleRejectReservation,
    cancelModalVisible,
    setCancelModalVisible,
    cancellationReason,
    setCancellationReason,
    cancelOverrideEnabled,
    setCancelOverrideEnabled,
    cancelOverrideAmount,
    setCancelOverrideAmount,
    cancelOverridePin,
    setCancelOverridePin,
    isCancelling,
    handleCancelReservation,
    assignModalVisible,
    setAssignModalVisible,
    setConfirmAfterAssign,
    combineTables,
    setCombineTables,
    selectedTableIds,
    setSelectedTableIds,
    allowCapacityOverride,
    setAllowCapacityOverride,
    floorAvailability,
    floorLoading,
    floorError,
    assigningTable,
    handleSubmitTableAssignment,
    occupiedModalVisible,
    setOccupiedModalVisible,
    openAssignModal,
    handleUpdateReservationStatus,
    collectModalVisible,
    setCollectModalVisible,
    collectMethod,
    setCollectMethod,
    isCollectingDeposit,
    handleCollectDeskDeposit,
    waiveModalVisible,
    setWaiveModalVisible,
    waiveManagerPin,
    setWaiveManagerPin,
    waiveReason,
    setWaiveReason,
    isWaivingDeposit,
    handleWaiveDeposit,
    payLinkModalVisible,
    setPayLinkModalVisible,
    onPayLinkSuccess,
    refundModalVisible,
    setRefundModalVisible,
    refundAmountInput,
    setRefundAmountInput,
    refundManagerPin,
    setRefundManagerPin,
    refundReasonInput,
    setRefundReasonInput,
    isProcessingRefund,
    handleGoodwillHostRefundSubmit,
}) => (
    <>
        <ReasonWithOverrideModal
            visible={rejectModalVisible}
            onClose={() => {
                setRejectModalVisible(false);
                setRejectionReason("");
            }}
            reservation={reservation}
            label={getTranslation("rejectionreason")}
            placeholder={getTranslation("enterrejectionreason")}
            reason={rejectionReason}
            setReason={setRejectionReason}
            inputStyle={styles.rejectReasonInput}
            overrideEnabled={rejectOverrideEnabled}
            setOverrideEnabled={setRejectOverrideEnabled}
            overrideAmount={rejectOverrideAmount}
            setOverrideAmount={setRejectOverrideAmount}
            overridePin={rejectOverridePin}
            setOverridePin={setRejectOverridePin}
            isSubmitting={isRejecting}
            onConfirm={handleRejectReservation}
            getTranslation={getTranslation}
        />

        <ReasonWithOverrideModal
            visible={cancelModalVisible}
            onClose={() => {
                setCancelModalVisible(false);
                setCancellationReason("");
            }}
            reservation={reservation}
            label={getTranslation("cancellationreason")}
            placeholder={getTranslation("entercancellationreason")}
            reason={cancellationReason}
            setReason={setCancellationReason}
            inputStyle={styles.cancelReasonInput}
            overrideEnabled={cancelOverrideEnabled}
            setOverrideEnabled={setCancelOverrideEnabled}
            overrideAmount={cancelOverrideAmount}
            setOverrideAmount={setCancelOverrideAmount}
            overridePin={cancelOverridePin}
            setOverridePin={setCancelOverridePin}
            isSubmitting={isCancelling}
            onConfirm={handleCancelReservation}
            getTranslation={getTranslation}
        />

        {/* Assign / Change Table from Floor Plan Modal */}
        <Modal
            animationType="slide"
            transparent={true}
            visible={assignModalVisible}
            onRequestClose={() => {
                setAssignModalVisible(false);
                setConfirmAfterAssign(false);
            }}
        >
            <View style={styles.modalOverlay}>
                {assignModalVisible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
                <View style={styles.floorModalCard}>
                    <View style={styles.floorModalHeader}>
                        <View style={styles.flexOne}>
                            <Text style={styles.floorModalTitle}>{getTranslation("assignspecifictable")}</Text>
                            <Text style={styles.floorModalSub}>
                                #{reservation.reservationid} · {reservation.reservationdate} {reservation.reservationtime} ({reservation.guest || 0} {getTranslation("guests")})
                            </Text>
                        </View>
                        <TouchableOpacity
                            onPress={() => {
                                setAssignModalVisible(false);
                                setConfirmAfterAssign(false);
                            }}
                            style={styles.floorCloseBtn}
                        >
                            <MaterialIcons name="close" size={22} color="#475569" />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.floorControlsCard}>
                        {[
                            {
                                key: "combine",
                                icon: "view-module",
                                label: getTranslation("combinetables"),
                                value: combineTables,
                                onToggle: (val) => {
                                    setCombineTables(val);
                                    if (!val && selectedTableIds.length > 1) {
                                        setSelectedTableIds([selectedTableIds[0]]);
                                    }
                                },
                            },
                            {
                                key: "override",
                                icon: "groups",
                                label: getTranslation("allowcapacityoverride"),
                                value: allowCapacityOverride,
                                onToggle: setAllowCapacityOverride,
                            },
                        ].map((opt, idx) => (
                            <View key={opt.key}>
                                {idx > 0 && <View style={styles.floorControlsDivider} />}
                                <View style={[styles.floorSwitchRow, opt.value && styles.floorSwitchRowActive]}>
                                    <TouchableOpacity
                                        style={styles.floorSwitchLeft}
                                        onPress={() => opt.onToggle(!opt.value)}
                                        activeOpacity={0.7}
                                    >
                                        <View style={[styles.floorSwitchIconWrap, opt.value && styles.primaryBg]}>
                                            <MaterialIcons
                                                name={opt.icon}
                                                size={16}
                                                color={opt.value ? "#FFFFFF" : "#64748B"}
                                            />
                                        </View>
                                        <Text style={[styles.floorSwitchLabel, opt.value && styles.floorSwitchLabelActive]}>
                                            {opt.label}
                                        </Text>
                                    </TouchableOpacity>
                                    <Switch
                                        value={opt.value}
                                        onValueChange={opt.onToggle}
                                        trackColor={{ false: "#CBD5E1", true: theme.colors.primary }}
                                        thumbColor="#FFFFFF"
                                        ios_backgroundColor="#CBD5E1"
                                    />
                                </View>
                            </View>
                        ))}
                    </View>

                    <ScrollView style={styles.floorScrollView} showsVerticalScrollIndicator={false}>
                        <FloorPlanPickerRN
                            mode="picker"
                            areas={floorAvailability.areas}
                            tables={floorAvailability.tables}
                            selectedTableIds={selectedTableIds}
                            onChangeSelectedTableIds={setSelectedTableIds}
                            combineTables={combineTables}
                            allowCapacityOverride={allowCapacityOverride}
                            loading={floorLoading}
                            errorMessage={floorError}
                            getTranslation={getTranslation}
                        />
                    </ScrollView>

                    <View style={styles.rejectButtonContainer}>
                        <TouchableOpacity
                            style={[styles.rejectModalButton, styles.rejectModalCancelButton]}
                            onPress={() => {
                                setAssignModalVisible(false);
                                setConfirmAfterAssign(false);
                            }}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.rejectModalCancelText}>{getTranslation("cancel")}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[
                                styles.rejectModalButton,
                                styles.primaryBg,
                                assigningTable && styles.rejectModalConfirmDisabled,
                            ]}
                            onPress={handleSubmitTableAssignment}
                            activeOpacity={0.8}
                            disabled={assigningTable}
                        >
                            <Text style={styles.rejectModalConfirmText}>
                                {assigningTable ? getTranslation("updating") : getTranslation("assigntable")}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
            <AppToast isInsideModal={true} />
        </Modal>

        {/* Occupied Table Warning Modal on Seat */}
        <Modal
            animationType="fade"
            transparent={true}
            visible={occupiedModalVisible}
            onRequestClose={() => setOccupiedModalVisible(false)}
        >
            <View style={styles.modalOverlay}>
                {occupiedModalVisible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
                <View style={styles.rejectModalView}>
                    <View style={[styles.rejectIconCircle, styles.amberIconCircle]}>
                        <MaterialIcons name="warning-amber" size={40} color="#D97706" />
                    </View>
                    <Text style={styles.occupiedTitle}>{getTranslation("tableoccupiedtitle")}</Text>
                    <Text style={styles.occupiedDesc}>{getTranslation("tableoccupiedprompt")}</Text>
                    <View style={styles.rejectButtonContainer}>
                        <TouchableOpacity
                            style={[styles.rejectModalButton, styles.rejectModalCancelButton]}
                            onPress={() => {
                                setOccupiedModalVisible(false);
                                openAssignModal(false);
                            }}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.rejectModalCancelText}>{getTranslation("swaptable")}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.rejectModalButton, styles.forceSeatButton]}
                            onPress={() => handleUpdateReservationStatus("Seated", "", { forceSeat: true })}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.rejectModalConfirmText}>{getTranslation("forceseat")}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>

        {/* Collect Desk Deposit Modal */}
        <Modal
            animationType="fade"
            transparent={true}
            visible={collectModalVisible}
            onRequestClose={() => !isCollectingDeposit && setCollectModalVisible(false)}
        >
            <View style={styles.modalOverlay}>
                {collectModalVisible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
                <View style={styles.rejectModalView}>
                    <View style={[styles.rejectIconCircle, styles.depositCollectIconCircle]}>
                        <MaterialIcons name="payments" size={38} color={theme.colors.primaryDark} />
                    </View>
                    <Text style={styles.occupiedTitle}>{getTranslation("collectdepositdesk")}</Text>
                    <View style={styles.depositModalSummaryPill}>
                        <Text style={styles.depositModalSummaryText}>
                            {getTranslation("reservation")} #{reservation?.reservationid} · {getTranslation("amount")}:{" "}
                            {reservation?.deposit?.currencySymbol || "$"}{Number(reservation?.deposit?.amount || 0).toFixed(2)}
                        </Text>
                    </View>
                    <View style={styles.depositMethodRow}>
                        {[
                            { key: "Cash", icon: "payments" },
                            { key: "Card", icon: "credit-card" },
                        ].map((m) => {
                            const selected = collectMethod === m.key;
                            return (
                                <TouchableOpacity
                                    key={m.key}
                                    activeOpacity={0.8}
                                    style={[styles.depositMethodOption, selected && styles.depositMethodOptionActive]}
                                    onPress={() => setCollectMethod(m.key)}
                                >
                                    <MaterialIcons
                                        name={m.icon}
                                        size={18}
                                        color={selected ? theme.colors.primaryDark : "#6B7280"}
                                    />
                                    <Text style={[styles.depositMethodText, selected && styles.depositMethodTextActive]}>
                                        {getTranslation(m.key)}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                    <View style={styles.rejectButtonContainer}>
                        <TouchableOpacity
                            style={[styles.rejectModalButton, styles.rejectModalCancelButton]}
                            onPress={() => setCollectModalVisible(false)}
                            disabled={isCollectingDeposit}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.rejectModalCancelText}>{getTranslation("cancel")}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.depositConfirmTouch, isCollectingDeposit && styles.rejectModalConfirmDisabled]}
                            disabled={isCollectingDeposit}
                            activeOpacity={0.85}
                            onPress={handleCollectDeskDeposit}
                        >
                            <LinearGradient
                                colors={[theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.depositConfirmGradient}
                            >
                                {isCollectingDeposit ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.depositConfirmText}>
                                        {`${getTranslation("markpaid")} (${getTranslation(collectMethod)})`}
                                    </Text>
                                )}
                            </LinearGradient>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
            <AppToast isInsideModal={true} />
        </Modal>

        {/* Waive Deposit Modal (Manager PIN + Reason) */}
        <Modal
            animationType="fade"
            transparent={true}
            visible={waiveModalVisible}
            onRequestClose={() => !isWaivingDeposit && setWaiveModalVisible(false)}
        >
            <View style={styles.modalOverlay}>
                {waiveModalVisible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
                <View style={styles.rejectModalView}>
                    <View style={[styles.rejectIconCircle, styles.amberIconCircle]}>
                        <MaterialIcons name="lock-outline" size={38} color="#D97706" />
                    </View>
                    <Text style={styles.occupiedTitle}>{getTranslation("waivedepositpin")}</Text>
                    <CustomInput
                        label={getTranslation("managerpin")}
                        required
                        placeholder={getTranslation("enter4digitpin")}
                        placeholderTextColor={theme.colors.textLight}
                        keyboardType="number-pad"
                        maxLength={4}
                        value={waiveManagerPin}
                        onChangeText={(txt) => setWaiveManagerPin(txt.replace(/\D/g, "").slice(0, 4))}
                        secureTextEntry
                        containerStyle={styles.depositPinGroup}
                    />
                    <CustomInput
                        label={getTranslation("waivereason")}
                        required
                        placeholder={getTranslation("enterwaivereason")}
                        placeholderTextColor={theme.colors.textLight}
                        value={waiveReason}
                        onChangeText={setWaiveReason}
                        multiline
                        numberOfLines={3}
                        inputStyle={styles.depositReasonInput}
                        containerStyle={styles.depositReasonGroup}
                    />
                    <View style={styles.rejectButtonContainer}>
                        <TouchableOpacity
                            style={[styles.rejectModalButton, styles.rejectModalCancelButton]}
                            onPress={() => setWaiveModalVisible(false)}
                            disabled={isWaivingDeposit}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.rejectModalCancelText}>{getTranslation("cancel")}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.depositConfirmTouch, isWaivingDeposit && styles.rejectModalConfirmDisabled]}
                            disabled={isWaivingDeposit}
                            activeOpacity={0.85}
                            onPress={handleWaiveDeposit}
                        >
                            <LinearGradient
                                colors={[theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.depositConfirmGradient}
                            >
                                {isWaivingDeposit ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.depositConfirmText}>{getTranslation("waivedeposit")}</Text>
                                )}
                            </LinearGradient>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
            <AppToast isInsideModal={true} />
        </Modal>

        <PayByQrLinkModal
            visible={payLinkModalVisible}
            onClose={() => setPayLinkModalVisible(false)}
            mode="reservation_deposit"
            branchId={branchId}
            orderId={reservationId}
            reservationNo={reservation?.reservationid}
            backendUrl={BACKEND_URL}
            onPaymentSuccess={onPayLinkSuccess}
        />

        {/* Manager Goodwill Refund Modal */}
        <Modal
            animationType="fade"
            transparent={true}
            visible={refundModalVisible}
            onRequestClose={() => !isProcessingRefund && setRefundModalVisible(false)}
        >
            <View style={styles.modalOverlay}>
                {refundModalVisible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
                <View style={styles.rejectModalView}>
                    <View style={[styles.rejectIconCircle, styles.amberIconCircle]}>
                        <MaterialIcons name="currency-exchange" size={36} color="#0D9488" />
                    </View>
                    <Text style={styles.occupiedTitle}>{getTranslation("goodwillrefundmanagerpin")}</Text>
                    <CustomInput
                        label={getTranslation("refundamount")}
                        required
                        keyboardType="decimal-pad"
                        placeholder="0.00"
                        value={refundAmountInput}
                        onChangeText={setRefundAmountInput}
                        containerStyle={styles.depositPinGroup}
                    />
                    <CustomInput
                        label={getTranslation("managerpin")}
                        required
                        placeholder={getTranslation("enter4digitpin")}
                        placeholderTextColor={theme.colors.textLight}
                        keyboardType="number-pad"
                        maxLength={4}
                        value={refundManagerPin}
                        onChangeText={(txt) => setRefundManagerPin(txt.replace(/\D/g, "").slice(0, 4))}
                        secureTextEntry
                        containerStyle={styles.depositPinGroup}
                    />
                    <CustomInput
                        label={getTranslation("refundreason")}
                        required
                        placeholder={getTranslation("enterrefundreason")}
                        placeholderTextColor={theme.colors.textLight}
                        value={refundReasonInput}
                        onChangeText={setRefundReasonInput}
                        multiline
                        numberOfLines={3}
                        inputStyle={styles.depositReasonInput}
                        containerStyle={styles.depositReasonGroup}
                    />
                    <View style={styles.rejectButtonContainer}>
                        <TouchableOpacity
                            style={[styles.rejectModalButton, styles.rejectModalCancelButton]}
                            onPress={() => setRefundModalVisible(false)}
                            disabled={isProcessingRefund}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.rejectModalCancelText}>{getTranslation("cancel")}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.depositConfirmTouch, isProcessingRefund && styles.rejectModalConfirmDisabled]}
                            disabled={isProcessingRefund}
                            activeOpacity={0.85}
                            onPress={handleGoodwillHostRefundSubmit}
                        >
                            <LinearGradient
                                colors={[theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.depositConfirmGradient}
                            >
                                {isProcessingRefund ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.depositConfirmText}>{getTranslation("issuerefund")}</Text>
                                )}
                            </LinearGradient>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
            <AppToast isInsideModal={true} />
        </Modal>
    </>
);

export default ReservationModals;
