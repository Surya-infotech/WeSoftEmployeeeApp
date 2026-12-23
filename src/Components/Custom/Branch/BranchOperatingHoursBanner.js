import { StyleSheet, Text, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';

/**
 * BranchOperatingHoursBanner
 * Renders warning banner when branch is closed or on scheduled break, matching Owner Web style.
 */
const BranchOperatingHoursBanner = ({ branchStatus, style }) => {
  const { getTranslation } = useTranslation();

  if (!branchStatus || branchStatus.isOpen !== false) {
    return null;
  }

  const title = getTranslation('branchoperatinghours');
  const defaultMsg = getTranslation('branchiscurrentlyclosed');
  const message = branchStatus.message || defaultMsg;
  const localTimeLabel = getTranslation('localtime');

  return (
    <View style={[styles.bannerContainer, style]}>
      <View style={styles.iconWrapper}>
        <MaterialIcons name="schedule" size={20} color="#D97706" />
      </View>
      <View style={styles.textContainer}>
        <Text style={styles.mainText}>
          <Text style={styles.titleText}>{title}: </Text>
          <Text style={styles.messageText}>{message}</Text>
        </Text>
        {branchStatus.branchLocalTime ? (
          <Text style={styles.timeText}>
            ({localTimeLabel}: {branchStatus.branchLocalTime}
            {branchStatus.branchLocalDay ? `, ${branchStatus.branchLocalDay}` : ''})
          </Text>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bannerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginHorizontal: 12,
    marginVertical: 6,
    shadowColor: '#D97706',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 1,
  },
  iconWrapper: {
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textContainer: {
    flex: 1,
  },
  mainText: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  titleText: {
    fontWeight: '700',
    color: '#D97706',
  },
  messageText: {
    fontWeight: '500',
    color: '#92400E',
  },
  timeText: {
    fontSize: 11,
    color: '#B45309',
    marginTop: 2,
    fontStyle: 'italic',
  },
});

export default BranchOperatingHoursBanner;
