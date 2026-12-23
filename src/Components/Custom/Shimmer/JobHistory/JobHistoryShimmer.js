import { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import theme from '../../../../styles/theme';

const SHIMMER_COLORS = ['#E5E7EB', '#F3F4F6', '#E5E7EB'];

const ShimmerBlock = ({ style, shimmerStyle }) => (
    <Animated.View style={[style, shimmerStyle]}>
        <LinearGradient
            colors={SHIMMER_COLORS}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.shimmerGradient}
        />
    </Animated.View>
);

const JobHistoryShimmer = () => {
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
            {[...Array(5)].map((_, index) => (
                <View key={index} style={styles.shimmerCard}>
                    <ShimmerBlock style={styles.shimmerTopAccent} shimmerStyle={shimmerStyle} />
                    <View style={styles.shimmerCardBody}>
                        <View style={styles.shimmerCardHeader}>
                            <ShimmerBlock style={styles.shimmerIcon} shimmerStyle={shimmerStyle} />
                            <View style={styles.shimmerContent}>
                                <ShimmerBlock style={styles.shimmerTitle} shimmerStyle={shimmerStyle} />
                            </View>
                            <ShimmerBlock style={styles.shimmerBadge} shimmerStyle={shimmerStyle} />
                        </View>
                        <View style={styles.shimmerBusinessRow}>
                            <ShimmerBlock style={styles.shimmerStoreIcon} shimmerStyle={shimmerStyle} />
                            <View style={styles.shimmerBusinessTextCol}>
                                <ShimmerBlock style={styles.shimmerBusinessTitle} shimmerStyle={shimmerStyle} />
                                <ShimmerBlock style={styles.shimmerBranchTitle} shimmerStyle={shimmerStyle} />
                            </View>
                        </View>
                        <ShimmerBlock style={styles.shimmerDateRow} shimmerStyle={shimmerStyle} />
                    </View>
                </View>
            ))}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
        paddingHorizontal: 16,
        paddingTop: 20,
        paddingBottom: 24,
    },
    shimmerCard: {
        backgroundColor: theme.colors.card,
        marginBottom: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#F3F4F6',
        overflow: 'hidden',
        ...theme.shadows.medium,
    },
    shimmerTopAccent: {
        height: 4,
        width: '100%',
    },
    shimmerCardBody: {
        padding: 20,
        gap: 14,
    },
    shimmerCardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    shimmerIcon: {
        width: 42,
        height: 42,
        borderRadius: 12,
        marginRight: 12,
        overflow: 'hidden',
    },
    shimmerContent: {
        flex: 1,
        marginRight: 8,
    },
    shimmerTitle: {
        height: 18,
        width: '60%',
        borderRadius: 4,
        overflow: 'hidden',
    },
    shimmerBadge: {
        height: 26,
        width: 74,
        borderRadius: 20,
        overflow: 'hidden',
    },
    shimmerBusinessRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    shimmerStoreIcon: {
        width: 38,
        height: 38,
        borderRadius: theme.borderRadius.base,
        marginRight: theme.spacing.sm + 2,
        overflow: 'hidden',
    },
    shimmerBusinessTextCol: {
        flex: 1,
    },
    shimmerBusinessTitle: {
        height: 15,
        width: '70%',
        borderRadius: 4,
        marginBottom: 6,
        overflow: 'hidden',
    },
    shimmerBranchTitle: {
        height: 12,
        width: '50%',
        borderRadius: 4,
        overflow: 'hidden',
    },
    shimmerDateRow: {
        height: 14,
        width: '40%',
        borderRadius: 4,
        overflow: 'hidden',
    },
    shimmerGradient: {
        flex: 1,
    },
});

export default JobHistoryShimmer;