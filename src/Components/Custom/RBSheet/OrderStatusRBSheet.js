import { forwardRef, useImperativeHandle, useRef } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import RBSheet from 'react-native-raw-bottom-sheet';
import Icon from '@expo/vector-icons/Feather';
import theme from '../../../styles/theme';
import AppToast from '../AppToast';

const OrderStatusRBSheet = forwardRef(({ title, children, height = 400, openDuration = 250, closeOnDragDown = true, closeOnPressMask = true, customStyles = {}, showCloseButton = true, closeButtonColor = 'red', titleStyle = {}, containerStyle = {}, scrollViewStyle = {}, headerStyle = {}, contentStyle = {} }, ref) => {
    const rbSheetRef = useRef(null);

    useImperativeHandle(ref, () => ({
        open: () => rbSheetRef.current?.open(),
        close: () => rbSheetRef.current?.close(),
    }));

    const handleClose = () => {
        rbSheetRef.current?.close();
    };

    const defaultStyles = {
        container: {
            borderTopLeftRadius: theme.borderRadius.xxl,
            borderTopRightRadius: theme.borderRadius.xxl,
            backgroundColor: theme.colors.card,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: -3 },
            shadowOpacity: 0.1,
            shadowRadius: 5,
            elevation: 10,
            ...containerStyle
        },
        draggableIcon: {
            backgroundColor: theme.colors.borderLight,
        },
    };

    const mergedStyles = {
        container: { ...defaultStyles.container, ...customStyles.container },
        draggableIcon: { ...defaultStyles.draggableIcon, ...customStyles.draggableIcon },
    };

    return (
        <RBSheet
            ref={rbSheetRef}
            height={height}
            openDuration={openDuration}
            closeOnDragDown={closeOnDragDown}
            closeOnPressMask={closeOnPressMask}
            customStyles={mergedStyles}
        >
            <ScrollView
                contentContainerStyle={[styles.bottomSheetContentContainer, scrollViewStyle]}
                showsVerticalScrollIndicator={false}
            >
                <View style={[styles.bottomSheetHeader, headerStyle]}>
                    <Text style={[styles.bottomSheetTitle, titleStyle]}>
                        {typeof title === 'string' ? title : title}
                    </Text>
                    {showCloseButton && (
                        <TouchableOpacity onPress={handleClose} style={styles.bottomSheetCloseButton}>
                            <Icon name="x" size={24} color={closeButtonColor} />
                        </TouchableOpacity>
                    )}
                </View>
                <View style={[styles.contentContainer, contentStyle]}>
                    {children}
                </View>
            </ScrollView>
            <AppToast isInsideModal={true} />
        </RBSheet>
    );
});

const styles = StyleSheet.create({
    bottomSheetContentContainer: {
        padding: theme.spacing.lg,
        paddingBottom: theme.spacing.xxxl,
    },
    bottomSheetHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: theme.spacing.md,
    },
    bottomSheetTitle: {
        fontSize: theme.fontSizes.xl,
        fontWeight: theme.fontWeights.bold,
        textAlign: 'left',
        color: theme.colors.textDark,
        flex: 1,
    },
    bottomSheetCloseButton: {
        padding: theme.spacing.xs,
    },
    contentContainer: {
        flex: 1,
    },
});

export default OrderStatusRBSheet;