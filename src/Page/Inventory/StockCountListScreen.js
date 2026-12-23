import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppToast from '../../Components/Custom/AppToast';
import StockCountShimmer from '../../Components/Custom/Shimmer/Inventory/StockCountShimmer';
import { showToast } from '../../Components/Custom/Toast';
import { useTranslation } from '../../context/translation';
import { useDateFormat } from '../../hooks/useDateFormat';
import { registerLogoutCacheClearer } from '../../utils/employeeAuthSession';
import theme from '../../styles/theme';
import {
  createBranchStockCount,
  fetchBranchStockCounts,
  fetchStockCountMeta,
  getPendingScans,
} from '../../utils/stockCountService';

const STATUS_BADGE_MAP = {
  DRAFT: { bg: '#F3F4F6', text: '#6B7280', border: '#E5E7EB', dot: '#6B7280', key: 'draft' },
  IN_PROGRESS: { bg: '#E0F2FE', text: '#0369A1', border: '#BAE6FD', dot: '#0284C7', key: 'inprogress' },
  PENDING_APPROVAL: { bg: '#FEF3C7', text: '#B45309', border: '#FDE68A', dot: '#D97706', key: 'pendingapproval' },
  COMPLETED: { bg: '#E8F5E9', text: '#2E7D32', border: '#C8E6C9', dot: '#2E7D32', key: 'completed' },
  CANCELLED: { bg: '#FEE2E2', text: '#B91C1C', border: '#FECACA', dot: '#DC2626', key: 'cancelled' },
};

const getTabGradientColors = (tabId) => {
  switch (tabId) {
    case 'ACTIVE':
      return ['#0284C7', '#0284C7CC'];
    case 'PENDING_APPROVAL':
      return ['#D97706', '#D97706CC'];
    case 'COMPLETED':
      return ['#2E7D32', '#2E7D32CC'];
    default:
      return ['#607D8B', '#455A64'];
  }
};

let cachedStockCountsState = { sessions: null, meta: null, pendingCountsBySession: null };
registerLogoutCacheClearer(() => {
  cachedStockCountsState = { sessions: null, meta: null, pendingCountsBySession: null };
});

