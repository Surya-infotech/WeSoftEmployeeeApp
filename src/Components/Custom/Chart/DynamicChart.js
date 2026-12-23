import { View, StyleSheet } from 'react-native';
import { LineChart } from 'react-native-gifted-charts';
import ChartShimmer from '../Shimmer/HeadChef/ChartShimmer';

const DynamicChart = ({
  data = [],
  isLoading = false,
  chartPeriod = 'week',
  height = 180,
  width = 360,
  color = '#2E7D32',
  startFillColor = '#2E7D32',
  endFillColor = '#E8F5E9',
  startOpacity = 0.9,
  endOpacity = 0.2,
  initialSpacing = 14,
  noOfSections = 4,
  curved = false,
  areaChart = true,
  areaCurveType = 'monotone',
  curveType = 'monotone',
  isAnimated = true,
  animationDuration = 1000,
  spacing = 45,
  thickness = 6,
  hideYAxisText = false,
  hideRules = true,
  yAxisColor = 'transparent',
  xAxisColor = 'transparent',
  gradientColor = '#4ECDC4',
  rulesColor = '#E8F5E9',
  yAxisTextStyle = { color: '#2E7D32', fontSize: 10, fontWeight: 'bold' },
  xAxisLabelTextStyle = { color: '#2E7D32', fontSize: 10, fontWeight: 'bold' },
  textFontSize = 10,
  textColor = '#2E7D32',
  hideDataPoints = true,
  showDataPointLabel = false,
  dataPointsColor = '#2E7D32',
  dataPointsRadius = 7,
  dataPointsWidth = 4,
  rotateLabel = false,
  maxValue = 15,
  stepValue = 3,
  mostNegativeValue = 0,
  minValue = 0,
  yAxisLabelWidth = 30,
  yAxisLabelSuffix = '',
  yAxisLabelPrefix = '',
  formatYLabel = (value) => Math.round(value).toString(),
  showValuesAsTopLabel = true,
  topLabelTextStyle = { color: '#2E7D32', fontSize: 10 },
  dataPointLabelTextStyle = { color: '#2E7D32', fontSize: 9 },
  dataPointLabelWidth = 30,
  dataPointLabelShiftY = -20,
  dataPointLabelShiftX = 0,
  yAxisOffset = 0,
  adjustToWidth = true,
  overflowTop = 0,
  overflowBottom = 0,
  containerStyle = {},
  chartWrapperStyle = {},
}) => {
  // Dynamic spacing based on chart period
  const dynamicSpacing = chartPeriod === 'week' ? spacing : spacing + 19;
  const dynamicInitialSpacing = chartPeriod === 'week' ? initialSpacing : initialSpacing + 6;
  const dynamicXAxisFontSize = chartPeriod === 'week' ? 10 : 12;

  return (
    <View style={[styles.container, containerStyle]}>
      <View style={[styles.chartWrapper, chartWrapperStyle]}>
        {isLoading ? (
          <ChartShimmer chartPeriod={chartPeriod} />
        ) : (
          <LineChart
            data={data}
            height={height}
            width={width}
            color={color}
            startFillColor={startFillColor}
            endFillColor={endFillColor}
            startOpacity={startOpacity}
            endOpacity={endOpacity}
            initialSpacing={dynamicInitialSpacing}
            noOfSections={noOfSections}
            curved={curved}
            areaChart={areaChart}
            areaCurveType={areaCurveType}
            curveType={curveType}
            isAnimated={isAnimated}
            animationDuration={animationDuration}
            spacing={dynamicSpacing}
            thickness={thickness}
            hideYAxisText={hideYAxisText}
            hideRules={hideRules}
            yAxisColor={yAxisColor}
            xAxisColor={xAxisColor}
            gradientColor={gradientColor}
            rulesColor={rulesColor}
            yAxisTextStyle={yAxisTextStyle}
            xAxisLabelTextStyle={{ ...xAxisLabelTextStyle, fontSize: dynamicXAxisFontSize }}
            textFontSize={textFontSize}
            textColor={textColor}
            hideDataPoints={hideDataPoints}
            showDataPointLabel={showDataPointLabel}
            dataPointsColor={dataPointsColor}
            dataPointsRadius={dataPointsRadius}
            dataPointsWidth={dataPointsWidth}
            rotateLabel={rotateLabel}
            maxValue={maxValue}
            stepValue={stepValue}
            mostNegativeValue={mostNegativeValue}
            minValue={minValue}
            yAxisLabelWidth={yAxisLabelWidth}
            yAxisLabelSuffix={yAxisLabelSuffix}
            yAxisLabelPrefix={yAxisLabelPrefix}
            formatYLabel={formatYLabel}
            showValuesAsTopLabel={showValuesAsTopLabel}
            topLabelTextStyle={topLabelTextStyle}
            dataPointLabelTextStyle={dataPointLabelTextStyle}
            dataPointLabelWidth={dataPointLabelWidth}
            dataPointLabelShiftY={dataPointLabelShiftY}
            dataPointLabelShiftX={dataPointLabelShiftX}
            yAxisOffset={yAxisOffset}
            adjustToWidth={adjustToWidth}
            overflowTop={overflowTop}
            overflowBottom={overflowBottom}
          />
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    // backgroundColor: 'blue'
  },
  chartWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 5
  },
});

export default DynamicChart;
