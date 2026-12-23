import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import { LinearGradient } from "expo-linear-gradient";
import React, { useCallback, useEffect, useState } from "react";
import { BackHandler, Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import Logo from "../../../../assets/EmployeeLogo.png";
import FloorPlanPickerRN from "../../../Components/Host/FloorPlanPickerRN";
import HomeShimmer from "../../../Components/Custom/Shimmer/Host/HomeShimmer";
import { showToast } from "../../../Components/Custom/Toast";
import HeaderNotificationButton, { headerIconStyles } from "../../../Components/General/HeaderNotificationButton";
import { useTranslation } from "../../../context/translation";
import useEmployeeDetails from "../../../hooks/useEmployeeDetails";
import theme from "../../../styles/theme";

const Home_Host = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const { selectedBusinessName, selectedBranchName, fetchEmployeeDetails, ownerId, branchId, loadingEmployeeDetails } = useEmployeeDetails();
    const [tableDetails, setTableDetails] = useState(null);
    const [loadingTableDetails, setLoadingTableDetails] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [selectedAreaIndex, setSelectedAreaIndex] = useState(0);
    const [viewMode, setViewMode] = useState("grid");

    const areaWiseTables = tableDetails?.areaWiseTables ?? (Array.isArray(tableDetails) ? tableDetails : []);
    const selectedArea = areaWiseTables[selectedAreaIndex];
    const tables = selectedArea?.tables ?? [];

    useEffect(() => {
        fetchEmployeeDetails();
    }, [fetchEmployeeDetails]);

    const fetchTableDetails = useCallback(async (isRefresh = false) => {
        if (!ownerId || !branchId) return;
        if (!isRefresh) setLoadingTableDetails(true);
        try {
            const response = await fetch(`${BACKEND_URL}/Employee/Home/Host/GetTableDetails/${ownerId}/${branchId}?includeFloor=true`, {
                method: "GET",
                headers: { "Content-Type": "application/json", "x-user": "admin" },
            });
            const data = await response.json();
            if (response.ok) {
                setTableDetails(data);
            } else {
                showToast("error", getTranslation("error"), data?.message || getTranslation("somethingWentWrong"));
                setTableDetails(null);
            }
        } catch (error) {
            console.log("Error fetching table details:", error);
            showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
            setTableDetails(null);
        } finally {
            if (!isRefresh) setLoadingTableDetails(false);
        }
    }, [ownerId, branchId, getTranslation]);

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        await fetchTableDetails(true);
        setRefreshing(false);
    }, [fetchTableDetails]);

    useEffect(() => {
        if (ownerId && branchId && !loadingEmployeeDetails) {
            fetchTableDetails();
        } else if (!loadingEmployeeDetails && (!ownerId || !branchId)) {
            setLoadingTableDetails(false);
        }
    }, [ownerId, branchId, loadingEmployeeDetails, fetchTableDetails]);

    useFocusEffect(
        useCallback(() => {
            const backHandler = BackHandler.addEventListener(
                'hardwareBackPress',
                () => {
                    BackHandler.exitApp();
                    return true;
                }
            );

            return () => backHandler.remove();
        }, [])
    );

    React.useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: () => null,
            headerLeft: () => (
                <View style={styles.headerBrandRow}>
                    <Image
                        source={Logo}
                        style={styles.headerLogo}
                    />
                    <View style={styles.headerBrandTextWrap}>
                        <View>
                            <View style={styles.headerTitleRow}>
                                <Text style={styles.headerBusinessName}>{selectedBusinessName}</Text>
                            </View>
                            {selectedBranchName && (
                                <Text>{selectedBranchName}</Text>
                            )}
                        </View>
                    </View>
                </View>
            ),
            headerRight: () => (
                <View style={headerIconStyles.headerRightContainer}>
                    <HeaderNotificationButton />
                </View>
            ),
        });
    }, [navigation, selectedBusinessName, selectedBranchName]);

    const getAvailabilityStyle = (availiblity) => {
        const status = (availiblity || "").toLowerCase().trim();
        const map = {
            available: { color: "#4CAF50", icon: "check-circle", gradient: ["#4CAF50", "#66BB6A"] },
            occupied: { color: "#E53935", icon: "people", gradient: ["#E53935", "#EF5350"] },
            clearing: { color: "#FF9800", icon: "cleaning-services", gradient: ["#FF9800", "#FFB74D"] },
            reserved: { color: "#2196F3", icon: "event-seat", gradient: ["#2196F3", "#42A5F5"] },
        };
        return map[status] ?? { color: "#9E9E9E", icon: "help-outline", gradient: ["#9E9E9E", "#BDBDBD"] };
    };

    return (
        <LinearGradient
            colors={[theme.colors.backgroundLight || "#f5f5f5", "#ffffff", theme.colors.backgroundLight || "#f8f8f8"]}
            style={styles.container}
        >
            {loadingTableDetails ? (
                <HomeShimmer />
            ) : areaWiseTables.length === 0 ? (
                <View style={styles.emptyContainer}>
                    <MaterialIcons name="table-restaurant" size={48} color="#ccc" />
                    <Text style={styles.emptyText}>{getTranslation("notablesfounds")}</Text>
                </View>
            ) : (
                <>
                    <View style={styles.tabContainer}>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                            {areaWiseTables.map((area, index) => (
                                <TouchableOpacity
                                    key={area.areaname || index}
                                    onPress={() => setSelectedAreaIndex(index)}
                                    activeOpacity={0.8}
                                >
                                    {selectedAreaIndex === index ? (
                                        <LinearGradient
                                            colors={[theme.colors.gradientPrimaryStart || theme.colors.primary, theme.colors.gradientPrimaryEnd || theme.colors.primaryDark]}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 1 }}
                                            style={[styles.tabButton, styles.tabButtonSelected]}
                                        >
                                            <Text style={[styles.tabButtonText, styles.selectedTabButtonText]}>
                                                {area.areaname}
                                            </Text>
                                        </LinearGradient>
                                    ) : (
                                        <View style={styles.tabButton}>
                                            <Text style={styles.tabButtonText}>
                                                {area.areaname}
                                            </Text>
                                        </View>
                                    )}
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                    </View>

                    <View style={styles.viewToggleRow}>
                        <TouchableOpacity
                            style={[styles.viewToggleBtn, viewMode === "grid" && styles.viewToggleBtnActive]}
                            onPress={() => setViewMode("grid")}
                            activeOpacity={0.8}
                        >
                            <MaterialIcons name="grid-view" size={16} color={viewMode === "grid" ? "#fff" : theme.colors.textDark} />
                            <Text style={[styles.viewToggleText, viewMode === "grid" && styles.viewToggleTextActive]}>
                                {getTranslation("gridview")}
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.viewToggleBtn, viewMode === "floor" && styles.viewToggleBtnActive]}
                            onPress={() => setViewMode("floor")}
                            activeOpacity={0.8}
                        >
                            <MaterialIcons name="map" size={16} color={viewMode === "floor" ? "#fff" : theme.colors.textDark} />
                            <Text style={[styles.viewToggleText, viewMode === "floor" && styles.viewToggleTextActive]}>
                                {getTranslation("floorview")}
                            </Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.tableSection}>
                        <ScrollView
                            style={styles.tableList}
                            contentContainerStyle={styles.tableListContent}
                            showsVerticalScrollIndicator={false}
                            refreshControl={
                                <RefreshControl
                                    refreshing={refreshing}
                                    onRefresh={onRefresh}
                                    {...theme.refreshControl}
                                />
                            }
                        >
                            {viewMode === "floor" ? (
                                <View style={styles.floorPlanWrapper}>
                                    <FloorPlanPickerRN
                                        mode="view"
                                        hideAreaTabs={true}
                                        tables={tables}
                                        getTranslation={getTranslation}
                                    />
                                </View>
                            ) : (
                            <View style={styles.tableGrid}>
                                {tables.map((table) => {
                                    const { color, icon, gradient } = getAvailabilityStyle(table.availiblity);
                                    const nextRes = Array.isArray(table.upcomingReservations) ? table.upcomingReservations[0] : null;
                                    const resWarning = table.upcomingReservationWarning || null;
                                    return (
                                        <View key={table._id || table.tableid} style={styles.tableCardWrap}>
                                            <View
                                                style={[styles.tableCard, styles.tableCardAccent, { borderLeftColor: color }]}
                                            >
                                                <View style={styles.tableCardTop}>
                                                    <LinearGradient
                                                        colors={[theme.colors.primary + "22", theme.colors.primary + "0C"]}
                                                        style={styles.tableIconWrap}
                                                    >
                                                        <MaterialIcons name="table-bar" size={26} color={theme.colors.primary} />
                                                    </LinearGradient>
                                                    <View style={styles.tableCardMain}>
                                                        <Text style={styles.tableNo}>{table.tableno}</Text>
                                                        <View style={styles.tableMetaRow}>
                                                            <View style={styles.capacityBadge}>
                                                                <MaterialIcons name="group" size={14} color={theme.colors.textLight} />
                                                                <Text style={styles.capacityText}>{table.capacity ?? "—"}</Text>
                                                            </View>
                                                        </View>
                                                    </View>
                                                </View>
                                                {(nextRes || resWarning) && (
                                                    <View style={[styles.upcomingSlotChip, resWarning && styles.upcomingSlotChipUrgent]}>
                                                        <MaterialIcons
                                                            name="schedule"
                                                            size={13}
                                                            color={resWarning ? "#B45309" : "#1D4ED8"}
                                                        />
                                                        <Text
                                                            style={[styles.upcomingSlotText, resWarning && styles.upcomingSlotTextUrgent]}
                                                            numberOfLines={1}
                                                        >
                                                            {getTranslation("res")} {(resWarning || nextRes).reservationtime}
                                                            {(resWarning || nextRes).membership?.badgeText ? ` · ${(resWarning || nextRes).membership.badgeText}` : ""}
                                                        </Text>
                                                    </View>
                                                )}
                                                <View style={styles.availabilityRow}>
                                                    {table.tablereservation === true && (
                                                        <View style={styles.reservedIconWrap}>
                                                            <MaterialIcons name="event-seat" size={18} color="#2196F3" />
                                                        </View>
                                                    )}
                                                    <LinearGradient
                                                        colors={gradient}
                                                        start={{ x: 0, y: 0 }}
                                                        end={{ x: 1, y: 0 }}
                                                        style={[styles.availabilityBadge, !table.tablereservation && styles.availabilityBadgeFull]}
                                                    >
                                                        <MaterialIcons name={icon} size={14} color="#fff" />
                                                        <Text style={styles.availabilityText}>{getTranslation(table.availiblity)}</Text>
                                                    </LinearGradient>
                                                </View>
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                            )}
                        </ScrollView>
                    </View>
                </>
            )}
        </LinearGradient>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    headerBrandRow: {
        flexDirection: "row",
        alignItems: "center",
        marginLeft: 8,
    },
    headerLogo: {
        width: 50,
        height: 50,
        resizeMode: "contain",
        marginRight: 2,
    },
    headerBrandTextWrap: {
        marginRight: 5,
    },
    headerTitleRow: {
        flexDirection: "row",
        alignItems: "center",
    },
    headerBusinessName: {
        fontWeight: "bold",
    },
    floorPlanWrapper: {
        paddingHorizontal: 10,
    },
    tableCardAccent: {
        borderLeftWidth: 4,
    },
    emptyContainer: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
    },
    emptyText: {
        fontSize: 16,
        color: theme.colors.textLight,
        marginTop: 8,
    },
    tabContainer: {
        flexDirection: "row",
        paddingVertical: 10,
        width: "96%",
        marginLeft: "2%",
        marginRight: "2%",
    },
    tabButton: {
        paddingVertical: 10,
        paddingHorizontal: 15,
        marginHorizontal: 5,
        borderRadius: 20,
        backgroundColor: "#eee",
        overflow: "hidden",
    },
    tabButtonSelected: {
        overflow: "hidden",
    },
    tabButtonText: {
        color: "#333",
        fontWeight: "bold",
    },
    selectedTabButtonText: {
        color: "#fff",
    },
    tableSection: {
        flex: 1,
        paddingHorizontal: 4,
    },
    tableList: {
        flex: 1,
    },
    tableListContent: {
        marginTop: 10,
        paddingBottom: 28,
        paddingHorizontal: 2,
    },
    tableGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
        overflow: "visible",
    },
    tableCardWrap: {
        width: "48.5%",
        marginBottom: 8,
        overflow: "visible",
        padding: 2,
    },
    tableCard: {
        backgroundColor: "#ffffff",
        borderRadius: 16,
        overflow: "hidden",
        padding: 16,
        borderWidth: 1,
        borderLeftWidth: 0,
        borderColor: theme.colors.borderLight || "#e0e0e0",
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.22,
        shadowRadius: 14,
        elevation: 8,
    },
    tableCardTop: {
        flexDirection: "row",
        alignItems: "center",
    },
    tableIconWrap: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: (theme.colors.primary) + "12",
        alignItems: "center",
        justifyContent: "center",
        marginRight: 14,
    },
    tableCardMain: {
        flex: 1,
    },
    tableNo: {
        fontSize: 20,
        fontWeight: "700",
        color: theme.colors.textDark,
        marginBottom: 6,
    },
    tableMetaRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    capacityBadge: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        backgroundColor: theme.colors.backgroundLight,
    },
    capacityText: {
        fontSize: 13,
        fontWeight: "600",
        color: theme.colors.textDark,
    },
    availabilityRow: {
        flexDirection: "row",
        alignItems: "center",
        marginTop: 10,
    },
    reservedIconWrap: {
        width: 32,
        height: 40,
        alignItems: "center",
        justifyContent: "center",
        marginRight: 6,
    },
    availabilityBadge: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 10,
        overflow: "hidden",
    },
    availabilityBadgeFull: {
        alignSelf: "stretch",
    },
    availabilityText: {
        fontSize: 12,
        fontWeight: "600",
        color: "#fff",
    },
    viewToggleRow: {
        flexDirection: "row",
        gap: 8,
        paddingHorizontal: 14,
        paddingBottom: 6,
    },
    viewToggleBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: "#E2E8F0",
    },
    viewToggleBtnActive: {
        backgroundColor: theme.colors.primary,
    },
    viewToggleText: {
        fontSize: 12,
        fontWeight: "700",
        color: theme.colors.textDark,
    },
    viewToggleTextActive: {
        color: "#fff",
    },
    upcomingSlotChip: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        marginTop: 8,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        backgroundColor: "#EFF6FF",
        borderWidth: 1,
        borderColor: "#BFDBFE",
    },
    upcomingSlotChipUrgent: {
        backgroundColor: "#FFFBEB",
        borderColor: "#F59E0B",
    },
    upcomingSlotText: {
        fontSize: 11,
        fontWeight: "700",
        color: "#1D4ED8",
        flex: 1,
    },
    upcomingSlotTextUrgent: {
        color: "#B45309",
    },
});

export default Home_Host;