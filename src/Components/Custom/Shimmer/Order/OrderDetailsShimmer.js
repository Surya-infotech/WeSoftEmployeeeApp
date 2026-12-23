import { useEffect, useMemo, useRef } from 'react';
import {
    Animated,
    Easing,
    StyleSheet,
    useWindowDimensions,
    View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import theme from '../../../../styles/theme';

const ShimmerBox = ({ width, height, borderRadius = 8, style = {} }) => {
    const progress = useRef(new Animated.Value(0)).current;
    const span = Math.max(typeof width === 'number' ? width : 1, 1);

    const translateX = useMemo(
        () =>
            progress.interpolate({
                inputRange: [0, 1],
                outputRange: [-span, span],
            }),
        [progress, span]
    );

    useEffect(() => {
        const loop = Animated.loop(
            Animated.timing(progress, {
                toValue: 1,
                duration: 1500,
                easing: Easing.linear,
                useNativeDriver: true,
            })
        );
        loop.start();
        return () => loop.stop();
    }, [progress, span]);

    return (
        <View style={[styles.shimmerContainer, { width, height, borderRadius }, style]}>
            <Animated.View style={[styles.shimmer, { transform: [{ translateX }] }]}>
                <LinearGradient
                    colors={['transparent', 'rgba(255,255,255,0.4)', 'transparent']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.shimmerGradient}
                />
            </Animated.View>
        </View>
    );
};

const OrderDetailsShimmer = () => {
    const { width: windowWidth } = useWindowDimensions();
    const padX = theme.spacing.base * 2;
    const cardW = Math.max(0, windowWidth - padX);
    const innerW = Math.max(0, cardW - theme.spacing.base * 2);

    const pct = (p) => Math.max(1, Math.round(cardW * p));
    const pctInner = (p) => Math.max(1, Math.round(innerW * p));

    return (
        <View style={styles.container}>
            {/* Header Section */}
            <View style={styles.sectionContainer}>
                <ShimmerBox width={cardW} height={4} borderRadius={0} />

                <View style={styles.statusRow}>
                    <ShimmerBox width={120} height={32} borderRadius={16} />
                    <ShimmerBox width={80} height={32} borderRadius={16} />
                </View>

                <View style={styles.divider} />

                {/* Info Rows */}
                {[1, 2, 3, 4].map((item) => (
                    <View key={item} style={styles.infoRow}>
                        <ShimmerBox width={40} height={40} borderRadius={8} />
                        <ShimmerBox width={pct(0.7)} height={20} />
                    </View>
                ))}

                <View style={styles.divider} />

                <View style={styles.dateRow}>
                    <ShimmerBox width={18} height={18} borderRadius={9} />
                    <ShimmerBox width={150} height={18} />
                </View>
            </View>

            {/* KOT Details Section */}
            <ShimmerBox width={120} height={24} style={styles.sectionTitle} />

            <View style={styles.sectionContainer}>
                <ShimmerBox width={cardW} height={4} borderRadius={0} />

                <View style={styles.kotHeader}>
                    <ShimmerBox width={100} height={20} />
                    <ShimmerBox width={80} height={32} borderRadius={16} />
                </View>

                <View style={styles.kotTimeRow}>
                    <ShimmerBox width={120} height={16} />
                    <ShimmerBox width={36} height={36} borderRadius={18} />
                </View>

                <View style={styles.divider} />

                {/* KOT Items */}
                {[1, 2, 3].map((item) => (
                    <View key={item} style={styles.productContainer}>
                        <View style={styles.itemStatusRow}>
                            <ShimmerBox width={80} height={24} borderRadius={12} />
                            <ShimmerBox width={36} height={36} borderRadius={18} />
                        </View>

                        <View style={styles.productItem}>
                            <ShimmerBox width={pctInner(0.6)} height={18} />
                            <ShimmerBox width={pctInner(0.6)} height={16} />
                            <ShimmerBox width={80} height={18} />
                        </View>

                        {/* Addons */}
                        <View style={styles.addonsContainer}>
                            <View style={styles.addonItem}>
                                <ShimmerBox width={pctInner(0.7)} height={14} />
                                <ShimmerBox width={50} height={14} />
                            </View>
                        </View>

                        {/* Served Button */}
                        <ShimmerBox
                            width={pct(0.5)}
                            height={40}
                            borderRadius={8}
                            style={styles.servedButton}
                        />
                    </View>
                ))}

                {/* Complete KOT Button */}
                <ShimmerBox
                    width={pct(0.9)}
                    height={40}
                    borderRadius={8}
                    style={styles.completeButton}
                />
            </View>

            {/* Bill Details Section */}
            <ShimmerBox width={100} height={24} style={styles.sectionTitle} />

            <View style={styles.sectionContainer}>
                <ShimmerBox width={cardW} height={4} borderRadius={0} />

                <View style={styles.billDetailsContainer}>
                    <View style={styles.subtotalCard}>
                        <View style={styles.summaryRow}>
                            <ShimmerBox width={80} height={16} />
                            <ShimmerBox width={60} height={16} />
                        </View>
                    </View>

                    <View style={styles.taxesSection}>
                        <View style={styles.taxCard}>
                            <View style={styles.taxRow}>
                                <ShimmerBox width={pctInner(0.6)} height={16} />
                                <ShimmerBox width={50} height={16} />
                            </View>
                        </View>
                    </View>
                </View>

                <View style={styles.totalDivider} />

                <View style={styles.totalContainer}>
                    <View style={styles.finalTotalRow}>
                        <View style={styles.totalLabelContainer}>
                            <ShimmerBox width={24} height={24} borderRadius={12} />
                            <ShimmerBox width={100} height={20} />
                        </View>
                        <ShimmerBox width={80} height={24} />
                    </View>
                </View>
            </View>

            {/* Close Order Button */}
            <ShimmerBox width={cardW} height={50} borderRadius={8} style={styles.closeOrderButton} />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        paddingHorizontal: theme.spacing.base,
        paddingVertical: theme.spacing.md,
        backgroundColor: theme.colors.backgroundLight,
    },
    sectionContainer: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        marginBottom: theme.spacing.base,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        ...theme.shadows.large,
    },
    shimmerContainer: {
        backgroundColor: theme.colors.borderLight,
        overflow: 'hidden',
    },
    shimmer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
    },
    shimmerGradient: {
        flex: 1,
        width: '100%',
    },
    statusRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.base,
        paddingTop: theme.spacing.base,
        gap: theme.spacing.sm,
    },
    divider: {
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.borderLight,
        marginVertical: theme.spacing.sm,
        marginHorizontal: theme.spacing.base,
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        paddingHorizontal: theme.spacing.base,
        marginBottom: theme.spacing.sm,
    },
    dateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        paddingHorizontal: theme.spacing.base,
        paddingTop: theme.spacing.sm,
        paddingBottom: theme.spacing.base,
    },
    sectionTitle: {
        marginBottom: theme.spacing.sm,
        marginHorizontal: theme.spacing.xs,
    },
    kotHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.base,
        paddingTop: theme.spacing.base,
    },
    kotTimeRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.base,
        marginBottom: theme.spacing.sm,
    },
    productContainer: {
        marginBottom: theme.spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.borderLight,
        paddingBottom: theme.spacing.sm,
        paddingHorizontal: theme.spacing.base,
    },
    itemStatusRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        marginBottom: 10,
        marginRight: 5,
        gap: theme.spacing.xs,
    },
    productItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: theme.spacing.xs,
        gap: theme.spacing.sm,
    },
    addonsContainer: {
        marginLeft: theme.spacing.md,
        marginTop: theme.spacing.xs,
        paddingLeft: theme.spacing.sm,
        borderLeftWidth: 2,
        borderLeftColor: theme.colors.borderLight,
    },
    addonItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: theme.spacing.xs,
        paddingVertical: theme.spacing.xs,
    },
    servedButton: {
        marginTop: theme.spacing.base,
        marginHorizontal: theme.spacing.base,
        alignSelf: 'center',
        marginBottom: theme.spacing.sm,
    },
    completeButton: {
        marginTop: theme.spacing.sm,
        marginHorizontal: theme.spacing.base,
        alignSelf: 'center',
        marginBottom: theme.spacing.lg,
    },
    billDetailsContainer: {
        paddingHorizontal: theme.spacing.base,
        paddingTop: theme.spacing.base,
        paddingBottom: theme.spacing.sm,
        gap: theme.spacing.sm,
    },
    subtotalCard: {
        backgroundColor: theme.colors.primary + '10',
        borderRadius: theme.borderRadius.base,
        padding: theme.spacing.sm,
        borderLeftWidth: 3,
        borderLeftColor: theme.colors.primary,
    },
    taxesSection: {
        gap: theme.spacing.sm,
    },
    taxCard: {
        backgroundColor: '#FFF5F5',
        borderRadius: theme.borderRadius.base,
        padding: theme.spacing.sm,
        borderLeftWidth: 3,
        borderLeftColor: '#FF6B6B',
    },
    taxRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    totalDivider: {
        height: 1.5,
        backgroundColor: theme.colors.borderLight,
        marginTop: theme.spacing.sm,
        marginBottom: theme.spacing.sm,
        marginHorizontal: theme.spacing.base,
    },
    totalContainer: {
        marginHorizontal: theme.spacing.base,
        marginBottom: theme.spacing.base,
        borderRadius: theme.borderRadius.lg,
        backgroundColor: theme.colors.success + '10',
        paddingHorizontal: theme.spacing.sm + 1,
        paddingVertical: theme.spacing.sm + 1,
        borderWidth: 2,
        borderColor: theme.colors.success + '40',
    },
    totalLabelContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm + 2,
    },
    finalTotalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    summaryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 6,
        paddingVertical: 4,
    },
    closeOrderButton: {
        marginBottom: 30,
    },
});

export default OrderDetailsShimmer;
