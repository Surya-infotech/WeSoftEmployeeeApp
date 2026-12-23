import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { showToast } from '../Components/Custom/Toast';
import { useTranslation } from './translation';
import useEmployeeDetails from '../hooks/useEmployeeDetails';
import { getStoredEmployeeNumericId } from '../utils/employeeStorageHelper';

const ShiftContext = createContext(null);

const STORAGE_KEY_SELECTED_STATION_ID = 'cashier_selected_pos_station_id';

export const ShiftProvider = ({ children }) => {
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL || '';
    const { ownerId, branchId } = useEmployeeDetails();

    const [stations, setStations] = useState([]);
    const [selectedStationId, setSelectedStationIdState] = useState('');
    const [activeShift, setActiveShift] = useState(null);
    const [activeShiftMetrics, setActiveShiftMetrics] = useState(null);
    const [isLoadingShift, setIsLoadingShift] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);

    // Modal control
    const [shiftModalMode, setShiftModalMode] = useState(null); // 'OPEN' | 'MOVEMENT' | 'SUMMARY' | 'CLOSE' | 'Z_REPORT' | 'HISTORY' | null
    const [zReportData, setZReportData] = useState(null);

    // Refs to break circular dependency re-renders and guard in-flight calls
    const activeShiftRef = useRef(activeShift);
    activeShiftRef.current = activeShift;

    const selectedStationIdRef = useRef(selectedStationId);
    selectedStationIdRef.current = selectedStationId;

    const inFlightActiveShiftRef = useRef(false);
    const inFlightSummaryRef = useRef(false);

    const selectedStation = useMemo(() => {
        if (!stations.length) return null;
        return (
            stations.find(
                (s) =>
                    String(s.posstationid) === String(selectedStationId) ||
                    String(s._id) === String(selectedStationId)
            ) || stations[0]
        );
    }, [stations, selectedStationId]);

    const setSelectedStationId = useCallback(async (stationId) => {
        const strId = String(stationId);
        setSelectedStationIdState(strId);
        selectedStationIdRef.current = strId;
        try {
            await AsyncStorage.setItem(STORAGE_KEY_SELECTED_STATION_ID, strId);
        } catch {
            // ignore storage errors
        }
    }, []);

    // Fetch POS Stations for this branch
    const fetchStations = useCallback(async () => {
        if (!ownerId || !branchId) return;
        try {
            const res = await fetch(
                `${BACKEND_URL}/Employee/Home/Cashier/GetPosStations/${ownerId}/${branchId}`,
                {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                }
            );

            if (res.ok) {
                const data = await res.json();
                const stationList = Array.isArray(data.stations) ? data.stations : [];
                setStations(stationList);

                // Auto-select stored station or first available
                const savedStationId = await AsyncStorage.getItem(STORAGE_KEY_SELECTED_STATION_ID);
                if (savedStationId && stationList.some((s) => String(s.posstationid ?? s._id) === savedStationId)) {
                    setSelectedStationIdState(savedStationId);
                    selectedStationIdRef.current = savedStationId;
                } else if (stationList.length > 0) {
                    const firstId = String(stationList[0].posstationid ?? stationList[0]._id);
                    setSelectedStationIdState(firstId);
                    selectedStationIdRef.current = firstId;
                    await AsyncStorage.setItem(STORAGE_KEY_SELECTED_STATION_ID, firstId);
                }
            }
        } catch (err) {
            console.log('Error fetching POS stations:', err);
        }
    }, [BACKEND_URL, ownerId, branchId]);

    // Fetch active shift for current station (guarded against concurrent/duplicate requests)
    const fetchActiveShift = useCallback(
        async (targetStationId = null) => {
            const stId = targetStationId || selectedStationIdRef.current;
            if (!ownerId || !branchId || !stId) {
                setActiveShift(null);
                setActiveShiftMetrics(null);
                return;
            }

            if (inFlightActiveShiftRef.current) return;
            inFlightActiveShiftRef.current = true;
            setIsLoadingShift(true);

            try {
                const res = await fetch(
                    `${BACKEND_URL}/Employee/Home/Cashier/GetActiveShift/${ownerId}/${branchId}/${stId}`,
                    {
                        method: 'GET',
                        headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                    }
                );

                if (res.ok) {
                    const data = await res.json();
                    if (data.hasActiveShift && data.shift) {
                        setActiveShift(data.shift);
                        setActiveShiftMetrics(data.metrics || null);
                    } else {
                        setActiveShift(null);
                        setActiveShiftMetrics(null);
                    }
                } else {
                    setActiveShift(null);
                    setActiveShiftMetrics(null);
                }
            } catch (err) {
                console.log('Error fetching active shift:', err);
            } finally {
                setIsLoadingShift(false);
                inFlightActiveShiftRef.current = false;
            }
        },
        [BACKEND_URL, ownerId, branchId]
    );

    // Initial load when branch & owner change
    useEffect(() => {
        if (ownerId && branchId) {
            fetchStations();
        }
    }, [ownerId, branchId, fetchStations]);

    // Refresh active shift when selectedStationId changes
    useEffect(() => {
        if (selectedStationId) {
            fetchActiveShift(selectedStationId);
        }
    }, [selectedStationId, fetchActiveShift]);

    // Open Shift
    const openShift = useCallback(
        async ({ openingFloat = 0, openingNotes = '' }) => {
            const stationId = selectedStationIdRef.current;
            if (!ownerId || !branchId || !stationId) {
                showToast('error', getTranslation('error'), getTranslation('stationnotselected'));
                return { success: false };
            }

            setActionLoading(true);
            try {
                const employeeId = await getStoredEmployeeNumericId();
                const employeeName = (await AsyncStorage.getItem('employeename')) || 'Cashier';

                const res = await fetch(
                    `${BACKEND_URL}/Employee/Home/Cashier/OpenRegisterShift/${ownerId}/${branchId}/${stationId}`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                        body: JSON.stringify({
                            openingFloat: Math.max(0, parseFloat(openingFloat) || 0),
                            openingNotes: String(openingNotes || '').trim(),
                            employeeId: employeeId ? Number(employeeId) : undefined,
                            openedByEmployeeId: employeeId ? Number(employeeId) : undefined,
                            openedByEmployeeName: employeeName,
                        }),
                    }
                );

                const data = await res.json();
                if (res.ok && data.shift) {
                    setActiveShift(data.shift);
                    showToast('success', getTranslation('success'), data.message || getTranslation('shiftopenedsuccessfully'));
                    await fetchActiveShift(stationId);
                    setShiftModalMode(null);
                    return { success: true, shift: data.shift };
                } else {
                    showToast('error', getTranslation('error'), data.message || getTranslation('failedtoopenshift'));
                    return { success: false, message: data.message };
                }
            } catch (err) {
                console.log('Error opening shift:', err);
                showToast('error', getTranslation('error'), getTranslation('networkerror'));
                return { success: false };
            } finally {
                setActionLoading(false);
            }
        },
        [BACKEND_URL, ownerId, branchId, fetchActiveShift, getTranslation]
    );

    // Record Cash Movement (Cash In / Cash Out)
    const addCashMovement = useCallback(
        async ({ type, amount, reason = '' }) => {
            const currentShift = activeShiftRef.current;
            if (!currentShift?._id) {
                showToast('error', getTranslation('error'), getTranslation('noactiveshiftfound'));
                return { success: false };
            }

            const parsedAmt = parseFloat(amount);
            if (isNaN(parsedAmt) || parsedAmt <= 0) {
                showToast('error', getTranslation('error'), getTranslation('pleaseentervalidamount'));
                return { success: false };
            }

            setActionLoading(true);
            try {
                const employeeId = await getStoredEmployeeNumericId();
                const employeeName = (await AsyncStorage.getItem('employeename')) || 'Cashier';

                const res = await fetch(
                    `${BACKEND_URL}/Employee/Home/Cashier/AddCashMovement/${ownerId}/${branchId}/${currentShift._id}`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                        body: JSON.stringify({
                            type,
                            amount: parsedAmt,
                            reason: String(reason || '').trim(),
                            employeeId: employeeId ? Number(employeeId) : undefined,
                            employeeName,
                        }),
                    }
                );

                const data = await res.json();
                if (res.ok && data.shift) {
                    setActiveShift(data.shift);
                    if (data.metrics) setActiveShiftMetrics(data.metrics);
                    showToast('success', getTranslation('success'), data.message || getTranslation('cashmovementrecorded'));
                    setShiftModalMode('SUMMARY');
                    return { success: true, shift: data.shift, metrics: data.metrics };
                } else {
                    showToast('error', getTranslation('error'), data.message || getTranslation('failedtorecordmovement'));
                    return { success: false, message: data.message };
                }
            } catch (err) {
                console.log('Error adding cash movement:', err);
                showToast('error', getTranslation('error'), getTranslation('networkerror'));
                return { success: false };
            } finally {
                setActionLoading(false);
            }
        },
        [BACKEND_URL, ownerId, branchId, getTranslation]
    );

    // Fetch live Shift Summary (Stable callback, guarded against concurrent/loop calls)
    const getShiftSummary = useCallback(
        async (targetShiftId = null) => {
            const shiftId = targetShiftId || activeShiftRef.current?._id;
            if (!shiftId || !ownerId || !branchId) return null;

            if (inFlightSummaryRef.current) return null;
            inFlightSummaryRef.current = true;

            try {
                const res = await fetch(
                    `${BACKEND_URL}/Employee/Home/Cashier/GetShiftSummary/${ownerId}/${branchId}/${shiftId}`,
                    {
                        method: 'GET',
                        headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                    }
                );

                if (res.ok) {
                    const data = await res.json();
                    if (data.metrics) {
                        setActiveShiftMetrics(data.metrics);
                    }
                    if (data.shift) {
                        setActiveShift(data.shift);
                    }
                    return data;
                }
            } catch (err) {
                console.log('Error getting shift summary:', err);
            } finally {
                inFlightSummaryRef.current = false;
            }
            return null;
        },
        [BACKEND_URL, ownerId, branchId]
    );

    // Close Shift & Produce Z-Report
    const closeShift = useCallback(
        async ({ actualCountedCash, closingNotes = '' }) => {
            const currentShift = activeShiftRef.current;
            if (!currentShift?._id) {
                showToast('error', getTranslation('error'), getTranslation('noactiveshiftfound'));
                return { success: false };
            }

            const parsedCash = parseFloat(actualCountedCash);
            if (isNaN(parsedCash) || parsedCash < 0) {
                showToast('error', getTranslation('error'), getTranslation('pleaseentercountedcash'));
                return { success: false };
            }

            setActionLoading(true);
            try {
                const employeeId = await getStoredEmployeeNumericId();
                const employeeName = (await AsyncStorage.getItem('employeename')) || 'Cashier';

                const res = await fetch(
                    `${BACKEND_URL}/Employee/Home/Cashier/CloseRegisterShift/${ownerId}/${branchId}/${currentShift._id}`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                        body: JSON.stringify({
                            actualCountedCash: parsedCash,
                            closingNotes: String(closingNotes || '').trim(),
                            closedByEmployeeId: employeeId ? Number(employeeId) : undefined,
                            closedByEmployeeName: employeeName,
                        }),
                    }
                );

                const data = await res.json();
                if (res.ok) {
                    showToast('success', getTranslation('success'), data.message || getTranslation('shiftclosedsuccessfully'));
                    setActiveShift(null);
                    setActiveShiftMetrics(null);
                    if (data.zReport) {
                        setZReportData(data.zReport);
                        setShiftModalMode('Z_REPORT');
                    } else {
                        setShiftModalMode(null);
                    }
                    return { success: true };
                } else {
                    showToast('error', getTranslation('error'), data.message || getTranslation('failedtocloseshift'));
                    return { success: false, message: data.message };
                }
            } catch (err) {
                console.log('Error closing shift:', err);
                showToast('error', getTranslation('error'), getTranslation('networkerror'));
                return { success: false };
            } finally {
                setActionLoading(false);
            }
        },
        [BACKEND_URL, ownerId, branchId, getTranslation]
    );

    // Fetch Shift History
    const fetchShiftHistory = useCallback(async () => {
        if (!ownerId || !branchId) return [];
        try {
            const stationParam = selectedStationIdRef.current ? `?posStationId=${selectedStationIdRef.current}` : '';
            const res = await fetch(
                `${BACKEND_URL}/Employee/Home/Cashier/GetShiftHistory/${ownerId}/${branchId}${stationParam}`,
                {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                }
            );

            if (res.ok) {
                const data = await res.json();
                return data.shifts || [];
            }
        } catch (err) {
            console.log('Error fetching shift history:', err);
        }
        return [];
    }, [BACKEND_URL, ownerId, branchId]);

    const openModal = useCallback((mode, data = null) => {
        if (data) {
            setZReportData(data);
        }
        setShiftModalMode(mode);
    }, []);

    const closeModal = useCallback(() => {
        setShiftModalMode(null);
    }, []);

    useEffect(() => {
        const sub = global?.eventEmitter?.addListener?.('employeeSessionReset', () => {
            setStations([]);
            setSelectedStationIdState('');
            selectedStationIdRef.current = '';
            setActiveShift(null);
            activeShiftRef.current = null;
            setActiveShiftMetrics(null);
            setShiftModalMode(null);
            setZReportData(null);
        });
        return () => {
            sub?.remove?.();
        };
    }, []);

    const value = useMemo(
        () => ({
            stations,
            selectedStation,
            selectedStationId,
            setSelectedStationId,
            activeShift,
            activeShiftMetrics,
            isLoadingShift,
            actionLoading,
            shiftModalMode,
            zReportData,
            fetchActiveShift,
            openShift,
            addCashMovement,
            getShiftSummary,
            closeShift,
            fetchShiftHistory,
            openModal,
            closeModal,
        }),
        [
            stations,
            selectedStation,
            selectedStationId,
            setSelectedStationId,
            activeShift,
            activeShiftMetrics,
            isLoadingShift,
            actionLoading,
            shiftModalMode,
            zReportData,
            fetchActiveShift,
            openShift,
            addCashMovement,
            getShiftSummary,
            closeShift,
            fetchShiftHistory,
            openModal,
            closeModal,
        ]
    );

    return <ShiftContext.Provider value={value}>{children}</ShiftContext.Provider>;
};

export const useShift = () => {
    const context = useContext(ShiftContext);
    if (!context) {
        throw new Error('useShift must be used within a ShiftProvider');
    }
    return context;
};
