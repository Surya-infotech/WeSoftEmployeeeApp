import { useEffect, useRef } from 'react';
import { TouchableOpacity, View, Text, StyleSheet, Animated } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import theme from '../../../styles/theme';
import { formatPrice } from '../../../utils/currencyFormatter';
import { useTranslation } from '../../../context/translation';
import { useDateFormat } from '../../../hooks/useDateFormat';
import { getOrderStatusColor, getOrderStatusIcon, getPaymentStatusColor, getPaymentStatusIcon, getOrderTypeIcon, getOrderTypeBackgroundColor } from '../../../utils/statusUtils';

const OrderCard = ({ item, onPress, customStyles = {}, showPaymentStatus = true, showDate = true, showTotal = true, showOrderType = true, shimmer = false }) => {
    const { getTranslation } = useTranslation();
    const { formatOrderDate } = useDateFormat();

    const shimmerAnimatedValue = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (shimmer) {
            Animated.loop(
                Animated.timing(shimmerAnimatedValue, {
                    toValue: 1,
                    duration: 1000,
                    useNativeDriver: true,
                })
            ).start();
        }
    }, [shimmer]);

    const translateX = shimmerAnimatedValue.interpolate({
        inputRange: [0, 1],
        outputRange: [-200, 200],
    });

    if (shimmer) {
        return (
            <View style={[styles.orderCard, customStyles.card]}>
                <View style={styles.shimmerHeaderRow}>
                    <View style={styles.shimmerLine(150, 20)} />
                    <View style={styles.shimmerStatusWrapper}>
                        <View style={styles.shimmerIconPlaceholder} />
                        <View style={styles.shimmerLine(80, 16)} />
                    </View>
                </View>

                <View style={styles.shimmerDivider} />

                <View style={styles.shimmerIconTextRow}>
                    <View style={styles.shimmerIconPlaceholder} />
                    <View style={styles.shimmerLine(180, 16)} />
                </View>
                <View style={styles.shimmerIconTextRow}>
                    <View style={styles.shimmerIconPlaceholder} />
                    <View style={styles.shimmerLine(200, 16)} />
                </View>
                <View style={styles.shimmerIconTextRow}>
                    <View style={styles.shimmerIconPlaceholder} />
                    <View style={styles.shimmerLine(70, 16)} />
                </View>
                <View style={styles.shimmerIconTextRow}>
                    <View style={styles.shimmerIconPlaceholder} />
                    <View style={styles.shimmerLine(90, 16)} />
                </View>

                <View style={styles.shimmerDivider} />

                <View style={styles.shimmerPriceDateRow}>
                    <View style={styles.shimmerLine(120, 18)} />
                    <View style={styles.shimmerIconTextRow}>
                        <View style={styles.shimmerIconPlaceholder} />
                        <View style={styles.shimmerLine(150, 14)} />
                    </View>
                </View>


                <Animated.View
                    style={[
                        styles.shimmerOverlay,
                        { transform: [{ translateX }] },
                    ]}
                />
            </View>
        );
    }

    return (
        <TouchableOpacity style={[styles.orderCard, customStyles.card]} onPress={onPress} delayPressIn={0} activeOpacity={0.9}  >
            <LinearGradient
                colors={[theme.colors.gradientStart || theme.colors.primary, theme.colors.gradientEnd || theme.colors.primary]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.cardTopAccent}
            />

            <View style={styles.cardHeader}>
                <View style={styles.orderNumberSection}>
                    <View style={styles.orderIconBox}>
                        <MaterialIcons name="receipt-long" size={18} color={theme.colors.primary} />
                    </View>
                    <Text style={styles.orderNumber}>#{item.orderno}</Text>
                </View>

                <View style={[styles.statusBadge, { backgroundColor: getOrderStatusColor(item.orderstatus) }]}>
                    <MaterialIcons name={getOrderStatusIcon(item.orderstatus)} size={14} color="#fff" />
                    <Text style={styles.statusText}>{getTranslation(item.orderstatus)}</Text>
                </View>
            </View>

            <View style={[styles.detailsContainer, customStyles.detailsContainer]}>
                {item.customername && (
                    <View style={styles.detailRow}>
                        <LinearGradient colors={['#FF9F4320', '#FF9F4310']} style={styles.detailIconContainer}  >
                            <MaterialIcons name="person" size={18} color="#FF9F43" />
                        </LinearGradient>
                        <Text style={styles.detailValue}>{item.customername}</Text>
                    </View>
                )}

                {showOrderType && item.ordertype && (
                    <View style={styles.detailRow}>
                        <LinearGradient colors={[getOrderTypeBackgroundColor(item.ordertype) + '20', getOrderTypeBackgroundColor(item.ordertype) + '10']} style={styles.detailIconContainer}  >
                            <MaterialIcons name={getOrderTypeIcon(item.ordertype)} size={18} color={getOrderTypeBackgroundColor(item.ordertype)} />
                        </LinearGradient>
                        <Text style={styles.detailValue}>{getTranslation(item.ordertype)}</Text>
                    </View>
                )}
            </View>

            {showPaymentStatus && (
                <View style={styles.paymentDateRow}>
                    <View style={[styles.paymentBadge, { backgroundColor: getPaymentStatusColor(item.paymentstatus) }]}>
                        <MaterialIcons name={getPaymentStatusIcon(item.paymentstatus)} size={16} color="#fff" />
                        <Text style={styles.paymentBadgeText}>{getTranslation(item.paymentstatus)}</Text>
                    </View>

                    {showDate && (
                        <View style={styles.dateContainer}>
                            <MaterialIcons name="event" size={16} color={theme.colors.success} />
                            <Text style={styles.dateText}>{formatOrderDate(item.createdAt)}</Text>
                        </View>
                    )}
                </View>
            )}

            {showTotal && (
                <View style={styles.cardFooter}>
                    <LinearGradient
                        colors={[theme.colors.gradientStart ? theme.colors.gradientStart + '15' : theme.colors.primary + '15', theme.colors.gradientEnd ? theme.colors.gradientEnd + '10' : theme.colors.primary + '10']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.totalSection}
                    >
                        <MaterialIcons name="account-balance-wallet" size={20} color={theme.colors.success || theme.colors.primary} />
                        <Text style={styles.totalAmount}>
                            {formatPrice(item.totalprice, item.currencysymbol, item.currencyposition, item.thousandseparator, item.decimalseparator, item.decimal)}
                        </Text>
                    </LinearGradient>
                </View>
            )}

        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    orderCard: {
        backgroundColor: theme.colors.card || '#fff',
        borderRadius: 16,
        marginBottom: 12,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: theme.colors.borderLight || '#eee',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    cardTopAccent: {
        height: 4,
        width: '100%',
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 12,
    },
    orderNumberSection: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    orderIconBox: {
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: (theme.colors.primaryLight || theme.colors.primary) + '30',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: (theme.colors.primary || '#4CAF50') + '40',
    },
    orderNumber: {
        fontSize: 18,
        fontWeight: '800',
        color: theme.colors.textDark || '#1a1a1a',
        letterSpacing: -0.5,
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        gap: 6,
    },
    statusText: {
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 0.6,
        textTransform: 'uppercase',
        color: '#FFFFFF',
    },
    detailsContainer: {
        marginHorizontal: 16,
        marginBottom: 12,
        backgroundColor: theme.colors.backgroundLight || '#fafafa',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: theme.colors.borderLight || '#eee',
        gap: 10,
    },
    detailRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    detailIconContainer: {
        width: 36,
        height: 36,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    detailValue: {
        flex: 1,
        fontSize: 16,
        color: theme.colors.textDark || '#1a1a1a',
        fontWeight: '600',
        lineHeight: 22,
    },
    paymentDateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginHorizontal: 16,
        marginBottom: 12,
        gap: 8,
    },
    paymentBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        gap: 6,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 3,
        elevation: 3,
    },
    paymentBadgeText: {
        fontSize: 12,
        fontWeight: '800',
        color: '#FFFFFF',
        letterSpacing: 0.6,
        textTransform: 'uppercase',
    },
    dateContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: (theme.colors.primaryLight || theme.colors.primary) + '20',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: (theme.colors.primary || '#4CAF50') + '30',
    },
    dateText: {
        fontSize: 12,
        color: theme.colors.textDark || '#1a1a1a',
        fontWeight: '600',
    },
    cardFooter: {
        paddingHorizontal: 16,
        paddingBottom: 12,
    },
    totalSection: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: (theme.colors.success || theme.colors.primary) + '30',
        gap: 8,
    },
    totalAmount: {
        flex: 1,
        fontSize: 18,
        fontWeight: '800',
        color: theme.colors.success || theme.colors.primary,
        letterSpacing: -0.5,
        textAlign: 'right',
    },

    shimmerLine: (width, height) => ({
        width,
        height,
        backgroundColor: '#e0e0e0',
        borderRadius: 4,
        marginBottom: 8,
    }),
    shimmerIconPlaceholder: {
        width: 20,
        height: 20,
        backgroundColor: '#e0e0e0',
        borderRadius: 10,
        marginRight: 8,
    },
    shimmerDivider: {
        borderBottomWidth: 1,
        borderBottomColor: '#f0f0f0',
        marginVertical: 8,
    },
    shimmerOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(255,255,255,0.7)',
        opacity: 0.5,
        zIndex: 1,
    },
    shimmerHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
        paddingHorizontal: 16,
        paddingTop: 16,
    },
    shimmerStatusWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    shimmerIconTextRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 4,
        paddingHorizontal: 16,
    },
    shimmerPriceDateRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 8,
        paddingHorizontal: 16,
    },
});

export default OrderCard;