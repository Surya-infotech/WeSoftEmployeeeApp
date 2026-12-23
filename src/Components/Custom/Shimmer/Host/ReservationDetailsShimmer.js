import { View, StyleSheet, ScrollView } from "react-native";
import ShimmerPlaceholder from "react-native-shimmer-placeholder";
import theme from "../../../../styles/theme";

const spacing = theme.spacing ?? { lg: 20, md: 12, sm: 8, base: 16, xs: 4 };
const radius = theme.borderRadius ?? { xl: 16, lg: 12, base: 10 };

const ReservationDetailsShimmer = () => {
    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Header Card - same structure as ReservationDetails */}
            <View style={styles.headerCard}>
                <ShimmerPlaceholder style={styles.cardTopAccent} autoRun visible={false} />
                <View style={styles.headerTop}>
                    <View style={styles.guestInfo}>
                        <ShimmerPlaceholder style={styles.guestIconShimmer} autoRun visible={false} />
                        <View style={styles.guestTextContainer}>
                            <ShimmerPlaceholder style={styles.guestNameShimmer} autoRun visible={false} />
                            <ShimmerPlaceholder style={styles.guestPhoneShimmer} autoRun visible={false} />
                        </View>
                    </View>
                    <ShimmerPlaceholder style={styles.statusBadgeShimmer} autoRun visible={false} />
                </View>
                <View style={styles.detailDivider} />
                <View style={styles.bookingRefContainer}>
                    <View style={styles.bookingRefRow}>
                        <ShimmerPlaceholder style={styles.bookingIconShimmer} autoRun visible={false} />
                        <ShimmerPlaceholder style={styles.bookingLabelShimmer} autoRun visible={false} />
                    </View>
                    <ShimmerPlaceholder style={styles.bookingValueShimmer} autoRun visible={false} />
                </View>
            </View>

            {/* Reservation Details Card */}
            <View style={styles.card}>
                <View style={styles.cardTitleRow}>
                    <ShimmerPlaceholder style={styles.cardTitleIconShimmer} autoRun visible={false} />
                    <ShimmerPlaceholder style={styles.cardTitleShimmer} autoRun visible={false} />
                </View>

                {/* Time + Date row */}
                <View style={styles.pairedRow}>
                    <View style={[styles.detailRow, styles.detailRowPaired]}>
                        <ShimmerPlaceholder style={styles.detailIconShimmer} autoRun visible={false} />
                        <ShimmerPlaceholder style={styles.detailValueShimmer} autoRun visible={false} />
                    </View>
                    <View style={[styles.detailRow, styles.detailRowPaired]}>
                        <ShimmerPlaceholder style={styles.detailIconShimmer} autoRun visible={false} />
                        <ShimmerPlaceholder style={styles.detailValueShimmer} autoRun visible={false} />
                    </View>
                </View>

                {/* Area + Table row */}
                <View style={styles.pairedRow}>
                    <View style={[styles.detailRow, styles.detailRowPaired]}>
                        <ShimmerPlaceholder style={styles.detailIconShimmer} autoRun visible={false} />
                        <ShimmerPlaceholder style={styles.detailValueShimmer} autoRun visible={false} />
                    </View>
                    <View style={[styles.detailRow, styles.detailRowPaired]}>
                        <ShimmerPlaceholder style={styles.detailIconShimmer} autoRun visible={false} />
                        <ShimmerPlaceholder style={styles.detailValueShimmer} autoRun visible={false} />
                    </View>
                </View>

                <View style={styles.detailDivider} />

                {/* Guest row */}
                <View style={styles.detailRow}>
                    <ShimmerPlaceholder style={styles.detailIconShimmer} autoRun visible={false} />
                    <ShimmerPlaceholder style={styles.detailValueShimmer} autoRun visible={false} />
                </View>
            </View>

            {/* Optional notes card placeholder */}
            <View style={styles.card}>
                <View style={styles.cardTitleRow}>
                    <ShimmerPlaceholder style={styles.cardTitleIconShimmer} autoRun visible={false} />
                    <ShimmerPlaceholder style={styles.notesTitleShimmer} autoRun visible={false} />
                </View>
                <View style={styles.notesContainer}>
                    <ShimmerPlaceholder style={styles.notesIconShimmer} autoRun visible={false} />
                    <ShimmerPlaceholder style={styles.notesTextShimmer} autoRun visible={false} />
                </View>
            </View>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    scrollContent: {
        paddingBottom: 32,
    },
    headerCard: {
        backgroundColor: "#fff",
        margin: spacing.lg,
        marginBottom: spacing.md,
        borderRadius: radius.xl,
        padding: spacing.lg,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
        overflow: "hidden",
    },
    cardTopAccent: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: 4,
        borderRadius: 0,
    },
    headerTop: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "flex-start",
        marginBottom: spacing.md,
    },
    guestInfo: {
        flexDirection: "row",
        alignItems: "flex-start",
        flex: 1,
        marginRight: spacing.md,
    },
    guestIconShimmer: {
        width: 48,
        height: 48,
        borderRadius: radius.lg,
        marginRight: spacing.md,
    },
    guestTextContainer: {
        flex: 1,
    },
    guestNameShimmer: {
        width: "75%",
        height: 18,
        borderRadius: 6,
        marginBottom: spacing.xs,
    },
    guestPhoneShimmer: {
        width: "50%",
        height: 14,
        borderRadius: 6,
    },
    statusBadgeShimmer: {
        width: 80,
        height: 32,
        borderRadius: radius.lg,
    },
    detailDivider: {
        height: 1,
        backgroundColor: theme.colors.borderLight,
        marginVertical: spacing.md,
    },
    bookingRefContainer: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: `${theme.colors.primary}08`,
        padding: spacing.md,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: `${theme.colors.primary}20`,
    },
    bookingRefRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
    },
    bookingIconShimmer: {
        width: 20,
        height: 20,
        borderRadius: 4,
    },
    bookingLabelShimmer: {
        width: 100,
        height: 14,
        borderRadius: 6,
    },
    bookingValueShimmer: {
        width: 70,
        height: 18,
        borderRadius: 6,
    },
    card: {
        backgroundColor: "#fff",
        marginHorizontal: spacing.lg,
        marginBottom: spacing.md,
        borderRadius: radius.xl,
        padding: spacing.lg,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    cardTitleRow: {
        flexDirection: "row",
        alignItems: "center",
        marginBottom: spacing.lg,
        gap: spacing.sm,
    },
    cardTitleIconShimmer: {
        width: 22,
        height: 22,
        borderRadius: 6,
    },
    cardTitleShimmer: {
        width: 160,
        height: 16,
        borderRadius: 6,
    },
    notesTitleShimmer: {
        width: 120,
        height: 16,
        borderRadius: 6,
    },
    pairedRow: {
        flexDirection: "row",
        marginBottom: spacing.md,
        gap: spacing.md,
    },
    detailRow: {
        flexDirection: "row",
        alignItems: "center",
        marginBottom: spacing.md,
    },
    detailRowPaired: {
        flex: 1,
        marginBottom: 0,
    },
    detailIconShimmer: {
        width: 40,
        height: 40,
        borderRadius: radius.base,
        marginRight: spacing.md,
    },
    detailValueShimmer: {
        flex: 1,
        height: 14,
        borderRadius: 6,
    },
    notesContainer: {
        flexDirection: "row",
        alignItems: "flex-start",
        backgroundColor: "#F9FAFB",
        padding: spacing.md,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: "#F3F4F6",
    },
    notesIconShimmer: {
        width: 36,
        height: 36,
        borderRadius: radius.base,
        marginRight: spacing.md,
    },
    notesTextShimmer: {
        flex: 1,
        height: 40,
        borderRadius: 6,
    },
});

export default ReservationDetailsShimmer;
