import { StyleSheet, Text, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';

const SEGMENT_STYLES = {
  VIP: { bg: '#FEF3C7', text: '#92400E' },
  Frequent: { bg: '#DBEAFE', text: '#1D4ED8' },
  Dormant: { bg: '#FEE2E2', text: '#B91C1C' },
  New: { bg: '#DCFCE7', text: '#15803D' },
};

const GuestInsightStrip = ({
  guestSummary,
  formatPrice,
  showGuestName = true,
  showNoShow = false,
  showRewards = true,
  style,
}) => {
  const { getTranslation } = useTranslation();
  if (!guestSummary) return null;

  const seg = guestSummary.segment || 'New';
  const segColors = SEGMENT_STYLES[seg] || SEGMENT_STYLES.New;
  const avgFormatted =
    typeof formatPrice === 'function'
      ? formatPrice(guestSummary.avgSpend || 0)
      : `${guestSummary.currencyDetails?.currencysymbol || '$'}${Number(guestSummary.avgSpend || 0).toFixed(2)}`;

  const hasNotesOrDietary =
    (Array.isArray(guestSummary.dietaryTags) && guestSummary.dietaryTags.length > 0) ||
    Boolean(guestSummary.internalNotes);

  return (
    <View style={[styles.container, style]}>
      <View style={styles.topRow}>
        <View style={[styles.segmentBadge, { backgroundColor: segColors.bg }]}>
          <Text style={[styles.segmentText, { color: segColors.text }]}>{getTranslation(seg.toLowerCase())}</Text>
        </View>

        {showGuestName && Boolean(guestSummary.fullname) && (
          <Text style={styles.guestName} numberOfLines={1}>
            {guestSummary.fullname}
          </Text>
        )}

        {Boolean(guestSummary.activeMembershipBadge) && (
          <View
            style={[
              styles.memberBadge,
              { backgroundColor: guestSummary.activeMembershipBadge.badgeColor || '#0D9488' },
            ]}
          >
            <Text style={styles.memberBadgeText}>
              {guestSummary.activeMembershipBadge.badgeText || getTranslation('vip')}
            </Text>
          </View>
        )}

        {showRewards && Number(guestSummary.loyaltyPointsBalance) > 0 && (
          <View style={styles.pointsPill}>
            <MaterialIcons name="stars" size={12} color="#B45309" />
            <Text style={styles.pointsText}>{guestSummary.loyaltyPointsBalance} {getTranslation('pts')}</Text>
          </View>
        )}

        {showRewards && Number(guestSummary.walletBalance) > 0 && (
          <View style={[styles.pointsPill, styles.walletPill]}>
            <MaterialIcons name="account-balance-wallet" size={12} color="#047857" />
            <Text style={[styles.pointsText, styles.walletText]}>
              {typeof formatPrice === 'function'
                ? formatPrice(guestSummary.walletBalance)
                : `${guestSummary.currencyDetails?.currencysymbol || '$'}${Number(guestSummary.walletBalance || 0).toFixed(2)}`}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.metricsRow}>
        <Text style={styles.metricText}>{guestSummary.totalVisits || 0} {getTranslation('visits')}</Text>
        <Text style={styles.metricDot}>·</Text>
        <Text style={styles.metricText}>{getTranslation('avg')} {avgFormatted}</Text>
        {Boolean(guestSummary.topItemName) && (
          <>
            <Text style={styles.metricDot}>·</Text>
            <Text style={styles.metricText} numberOfLines={1}>
              {getTranslation('fav')}: <Text style={styles.metricStrong}>{guestSummary.topItemName}</Text>
            </Text>
          </>
        )}
        {showNoShow && Number(guestSummary.noShowCount) > 0 && (
          <>
            <Text style={styles.metricDot}>·</Text>
            <Text style={styles.noShowText}>{guestSummary.noShowCount} {getTranslation('noshow')}</Text>
          </>
        )}
      </View>

      {hasNotesOrDietary && (
        <View style={styles.notesSection}>
          {Array.isArray(guestSummary.dietaryTags) && guestSummary.dietaryTags.length > 0 && (
            <View style={styles.dietaryWrap}>
              {guestSummary.dietaryTags.map((tag, idx) => (
                <View key={`${tag}-${idx}`} style={styles.dietaryPill}>
                  <Text style={styles.dietaryText}>{tag}</Text>
                </View>
              ))}
            </View>
          )}
          {Boolean(guestSummary.internalNotes) && (
            <Text style={styles.noteText}>{getTranslation('note')}: {guestSummary.internalNotes}</Text>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 10,
    padding: 11,
    borderRadius: 10,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    gap: 6,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  segmentBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  segmentText: {
    fontSize: 10.5,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  guestName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    maxWidth: 170,
  },
  memberBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  memberBadgeText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
  },
  pointsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  pointsText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#B45309',
  },
  walletPill: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  walletText: {
    color: '#047857',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  metricText: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '500',
  },
  metricStrong: {
    fontWeight: '700',
    color: '#0F172A',
  },
  metricDot: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '700',
  },
  noShowText: {
    fontSize: 12,
    color: '#B91C1C',
    fontWeight: '700',
  },
  notesSection: {
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#CCFBF1',
    gap: 5,
  },
  dietaryWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  dietaryPill: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  dietaryText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#B45309',
  },
  noteText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F766E',
    lineHeight: 17,
  },
});

export default GuestInsightStrip;
