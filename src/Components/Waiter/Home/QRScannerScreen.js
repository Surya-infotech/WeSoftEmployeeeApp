import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import Constants from 'expo-constants';
import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Dimensions,
    Linking,
    Platform,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import { showToast } from '../../Custom/Toast';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const QRScannerScreen = () => {
    const [permission, requestPermission, getCameraPermissions] = useCameraPermissions();
    const [isPermissionReady, setIsPermissionReady] = useState(false);
    const [scanned, setScanned] = useState(false);
    const [invalidVisible, setInvalidVisible] = useState(false);
    const [isCameraReady, setIsCameraReady] = useState(false);
    const [layoutSize, setLayoutSize] = useState(null);
    const isFocused = useIsFocused();
    const navigation = useNavigation();
    const route = useRoute();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL || Constants.manifest?.extra?.BACKEND_URL || '';
    const isAddTableToOrder = route.params?.addTableToOrder === true && route.params?.orderId;

    const cameraStyle = useMemo(() => {
        if (layoutSize) {
            return { width: layoutSize.width, height: layoutSize.height };
        }
        return styles.camera;
    }, [layoutSize]);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('scanqrcode'),
            headerTitleAlign: 'left',
            headerBackVisible: false,
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    useFocusEffect(
        useCallback(() => {
            let cancelled = false;
            setIsCameraReady(false);
            setScanned(false);
            setInvalidVisible(false);

            const readyFallback = setTimeout(() => {
                if (!cancelled) setIsCameraReady(true);
            }, 1000);

            (async () => {
                try {
                    const current = await getCameraPermissions();
                    if (cancelled) return;
                    if (!current.granted) {
                        await requestPermission();
                    }
                } catch (error) {
                    console.log('Camera permission prompt failed:', error);
                } finally {
                    if (!cancelled) setIsPermissionReady(true);
                }
            })();

            return () => {
                cancelled = true;
                clearTimeout(readyFallback);
                setIsCameraReady(false);
            };
        }, [getCameraPermissions, requestPermission]),
    );

    const handleLayout = useCallback((event) => {
        const { width, height } = event.nativeEvent.layout;
        if (width > 0 && height > 0) {
            setLayoutSize({ width, height });
        }
    }, []);

    const handleDismissInvalid = useCallback(() => {
        setInvalidVisible(false);
        setScanned(false);
    }, []);

    const openSettings = useCallback(() => {
        if (Platform.OS === 'ios') {
            Linking.openURL('app-settings:');
        } else {
            Linking.openSettings();
        }
    }, []);

    const handleCameraReady = useCallback(() => {
        setIsCameraReady(true);
    }, []);

    const handleMountError = useCallback(
        (event) => {
            console.log('Camera mount error:', event?.message);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        },
        [getTranslation],
    );

    const handleBarCodeScanned = async ({ data }) => {
        if (scanned) return;
        setScanned(true);

        try {
            const response = await fetch(`${BACKEND_URL}/Employee/Home/VerifyTableQR`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                body: JSON.stringify({ qrData: data }),
            });

            if (response.status === 400) {
                setInvalidVisible(true);
                return;
            }

            const apiData = await response.json();

            if (!response.ok) {
                console.log('Error fetching table data:', apiData);
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                setScanned(false);
                return;
            }

            const { ownerId, branchId, tableId } = apiData;

            if (isAddTableToOrder) {
                try {
                    const orderId = route.params.orderId;
                    const addRes = await fetch(
                        `${BACKEND_URL}/Employee/Order/AddTableToOrder/${ownerId}/${branchId}/${tableId}/${orderId}`,
                        {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                        },
                    );

                    const responseData = await addRes.json();

                    if (addRes.ok) {
                        showToast('success', getTranslation('success'), getTranslation('tableaddedtoorder'));
                        navigation.goBack();
                    } else {
                        const errorMessages = {
                            'Branch does not match order. Cannot add table to this order': getTranslation(
                                'branchdoesnotmatchordercannotaddtabletothisorder',
                            ),
                            'Table does not belong to the same branch as the order. Cannot add table':
                                getTranslation('tabledoesnotbelongtothesamebranchastheordercannotaddtable'),
                            'Branch not found': getTranslation('branchnotfound'),
                            'Order not found': getTranslation('ordernotfound'),
                            'Table not found': getTranslation('tablenotfound'),
                            'This table is already added to the order': getTranslation(
                                'thistableisalreadyaddedtotheorder',
                            ),
                            'Table is not available for ordering. Please select another table': getTranslation(
                                'tableisnotavailablefororderingpleaseselectanothertable',
                            ),
                        };
                        showToast(
                            'error',
                            getTranslation('error'),
                            errorMessages[responseData.message] || getTranslation('somethingWentWrong'),
                        );
                        setScanned(false);
                    }
                } catch (error) {
                    console.log('Failed to add table to order:', error);
                    showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                    setScanned(false);
                }
                return;
            }

            if (apiData.branchDetails && apiData.tableDetails) {
                    const storedBranchId = await AsyncStorage.getItem('selectedBranchid');
                    const storedOwnerId = await AsyncStorage.getItem('ownerid');

                    if (
                        (storedOwnerId && storedOwnerId !== apiData.branchDetails.ownerid.toString()) ||
                        (storedBranchId && storedBranchId !== apiData.branchDetails.branchid.toString())
                    ) {
                        showToast('error', getTranslation('error'), getTranslation('pleasescanyourbranchtableqrcode'));
                        setScanned(false);
                        return;
                    }

                    const tableAvail = String(apiData.tableDetails?.availiblity || '').trim().toLowerCase();
                    const hasSeatedRes = Boolean(apiData.tableDetails?.seatedReservation);
                    if (tableAvail && tableAvail !== 'available' && !hasSeatedRes) {
                        const msg = tableAvail === 'occupied'
                            ? getTranslation('tableisoccupied')
                            : tableAvail === 'reserved'
                                ? getTranslation('tableisreserved')
                                : getTranslation('tableisnotavailablefororderingpleaseselectanothertable');
                        showToast('error', getTranslation('error'), msg);
                        setScanned(false);
                        return;
                    }
                    if (apiData.tableDetails?.upcomingReservationWarning && !hasSeatedRes) {
                        const w = apiData.tableDetails.upcomingReservationWarning;
                        showToast(
                            'info',
                            getTranslation('upcomingres'),
                            `#${w.reservationid} @ ${w.reservationtime}${w.minutesUntil > 0 ? ` (${w.minutesUntil}m)` : ''}`,
                        );
                    }

                    const now = Date.now();
                    const expiryTime = now + 2 * 60 * 60 * 1000;
                    await AsyncStorage.removeItem('selectedTableId');
                    await AsyncStorage.removeItem('selectedTableNo');
                    await AsyncStorage.removeItem('currentOrderId');
                    await AsyncStorage.removeItem('currentOrderNo');
                    await AsyncStorage.setItem('qrcodescanner', 'true');
                    await AsyncStorage.setItem('selectedBranchId', apiData.branchDetails._id);
                    await AsyncStorage.setItem('selectedBranchid', apiData.branchDetails.branchid.toString());
                    await AsyncStorage.setItem('selectedBusinessName', apiData.branchDetails.businessname);
                    await AsyncStorage.setItem('selectedBranchName', apiData.branchDetails.branchname);
                    await AsyncStorage.setItem('selectedTableId', apiData.tableDetails._id);
                    await AsyncStorage.setItem('selectedTableNo', apiData.tableDetails.tableno);

                    if (apiData.branchDetails.taxes && Array.isArray(apiData.branchDetails.taxes)) {
                        await AsyncStorage.setItem(
                            'selectedBranchTaxes',
                            JSON.stringify(apiData.branchDetails.taxes),
                        );
                    } else {
                        await AsyncStorage.removeItem('selectedBranchTaxes');
                    }

                    await AsyncStorage.setItem('selectionExpiry', expiryTime.toString());

                    if (route.params?.returnToCart) {
                        navigation.goBack();
                    } else {
                        navigation.navigate('MainApp');
                    }
                    setScanned(false);
            } else {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                setScanned(false);
            }
        } catch (error) {
            console.log('Failed to fetch table data:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            setScanned(false);
        }
    };

    if (!permission || (!isPermissionReady && !permission.granted)) {
        return (
            <View style={styles.permissionContainer}>
                <ActivityIndicator size="large" color={theme.colors.primary} />
                <Text style={styles.permissionMessageDark}>{getTranslation('requestingcamerapermission')}</Text>
            </View>
        );
    }

    if (!permission.granted) {
        return (
            <View style={styles.permissionContainer}>
                <View style={styles.permissionBody}>
                    <View style={styles.permissionIconWrap}>
                        <MaterialIcons name="qr-code-scanner" size={48} color={theme.colors.primary} />
                    </View>
                    <Text style={styles.permissionTitleDark}>{getTranslation('camerapermission')}</Text>
                    <Text style={styles.permissionMessageDark}>
                        {getTranslation('noaccessforcamerapermission')}
                    </Text>
                    <TouchableOpacity style={styles.primaryButton} onPress={openSettings}>
                        <Text style={styles.primaryButtonText}>{getTranslation('settings')}</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    const showCamera = permission.granted && isFocused;

    return (
        <View style={styles.container} onLayout={handleLayout} collapsable={false}>
            {showCamera ? (
                <CameraView
                    facing="back"
                    onCameraReady={handleCameraReady}
                    onMountError={handleMountError}
                    onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
                    barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                    style={cameraStyle}
                />
            ) : null}

            {!isCameraReady && showCamera ? (
                <View style={styles.cameraLoading} pointerEvents="none">
                    <ActivityIndicator size="large" color={theme.colors.primary} />
                </View>
            ) : null}

            {invalidVisible ? (
                <View style={styles.invalidOverlay}>
                    <View style={styles.invalidCard}>
                        <MaterialIcons name="error-outline" size={48} color={theme.colors.error} />
                        <Text style={styles.invalidTitle}>{getTranslation('invalidqrcode')}</Text>
                        <TouchableOpacity style={styles.primaryButton} onPress={handleDismissInvalid}>
                            <MaterialIcons name="qr-code-scanner" size={20} color={theme.colors.text} />
                            <Text style={styles.primaryButtonText}>{getTranslation('scanagain')}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            ) : null}

            {scanned && !invalidVisible ? (
                <View style={styles.loadingOverlay}>
                    <ActivityIndicator size="large" color={theme.colors.primary} />
                </View>
            ) : null}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#000',
        overflow: 'hidden',
    },
    camera: {
        flex: 1,
        width: SCREEN_WIDTH,
    },
    cameraLoading: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'transparent',
        zIndex: 2,
    },
    backButton: { marginRight: 8 },
    permissionContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: theme.colors.backgroundLight,
        paddingHorizontal: theme.spacing.xl,
    },
    permissionBody: {
        width: '100%',
        alignItems: 'center',
    },
    permissionIconWrap: {
        width: 88,
        height: 88,
        borderRadius: 44,
        backgroundColor: 'rgba(138, 177, 125, 0.2)',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: theme.spacing.lg,
    },
    permissionTitleDark: {
        fontSize: theme.fontSizes.xl,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        textAlign: 'center',
        marginBottom: theme.spacing.sm,
    },
    permissionMessageDark: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textTertiary,
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: theme.spacing.xl,
    },
    primaryButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: theme.spacing.sm,
        backgroundColor: theme.colors.primary,
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.xl,
        borderRadius: theme.borderRadius.lg,
        minWidth: 200,
    },
    primaryButtonText: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.text,
    },
    invalidOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: theme.colors.overlay,
        justifyContent: 'center',
        alignItems: 'center',
        padding: theme.spacing.xl,
        zIndex: 20,
    },
    invalidCard: {
        width: '100%',
        maxWidth: 320,
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        padding: theme.spacing.xl,
        alignItems: 'center',
        gap: theme.spacing.md,
    },
    invalidTitle: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textPrimary,
        textAlign: 'center',
        lineHeight: 22,
    },
    loadingOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0, 0, 0, 0.35)',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 15,
    },
});

export default QRScannerScreen;