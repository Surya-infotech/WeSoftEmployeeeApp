import { View, ScrollView, StyleSheet } from 'react-native';
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';

const CheflistShimmer = () => {
  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollViewContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.employeesList}>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((index) => (
            <View key={index} style={styles.employeeCardShimmer}>
              <View style={styles.employeeInfo}>
                <ShimmerPlaceholder style={styles.employeeImageShimmer} autoRun={true} visible={false} />
                <View style={styles.employeeDetailsColumn}>
                  <ShimmerPlaceholder style={styles.employeeNameShimmer} autoRun={true} visible={false} />
                  <View style={styles.contactRow}>
                    <ShimmerPlaceholder style={styles.contactIconShimmer} autoRun={true} visible={false} />
                    <ShimmerPlaceholder style={styles.contactTextShimmer} autoRun={true} visible={false} />
                  </View>
                </View>
              </View>
              <ShimmerPlaceholder style={styles.radioButtonShimmer} autoRun={true} visible={false} />
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.buttonContainer}>
        <ShimmerPlaceholder style={styles.assignButtonShimmer} autoRun={true} visible={false} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f8f8',
  },
  scrollView: {
    flex: 1,
    marginLeft: 10,
    marginRight: 10,
    paddingTop: 12,
  },
  scrollViewContent: {
    flexGrow: 1,
  },
  employeesList: {
    width: '98%',
    marginLeft: '1%',
    marginRight: '1%',
    paddingBottom: 15,
  },
  buttonContainer: {
    paddingHorizontal: 10,
    paddingTop: 15,
    paddingBottom: 15,
    backgroundColor: '#f8f8f8',
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  assignButtonShimmer: {
    padding: 15,
    borderRadius: 12,
    marginTop: 10,
    height: 60,
    width: '100%',
  },
  employeeCardShimmer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 50,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
  },
  employeeInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  employeeImageShimmer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    marginRight: 16,
  },
  employeeDetailsColumn: {
    flex: 1,
    justifyContent: 'center',
  },
  employeeNameShimmer: {
    height: 18,
    width: '70%',
    borderRadius: 4,
    marginBottom: 8,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  contactIconShimmer: {
    width: 14,
    height: 14,
    borderRadius: 7,
    marginRight: 6,
  },
  contactTextShimmer: {
    height: 14,
    width: '50%',
    borderRadius: 4,
  },
  radioButtonShimmer: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
});

export default CheflistShimmer;