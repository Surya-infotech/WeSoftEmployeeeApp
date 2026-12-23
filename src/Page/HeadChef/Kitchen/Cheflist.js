import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useRoute } from "@react-navigation/native";
import Constants from "expo-constants";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from '@expo/vector-icons/Feather';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { showToast } from '../../../Components/Custom/Toast';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import ProfilePlaceholder from '../../../../assets/profileplaceholder.png';
import CheflistShimmer from '../../../Components/Custom/Shimmer/HeadChef/CheflistShimmer';
import LoadingModal from '../../../Components/Custom/LoadingModal';
import SearchBar from '../../../Components/Custom/SearchBar/SearchBar';

const RadioButton = ({ selected, onPress }) => (
    <TouchableOpacity style={styles.radioButtonContainer} onPress={onPress} activeOpacity={0.6}  >
        <LinearGradient
            colors={selected ? ['#4CAF50', '#45A049'] : ['#FFFFFF', '#F5F5F5']}
            style={styles.radioButton}
        >
            {selected && (
                <LinearGradient
                    colors={['#FFFFFF', '#F8F9FA']}
                    style={styles.radioButtonSelected}
                />
            )}
        </LinearGradient>
    </TouchableOpacity>
);

const Cheflist = () => {
    const { getTranslation } = useTranslation();
    const navigation = useNavigation();
    const route = useRoute();
    const { assignmentType, orderId, kotNo, itemId, displayInfo } = route.params || {};

    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const [ownerId, setOwnerId] = useState(null);
    const [branchId, setBranchId] = useState(null);
    const [employees, setEmployees] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [selectedEmployeeId, setSelectedEmployeeId] = useState(null);
    const [assigning, setAssigning] = useState(false);
    const [loadingModalVisible, setLoadingModalVisible] = useState(false);
    const [showShimmer, setShowShimmer] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    const getStorageData = useCallback(async () => {
        try {
            const storedOwnerId = await AsyncStorage.getItem('ownerid');
            const storedBranchId = await AsyncStorage.getItem('selectedBranchid');
            setOwnerId(storedOwnerId);
            setBranchId(storedBranchId);
            return { ownerId: storedOwnerId, branchId: storedBranchId };
        } catch (error) {
            console.log("Error fetching storage data:", error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            return { ownerId: null, branchId: null };
        }
    }, []);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: `${getTranslation("assigntochef")}`,
            headerTitleAlign: "left",
            headerBackVisible: false,
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation]);

    const fetchEmployees = useCallback(async (owner, branch) => {
        if (!owner || !branch) {
            console.log("Owner ID or Branch ID is missing, cannot fetch employees.");
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            setLoading(false);
            setRefreshing(false);
            return;
        }

        setRefreshing(true);
        setLoading(true);
        try {
            const response = await fetch(`${BACKEND_URL}/Employee/Kitchen/HeadChef/Cheflist/${owner}/${branch}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin', },
            });

            if (!response.ok) {
                const errorData = await response.json();
                console.log("Failed to fetch employees:", errorData.message);
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                setEmployees([]);
                return;
            }

            const data = await response.json();

            if (data && Array.isArray(data.chefs)) {
                let workloadMap = new Map();
                let recommendedChefId = null;
                try {
                    const aiEnabled = (await AsyncStorage.getItem('selectedBranchAiEnabled')) === 'true';
                    if (aiEnabled) {
                        const loadRes = await fetch(
                            `${BACKEND_URL}/Employee/Kitchen/HeadChef/AiKdsLoad/${owner}/${branch}`,
                            { method: 'GET', headers: { 'Content-Type': 'application/json', 'x-user': 'employee' } }
                        );
                        if (loadRes.ok) {
                            const loadJson = await loadRes.json().catch(() => ({}));
                            recommendedChefId = loadJson?.recommendedChefId || null;
                            (loadJson?.chefsWorkload || []).forEach((w) => {
                                workloadMap.set(Number(w.employeeid), Number(w.activeAssignedItems) || 0);
                            });
                        }
                    }
                } catch {
                    // ignore optional AI hint error
                }

                const formattedEmployees = data.chefs.map(chef => ({
                    _id: chef._id,
                    profileimage: chef.profileurl,
                    employeeid: chef.employeeid,
                    employeeName: `${chef.employeefirstname || ''} ${chef.employeelastname || ''}`.trim(),
                    mobileNumber: chef.phone,
                    activeAssignedItems: workloadMap.has(Number(chef.employeeid))
                        ? workloadMap.get(Number(chef.employeeid))
                        : null,
                    isAiRecommended: recommendedChefId != null && Number(chef.employeeid) === Number(recommendedChefId),
                }));
                if (workloadMap.size > 0) {
                    formattedEmployees.sort((a, b) => (a.activeAssignedItems ?? 999) - (b.activeAssignedItems ?? 999));
                }
                setEmployees(formattedEmployees);
            } else {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                setEmployees([]);
            }
        } catch (error) {
            console.log("Network error fetching employees:", error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            setEmployees([]);
        } finally {
            setLoading(false);
            setRefreshing(false);
            setShowShimmer(false);
        }
    }, [BACKEND_URL]);

    useEffect(() => {
        const loadData = async () => {
            const { ownerId: initialOwnerId, branchId: initialBranchId } = await getStorageData();
            if (initialOwnerId && initialBranchId) {
                fetchEmployees(initialOwnerId, initialBranchId);
            } else {
                setLoading(false);
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            }
        };
        loadData();
    }, [getStorageData, fetchEmployees]);

    const onRefresh = useCallback(async () => {
        setShowShimmer(true);
        const { ownerId: refreshedOwnerId, branchId: refreshedBranchId } = await getStorageData();
        if (refreshedOwnerId && refreshedBranchId) {
            fetchEmployees(refreshedOwnerId, refreshedBranchId);
        } else {
            setRefreshing(false);
            setShowShimmer(false);
        }
    }, [getStorageData, fetchEmployees]);

    const handleEmployeeSelect = (employeeId) => {
        setSelectedEmployeeId(employeeId);
    };

    const handleAssignment = useCallback(async (employeeIdToAssign, employeeNameToAssign) => {
        if (assigning) return;
        setAssigning(true);
        setLoadingModalVisible(true);

        if (!ownerId || !branchId || !orderId || !kotNo) {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            setAssigning(false);
            setLoadingModalVisible(false);
            return;
        }

        let apiUrl;
        let successMessage;
        let errorMessage;

        const commonHeaders = { 'Content-Type': 'application/json', 'x-user': 'admin' };
        let requestBody;

        try {
            if (assignmentType === 'KOT') {
                apiUrl = `${BACKEND_URL}/Employee/Kitchen/HeadChef/AssignKot/${ownerId}/${branchId}/${orderId}/${kotNo}`;
                successMessage = `${getTranslation("kot")} #${kotNo} ${getTranslation("assignedto")} ${employeeNameToAssign}.`;
                errorMessage = `${getTranslation("failedtoassignkot")} #${kotNo}.`;
                requestBody = { employeeId: employeeIdToAssign };
            } else if (assignmentType === 'ITEM') {
                if (!itemId) {
                    showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                    setAssigning(false);
                    return;
                }
                apiUrl = `${BACKEND_URL}/Employee/Kitchen/HeadChef/AssignItem/${ownerId}/${branchId}/${orderId}/${kotNo}/${itemId}`;
                successMessage = `${getTranslation("item")} ${displayInfo} ${getTranslation("assignedto")} ${employeeNameToAssign}.`;
                errorMessage = `${getTranslation("failedtoassignitem")} ${displayInfo}.`;
                requestBody = { employeeid: employeeIdToAssign };
            } else {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                setAssigning(false);
                return;
            }

            const response = await fetch(apiUrl, {
                method: 'PUT',
                headers: commonHeaders,
                body: JSON.stringify(requestBody),
            });

            if (!response.ok) {
                showToast('error', getTranslation('error'), errorMessage);
                setAssigning(false);
                setLoadingModalVisible(false);
                return;
            }

            showToast('success', getTranslation('success'), successMessage);
            setLoadingModalVisible(false);
            navigation.goBack();

        } catch (error) {
            console.log("Assignment network error:", error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            setLoadingModalVisible(false);
        } finally {
            setAssigning(false);
        }
    }, [assigning, ownerId, branchId, orderId, kotNo, itemId, assignmentType, displayInfo, BACKEND_URL, navigation]);

    const handleAssign = useCallback(() => {
        if (selectedEmployeeId) {
            const selectedEmployee = employees.find(emp => emp.employeeid === selectedEmployeeId);
            if (selectedEmployee) {
                handleAssignment(selectedEmployee.employeeid, selectedEmployee.employeeName);
            } else {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            }
        } else {
            showToast('error', getTranslation('error'), getTranslation('pleaseselecttoemployeetoassign'));
        }
    }, [selectedEmployeeId, employees, handleAssignment]);

    const handleSelfAssign = useCallback(async () => {
        const currentEmployeeId = await AsyncStorage.getItem('employeeId');
        const employeename = await AsyncStorage.getItem('employeename');

        if (!currentEmployeeId) {
            showToast('error', getTranslation('error'), getTranslation('youremployeedetailsarenotavailableforselfassign'));
            return;
        }
        handleAssignment(currentEmployeeId, employeename);
    }, [handleAssignment]);

    const filteredEmployees = employees.filter(employee => {
        if (!searchQuery.trim()) return true;
        const searchLower = searchQuery.toLowerCase();
        return (
            employee.employeeName.toLowerCase().includes(searchLower) ||
            employee.mobileNumber.includes(searchQuery)
        );
    });

    const renderEmployeeItem = ({ item }) => (
        <LinearGradient
            colors={item.employeeid === selectedEmployeeId ? ['#4CAF50', '#45A049'] : ['#FFFFFF', '#F8F9FA']}
            style={[styles.employeeCardContainer, item.employeeid === selectedEmployeeId && styles.selectedEmployeeCard]}
        >
            <TouchableOpacity
                style={styles.employeeCard}
                onPress={() => handleEmployeeSelect(item.employeeid)}
                activeOpacity={0.7}
            >
                <View style={styles.employeeInfo}>
                    <View style={styles.employeeImageContainer}>
                        {item.profileimage ? (
                            <Image
                                source={{ uri: item.profileimage }}
                                style={[
                                    styles.employeeImage,
                                    item.employeeid === selectedEmployeeId && styles.selectedEmployeeImage
                                ]}
                                resizeMode="cover"
                            />
                        ) : (
                            <Image
                                source={ProfilePlaceholder}
                                style={[
                                    styles.employeeImage,
                                    item.employeeid === selectedEmployeeId && styles.selectedEmployeeImage
                                ]}
                                resizeMode="cover"
                            />
                        )}
                    </View>
                    <View style={styles.employeeDetailsColumn}>
                        <View style={styles.chefNameRow}>
                            <Text style={[styles.employeeName, item.employeeid === selectedEmployeeId && styles.selectedEmployeeName]}>
                                {item.employeeName}
                            </Text>
                            {item.isAiRecommended && (
                                <View style={styles.aiRecommendedPill}>
                                    <MaterialIcons name="auto-awesome" size={11} color="#15803D" />
                                    <Text style={styles.aiRecommendedText}>{getTranslation("leastbusy")}</Text>
                                </View>
                            )}
                        </View>
                        <View style={styles.contactRow}>
                            <MaterialIcons name="phone" size={14} color={item.employeeid === selectedEmployeeId ? "#E8F5E8" : "#666"} style={styles.contactIcon} />
                            <Text style={[styles.employeeDetail, item.employeeid === selectedEmployeeId && styles.selectedEmployeeDetail]}>
                                {item.mobileNumber}
                                {item.activeAssignedItems !== null && item.activeAssignedItems !== undefined
                                    ? ` · ${item.activeAssignedItems} ${getTranslation("active")}`
                                    : ''}
                            </Text>
                        </View>
                    </View>
                </View>
                <RadioButton
                    selected={item.employeeid === selectedEmployeeId}
                    onPress={() => handleEmployeeSelect(item.employeeid)}
                />
            </TouchableOpacity>
        </LinearGradient>
    );

    return (
        <SafeAreaView style={styles.safeArea} edges={['bottom', 'left', 'right']}>
            <View style={styles.container}>
                <SearchBar
                    search={searchQuery}
                    onSearchChange={setSearchQuery}
                    placeholder="searchchef"
                    customStyles={{
                        container: styles.searchContainer
                    }}
                />

                {displayInfo && (
                    <LinearGradient
                        colors={['#E8F5E9', '#C8E6C9']}
                        style={styles.assignmentDetailsContainer}
                    >
                        <Text style={styles.assignmentDetailsText}>{getTranslation("assigning")} {displayInfo}</Text>
                    </LinearGradient>
                )}

                {(loading && employees.length === 0) || showShimmer ? (
                    <CheflistShimmer />
                ) : employees.length > 0 ? (
                    <>
                        <ScrollView
                            style={styles.scrollView}
                            contentContainerStyle={styles.scrollViewContent}
                            refreshControl={
                                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} {...theme.refreshControl} />
                            }
                            showsVerticalScrollIndicator={false}
                        >
                            <View style={styles.employeesList}>
                                {filteredEmployees.map((item) => (
                                    <View key={item._id}>
                                        {renderEmployeeItem({ item })}
                                    </View>
                                ))}
                            </View>
                        </ScrollView>
                        <View style={styles.buttonContainer}>
                            <LinearGradient colors={['#28a745', '#20c997']} style={styles.assignButton}  >
                                <TouchableOpacity
                                    style={styles.buttonInner}
                                    onPress={selectedEmployeeId ? handleAssign : handleSelfAssign}
                                    disabled={assigning}
                                >
                                    <Text style={styles.buttonText}>
                                        {selectedEmployeeId ? getTranslation("assigntochef") : getTranslation("selfassign")}
                                    </Text>
                                </TouchableOpacity>
                            </LinearGradient>
                        </View>
                    </>
                ) : (
                    !loading && (
                        <View style={styles.centered}>
                            <Icon name="users" size={60} color="#ccc" style={styles.noDataIcon} />
                            <Text style={styles.noDataText}>{getTranslation("noemployeefoundinyourbranch")}</Text>
                            <LinearGradient colors={['#28a745', '#20c997']} style={styles.assignButton}  >
                                <TouchableOpacity style={styles.buttonInner} onPress={handleSelfAssign} disabled={assigning}  >
                                    <Text style={styles.buttonText}>{getTranslation("selfassign")}</Text>
                                </TouchableOpacity>
                            </LinearGradient>
                        </View>
                    )
                )}
            </View>
            <LoadingModal
                visible={loadingModalVisible}
                loadingText={getTranslation("assigning")}
            />
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
    },
    backButton: { marginRight: 8 },
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    searchContainer: {
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 12,
        backgroundColor: '#fff',
        borderBottomLeftRadius: 20,
        borderBottomRightRadius: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 20,
    },
    noDataIcon: {
        marginBottom: 15,
    },
    noDataText: {
        fontSize: 16,
        color: '#888',
        textAlign: 'center',
        marginBottom: 30,
    },
    scrollView: {
        flex: 1,
        marginLeft: 10,
        marginRight: 10,
        paddingTop: 12
    },
    scrollViewContent: {
        flexGrow: 1,
    },
    employeesList: {
        width: '98%',
        marginLeft: '1%',
        marginRight: '1%',
        paddingBottom: 15,
    },
    employeeCardContainer: {
        marginBottom: 8,
        borderRadius: 12,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 8,
        elevation: 5,
    },
    employeeCard: {
        padding: 12,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        minHeight: 50,
    },
    selectedEmployeeCard: {
        shadowOpacity: 0.3,
        elevation: 8,
        shadowColor: '#4CAF50',
    },
    employeeInfo: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
    },
    employeeImageContainer: {
        marginRight: 16,
    },
    employeeDetailsColumn: {
        flex: 1,
        justifyContent: 'center',
    },
    contactRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    contactIcon: {
        marginRight: 6,
    },
    employeeImage: {
        width: 48,
        height: 48,
        borderRadius: 24,
        borderWidth: 2,
        borderColor: '#E0E0E0',
    },
    employeeName: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#333',
        marginBottom: 4,
    },
    chefNameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
    },
    aiRecommendedPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        backgroundColor: '#DCFCE7',
        borderWidth: 1,
        borderColor: '#86EFAC',
        borderRadius: 999,
        paddingHorizontal: 7,
        paddingVertical: 2,
        marginBottom: 4,
    },
    aiRecommendedText: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#15803D',
    },
    employeeDetail: {
        fontSize: 13,
        color: '#666',
    },
    selectedEmployeeName: {
        color: '#FFFFFF',
        fontWeight: 'bold',
    },
    selectedEmployeeImage: {
        borderColor: '#FFFFFF',
    },
    selectedEmployeeDetail: {
        color: '#E8F5E8',
    },
    radioButtonContainer: {
        padding: 6,
        borderRadius: 12,
    },
    radioButton: {
        height: 18,
        width: 18,
        borderRadius: 9,
        borderWidth: 2,
        borderColor: '#4CAF50',
        alignItems: 'center',
        justifyContent: 'center',
    },
    radioButtonSelected: {
        height: 7,
        width: 7,
        borderRadius: 3.5,
    },
    buttonContainer: {
        paddingHorizontal: 10,
        paddingTop: 15,
        paddingBottom: 15,
        backgroundColor: '#f8f8f8',
        borderTopWidth: 1,
        borderTopColor: '#eee',
    },
    assignButton: {
        padding: 15,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 10,
        overflow: 'hidden',
        shadowColor: '#28a745',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
    },
    buttonInner: {
        width: '100%',
        alignItems: 'center',
        justifyContent: 'center',
    },
    buttonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: 'bold',
    },
    assignmentDetailsContainer: {
        marginTop: 12,
        marginLeft: 10,
        marginRight: 10,
        padding: 15,
        borderRadius: 12,
        marginBottom: 10,
        shadowColor: '#4CAF50',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 4,
        elevation: 3,
    },
    assignmentDetailsText: {
        fontSize: 16,
        fontWeight: '500',
        color: '#2e7d32',
        textAlign: 'center',
    },
});

export default Cheflist;