import { View, StyleSheet } from 'react-native';
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';

const OrderChefShimmer = () => {
  return (
    <View>
      {/* Cards shimmer */}
      {[1, 2, 3].map((index) => (
        <View key={index} style={styles.cardShimmer}>
          {/* KOT Header */}
          <ShimmerPlaceholder style={styles.kotHeaderShimmer} autoRun={true} visible={false} />

          {/* Items shimmer */}
          <View style={styles.itemsContainer}>
            <View style={styles.itemShimmer}>
              {/* Item Header with dot, name, quantity and status */}
              <View style={styles.itemHeaderShimmer}>
                <View style={styles.itemInfoShimmer}>
                  <View style={styles.itemNameRowShimmer}>
                    <ShimmerPlaceholder style={styles.itemTypeDotShimmer} autoRun={true} visible={false} />
                    <ShimmerPlaceholder style={styles.itemNameShimmer} autoRun={true} visible={false} />
                  </View>
                  <ShimmerPlaceholder style={styles.itemQuantityShimmer} autoRun={true} visible={false} />
                </View>
                <ShimmerPlaceholder style={styles.itemStatusShimmer} autoRun={true} visible={false} />
              </View>

              {/* Addons shimmer */}
              <View style={styles.addonsContainerShimmer}>
                <ShimmerPlaceholder style={styles.addonHeaderShimmer} autoRun={true} visible={false} />
                <View style={styles.addonsListShimmer}>
                  <ShimmerPlaceholder style={styles.addonItemShimmer} autoRun={true} visible={false} />
                  <ShimmerPlaceholder style={styles.addonItemShimmer} autoRun={true} visible={false} />
                </View>
              </View>

              {/* Special instructions shimmer */}
              <View style={styles.instructionContainerShimmer}>
                <ShimmerPlaceholder style={styles.instructionIconShimmer} autoRun={true} visible={false} />
                <View style={styles.instructionContentShimmer}>
                  <ShimmerPlaceholder style={styles.instructionLabelShimmer} autoRun={true} visible={false} />
                  <ShimmerPlaceholder style={styles.instructionTextShimmer} autoRun={true} visible={false} />
                </View>
              </View>

              {/* Action button shimmer */}
              <View style={styles.buttonRowShimmer}>
                <ShimmerPlaceholder style={styles.actionButtonShimmer} autoRun={true} visible={false} />
              </View>
            </View>

            <View style={styles.itemShimmer}>
              {/* Item Header with dot, name, quantity and status */}
              <View style={styles.itemHeaderShimmer}>
                <View style={styles.itemInfoShimmer}>
                  <View style={styles.itemNameRowShimmer}>
                    <ShimmerPlaceholder style={styles.itemTypeDotShimmer} autoRun={true} visible={false} />
                    <ShimmerPlaceholder style={styles.itemNameShimmer} autoRun={true} visible={false} />
                  </View>
                  <ShimmerPlaceholder style={styles.itemQuantityShimmer} autoRun={true} visible={false} />
                </View>
                <ShimmerPlaceholder style={styles.itemStatusShimmer} autoRun={true} visible={false} />
              </View>

              {/* Action button shimmer */}
              <View style={styles.buttonRowShimmer}>
                <ShimmerPlaceholder style={styles.actionButtonShimmer} autoRun={true} visible={false} />
              </View>
            </View>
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
    padding: 15,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 6,
  },
  kotHeaderShimmer: {
    width: 120,
    height: 20,
    borderRadius: 4,
    marginBottom: 10,
  },
  itemsContainer: {
    marginTop: 10,
  },
  itemShimmer: {
    backgroundColor: '#F8F9FA',
    borderRadius: 12,
    padding: 15,
    marginBottom: 12,
    borderWidth: 3,
    borderColor: '#E0E0E0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  itemHeaderShimmer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  itemInfoShimmer: {
    flex: 1,
    marginRight: 10,
  },
  itemNameRowShimmer: {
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
    width: '70%',
    height: 16,
    borderRadius: 4,
  },
  itemQuantityShimmer: {
    width: '40%',
    height: 14,
    borderRadius: 4,
  },
  itemStatusShimmer: {
    width: 80,
    height: 24,
    borderRadius: 15,
  },
  addonsContainerShimmer: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E9ECEF',
  },
  addonHeaderShimmer: {
    width: 60,
    height: 14,
    borderRadius: 4,
    marginBottom: 8,
  },
  addonsListShimmer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  addonItemShimmer: {
    width: 80,
    height: 20,
    borderRadius: 12,
    marginRight: 6,
    marginBottom: 6,
  },
  instructionContainerShimmer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E9ECEF',
  },
  instructionIconShimmer: {
    width: 16,
    height: 16,
    borderRadius: 8,
    marginRight: 8,
    marginTop: 2,
  },
  instructionContentShimmer: {
    flex: 1,
  },
  instructionLabelShimmer: {
    width: 100,
    height: 12,
    borderRadius: 4,
    marginBottom: 4,
  },
  instructionTextShimmer: {
    width: '80%',
    height: 13,
    borderRadius: 4,
  },
  buttonRowShimmer: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    gap: 10,
    marginTop: 10,
  },
  actionButtonShimmer: {
    width: 120,
    height: 36,
    borderRadius: 8,
  },
});

export default OrderChefShimmer;
