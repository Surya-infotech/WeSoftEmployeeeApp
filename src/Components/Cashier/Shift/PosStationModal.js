import {
    Modal,
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    FlatList,
} from 'react-native';
import { BlurView } from 'expo-blur';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import theme from '../../../styles/theme';
import { useTranslation } from '../../../context/translation';
import { useShift } from '../../../context/ShiftContext';
import AppToast from '../../Custom/AppToast';

const PosStationModal = ({ visible, onClose }) => {
    const { getTranslation } = useTranslation();
    const { stations, selectedStationId, setSelectedStationId } = useShift();

    const handleSelectStation = async (stId) => {
        await setSelectedStationId(stId);
        onClose();
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.overlay}>
                {visible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
                <View style={styles.card}>
                    {/* Header */}
                    <View style={styles.header}>
                        <View style={styles.headerLeft}>
                            <View style={[styles.iconCircle, styles.stationIconCircle]}>
                                <MaterialIcons name="storefront" size={22} color="#fff" />
                            </View>
                            <View>
                                <Text style={styles.title}>
                                    {getTranslation('selectposstation')}
                                </Text>
                                <Text style={styles.subtitle}>
                                    {getTranslation('choosestationtocashier')}
                                </Text>
                            </View>
                        </View>
                        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                            <MaterialIcons name="close" size={20} color="#6B7280" />
                        </TouchableOpacity>
                    </View>

                    {/* Stations List */}
                    <View style={styles.body}>
                        {stations.length === 0 ? (
                            <View style={styles.emptyBox}>
                                <Text style={styles.emptyText}>
                                    {getTranslation('noposstationsconfigured')}
                                </Text>
                            </View>
                        ) : (
                            <FlatList
                                data={stations}
                                keyExtractor={(item) => String(item.posstationid ?? item._id)}
                                showsVerticalScrollIndicator={false}
                                renderItem={({ item }) => {
                                    const stId = String(item.posstationid ?? item._id);
                                    const isSelected = stId === String(selectedStationId);
                                    return (
                                        <TouchableOpacity
                                            style={[styles.stationItem, isSelected && styles.stationItemSelected]}
                                            onPress={() => handleSelectStation(stId)}
                                        >
                                            <View style={styles.stationInfo}>
                                                <MaterialIcons
                                                    name="point-of-sale"
                                                    size={22}
                                                    color={isSelected ? theme.colors.primary : '#6B7280'}
                                                />
                                                <View>
                                                    <Text style={[styles.stationName, isSelected && styles.stationNameSelected]}>
                                                        {item.posstationname}
                                                        {item.stationcode ? ` [${item.stationcode}]` : ''}
                                                    </Text>
                                                    <Text style={styles.stationSub}>
                                                        {item.activeShift
                                                            ? `${getTranslation('shift')} #${item.activeShift.shiftNo} ${getTranslation('open')}`
                                                            : (getTranslation('noshiftactive'))}
                                                    </Text>
                                                </View>
                                            </View>
                                            {isSelected && (
                                                <MaterialIcons name="check-circle" size={20} color={theme.colors.primary} />
                                            )}
                                        </TouchableOpacity>
                                    );
                                }}
                            />
                        )}
                    </View>

                    {/* Footer */}
                    <View style={styles.footer}>
                        <TouchableOpacity style={styles.closeBtnFooter} onPress={onClose}>
                            <Text style={styles.closeBtnText}>{getTranslation('cancel')}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
            <AppToast isInsideModal={true} />
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.45)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    card: {
        width: '100%',
        maxWidth: 440,
        backgroundColor: '#fff',
        borderRadius: 24,
        overflow: 'hidden',
        maxHeight: '85%',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.35,
        shadowRadius: 20,
        elevation: 15,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#F3F4F6',
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    iconCircle: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    stationIconCircle: {
        backgroundColor: theme.colors.primary,
    },
    title: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1a1a1a',
    },
    subtitle: {
        fontSize: 12,
        color: '#666',
        marginTop: 2,
    },
    closeBtn: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: '#F3F4F6',
        alignItems: 'center',
        justifyContent: 'center',
    },
    body: {
        padding: 16,
        maxHeight: 380,
    },
    emptyBox: {
        paddingVertical: 30,
        alignItems: 'center',
    },
    emptyText: {
        fontSize: 13,
        color: '#9CA3AF',
        textAlign: 'center',
    },
    stationItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 12,
        borderRadius: 10,
        borderWidth: 1.5,
        borderColor: '#E5E7EB',
        backgroundColor: '#F9FAFB',
        marginBottom: 8,
    },
    stationItemSelected: {
        borderColor: theme.colors.primary,
        backgroundColor: '#F0FDF4',
    },
    stationInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
    },
    stationName: {
        fontSize: 14,
        fontWeight: '600',
        color: '#1F2937',
    },
    stationNameSelected: {
        color: theme.colors.primary,
        fontWeight: '700',
    },
    stationSub: {
        fontSize: 11,
        color: '#6B7280',
        marginTop: 2,
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        paddingHorizontal: 20,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderTopColor: '#f0f0f0',
        backgroundColor: '#fff',
    },
    closeBtnFooter: {
        paddingVertical: 10,
        paddingHorizontal: 18,
        borderRadius: 14,
        backgroundColor: '#F3F4F6',
        borderWidth: 1.5,
        borderColor: '#E5E7EB',
    },
    closeBtnText: {
        fontSize: 13.5,
        color: '#374151',
        fontWeight: '700',
    },
});

export default PosStationModal;
