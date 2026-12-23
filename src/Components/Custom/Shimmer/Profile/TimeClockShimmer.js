import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import theme from '../../../../styles/theme';

const SHIMMER_COLORS = ['#E5E7EB', '#F3F4F6', '#E5E7EB'];

const ShimmerBlock = ({ style, shimmerStyle }) => (
    <Animated.View style={[styles.blockBase, style, shimmerStyle]}>
        <LinearGradient
            colors={SHIMMER_COLORS}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.gradientFill}
        />
    </Animated.View>
);

const TimeClockShimmer = () => {
    const shimmerAnimation = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const shimmer = Animated.loop(
            Animated.sequence([
                Animated.timing(shimmerAnimation, {
                    toValue: 1,
                    duration: 1000,
                    useNativeDriver: true,
                }),
                Animated.timing(shimmerAnimation, {
                    toValue: 0,
                    duration: 1000,
                    useNativeDriver: true,
                }),
            ])
        );
        shimmer.start();
        return () => shimmer.stop();
    }, [shimmerAnimation]);

    const shimmerStyle = {
        opacity: shimmerAnimation.interpolate({
            inputRange: [0, 1],
            outputRange: [0.35, 0.75],
        }),
    };

    return (
        <View style={styles.container}>
            {/* Live Shift Card Shimmer */}
            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    <ShimmerBlock style={styles.iconBox} shimmerStyle={shimmerStyle} />
                    <View style={styles.headerTextCol}>
                        <ShimmerBlock style={styles.titleLine} shimmerStyle={shimmerStyle} />
                        <ShimmerBlock style={styles.subtitleLine} shimmerStyle={shimmerStyle} />
                    </View>
                    <ShimmerBlock style={styles.badgePill} shimmerStyle={shimmerStyle} />
                </View>

                <View style={styles.metricsRow}>
                    <ShimmerBlock style={styles.metricTile} shimmerStyle={shimmerStyle} />
                    <ShimmerBlock style={styles.metricTile} shimmerStyle={shimmerStyle} />
                    <ShimmerBlock style={styles.metricTile} shimmerStyle={shimmerStyle} />
                </View>

                <ShimmerBlock style={styles.buttonBar} shimmerStyle={shimmerStyle} />
            </View>

            {/* Weekly Summary Card Shimmer */}
            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    <ShimmerBlock style={styles.iconBox} shimmerStyle={shimmerStyle} />
                    <View style={styles.headerTextCol}>
                        <ShimmerBlock style={styles.sectionTitleLine} shimmerStyle={shimmerStyle} />
                    </View>
                </View>

                <View style={styles.metricsRow}>
                    <ShimmerBlock style={styles.metricTile} shimmerStyle={shimmerStyle} />
                    <ShimmerBlock style={styles.metricTile} shimmerStyle={shimmerStyle} />
                    <ShimmerBlock style={styles.metricTile} shimmerStyle={shimmerStyle} />
                </View>

                {[0, 1, 2].map((idx) => (
                    <View key={idx} style={styles.historyRow}>
                        <View style={styles.historyLeft}>
                            <ShimmerBlock style={styles.historyDateLine} shimmerStyle={shimmerStyle} />
                            <ShimmerBlock style={styles.historyTimeLine} shimmerStyle={shimmerStyle} />
                        </View>
                        <View style={styles.historyRight}>
                            <ShimmerBlock style={styles.historyHourLine} shimmerStyle={shimmerStyle} />
                            <ShimmerBlock style={styles.historyStatusLine} shimmerStyle={shimmerStyle} />
                        </View>
                    </View>
                ))}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        paddingHorizontal: 16,
        paddingTop: 20,
        paddingBottom: 20,
        gap: 16,
    },
    card: {
        backgroundColor: theme.colors.card,
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        borderColor: '#F3F4F6',
        ...theme.shadows.medium,
        gap: 16,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    iconBox: {
        width: 42,
        height: 42,
        borderRadius: 12,
        marginRight: 12,
    },
    headerTextCol: {
        flex: 1,
        gap: 6,
    },
    titleLine: {
        width: '55%',
        height: 18,
        borderRadius: 6,
    },
    subtitleLine: {
        width: '40%',
        height: 13,
        borderRadius: 5,
    },
    sectionTitleLine: {
        width: '65%',
        height: 18,
        borderRadius: 6,
    },
    badgePill: {
        width: 84,
        height: 28,
        borderRadius: 20,
    },
    metricsRow: {
        flexDirection: 'row',
        gap: 10,
    },
    metricTile: {
        flex: 1,
        height: 64,
        borderRadius: 12,
    },
    buttonBar: {
        height: 48,
        borderRadius: 14,
    },
    historyRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 12,
        borderRadius: 12,
        backgroundColor: '#F9FAFB',
    },
    historyLeft: {
        flex: 1,
        gap: 6,
    },
    historyDateLine: {
        width: '42%',
        height: 14,
        borderRadius: 5,
    },
    historyTimeLine: {
        width: '55%',
        height: 12,
        borderRadius: 4,
    },
    historyRight: {
        alignItems: 'flex-end',
        gap: 6,
    },
    historyHourLine: {
        width: 56,
        height: 14,
        borderRadius: 5,
    },
    historyStatusLine: {
        width: 68,
        height: 20,
        borderRadius: 10,
    },
    blockBase: {
        overflow: 'hidden',
        backgroundColor: '#E5E7EB',
    },
    gradientFill: {
        flex: 1,
    },
});

export default TimeClockShimmer;
