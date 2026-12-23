import { View, StyleSheet } from 'react-native';
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';

const ChartShimmer = ({ chartPeriod = 'week' }) => {
  return (
    <View style={styles.chartShimmerContainer}>
      {/* Chart title shimmer */}
      <ShimmerPlaceholder style={styles.chartTitleShimmer} autoRun={true} visible={false} />
      
      {/* Chart area shimmer */}
      <View style={styles.chartAreaShimmer}>
        {/* Y-axis labels shimmer */}
        <View style={styles.yAxisShimmer}>
          {[1, 2, 3, 4, 5].map((index) => (
            <ShimmerPlaceholder key={index} style={styles.yAxisLabelShimmer} autoRun={true} visible={false} />
          ))}
        </View>
        
        {/* Chart bars shimmer */}
        <View style={styles.chartBarsShimmer}>
          {chartPeriod === 'week' ? 
            [1, 2, 3, 4, 5, 6, 7].map((index) => (
              <ShimmerPlaceholder key={index} style={styles.chartBarShimmer} autoRun={true} visible={false} />
            )) :
            [1, 2, 3, 4, 5].map((index) => (
              <ShimmerPlaceholder key={index} style={styles.chartBarShimmer} autoRun={true} visible={false} />
            ))
          }
        </View>
      </View>
      
      {/* X-axis labels shimmer */}
      <View style={styles.xAxisShimmer}>
        {chartPeriod === 'week' ? 
          [1, 2, 3, 4, 5, 6, 7].map((index) => (
            <ShimmerPlaceholder key={index} style={styles.xAxisLabelShimmer} autoRun={true} visible={false} />
          )) :
          [1, 2, 3, 4, 5].map((index) => (
            <ShimmerPlaceholder key={index} style={styles.xAxisLabelShimmer} autoRun={true} visible={false} />
          ))
        }
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  chartShimmerContainer: {
    width: 360,
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartTitleShimmer: {
    width: 120,
    height: 16,
    borderRadius: 4,
    marginBottom: 20,
  },
  chartAreaShimmer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 160,
    width: 320,
  },
  yAxisShimmer: {
    width: 30,
    height: 160,
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  yAxisLabelShimmer: {
    width: 20,
    height: 12,
    borderRadius: 2,
  },
  chartBarsShimmer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    flex: 1,
    height: 160,
    paddingHorizontal: 10,
  },
  chartBarShimmer: {
    width: 25,
    height: 80,
    borderRadius: 4,
  },
  xAxisShimmer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: 320,
    marginTop: 10,
    paddingHorizontal: 30,
  },
  xAxisLabelShimmer: {
    width: 30,
    height: 12,
    borderRadius: 2,
  },
});

export default ChartShimmer;
