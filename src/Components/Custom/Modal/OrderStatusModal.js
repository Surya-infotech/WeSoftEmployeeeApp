import { forwardRef, useImperativeHandle, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BlurView } from 'expo-blur';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import AppToast from '../AppToast';

const OrderStatusModal = forwardRef(({
    title,
    message,
    iconName = 'check-circle',
    iconColor = theme.colors.primary,
    iconSize = 40,
    confirmText = 'confirm',
    cancelText = 'cancel',
    confirmButtonColor = theme.colors.primary,
    cancelButtonColor = '#F3F4F6',
    onConfirm,
    onCancel,
    showCancelButton = true,
    showConfirmButton = true,
    animationType = 'fade',
    transparent = true,
    blurIntensity = 90,
    customStyles = {},
    titleStyle = {},
    messageStyle = {},
    buttonContainerStyle = {},
    confirmButtonStyle = {},
    cancelButtonStyle = {},
    confirmButtonTextStyle = {},
    cancelButtonTextStyle = {},
    iconStyle = {},
    modalViewStyle = {}
}, ref) => {
    const { getTranslation } = useTranslation();
    const [visible, setVisible] = useState(false);

    useImperativeHandle(ref, () => ({
        open: () => setVisible(true),
        close: () => setVisible(false),
    }));

    const handleConfirm = () => {
        if (onConfirm) {
            onConfirm();
        }
        setVisible(false);
    };

    const handleCancel = () => {
        if (onCancel) {
            onCancel();
        }
        setVisible(false);
    };

    const defaultStyles = {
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
                height: 12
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
            backgroundColor: `${iconColor}18`,
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 20,
        },
        icon: {},
        modalText: {
            marginBottom: message ? 12 : 28,
            textAlign: "center",
            fontSize: 20,
            fontWeight: "700",
            color: "#1F2937",
            lineHeight: 26,
        },
        buttonContainer: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            width: '100%',
            gap: 12,
        },
        button: {
            borderRadius: 14,
            paddingVertical: 14,
            paddingHorizontal: 12,
            minHeight: 52,
            alignItems: 'center',
            justifyContent: 'center',
            flex: 1,
        },
        confirmButton: {
            backgroundColor: confirmButtonColor,
            ...theme.shadows.small,
        },
        cancelButton: {
            backgroundColor: cancelButtonColor,
            borderWidth: 1.5,
            borderColor: '#E5E7EB',
        },
        textStyle: {
            color: '#FFFFFF',
            fontWeight: '700',
            textAlign: "center",
            fontSize: 15,
        },
        cancelTextStyle: {
            color: '#374151',
            fontWeight: '700',
            textAlign: "center",
            fontSize: 15,
        },
    };

    const mergedStyles = {
        centeredView: { ...defaultStyles.centeredView, ...customStyles.centeredView },
        modalView: { ...defaultStyles.modalView, ...modalViewStyle },
        iconCircle: defaultStyles.iconCircle,
        icon: { ...defaultStyles.icon, ...iconStyle },
        modalText: { ...defaultStyles.modalText, ...messageStyle },
        buttonContainer: { ...defaultStyles.buttonContainer, ...buttonContainerStyle },
        button: { ...defaultStyles.button },
        confirmButton: { ...defaultStyles.confirmButton, ...confirmButtonStyle },
        cancelButton: { ...defaultStyles.cancelButton, ...cancelButtonStyle },
        textStyle: { ...defaultStyles.textStyle },
        confirmButtonTextStyle: { ...defaultStyles.textStyle, ...confirmButtonTextStyle },
        cancelButtonTextStyle: { ...defaultStyles.cancelTextStyle, ...cancelButtonTextStyle },
    };

    return (
        <Modal
            animationType={animationType}
            transparent={transparent}
            visible={visible}
            onRequestClose={handleCancel}
        >
            <View style={mergedStyles.centeredView}>
                {visible && blurIntensity > 0 && (
                    <BlurView intensity={blurIntensity} style={StyleSheet.absoluteFill} />
                )}
                <View style={mergedStyles.modalView}>
                    <View style={mergedStyles.iconCircle}>
                        <MaterialIcons
                            name={iconName}
                            size={iconSize}
                            color={iconColor}
                            style={mergedStyles.icon}
                        />
                    </View>
                    <Text style={[mergedStyles.modalText, titleStyle]}>
                        {title}
                    </Text>
                    {message && (
                        <Text style={[mergedStyles.modalText, modalExtraStyles.messageText, messageStyle]}>
                            {message}
                        </Text>
                    )}

                    <View style={mergedStyles.buttonContainer}>
                        {showCancelButton && (
                            <TouchableOpacity
                                style={[mergedStyles.button, mergedStyles.cancelButton]}
                                onPress={handleCancel}
                            >
                                <Text style={mergedStyles.cancelButtonTextStyle}>
                                    {getTranslation(cancelText)}
                                </Text>
                            </TouchableOpacity>
                        )}
                        {showConfirmButton && (
                            <TouchableOpacity
                                style={[mergedStyles.button, mergedStyles.confirmButton]}
                                onPress={handleConfirm}
                            >
                                <Text style={mergedStyles.confirmButtonTextStyle}>
                                    {getTranslation(confirmText)}
                                </Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </View>
            </View>
            <AppToast isInsideModal={true} />
        </Modal>
    );
});

const modalExtraStyles = StyleSheet.create({
    messageText: {
        fontSize: 15,
        fontWeight: '400',
        color: '#6B7280',
        lineHeight: 22,
        marginBottom: 28,
    },
});

export default OrderStatusModal;
