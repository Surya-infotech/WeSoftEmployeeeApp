import { useState } from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { Dropdown } from 'react-native-element-dropdown';
import Icon from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import DynamicChart from './DynamicChart';

const DynamicChartContainer = ({
  title,
  data = [],
  isLoading = false,
  chartPeriod = 'week',
  onChartPeriodChange = () => { },
  dropdownData,
  // Chart props
  height = 180,
  width = 300,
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
  // Styling props
  containerStyle = {},
  chartContainerStyle = {},
  chartWrapperStyle = {},
  titleStyle = {},
  dropdownStyle = {},
  placeholderStyle = {},
  selectedTextStyle = {},
  iconStyle = {},
  dropdownListContainerStyle = {},
  itemTextStyle = {},
  itemContainerStyle = {},
  renderItemContainerStyle = {},
  renderItemTextStyle = {},
}) => {
  const { getTranslation } = useTranslation();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const chartTitle = title ?? getTranslation('performanceoverview');
  const defaultDropdownData = dropdownData ?? [
    { label: getTranslation('week'), value: 'week' },
    { label: getTranslation('month'), value: 'month' },
  ];

  return (
    <View style={[styles.container, containerStyle]}>
      <View style={styles.chartHeader}>
        <Text style={[styles.chartTitle, titleStyle]}>{chartTitle}</Text>
      </View>

      <View style={[styles.chartContainer, chartContainerStyle]}>
        <View style={styles.dropdownContainer}>
          <Dropdown
            data={defaultDropdownData}
            value={chartPeriod}
            onChange={(item) => onChartPeriodChange(item.value)}
            labelField="label"
            valueField="value"
            placeholder={getTranslation('selectperiod')}
            style={[styles.dropdown, dropdownStyle]}
            placeholderStyle={[styles.placeholderStyle, placeholderStyle]}
            selectedTextStyle={[styles.selectedTextStyle, selectedTextStyle]}
            iconStyle={[styles.iconStyle, iconStyle]}
            containerStyle={[styles.dropdownListContainer, dropdownListContainerStyle]}
            itemTextStyle={[styles.itemTextStyle, itemTextStyle]}
            activeColor="#E8F5E9"
            itemContainerStyle={[styles.itemContainerStyle, itemContainerStyle]}
            renderRightIcon={() => (
              <Icon
                name={isDropdownOpen ? "keyboard-arrow-up" : "keyboard-arrow-down"}
                size={20}
                color="#2E7D32"
              />
            )}
            onFocus={() => setIsDropdownOpen(true)}
            onBlur={() => setIsDropdownOpen(false)}
            renderItem={(item) => (
              <View style={[styles.renderItemContainer, renderItemContainerStyle]}>
                <Text style={[styles.renderItemText, renderItemTextStyle]}>{item.label}</Text>
              </View>
            )}
          />
        </View>

        <DynamicChart
          data={data}
          isLoading={isLoading}
          chartPeriod={chartPeriod}
          height={height}
          width={width}
          color={color}
          startFillColor={startFillColor}
          endFillColor={endFillColor}
          startOpacity={startOpacity}
          endOpacity={endOpacity}
          initialSpacing={initialSpacing}
          noOfSections={noOfSections}
          curved={curved}
          areaChart={areaChart}
          areaCurveType={areaCurveType}
          curveType={curveType}
          isAnimated={isAnimated}
          animationDuration={animationDuration}
          spacing={spacing}
          thickness={thickness}
          hideYAxisText={hideYAxisText}
          hideRules={hideRules}
          yAxisColor={yAxisColor}
          xAxisColor={xAxisColor}
          gradientColor={gradientColor}
          rulesColor={rulesColor}
          yAxisTextStyle={yAxisTextStyle}
          xAxisLabelTextStyle={xAxisLabelTextStyle}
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
          containerStyle={chartWrapperStyle}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2E7D32',
    textAlign: 'left',
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    width: '100%',
  },
  chartContainer: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 10,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.05)',
    alignItems: 'center',
    width: '100%',
  },
  dropdownContainer: {
    backgroundColor: 'white',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    minWidth: 120,
    marginBottom: 10,
    alignSelf: 'flex-end',
  },
  dropdown: {
    height: 40,
    paddingHorizontal: 12,
  },
  placeholderStyle: {
    fontSize: 14,
    color: '#999',
  },
  selectedTextStyle: {
    fontSize: 14,
    color: '#2E7D32',
    fontWeight: '500',
  },
  iconStyle: {
    width: 20,
    height: 20,
    tintColor: '#2E7D32',
  },
  dropdownListContainer: {
    backgroundColor: 'white',
    borderRadius: 8,
    marginTop: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  itemTextStyle: {
    fontSize: 14,
    color: '#2E7D32',
    paddingVertical: 8,
  },
  itemContainerStyle: {
    borderRadius: 8,
  },
  renderItemContainer: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: 'transparent',
  },
  renderItemText: {
    fontSize: 14,
    color: '#2E7D32',
    fontWeight: '500',
  },
});

export default DynamicChartContainer;