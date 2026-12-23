import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import { useDateFormat } from '../../hooks/useDateFormat';
import theme from '../../styles/theme';

const getOrderStatusColor = (orderStatus) => {
    switch (orderStatus) {
        case 'Driver Assigned': return '#9C27B0';
        case 'On the Way': return '#2196F3';
        case 'Delivered': return '#4CAF50';
        default: return '#9E9E9E';
    }
};

const DeliveryOrderCard = ({ order, onPress }) => {
    const { getTranslation } = useTranslation();
    const { formatOrderDate } = useDateFormat();
    const statusColor = getOrderStatusColor(order.orderstatus);

    return (
        <TouchableOpacity style={styles.card} onPress={onPress} delayPressIn={0} activeOpacity={0.9}>
            <View style={[styles.cardAccent, { backgroundColor: statusColor }]} />
            <View style={styles.cardContent}>
                <View style={styles.cardHeader}>
                    <View style={styles.orderNoRow}>
                        <MaterialIcons name="receipt-long" size={20} color={theme.colors.primary} />
                        <Text style={styles.orderNo}>#{order.orderno}</Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: statusColor }]}>
                        <Text style={styles.statusBadgeText}>
                            {getTranslation(order.orderstatus)}
                        </Text>
                    </View>
                </View>

                {order.customername ? (
                    <View style={styles.infoRow}>
                        <MaterialIcons name="person" size={16} color={theme.colors.textLight} />
                        <Text style={styles.infoText}>{order.customername}</Text>
                    </View>
                ) : null}

                {order.locationdetails?.address ? (
                    <View style={styles.infoRow}>
                        <MaterialIcons name="location-on" size={16} color="#FF9800" />
                        <Text style={styles.infoText} numberOfLines={2}>
                            {[
                                order.locationdetails.address,
                                order.locationdetails.city,
                                order.locationdetails.state,
                                order.locationdetails.country,
                            ].filter(Boolean).join(', ')}
                            {order.locationdetails.postalcode ? ` - ${order.locationdetails.postalcode}` : ''}
                        </Text>
                    </View>
                ) : null}

                {order.createdAt ? (
                    <View style={styles.infoRow}>
                        <MaterialIcons name="access-time" size={16} color={theme.colors.textLight} />
                        <Text style={styles.infoText}>{formatOrderDate(order.createdAt)}</Text>
                    </View>
                ) : null}
            </View>
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    card: {
        backgroundColor: theme.colors.card || '#fff',
        borderRadius: 16,
        marginBottom: 12,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: theme.colors.borderLight || '#eee',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 6,
        elevation: 4,
        flexDirection: 'row',
    },
    cardAccent: {
        width: 5,
    },
    cardContent: {
        flex: 1,
        padding: 14,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    orderNoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    orderNo: {
        fontSize: 17,
        fontWeight: '700',
        color: theme.colors.textDark,
    },
    statusBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 20,
    },
    statusBadgeText: {
        color: '#fff',
        fontSize: 11,
        fontWeight: '700',
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 6,
        marginTop: 5,
    },
    infoText: {
        flex: 1,
        fontSize: 13,
        color: theme.colors.textLight,
        fontWeight: '500',
        lineHeight: 18,
    },
});

export default DeliveryOrderCard;
