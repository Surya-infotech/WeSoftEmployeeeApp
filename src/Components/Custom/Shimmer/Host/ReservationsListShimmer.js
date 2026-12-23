import { View, StyleSheet, ScrollView } from "react-native";
import ShimmerPlaceholder from "react-native-shimmer-placeholder";
import theme from "../../../../styles/theme";

const CARD_COUNT = 5;

const ReservationsListShimmer = () => {
    return (
        <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
        >
            {Array.from({ length: CARD_COUNT }).map((_, index) => (
                <View key={index} style={styles.card}>
                    <View style={styles.cardHeader}>
                        <View style={styles.cardHeaderLeft}>
                            <ShimmerPlaceholder style={styles.shimmerIconWrap} autoRun visible={false} />
                            <View style={styles.cardHeaderText}>
                                <ShimmerPlaceholder style={styles.shimmerTitle} autoRun visible={false} />
                                <ShimmerPlaceholder style={styles.shimmerPhone} autoRun visible={false} />
                            </View>
                        </View>
                        <View style={styles.cardHeaderBadges}>
                            <ShimmerPlaceholder style={styles.shimmerIdBadge} autoRun visible={false} />
                            <ShimmerPlaceholder style={styles.shimmerStatusBadge} autoRun visible={false} />
                        </View>
                    </View>
                    <View style={styles.dateTimeRow}>
                        <ShimmerPlaceholder style={styles.shimmerChip} autoRun visible={false} />
                        <ShimmerPlaceholder style={styles.shimmerChip} autoRun visible={false} />
                    </View>
                    <View style={styles.cardDivider} />
                    <View style={styles.cardDetails}>
                        <View style={[styles.cardRow, styles.cardRowLast]}>
                            <ShimmerPlaceholder style={styles.shimmerRowIcon} autoRun visible={false} />
                            <ShimmerPlaceholder style={styles.shimmerRowValue} autoRun visible={false} />
                        </View>
                        <View style={[styles.cardRow, styles.cardRowLast]}>
                            <ShimmerPlaceholder style={styles.shimmerRowIcon} autoRun visible={false} />
                            <ShimmerPlaceholder style={styles.shimmerRowValue} autoRun visible={false} />
                        </View>
                    </View>
                </View>
            ))}
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    list: {
        flex: 1,
        padding: 12,
    },
    listContent: {
        paddingBottom: 24,
    },
    card: {
        backgroundColor: "#ffffff",
        borderRadius: 18,
        padding: 0,
        marginBottom: 16,
        borderWidth: 1,
        borderLeftWidth: 5,
        borderLeftColor: theme.colors.primary,
        borderColor: theme.colors.borderLight,
        overflow: "hidden",
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 5,
    },
    cardHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 18,
        paddingTop: 16,
        paddingBottom: 14,
    },
    cardHeaderLeft: {
        flexDirection: "row",
        alignItems: "center",
        flex: 1,
        marginRight: 10,
    },
    cardHeaderText: {
        flex: 1,
    },
    cardHeaderBadges: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    shimmerIconWrap: {
        width: 48,
        height: 48,
        borderRadius: 14,
        marginRight: 14,
    },
    shimmerTitle: {
        width: "70%",
        height: 19,
        borderRadius: 6,
        marginBottom: 6,
    },
    shimmerPhone: {
        width: "50%",
        height: 14,
        borderRadius: 6,
    },
    shimmerIdBadge: {
        width: 56,
        height: 28,
        borderRadius: 10,
    },
    shimmerStatusBadge: {
        width: 72,
        height: 28,
        borderRadius: 10,
    },
    dateTimeRow: {
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 10,
        paddingHorizontal: 18,
        paddingVertical: 12,
    },
    shimmerChip: {
        width: 100,
        height: 36,
        borderRadius: 12,
    },
    cardDivider: {
        height: 1,
        backgroundColor: theme.colors.borderLight,
        marginHorizontal: 18,
    },
    cardDetails: {
        paddingHorizontal: 18,
        paddingTop: 12,
        paddingBottom: 16,
    },
    cardRow: {
        flexDirection: "row",
        alignItems: "center",
        marginBottom: 10,
    },
    cardRowLast: {
        marginBottom: 0,
    },
    shimmerRowIcon: {
        width: 36,
        height: 36,
        borderRadius: 10,
        marginRight: 12,
    },
    shimmerRowValue: {
        flex: 1,
        height: 14,
        borderRadius: 6,
    },
});

export default ReservationsListShimmer;
