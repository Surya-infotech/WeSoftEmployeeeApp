import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { BlurView } from 'expo-blur';
import Constants from "expo-constants";
import { Image } from "expo-image";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Modal, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Icon from "@expo/vector-icons/Feather";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { ProfileShimmer } from "../../Components/Custom/Shimmer/Profile/ProfileShimmer";
import { showToast } from "../../Components/Custom/Toast";
import AppToast from "../../Components/Custom/AppToast";
import { useTranslation } from "../../context/translation";
import theme from "../../styles/theme";
import { performEmployeeLogout } from "../../utils/employeeAuthSession";

const Profile = () => {
    const navigation = useNavigation();
    const [employee, setEmployee] = useState(null);
    const [selectedId, setSelectedId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [employeeRole, setEmployeeRole] = useState(null);
    const [hrmsEnabled, setHrmsEnabled] = useState(false);
    const [employeePermissions, setEmployeePermissions] = useState({});
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL || Constants.manifest?.extra?.BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL || "";
    const [modalVisible, setModalVisible] = useState(false);
    const [logoutLoading, setLogoutLoading] = useState(false);
    const hasLoadedProfileRef = useRef(false);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation("profile"),
            headerTitleStyle: { fontWeight: '700', fontSize: 20, },
            headerTitleAlign: "left",
            headerRight: () => (
                <TouchableOpacity
                    onPress={() => navigation.isFocused() && navigation.navigate("Settings")}
                    style={styles.settingsButton}
                    activeOpacity={0.7}
                >
                    <View style={styles.settingsIconContainer}>
                        <MaterialIcons name="settings" size={22} color={theme.colors.primary} />
                    </View>
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    const fetchprofile = async () => {
        const employeeid = await AsyncStorage.getItem("employeeid");
        if (!employeeid) {
            hasLoadedProfileRef.current = false;
            setEmployee(null);
            setLoading(false);
            return;
        }
        if (!hasLoadedProfileRef.current) {
            setLoading(true);
        }
        try {
            const [role, storedHrms, storedPermsRaw, detailsRes] = await Promise.all([
                AsyncStorage.getItem("employeerole"),
                AsyncStorage.getItem("selectedBranchHrmsEnabled"),
                AsyncStorage.getItem("employeePermissions"),
                fetch(`${BACKEND_URL}/Employee/Home/GetEmployeeDetails/${employeeid}`, {
                    method: "GET",
                    headers: { "Content-Type": "application/json", "x-user": "employee" },
                }).catch(() => null),
            ]);
            setEmployeeRole(role || null);
            let nextHrms = storedHrms === "true";
            let nextPermissions = {};
            try {
                nextPermissions = storedPermsRaw ? JSON.parse(storedPermsRaw) : {};
            } catch {
                nextPermissions = {};
            }
            if (detailsRes && detailsRes.ok) {
                const detailsData = await detailsRes.json().catch(() => null);
                if (detailsData) {
                    nextHrms = detailsData?.hrmsEnabled === true || detailsData?.modules?.hrms === true;
                    await AsyncStorage.setItem("selectedBranchHrmsEnabled", nextHrms ? "true" : "false").catch(() => { });
                    if (detailsData?.permissions && typeof detailsData.permissions === "object") {
                        nextPermissions = detailsData.permissions;
                        await AsyncStorage.setItem("employeePermissions", JSON.stringify(nextPermissions)).catch(() => { });
                    }
                }
            }
            setHrmsEnabled(nextHrms);
            setEmployeePermissions(nextPermissions);

            const response = await fetch(`${BACKEND_URL}/Employee/General/GetProfile/${employeeid}`, {
                method: "GET",
                headers: { "Content-Type": "application/json", "x-user": "employee" },
            });
            const data = await response.json();
            if (response.ok) {
                const photo = data?.profileurl;
                if (photo && typeof photo === "string") {
                    const t = photo.trim();
                    if (t.length > 0) Image.prefetch(t).catch(() => { });
                }
                setEmployee(data);
                hasLoadedProfileRef.current = true;
            } else showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } catch (error) {
            console.log("Profile data not get:", error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setLoading(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            fetchprofile();
        }, [BACKEND_URL])
    );

    const handleLogoutConfirm = async () => {
        if (logoutLoading) return;
        setLogoutLoading(true);
        try {
            hasLoadedProfileRef.current = false;
            setEmployee(null);
            setModalVisible(false);
            await performEmployeeLogout({
                reason: "manual",
                navigation,
            });
        } catch (error) {
            console.log("Logout failed:", error);
            setModalVisible(false);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setLogoutLoading(false);
        }
    };

    const handleLogoutCancel = () => {
        if (!logoutLoading) setModalVisible(false);
    };

    // Reusable helper function to get package name
    const getPackageName = () => {
        return Constants.expoConfig?.android?.package || Constants.expoConfig?.extra?.androidPackage;
    };

    // Reusable helper function to validate and get package name
    const getValidatedPackageName = () => {
        const packageName = getPackageName();
        if (!packageName) {
            showToast('error', getTranslation('error'), getTranslation('packagenamenotfoundcannotopenplaystore'));
            return null;
        }
        return packageName;
    };

    // Reusable helper function to get Play Store URLs
    const getPlayStoreUrls = (packageName) => {
        return {
            appUrl: `market://details?id=${packageName}`,
            webUrl: `https://play.google.com/store/apps/details?id=${packageName}`,
        };
    };

    const onShare = async () => {
        try {
            const packageName = getValidatedPackageName();
            if (!packageName) return;

            const { webUrl } = getPlayStoreUrls(packageName);
            const shareMessage = `${getTranslation('shareapp')}: ${webUrl}`;

            const result = await Share.share({
                message: shareMessage,
                url: webUrl,
                title: getTranslation('shareapp'),
            });

            if (result.action === Share.sharedAction) {
                if (result.activityType) {
                    // Shared with activity type of result.activityType
                } else {
                    // Shared
                }
            } else if (result.action === Share.dismissedAction) {
                // Dismissed
            }
        } catch {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        }
    };

    const handleRateUs = async () => {
        try {
            const packageName = getValidatedPackageName();
            if (!packageName) return;

            const { appUrl, webUrl } = getPlayStoreUrls(packageName);
            const canOpen = await Linking.canOpenURL(appUrl);

            if (canOpen) {
                await Linking.openURL(appUrl);
            } else {
                // Fallback to web URL if Play Store app is not available
                await Linking.openURL(webUrl);
            }
        } catch {
            showToast('error', getTranslation('error'), getTranslation('failedtoopenplaystore'));
        }
    };

    const canAccessStockCount = Boolean(
        employeePermissions?.inventory_stock_count === true ||
        employeePermissions?.approve_stock_count === true
    );

    const options = [
        ...(canAccessStockCount
            ? [
                { id: "stockCount", label: getTranslation("stockcounts"), icon: "qr-code-scanner", screen: "StockCountList", isMaterial: true },
            ]
            : []),
        ...(hrmsEnabled
            ? [
                { id: "timeClock", label: getTranslation("timeclockandattendance"), icon: "access-time", screen: "TimeClock", isMaterial: true },
                { id: "mySchedule", label: getTranslation("myscheduleandrequests"), icon: "event-note", screen: "MySchedule", isMaterial: true },
                { id: "myPayslips", label: getTranslation("mypayslips"), icon: "payments", screen: "MyPayslips", isMaterial: true },
            ]
            : []),
        { id: "jobHistory", label: getTranslation("jobhistory"), icon: "work-history", screen: "JobHistory", isMaterial: true },
        { id: "rateUs", label: getTranslation("rateus"), icon: "star", isMaterial: true, onPress: handleRateUs },
        { id: "shareApp", label: getTranslation("shareapp"), icon: "share", isMaterial: true, onPress: onShare },
        { id: "logout", label: getTranslation("logout"), icon: "logout", isMaterial: true, isDestructive: true, onPress: () => setModalVisible(true) },
    ];

    return (
        <View style={styles.container}>
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} >
                <View style={styles.subcontainer}>
                    {loading ? (
                        <ProfileShimmer />
                    ) : (
                        <TouchableOpacity onPress={() => navigation.isFocused() && navigation.navigate("EditProfile")} style={styles.profileSection} activeOpacity={0.7}>
                            <View style={styles.profileInfo}>
                                <View style={styles.profileImageContainer}>
                                    {employee?.profileurl?.trim() ? (
                                        <Image
                                            source={{ uri: employee.profileurl.trim() }}
                                            style={styles.profileImage}
                                            contentFit="cover"
                                            cachePolicy="memory-disk"
                                            priority="high"
                                            recyclingKey={employee.profileurl}
                                            transition={150}
                                        />
                                    ) : (
                                        <Image
                                            source={require('../../../assets/profileplaceholder.png')}
                                            style={styles.profileImage}
                                            contentFit="cover"
                                            cachePolicy="memory-disk"
                                        />
                                    )}
                                </View>
                                <View style={styles.profileTextContainer}>
                                    <Text style={styles.userName}>
                                        {employee?.employeefirstname} {employee?.employeelastname}
                                    </Text>
                                    <Text style={styles.userID}>
                                        {getTranslation("id")}: {employee?.empid}
                                    </Text>
                                    {employeeRole && (
                                        <Text style={styles.userRole}>
                                            {getTranslation(employeeRole)}
                                        </Text>
                                    )}
                                </View>
                            </View>
                        </TouchableOpacity>
                    )}

                    <View>
                        {options.map((item) => {
                            const isDestructive = Boolean(item.isDestructive);
                            return (
                                <TouchableOpacity
                                    key={item.id}
                                    style={StyleSheet.compose(styles.listItem, selectedId === item.id ? styles.selectedItem : {})}
                                    onPressIn={() => setSelectedId(item.id)}
                                    onPressOut={() => setSelectedId(null)}
                                    activeOpacity={0.7}
                                    onPress={() => {
                                        if (!navigation.isFocused()) return;
                                        if (item.onPress) item.onPress();
                                        else if (item.screen) navigation.navigate(item.screen);
                                    }}
                                >
                                    <View style={[styles.iconContainer, isDestructive && styles.logoutIconContainer]}>
                                        {item.isMaterial ? (
                                            <MaterialIcons name={item.icon} size={22} color={isDestructive ? "#EF4444" : theme.colors.primary} />
                                        ) : (
                                            <Icon name={item.icon} size={22} color={isDestructive ? "#EF4444" : theme.colors.primary} />
                                        )}
                                    </View>
                                    <Text style={[
                                        styles.listText,
                                        isDestructive && styles.logoutText
                                    ]}>{item.label}</Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>
            </ScrollView>
            <Modal animationType="fade" transparent={true} visible={modalVisible} onRequestClose={() => { if (!logoutLoading) setModalVisible(false); }} >
                <View style={modalStyles.centeredView}>
                    {modalVisible && (<BlurView intensity={90} style={StyleSheet.absoluteFill} />)}
                    <View style={modalStyles.modalView}>
                        <View style={modalStyles.iconCircle}>
                            <Icon name="log-out" size={40} color="#EF4444" style={modalStyles.icon} />
                        </View>
                        <Text style={modalStyles.modalTitle}>{getTranslation("logout")}</Text>
                        <Text style={modalStyles.modalText}>{getTranslation("areyousureyouwanttologout")}</Text>

                        <View style={modalStyles.buttonContainer}>
                            <TouchableOpacity
                                style={[modalStyles.button, modalStyles.cancelButton]}
                                onPress={handleLogoutCancel}
                                disabled={logoutLoading}
                                activeOpacity={0.8}
                            >
                                <Text style={modalStyles.cancelTextStyle}>{getTranslation("cancel")}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[modalStyles.button, modalStyles.confirmButton, logoutLoading && modalStyles.buttonDisabled]}
                                onPress={handleLogoutConfirm}
                                disabled={logoutLoading}
                                activeOpacity={0.8}
                            >
                                {logoutLoading ? (
                                    <ActivityIndicator size="small" color="#fff" />
                                ) : (
                                    <Text style={modalStyles.textStyle}>{getTranslation("logout")}</Text>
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
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    scrollContent: {
        flexGrow: 1,
    },
    subcontainer: {
        padding: 20,
        marginBottom: 20,
    },
    settingsButton: {
        marginRight: 12,
    },
    settingsIconContainer: {
        backgroundColor: `${theme.colors.primary}15`,
        padding: 8,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    profileSection: {
        backgroundColor: "white",
        borderRadius: 20,
        padding: 20,
        marginBottom: 25,
        shadowColor: "#000",
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.08,
        shadowRadius: 12,
        elevation: 5,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    profileInfo: {
        flexDirection: "row",
        alignItems: "center",
        flex: 1,
    },
    profileImageContainer: {
        position: 'relative',
        marginRight: 16,
    },
    profileImage: {
        width: 85,
        height: 85,
        borderRadius: 42.5,
        borderWidth: 3,
        borderColor: theme.colors.primary,
        backgroundColor: theme.colors.backgroundGray,
    },
    profileTextContainer: {
        flex: 1,
    },
    userName: {
        fontSize: 24,
        fontWeight: "bold",
        color: "#1A1A1A",
        marginBottom: 4,
    },
    userID: {
        fontSize: 14,
        color: "#6B7280",
        marginTop: 2,
    },
    userRole: {
        fontSize: 14,
        color: "white",
        marginTop: 8,
        fontWeight: "600",
        backgroundColor: theme.colors.primary,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        alignSelf: "flex-start",
        overflow: "hidden",
    },
    listItem: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "white",
        padding: 10,
        borderRadius: 14,
        marginVertical: 6,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2, },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    selectedItem: {
        backgroundColor: '#F0F9FF',
        transform: [{ scale: 0.98 }],
    },
    iconContainer: {
        width: 42,
        height: 42,
        borderRadius: 12,
        backgroundColor: `${theme.colors.primary}10`,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 15,
    },
    logoutIconContainer: {
        backgroundColor: '#FEE2E2',
    },
    listText: {
        fontSize: 16,
        fontWeight: "600",
        color: "#1F2937",
        flex: 1,
    },
    logoutText: {
        color: "#EF4444",
    },
});

const modalStyles = StyleSheet.create({
    centeredView: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
    },
    modalView: {
        margin: 20,
        backgroundColor: "white",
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
        width: '85%',
        maxWidth: 400,
    },
    iconCircle: {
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
        fontWeight: "bold",
        color: "#1F2937",
        marginBottom: 12,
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
        flexDirection: 'row',
        justifyContent: 'space-between',
        width: '100%',
        gap: 12,
    },
    button: {
        borderRadius: 14,
        padding: 16,
        elevation: 2,
        flex: 1,
        alignItems: 'center',
    },
    confirmButton: {
        backgroundColor: '#EF4444',
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    cancelButton: {
        backgroundColor: '#F3F4F6',
        borderWidth: 1.5,
        borderColor: '#E5E7EB',
    },
    textStyle: {
        color: "white",
        fontWeight: "700",
        textAlign: "center",
        fontSize: 16,
    },
    cancelTextStyle: {
        color: "#374151",
        fontWeight: "700",
        textAlign: "center",
        fontSize: 16,
    },
});

export default Profile;