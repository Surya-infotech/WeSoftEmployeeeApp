import { View, StyleSheet, ScrollView } from "react-native";
import ShimmerPlaceholder from "react-native-shimmer-placeholder";

const HomeShimmer = () => {
    return (
        <View style={styles.container}>
            {/* Tab row shimmer */}
            <View style={styles.tabContainer}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {[1, 2, 3, 4].map((index) => (
                        <View key={index} style={styles.tabButtonShimmer}>
                            <ShimmerPlaceholder style={styles.tabButtonPlaceholder} autoRun={true} visible={false} />
                        </View>
                    ))}
                </ScrollView>
            </View>

            {/* Table grid shimmer */}
            <View style={styles.tableSection}>
                <ScrollView
                    style={styles.tableList}
                    contentContainerStyle={styles.tableListContent}
                    showsVerticalScrollIndicator={false}
                >
                    <View style={styles.tableGrid}>
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((index) => (
                            <View key={index} style={styles.tableCardWrap}>
                                <View style={styles.tableCard}>
                                    <View style={styles.tableCardTop}>
                                        <ShimmerPlaceholder style={styles.tableIconShimmer} autoRun={true} visible={false} />
                                        <View style={styles.tableCardMain}>
                                            <ShimmerPlaceholder style={styles.tableNoShimmer} autoRun={true} visible={false} />
                                            <View style={styles.tableMetaRow}>
                                                <ShimmerPlaceholder style={styles.capacityBadgeShimmer} autoRun={true} visible={false} />
                                            </View>
                                        </View>
                                    </View>
                                    <View style={styles.availabilityRow}>
                                        <ShimmerPlaceholder style={styles.availabilityBadgeShimmer} autoRun={true} visible={false} />
                                    </View>
                                </View>
                            </View>
                        ))}
                    </View>
                </ScrollView>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    tabContainer: {
        flexDirection: "row",
        paddingVertical: 10,
        width: "96%",
        marginLeft: "2%",
        marginRight: "2%",
    },
    tabButtonShimmer: {
        paddingVertical: 10,
        paddingHorizontal: 15,
        marginHorizontal: 5,
        borderRadius: 20,
        overflow: "hidden",
    },
    tabButtonPlaceholder: {
        width: 90,
        height: 20,
        borderRadius: 10,
    },
    tableSection: {
        flex: 1,
        marginTop: 4,
        paddingHorizontal: 4,
    },
    tableList: {
        flex: 1,
    },
    tableListContent: {
        marginTop: 10,
        paddingBottom: 28,
        paddingHorizontal: 2,
    },
    tableGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
    },
    tableCardWrap: {
        width: "48.5%",
        marginBottom: 8,
        padding: 2,
    },
    tableCard: {
        backgroundColor: "#fff",
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: "#eee",
    },
    tableCardTop: {
        flexDirection: "row",
        alignItems: "center",
    },
    tableIconShimmer: {
        width: 48,
        height: 48,
        borderRadius: 14,
        marginRight: 14,
    },
    tableCardMain: {
        flex: 1,
    },
    tableNoShimmer: {
        width: 60,
        height: 22,
        borderRadius: 6,
        marginBottom: 8,
    },
    tableMetaRow: {
        flexDirection: "row",
        alignItems: "center",
    },
    capacityBadgeShimmer: {
        width: 50,
        height: 24,
        borderRadius: 8,
    },
    availabilityRow: {
        marginTop: 10,
    },
    availabilityBadgeShimmer: {
        width: "100%",
        height: 36,
        borderRadius: 10,
    },
});

export default HomeShimmer;