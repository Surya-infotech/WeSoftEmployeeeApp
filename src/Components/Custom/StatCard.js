import { ScrollView, TouchableOpacity, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';

const StatCard = ({
  title,
  count,
  onPress,
  iconName,
  iconColor = "#2E7D32",
  titleColor = "#2E7D32",
  countColor = "#2E7D32",
  backgroundColor = "white",
  cardStyle = {},
  titleStyle = {},
  countStyle = {},
  iconSize = 32,
  clickable = true,
  loading = false,
  scrollableCount = false,
}) => {
  const CardComponent = clickable ? TouchableOpacity : View;
  const cardOverflow = scrollableCount && !loading ? 'visible' : 'hidden';

  const countBlock = scrollableCount ? (
    <ScrollView
      horizontal
      nestedScrollEnabled
      showsHorizontalScrollIndicator={false}
      style={styles.countScroll}
      contentContainerStyle={styles.countScrollContent}
    >
      <Text style={[styles.cardCount, { color: countColor }, countStyle]} numberOfLines={1}>
        {count}
      </Text>
    </ScrollView>
  ) : (
    <Text style={[styles.cardCount, { color: countColor }, countStyle]}>
      {count}
    </Text>
  );

  if (loading) {
    return (
      <View style={[styles.card, { backgroundColor, overflow: cardOverflow }, cardStyle]}>
        <View style={styles.cardHeader}>
          <ShimmerPlaceholder style={styles.shimmerTitle} autoRun={true} visible={false} />
          <ShimmerPlaceholder style={styles.shimmerIcon} autoRun={true} visible={false} />
        </View>
        <View style={styles.cardBody}>
          <ShimmerPlaceholder style={styles.shimmerCount} autoRun={true} visible={false} />
        </View>
      </View>
    );
  }

  return (
    <CardComponent onPress={clickable ? onPress : undefined} style={[styles.card, { backgroundColor, overflow: cardOverflow }, cardStyle]}>
      <View style={styles.cardHeader}>
        <Text style={[styles.cardTitle, { color: titleColor }, titleStyle]} numberOfLines={2}>
          {title}
        </Text>
        {Boolean(iconName) && (
          <MaterialIcons name={iconName} size={iconSize} color={iconColor} style={styles.cardIcon} />
        )}
      </View>
      <View style={styles.cardBody}>
        {countBlock}
      </View>
    </CardComponent>
  );
};

const styles = StyleSheet.create({
  card: {
    width: "48%",
    height: 122,
    backgroundColor: "white",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 6,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.05)',
    justifyContent: 'center',
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    width: "100%",
    marginBottom: 6,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "600",
    textAlign: "left",
    letterSpacing: 0.2,
    flex: 1,
    marginRight: 8,
  },
  cardIcon: {
    flexShrink: 0,
  },
  cardBody: {
    width: "100%",
    justifyContent: "center",
  },
  countScroll: {
    maxWidth: '100%',
  },
  countScrollContent: {
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingRight: 4,
  },
  cardCount: {
    fontSize: 22,
    fontWeight: "700",
    textShadowColor: 'rgba(0, 0, 0, 0.08)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  shimmerTitle: {
    width: 70,
    height: 16,
    borderRadius: 6,
  },
  shimmerIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  shimmerCount: {
    width: 70,
    height: 24,
    borderRadius: 6,
  },
});

export default StatCard;