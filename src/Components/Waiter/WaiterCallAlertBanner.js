import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    DeviceEventEmitter,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import { showToast } from '../Custom/Toast';
import { getEmployeeToken } from '../../utils/secureTokenStorage';

const WaiterCallAlertBanner = ({ owner_id, branchId }) => {
    const { getTranslation } = useTranslation();
    const [requests, setRequests] = useState([]);
    const [actingId, setActingId] = useState(null);

    const BACKEND_URL =
        Constants.expoConfig?.extra?.BACKEND_URL ||
        Constants.manifest?.extra?.BACKEND_URL ||
        '';

    const fetchRequests = useCallback(async () => {
        if (!owner_id || !branchId || !BACKEND_URL) return;
        try {
            const token = await getEmployeeToken();
            const res = await fetch(
                `${BACKEND_URL}/Employee/Home/GetWaiterRequests/${owner_id}/${branchId}`,
                {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-user': 'admin',
                        ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    },
                }
            );
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data)) {
                    const pending = data.filter((r) => r.status === 'PENDING');
                    setRequests(pending);
                }
            }
        } catch (err) {
            console.log('Error fetching waiter requests:', err?.message || err);
        }
    }, [owner_id, branchId, BACKEND_URL]);

    useEffect(() => {
        fetchRequests();

        // Polling interval (15 seconds)
        const interval = setInterval(fetchRequests, 15000);

        // Event listener for push notifications
        const pushSub = DeviceEventEmitter.addListener('WAITER_CALL_ALERT', () => {
            fetchRequests();
        });

        let emitterSub = null;
        if (global?.eventEmitter) {
            if (typeof global.eventEmitter.addListener === 'function') {
                emitterSub = global.eventEmitter.addListener('employeePushReceived', () => {
                    fetchRequests();
                });
            } else if (typeof global.eventEmitter.on === 'function') {
                emitterSub = global.eventEmitter.on('employeePushReceived', () => {
                    fetchRequests();
                });
            }
        }

        return () => {
            clearInterval(interval);
            try {
                pushSub?.remove?.();
            } catch {
                // ignore cleanup errors
            }
            try {
                if (emitterSub?.remove) {
                    emitterSub.remove();
                } else if (typeof global?.eventEmitter?.off === 'function') {
                    global.eventEmitter.off('employeePushReceived', emitterSub);
                }
            } catch {
                // ignore cleanup errors
            }
        };
    }, [fetchRequests]);

    const handleAcknowledge = async (request) => {
        if (actingId) return;
        setActingId(request._id);
        try {
            const token = await getEmployeeToken();
            const employeeName = (await AsyncStorage.getItem('employeename')) || 'Staff';
            const employeeId = await AsyncStorage.getItem('employeeId');

            const res = await fetch(
                `${BACKEND_URL}/Employee/Home/AcknowledgeWaiterRequest/${owner_id}/${request._id}`,
                {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-user': 'admin',
                        ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    },
                    body: JSON.stringify({
                        employeeId: employeeId ? Number(employeeId) : null,
                        employeeName,
                    }),
                }
            );

            if (res.ok) {
                showToast(
                    'success',
                    getTranslation('callwaiter'),
                    `${getTranslation('table')} ${request.tableno}: ${getTranslation('acknowledged')}`
                );
                setRequests((prev) => prev.filter((r) => r._id !== request._id));
            } else {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            }
        } catch (err) {
            console.log('Error acknowledging waiter request:', err);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setActingId(null);
        }
    };

    if (!requests || requests.length === 0) return null;

    return (
        <View style={styles.container}>
            {requests.map((item) => {
                const isActing = actingId === item._id;
                return (
                    <View key={item._id} style={styles.card}>
                        <View style={styles.leftCol}>
                            <View style={styles.bellPulseWrap}>
                                <MaterialIcons name="notifications-active" size={22} color="#D97706" />
                            </View>
                            <View style={styles.textWrap}>
                                <View style={styles.tableRow}>
                                    <Text style={styles.tableText}>
                                        {getTranslation('table')} {item.tableno}
                                    </Text>
                                </View>
                                <Text style={styles.reasonText} numberOfLines={1}>
                                    {item.reason || getTranslation('generalassistance')}
                                </Text>
                            </View>
                        </View>
                        <TouchableOpacity
                            style={[styles.ackBtn, isActing && styles.ackBtnDisabled]}
                            onPress={() => handleAcknowledge(item)}
                            disabled={isActing}
                            activeOpacity={0.8}
                        >
                            {isActing ? (
                                <ActivityIndicator size="small" color="#fff" />
                            ) : (
                                <>
                                    <MaterialIcons name="check" size={16} color="#fff" />
                                    <Text style={styles.ackBtnText}>{getTranslation('onmyway')}</Text>
                                </>
                            )}
                        </TouchableOpacity>
                    </View>
                );
            })}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        paddingHorizontal: 12,
        paddingTop: 8,
        paddingBottom: 4,
        backgroundColor: '#FFFBEB',
        borderBottomWidth: 1,
        borderBottomColor: '#FDE68A',
        gap: 8,
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#fff',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderWidth: 1.5,
        borderColor: '#F59E0B',
        shadowColor: '#F59E0B',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
        elevation: 3,
    },
    leftCol: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        marginRight: 10,
    },
    bellPulseWrap: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: '#FEF3C7',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },
    textWrap: {
        flex: 1,
    },
    tableRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    tableText: {
        fontSize: 15,
        fontWeight: '800',
        color: '#92400E',
    },
    reasonText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#78350F',
        marginTop: 2,
    },
    ackBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#D97706',
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 8,
        gap: 4,
    },
    ackBtnDisabled: {
        backgroundColor: '#9CA3AF',
    },
    ackBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#fff',
    },
});

export default WaiterCallAlertBanner;
