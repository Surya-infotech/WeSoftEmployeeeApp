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

const MyPayslipsShimmer = () => {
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
            {[0, 1, 2].map((idx) => (
                <View key={idx} style={styles.card}>
                    <ShimmerBlock style={styles.topAccent} shimmerStyle={shimmerStyle} />
                    <View style={styles.cardBody}>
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

                        <View style={styles.footerRow}>
                            <ShimmerBlock style={styles.footerRightPill} shimmerStyle={shimmerStyle} />
                        </View>
                    </View>
                </View>
            ))}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        paddingHorizontal: 16,
        paddingTop: 20,
        paddingBottom: 24,
        gap: 16,
    },
    card: {
        backgroundColor: theme.colors.card,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#F3F4F6',
        overflow: 'hidden',
        ...theme.shadows.medium,
    },
    topAccent: {
        height: 4,
        width: '100%',
    },
    cardBody: {
        padding: 20,
        gap: 14,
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
        height: 17,
        borderRadius: 6,
    },
    subtitleLine: {
        width: '45%',
        height: 13,
        borderRadius: 5,
    },
    badgePill: {
        width: 78,
        height: 26,
        borderRadius: 20,
    },
    metricsRow: {
        flexDirection: 'row',
        gap: 10,
    },
    metricTile: {
        flex: 1,
        height: 62,
        borderRadius: 12,
    },
    footerRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
    },
    footerRightPill: {
        width: '34%',
        height: 28,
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

export default MyPayslipsShimmer;
