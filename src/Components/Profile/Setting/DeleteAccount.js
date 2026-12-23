import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { BlurView } from 'expo-blur';
import Constants from 'expo-constants';
import { useEffect, useLayoutEffect, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from '@expo/vector-icons/Feather';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import CustomInput from '../../Custom/CustomInput';
import CustomButton from '../../Custom/CustomButton';
import { showToast } from '../../Custom/Toast';
import AppToast from '../../Custom/AppToast';
import { performEmployeeLogout } from '../../../utils/employeeAuthSession';

const DeleteAccount = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const [confirmVisible, setConfirmVisible] = useState(false);
    const [otp, setOtp] = useState('');
    const [otpError, setOtpError] = useState('');
    const [isSendingOtp, setIsSendingOtp] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [otpSent, setOtpSent] = useState(false);
    const [maskedPhone, setMaskedPhone] = useState('');
    const [countdown, setCountdown] = useState(0);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('deleteAccount'),
            headerTitleAlign: 'left',
            headerBackVisible: false,
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Icon name="chevron-left" size={25} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    useEffect(() => {
        let timer;
        if (countdown > 0) {
            timer = setInterval(() => {
                setCountdown((prev) => prev - 1);
            }, 1000);
        }
        return () => {
            if (timer) clearInterval(timer);
        };
    }, [countdown]);

    useEffect(() => {
        const loadEmployeePhone = async () => {
            try {
                const employeeid = await AsyncStorage.getItem('employeeid');
                if (!employeeid) return;
                const response = await fetch(`${BACKEND_URL}/Employee/General/GetProfile/${employeeid}`, {
                    headers: { 'Content-Type': 'application/json', 'x-user': 'employee' },
                });
                if (response.ok) {
                    const data = await response.json();
                    if (data?.phone) {
                        const str = String(data.phone).trim();
                        if (str.length > 4) {
                            const last4 = str.slice(-4);
                            const masked = str.slice(0, -4).replace(/[^\s+]/g, '*') + last4;
                            setMaskedPhone(masked);
                        } else {
                            setMaskedPhone(str);
                        }
                    }
                }
            } catch (e) {
                console.log("Error loading phone for delete account:", e);
            }
        };
        loadEmployeePhone();
    }, [BACKEND_URL]);

    const handleSendOtp = async () => {
        setOtpError('');
        setIsSendingOtp(true);
        try {
            const employeeid = await AsyncStorage.getItem('employeeid');
            if (!employeeid) {
                setOtpError(getTranslation('somethingWentWrong'));
                return;
            }

            const response = await fetch(`${BACKEND_URL}/Employee/General/DeleteAccountSendOtp/${employeeid}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-user': 'employee' },
            });
            const data = await response.json().catch(() => null);

            if (response.ok) {
                setOtpSent(true);
                setCountdown(60);
                if (data?.maskedPhone) {
                    setMaskedPhone(data.maskedPhone);
                }
                showToast(
                    'success',
                    getTranslation('signinphoneotpsenttitle'),
                    data?.message || getTranslation('signinphoneotpsentmessage')
                );
            } else {
                setOtpError(data?.message || getTranslation('somethingWentWrong'));
                showToast('error', getTranslation('error'), data?.message || getTranslation('somethingWentWrong'));
            }
        } catch {
            setOtpError(getTranslation('somethingWentWrong'));
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setIsSendingOtp(false);
        }
    };

    const openConfirm = () => {
        setOtpError('');
        if (!otp || otp.trim().length !== 6) {
            setOtpError(getTranslation('invalidotpformatotpmustbe6digits'));
            return;
        }
        setConfirmVisible(true);
    };

    const closeConfirm = () => setConfirmVisible(false);

    const handleConfirmDelete = async () => {
        setIsDeleting(true);
        const employeeid = await AsyncStorage.getItem('employeeid');

        if (!employeeid) {
            setIsDeleting(false);
            setOtpError(getTranslation('somethingWentWrong'));
            return;
        }

        try {
            const response = await fetch(`${BACKEND_URL}/Employee/General/DeleteAccountVerifyAndDelete/${employeeid}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-user': 'employee' },
                body: JSON.stringify({ otp: otp.trim() }),
            });
            const data = await response.json().catch(() => null);

            if (response.ok) {
                setConfirmVisible(false);
                await performEmployeeLogout({
                    reason: 'manual',
                    navigation,
                    showFeedbackToast: false,
                    revokeOnServer: false,
                });
                showToast('success', getTranslation('success'), data?.message || getTranslation('profileupdatedsuccessfully'));
            } else {
                setIsDeleting(false);
                setConfirmVisible(false);
                const errorMsg = data?.message || getTranslation('failedtodeleteaccount');
                setOtpError(errorMsg);
                showToast('error', getTranslation('error'), errorMsg);
            }
        } catch {
            setIsDeleting(false);
            setConfirmVisible(false);
            setOtpError(getTranslation('somethingWentWrong'));
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        }
    };

    return (
        <View style={styles.container}>
            <ScrollView contentContainerStyle={styles.content}>
                <View style={styles.warningCard}>
                    <MaterialIcons name="warning-amber" size={28} color="#F44336" style={styles.warningIcon} />
                    <View style={styles.flexOne}>
                        <Text style={styles.title}>{getTranslation('deleteAccount')}</Text>
                        <Text style={styles.description}>
                            {getTranslation('deleteAccountWarning')}
                        </Text>
                        <View style={styles.bulletList}>
                            <View style={styles.bulletItem}>
                                <MaterialIcons name="fiber-manual-record" size={6} color="#666" style={styles.bulletDot} />
                                <Text style={styles.bulletText}>{getTranslation('deleteAccountBulletOrders')}</Text>
                            </View>
                            <View style={styles.bulletItem}>
                                <MaterialIcons name="fiber-manual-record" size={6} color="#666" style={styles.bulletDot} />
                                <Text style={styles.bulletText}>{getTranslation('deleteAccountBulletProfile')}</Text>
                            </View>
                        </View>
                    </View>
                </View>

                <View style={styles.phoneInfoContainer}>
                    <MaterialIcons name="phonelink-lock" size={22} color={theme.colors.primary} style={styles.phoneInfoIcon} />
                    <Text style={styles.phoneInfoText}>
                        {otpSent
                            ? (maskedPhone
                                ? `${getTranslation('deleteaccountenterotphint')} (${maskedPhone})`
                                : getTranslation('deleteaccountenterotphint'))
                            : (maskedPhone
                                ? `${getTranslation('deleteaccountotpscreenhint')} (${maskedPhone})`
                                : getTranslation('deleteaccountotpscreenhint'))
                        }
                    </Text>
                </View>

                {!otpSent ? (
                    <CustomButton
                        title={isSendingOtp ? getTranslation('sendingotp') : getTranslation('sendotp')}
                        onPress={handleSendOtp}
                        loading={isSendingOtp}
                        buttonStyle={styles.primaryActionBtn}
                        textStyle={styles.actionBtnText}
                    />
                ) : (
                    <View style={styles.otpSection}>
                        <CustomInput
                            label={getTranslation('forgotpasswordenterotplabel')}
                            required
                            error={otpError}
                            keyboardType="number-pad"
                            maxLength={6}
                            value={otp}
                            onChangeText={(t) => {
                                setOtp(t);
                                if (otpError) setOtpError('');
                            }}
                            placeholder={getTranslation('enter6digitverificationcode')}
                            iconName="shield"
                        />

                        <View style={styles.resendContainer}>
                            {countdown > 0 ? (
                                <Text style={styles.countdownText}>
                                    {getTranslation('resendin')} {countdown}s
                                </Text>
                            ) : (
                                <TouchableOpacity onPress={handleSendOtp} disabled={isSendingOtp}>
                                    <Text style={styles.resendButtonText}>
                                        {isSendingOtp ? getTranslation('sendingotp') : getTranslation('resendotp')}
                                    </Text>
                                </TouchableOpacity>
                            )}
                        </View>

                        <CustomButton
                            title={getTranslation('deleteAccount')}
                            onPress={openConfirm}
                            disabled={!otp || otp.trim().length !== 6 || isDeleting}
                            buttonStyle={styles.deleteActionBtn}
                            textStyle={styles.actionBtnText}
                        />
                    </View>
                )}
            </ScrollView>

            <Modal
                visible={confirmVisible}
                transparent
                animationType="fade"
                onRequestClose={() => {
                    if (!isDeleting) closeConfirm();
                }}
            >
                <View style={styles.modalBackdrop}>
                    {confirmVisible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
                    <View style={styles.modalCard}>
                        <View style={styles.modalIconCircle}>
                            <MaterialIcons name="delete-outline" size={40} color="#EF4444" />
                        </View>
                        <Text style={styles.modalTitle}>{getTranslation('confirmDeleteTitle')}</Text>
                        <Text style={styles.modalMessage}>
                            {getTranslation('confirmDeleteMessage')}
                        </Text>
                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={[styles.modalActionBase, styles.cancelButton]}
                                onPress={closeConfirm}
                                disabled={isDeleting}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.cancelText}>{getTranslation('cancel')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.modalActionBase, styles.confirmButton, isDeleting ? styles.confirmButtonDisabled : null]}
                                onPress={handleConfirmDelete}
                                disabled={isDeleting}
                                activeOpacity={0.8}
                            >
                                {isDeleting ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.confirmText}>{getTranslation('delete')}</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
                <AppToast isInsideModal={true} />
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    backButton: {
        marginLeft: 10,
        padding: 5,
        borderRadius: 5,
        marginRight: 15,
    },
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    flexOne: {
        flex: 1,
    },
    warningIcon: {
        marginRight: 12,
    },
    phoneInfoIcon: {
        marginRight: 10,
    },
    primaryActionBtn: {
        backgroundColor: theme.colors.primary,
        marginTop: 16,
    },
    deleteActionBtn: {
        backgroundColor: '#F44336',
        marginTop: 16,
    },
    actionBtnText: {
        color: '#fff',
    },
    content: {
        padding: 16,
        flexGrow: 1,
        justifyContent: 'flex-start',
    },
    warningCard: {
        padding: 16,
        flexDirection: 'row',
        alignItems: 'flex-start',
        backgroundColor: '#FFF5F5',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#FED7D7',
        marginBottom: 16,
    },
    title: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#333',
        marginBottom: 6,
    },
    description: {
        fontSize: 14,
        color: '#666',
        lineHeight: 20,
    },
    bulletList: {
        marginTop: 10,
    },
    bulletItem: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 6,
    },
    bulletDot: {
        marginRight: 8,
    },
    bulletText: {
        fontSize: 13,
        color: '#555',
    },
    phoneInfoContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F0FDF4',
        padding: 14,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#DCFCE7',
        marginBottom: 12,
    },
    phoneInfoText: {
        flex: 1,
        fontSize: 13.5,
        color: '#374151',
        lineHeight: 19,
    },
    otpSection: {
        marginTop: 8,
    },
    resendContainer: {
        alignItems: 'flex-end',
        marginTop: 6,
        marginBottom: 10,
    },
    countdownText: {
        fontSize: 13,
        color: theme.colors.textLight,
        fontWeight: '500',
    },
    resendButtonText: {
        fontSize: 13,
        color: theme.colors.primary,
        fontWeight: '600',
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalCard: {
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
    modalIconCircle: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#FEE2E2',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
    },
    modalTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: '#1F2937',
        marginBottom: 12,
        textAlign: 'center',
    },
    modalMessage: {
        fontSize: 15,
        fontWeight: '400',
        color: '#6B7280',
        lineHeight: 22,
        textAlign: 'center',
        marginBottom: 28,
    },
    modalActions: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        width: '100%',
        gap: 12,
    },
    modalActionBase: {
        flex: 1,
        borderRadius: 14,
        paddingVertical: 14,
        paddingHorizontal: 12,
        minHeight: 52,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cancelButton: {
        backgroundColor: '#F3F4F6',
        borderWidth: 1.5,
        borderColor: '#E5E7EB',
    },
    cancelText: {
        color: '#374151',
        fontSize: 15,
        fontWeight: '700',
        textAlign: 'center',
    },
    confirmButton: {
        backgroundColor: '#EF4444',
        elevation: 2,
    },
    confirmButtonDisabled: {
        opacity: 0.7,
    },
    confirmText: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '700',
        textAlign: 'center',
    },
});

export default DeleteAccount;