import { View, StyleSheet } from 'react-native';
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';

const KitchenShimmer = () => {
  return (
    <View >
      {/* Cards shimmer */}
      {[1, 2, 3].map((index) => (
        <View key={index} style={styles.cardShimmer}>
          {/* Card header with KOT title and order type badge */}
          <View style={styles.cardHeader}>
            <View style={styles.kotTitleContainer}>
              <ShimmerPlaceholder style={styles.cardTitleShimmer} autoRun={true} visible={false} />
              <ShimmerPlaceholder style={styles.orderTypeBadgeShimmer} autoRun={true} visible={false} />
            </View>
            <ShimmerPlaceholder style={styles.statusBadgeShimmer} autoRun={true} visible={false} />
          </View>

          {/* Card info rows */}
          <View style={styles.infoSection}>
            <View style={styles.infoRow}>
              <View style={styles.infoItem}>
                <ShimmerPlaceholder style={styles.iconShimmer} autoRun={true} visible={false} />
                <ShimmerPlaceholder style={styles.infoValueShimmer} autoRun={true} visible={false} />
              </View>
              <View style={styles.infoItem}>
                <ShimmerPlaceholder style={styles.iconShimmer} autoRun={true} visible={false} />
                <ShimmerPlaceholder style={styles.infoValueShimmer} autoRun={true} visible={false} />
              </View>
            </View>

            <View style={styles.infoRow}>
              <View style={styles.infoItem}>
                <ShimmerPlaceholder style={styles.iconShimmer} autoRun={true} visible={false} />
                <ShimmerPlaceholder style={styles.infoValueShimmer} autoRun={true} visible={false} />
              </View>
              <View style={styles.infoItem}>
                <ShimmerPlaceholder style={styles.iconShimmer} autoRun={true} visible={false} />
                <ShimmerPlaceholder style={styles.infoValueShimmer} autoRun={true} visible={false} />
              </View>
            </View>
          </View>

          {/* Items section */}
          <View style={styles.itemsSection}>
            <View style={styles.itemsHeaderContainer}>
              <ShimmerPlaceholder style={styles.itemsIconShimmer} autoRun={true} visible={false} />
              <ShimmerPlaceholder style={styles.itemsHeaderShimmer} autoRun={true} visible={false} />
            </View>

            {/* Item cards with colored borders */}
            <View style={[styles.itemCardShimmer]}>
              <View style={styles.itemHeader}>
                <View style={styles.itemInfo}>
                  <View style={styles.itemNameRow}>
                    <ShimmerPlaceholder style={styles.itemTypeDotShimmer} autoRun={true} visible={false} />
                    <ShimmerPlaceholder style={styles.itemNameShimmer} autoRun={true} visible={false} />
                  </View>
                  <ShimmerPlaceholder style={styles.itemQuantityShimmer} autoRun={true} visible={false} />
                </View>
                <ShimmerPlaceholder style={styles.itemStatusShimmer} autoRun={true} visible={false} />
              </View>
            </View>

            <View style={[styles.itemCardShimmer]}>
              <View style={styles.itemHeader}>
                <View style={styles.itemInfo}>
                  <View style={styles.itemNameRow}>
                    <ShimmerPlaceholder style={styles.itemTypeDotShimmer} autoRun={true} visible={false} />
                    <ShimmerPlaceholder style={styles.itemNameShimmer} autoRun={true} visible={false} />
                  </View>
                  <ShimmerPlaceholder style={styles.itemQuantityShimmer} autoRun={true} visible={false} />
                </View>
                <ShimmerPlaceholder style={styles.itemStatusShimmer} autoRun={true} visible={false} />
              </View>
            </View>
          </View>

          {/* Action buttons */}
          <View style={styles.buttonRow}>
            <ShimmerPlaceholder style={styles.actionButtonShimmer} autoRun={true} visible={false} />
            <ShimmerPlaceholder style={styles.actionButtonShimmer} autoRun={true} visible={false} />
          </View>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  cardShimmer: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#E8F4FD',
  },
  kotTitleContainer: {
    flex: 1,
  },
  cardTitleShimmer: {
    width: 120,
    height: 22,
    borderRadius: 4,
    marginBottom: 4,
  },
  orderTypeBadgeShimmer: {
    width: 80,
    height: 24,
    borderRadius: 16,
    marginTop: 6,
  },
  statusBadgeShimmer: {
    width: 100,
    height: 30,
    borderRadius: 20,
  },
  infoSection: {
    marginBottom: 15,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  infoItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 10,
  },
  iconShimmer: {
    width: 18,
    height: 18,
    borderRadius: 9,
    marginRight: 8,
  },
  infoValueShimmer: {
    width: 80,
    height: 14,
    borderRadius: 4,
  },
  itemsSection: {
    marginTop: 15,
    borderTopWidth: 1,
    borderTopColor: '#E8F4FD',
    paddingTop: 15,
  },
  itemsHeaderContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },
  itemsIconShimmer: {
    width: 20,
    height: 20,
    borderRadius: 10,
    marginRight: 8,
  },
  itemsHeaderShimmer: {
    width: 100,
    height: 18,
    borderRadius: 4,
  },
  itemCardShimmer: {
    backgroundColor: '#F8F9FA',
    borderRadius: 12,
    padding: 15,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  itemInfo: {
    flex: 1,
    marginRight: 10,
  },
  itemNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  itemTypeDotShimmer: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 8,
    marginTop: 2,
  },
  itemNameShimmer: {
    width: 120,
    height: 16,
    borderRadius: 4,
    flex: 1,
  },
  itemQuantityShimmer: {
    width: 60,
    height: 14,
    borderRadius: 4,
  },
  itemStatusShimmer: {
    width: 80,
    height: 24,
    borderRadius: 15,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 15,
  },
  actionButtonShimmer: {
    flex: 1,
    height: 40,
    borderRadius: 8,
  },
});

export default KitchenShimmer;