const StockCountListScreen = () => {
  const navigation = useNavigation();
  const { getTranslation } = useTranslation();
  const { formatOrderDate } = useDateFormat();
  const hasInitialCache = Array.isArray(cachedStockCountsState.sessions);

  const [loading, setLoading] = useState(!hasInitialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [sessions, setSessions] = useState(hasInitialCache ? cachedStockCountsState.sessions : []);
  const [meta, setMeta] = useState(cachedStockCountsState.meta || { categories: [], lowStockCount: 0, branchname: '', permissions: {} });
  const [pendingCountsBySession, setPendingCountsBySession] = useState(cachedStockCountsState.pendingCountsBySession || {});
  const [activeFilter, setActiveFilter] = useState('ALL'); // ALL | ACTIVE | PENDING_APPROVAL | COMPLETED
  const hasLoadedOnceRef = useRef(hasInitialCache);

  // Create Modal state
  const [createVisible, setCreateVisible] = useState(false);
  const [scopeType, setScopeType] = useState('FULL_BRANCH');
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [freezeMode, setFreezeMode] = useState('LIVE_DELTA');
  const [blindCount, setBlindCount] = useState(false);
  const [notes, setNotes] = useState('');
  const [creating, setCreating] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: getTranslation('stockcounts'),
      headerTitleAlign: 'left',
      headerBackVisible: false,
      headerLeft: () => (
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, getTranslation]);

  const loadData = useCallback(async (isPullRefresh = false) => {
    try {
      if (isPullRefresh) setRefreshing(true);
      else if (!hasLoadedOnceRef.current) setLoading(true);

      const [listRes, metaRes] = await Promise.all([
        fetchBranchStockCounts('all'),
        fetchStockCountMeta(),
      ]);

      if (!listRes.ok) {
        showToast('error', getTranslation('error'), listRes.data?.message || getTranslation('somethingWentWrong'));
        if (!hasLoadedOnceRef.current) setSessions([]);
      } else {
        const list = Array.isArray(listRes.data?.stockCounts) ? listRes.data.stockCounts : [];
        setSessions(list);

        const queuePairs = await Promise.all(
          list.map(async (s) => {
            const q = await getPendingScans(s.countid);
            return [s.countid, q.length];
          })
        );
        const pendingMap = Object.fromEntries(queuePairs);
        setPendingCountsBySession(pendingMap);
        hasLoadedOnceRef.current = true;
        cachedStockCountsState = {
          sessions: list,
          meta: metaRes.ok && metaRes.data ? metaRes.data : cachedStockCountsState.meta,
          pendingCountsBySession: pendingMap,
        };
      }

      if (metaRes.ok && metaRes.data) {
        setMeta(metaRes.data);
      }
    } catch {
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [getTranslation]);

  useFocusEffect(
    useCallback(() => {
      loadData(false);
    }, [loadData])
  );

  const filteredSessions = useMemo(() => {
    return (sessions || []).filter((s) => {
      if (activeFilter === 'ACTIVE') return s.status === 'DRAFT' || s.status === 'IN_PROGRESS';
      if (activeFilter === 'PENDING_APPROVAL') return s.status === 'PENDING_APPROVAL';
      if (activeFilter === 'COMPLETED') return s.status === 'COMPLETED';
      return true;
    });
  }, [sessions, activeFilter]);

  const canStartCount = meta?.permissions?.inventory_stock_count !== false;

  const openCreateModal = () => {
    setScopeType('FULL_BRANCH');
    setSelectedCategoryId(meta?.categories?.[0]?.categoryid ?? null);
    setFreezeMode('LIVE_DELTA');
    setBlindCount(meta?.permissions?.view_expected_stock_in_count === false);
    setNotes('');
    setCreateVisible(true);
  };

  const handleCreateSession = async () => {
    if (scopeType === 'CATEGORY' && !selectedCategoryId) {
      showToast('warning', getTranslation('warning'), getTranslation('selectcategory'));
      return;
    }
    try {
      setCreating(true);
      const res = await createBranchStockCount({
        scopeType,
        categoryid: scopeType === 'CATEGORY' ? selectedCategoryId : null,
        freezeMode,
        blindCount,
        notes: notes.trim(),
      });
      if (!res.ok) {
        showToast('error', getTranslation('error'), res.data?.message || getTranslation('somethingWentWrong'));
        return;
      }
      setCreateVisible(false);
      const created = res.data?.stockCount;
      if (created?.countid) {
        navigation.navigate('StockCountScan', { countId: created.countid });
      } else {
        loadData(false);
      }
    } catch {
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    } finally {
      setCreating(false);
    }
  };

  const getScopeLabel = (item) => {
    if (item.scopeType === 'CATEGORY') {
      return item.categoryname ? `${getTranslation('bycategory')}: ${item.categoryname}` : getTranslation('bycategory');
    }
    if (item.scopeType === 'LOW_STOCK') return getTranslation('lowstock');
    if (item.scopeType === 'CUSTOM') return getTranslation('customselection');
    return getTranslation('fullbranch');
  };

  const renderSessionCard = ({ item }) => {
    const badge = STATUS_BADGE_MAP[item.status] || STATUS_BADGE_MAP.IN_PROGRESS;
    const total = Number(item?.summary?.totalItems || 0);
    const counted = Number(item?.summary?.countedItems || 0);
    const pct = total > 0 ? Math.min(100, Math.round((counted / total) * 100)) : 0;
    const pendingOffline = pendingCountsBySession[item.countid] || 0;

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.85}
        delayPressIn={0}
        onPress={() => navigation.isFocused() && navigation.navigate('StockCountScan', { countId: item.countid })}
      >
        <LinearGradient
          colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.cardTopAccent}
        />
        <View style={styles.cardBody}>
          <View style={styles.cardTopRow}>
            <View style={styles.cardIconContainer}>
              <MaterialIcons name="inventory-2" size={22} color={theme.colors.primary} />
            </View>
            <View style={styles.cardHeaderContent}>
              <Text style={styles.countNo} numberOfLines={1}>
                {item.countNo}
              </Text>
              <Text style={styles.scopeSubtitle} numberOfLines={1}>
                {getScopeLabel(item)}
              </Text>
            </View>
            <View style={[styles.statusBadge, { backgroundColor: badge.bg, borderColor: badge.border }]}>
              <View style={[styles.statusDot, { backgroundColor: badge.dot }]} />
              <Text style={[styles.statusBadgeText, { color: badge.text }]}>{getTranslation(badge.key)}</Text>
            </View>
          </View>

          {(item.blindCount || pendingOffline > 0) && (
            <View style={styles.metaRow}>
              {item.blindCount && (
                <View style={styles.blindBadge}>
                  <MaterialIcons name="visibility-off" size={12} color="#6D28D9" />
                  <Text style={styles.blindBadgeText}>{getTranslation('blindcount')}</Text>
                </View>
              )}
              {pendingOffline > 0 && (
                <View style={styles.offlineQueueChip}>
                  <MaterialIcons name="cloud-off" size={13} color="#B45309" />
                  <Text style={styles.offlineQueueText}>
                    {pendingOffline} {getTranslation('pending')}
                  </Text>
                </View>
              )}
            </View>
          )}

          <View style={styles.progressBlock}>
            <View style={styles.progressHeader}>
              <Text style={styles.progressLabel}>
                {getTranslation('counted')}: {counted} / {total}
              </Text>
              <Text style={styles.progressPct}>{pct}%</Text>
            </View>
            <View style={styles.progressTrack}>
              <LinearGradient
                colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[styles.progressFill, { width: `${pct}%` }]}
              />
            </View>
          </View>

          <View style={styles.cardFooter}>
            <View style={styles.footerDateWrap}>
              <MaterialIcons name="event" size={14} color={theme.colors.primary} />
              <Text style={styles.footerText} numberOfLines={1}>
                {item.startedByName || '-'} · {formatOrderDate(item.createdAt)}
              </Text>
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Filter Tabs */}
      <View style={styles.tabContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {[
            { id: 'ALL', label: getTranslation('all') },
            { id: 'ACTIVE', label: getTranslation('inprogress') },
            { id: 'PENDING_APPROVAL', label: getTranslation('pendingapproval') },
            { id: 'COMPLETED', label: getTranslation('completed') },
          ].map((tab) => {
            const active = activeFilter === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                onPress={() => setActiveFilter(tab.id)}
                activeOpacity={0.8}
              >
                {active ? (
                  <LinearGradient
                    colors={getTabGradientColors(tab.id)}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.tabButton}
                  >
                    <Text style={[styles.tabButtonText, styles.selectedTabButtonText]}>{tab.label}</Text>
                  </LinearGradient>
                ) : (
                  <View style={styles.tabButton}>
                    <Text style={styles.tabButtonText}>{tab.label}</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <ScrollView style={styles.flexOne} showsVerticalScrollIndicator={false}>
          <StockCountShimmer />
        </ScrollView>
      ) : (
        <FlatList
          style={styles.flexOne}
          data={filteredSessions}
          keyExtractor={(item) => String(item.countid || item._id)}
          renderItem={renderSessionCard}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={
            filteredSessions.length === 0 ? styles.emptyListContent : styles.listContent
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadData(true)}
              {...theme.refreshControl}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <View style={styles.emptyIconContainer}>
                <LinearGradient
                  colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                  style={styles.emptyIconGradient}
                >
                  <MaterialIcons name="inventory-2" size={56} color={theme.colors.primary} />
                </LinearGradient>
              </View>
              <Text style={styles.emptyTitle}>{getTranslation('nostockcountsfound')}</Text>
              <Text style={styles.emptySub}>{getTranslation('nostockcountsdesc')}</Text>
            </View>
          }
        />
      )}

      {!loading && canStartCount && (
        <View style={styles.footerBar}>
          <TouchableOpacity style={styles.startButtonTouch} onPress={openCreateModal} activeOpacity={0.85}>
            <LinearGradient
              colors={[theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.startButtonGradient}
            >
              <MaterialIcons name="add-circle-outline" size={20} color="#FFFFFF" />
              <Text style={styles.startButtonText}>{getTranslation('startstockcount')}</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      )}

      {/* Start Cycle Count Modal */}
      <Modal
        visible={createVisible}
        animationType="fade"
        transparent
        onRequestClose={() => !creating && setCreateVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          {createVisible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleGroup}>
                <View style={styles.modalIconCircle}>
                  <MaterialIcons name="inventory-2" size={20} color={theme.colors.primaryDark} />
                </View>
                <Text style={styles.modalTitle}>{getTranslation('startstockcount')}</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => !creating && setCreateVisible(false)}
              >
                <MaterialIcons name="close" size={20} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.fieldLabel}>{getTranslation('scopetype')}</Text>
              <View style={styles.chipWrap}>
                {[
                  { id: 'FULL_BRANCH', label: getTranslation('fullbranch') },
                  { id: 'CATEGORY', label: getTranslation('bycategory') },
                  { id: 'LOW_STOCK', label: `${getTranslation('lowstock')} (${meta.lowStockCount || 0})` },
                ].map((opt) => {
                  const selected = scopeType === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.choiceChip, selected && styles.choiceChipSelected]}
                      onPress={() => setScopeType(opt.id)}
                    >
                      <Text style={[styles.choiceChipText, selected && styles.choiceChipTextSelected]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {scopeType === 'CATEGORY' && (
                <>
                  <Text style={styles.fieldLabel}>{getTranslation('category')}</Text>
                  <View style={styles.chipWrap}>
                    {(meta.categories || []).map((cat) => {
                      const selected = Number(selectedCategoryId) === Number(cat.categoryid);
                      return (
                        <TouchableOpacity
                          key={cat.categoryid}
                          style={[styles.choiceChip, selected && styles.choiceChipSelected]}
                          onPress={() => setSelectedCategoryId(cat.categoryid)}
                        >
                          <Text style={[styles.choiceChipText, selected && styles.choiceChipTextSelected]}>
                            {cat.categoryname}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

              <Text style={styles.fieldLabel}>{getTranslation('freezemode')}</Text>
              <View style={styles.chipWrap}>
                {[
                  { id: 'LIVE_DELTA', label: getTranslation('livedelta') },
                  { id: 'SNAPSHOT', label: getTranslation('snapshot') },
                ].map((opt) => {
                  const selected = freezeMode === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.choiceChip, selected && styles.choiceChipSelected]}
                      onPress={() => setFreezeMode(opt.id)}
                    >
                      <Text style={[styles.choiceChipText, selected && styles.choiceChipTextSelected]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.switchRow}>
                <View style={styles.flexOne}>
                  <Text style={styles.switchTitle}>{getTranslation('blindcount')}</Text>
                  <Text style={styles.switchSub}>{getTranslation('blindcountdesc')}</Text>
                </View>
                <Switch
                  value={blindCount}
                  onValueChange={setBlindCount}
                  trackColor={{ false: '#D1D5DB', true: theme.colors.primaryLight }}
                  thumbColor={blindCount ? theme.colors.primaryDark : '#F9FAFB'}
                />
              </View>

              <Text style={styles.fieldLabel}>{getTranslation('notes')}</Text>
              <TextInput
                style={styles.textInput}
                placeholder={getTranslation('notes')}
                placeholderTextColor={theme.colors.textLight}
                value={notes}
                onChangeText={setNotes}
              />
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setCreateVisible(false)}
                disabled={creating}
                activeOpacity={0.8}
              >
                <Text style={styles.cancelBtnText}>{getTranslation('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtnTouch, creating && styles.confirmBtnDisabled]}
                onPress={handleCreateSession}
                disabled={creating}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={[theme.colors.gradientPrimaryStart, theme.colors.gradientPrimaryEnd]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.confirmBtnGradient}
                >
                  {creating ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.confirmBtnText}>{getTranslation('startstockcount')}</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
        {createVisible && <AppToast isInsideModal={true} />}
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  flexOne: {
    flex: 1,
  },
  backButton: {
    marginRight: 8,
  },
  tabContainer: {
    flexDirection: 'row',
    paddingVertical: 10,
    width: '96%',
    marginLeft: '2%',
    marginRight: '2%',
  },
  tabButton: {
    paddingVertical: 10,
    paddingHorizontal: 15,
    marginHorizontal: 5,
    borderRadius: 20,
    backgroundColor: '#eee',
    overflow: 'hidden',
  },
  tabButtonText: {
    color: '#333',
    fontWeight: 'bold',
  },
  selectedTabButtonText: {
    color: '#fff',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
  },
  emptyListContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 32,
  },
  card: {
    backgroundColor: theme.colors.card,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    overflow: 'hidden',
    ...theme.shadows.medium,
  },
  cardTopAccent: {
    height: 4,
    width: '100%',
  },
  cardBody: {
    padding: 18,
    gap: 12,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  cardIconContainer: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: `${theme.colors.primary}15`,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  cardHeaderContent: {
    flex: 1,
    marginRight: 8,
  },
  countNo: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1F2937',
  },
  scopeSubtitle: {
    fontSize: 13,
    color: '#4B5563',
    fontWeight: '500',
    marginTop: 2,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 11,
    paddingVertical: 5,
    alignSelf: 'flex-start',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusBadgeText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  blindBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EDE9FE',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 20,
  },
  blindBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6D28D9',
  },
  offlineQueueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  offlineQueueText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#B45309',
  },
  progressBlock: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#F3F4F6',
    borderRadius: 12,
    padding: 12,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 7,
  },
  progressLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#4B5563',
  },
  progressPct: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.primaryDark,
  },
  progressTrack: {
    height: 7,
    backgroundColor: '#E5E7EB',
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 12,
    gap: 8,
  },
  footerDateWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  footerText: {
    flex: 1,
    fontSize: 12,
    color: '#6B7280',
    fontWeight: '500',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIconContainer: {
    marginBottom: theme.spacing.lg,
  },
  emptyIconGradient: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: theme.fontSizes.xl,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textPrimary,
    textAlign: 'center',
    marginBottom: theme.spacing.xs,
  },
  emptySub: {
    fontSize: theme.fontSizes.base,
    color: theme.colors.textTertiary,
    textAlign: 'center',
    lineHeight: 22,
  },
  footerBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
  },
  startButtonTouch: {
    width: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    ...theme.shadows.small,
  },
  startButtonGradient: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    minHeight: 50,
  },
  startButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '86%',
    backgroundColor: theme.colors.card,
    borderRadius: 24,
    overflow: 'hidden',
    ...theme.shadows.xl,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  modalTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  modalIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: `${theme.colors.primary}15`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1F2937',
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.textPrimary,
    marginTop: 10,
    marginBottom: 8,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  choiceChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    backgroundColor: '#F9FAFB',
  },
  choiceChipSelected: {
    borderColor: theme.colors.primary,
    backgroundColor: `${theme.colors.primary}18`,
  },
  choiceChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4B5563',
  },
  choiceChipTextSelected: {
    color: theme.colors.primaryDark,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 14,
    marginBottom: 6,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    backgroundColor: '#F9FAFB',
  },
  switchTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1F2937',
  },
  switchSub: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  textInput: {
    borderWidth: 1.5,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.borderRadius.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    fontWeight: '500',
    color: theme.colors.textPrimary,
    backgroundColor: theme.colors.backgroundLight,
    marginBottom: 16,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3F4F6',
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#374151',
  },
  confirmBtnTouch: {
    flex: 1.3,
    borderRadius: 14,
    overflow: 'hidden',
    ...theme.shadows.small,
  },
  confirmBtnDisabled: {
    opacity: 0.65,
    elevation: 0,
  },
  confirmBtnGradient: {
    paddingVertical: 15,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
});

export default StockCountListScreen;
