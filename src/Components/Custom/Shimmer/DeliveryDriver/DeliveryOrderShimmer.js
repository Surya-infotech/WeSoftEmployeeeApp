import { StyleSheet, View } from 'react-native';
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';
import theme from '../../../../styles/theme';

const DeliveryOrderShimmerCard = () => (
    <View style={styles.card}>
        <ShimmerPlaceholder style={styles.accent} autoRun visible={false} />
        <View style={styles.content}>
            <View style={styles.header}>
                <View style={styles.orderNoRow}>
                    <ShimmerPlaceholder style={styles.icon} autoRun visible={false} />
                    <ShimmerPlaceholder style={styles.orderNo} autoRun visible={false} />
                </View>
                <ShimmerPlaceholder style={styles.badge} autoRun visible={false} />
            </View>
            {[1, 2, 3].map((row) => (
                <View key={row} style={styles.infoRow}>
                    <ShimmerPlaceholder style={styles.icon} autoRun visible={false} />
                    <ShimmerPlaceholder style={styles.infoLine} autoRun visible={false} />
                </View>
            ))}
        </View>
    </View>
);

const DeliveryOrderShimmer = ({ count = 4 }) => (
    <View>
        {Array.from({ length: count }, (_, index) => (
            <DeliveryOrderShimmerCard key={index} />
        ))}
    </View>
);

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
        minHeight: 120,
    },
    accent: {
        width: 5,
        height: '100%',
    },
    content: {
        flex: 1,
        padding: 14,
    },
    header: {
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
    icon: {
        width: 20,
        height: 20,
        borderRadius: 10,
    },
    orderNo: {
        width: 90,
        height: 18,
        borderRadius: 6,
    },
    badge: {
        width: 88,
        height: 24,
        borderRadius: 20,
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 5,
    },
    infoLine: {
        flex: 1,
        height: 14,
        borderRadius: 6,
    },
});

export default DeliveryOrderShimmer;
