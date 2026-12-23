import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import theme from '../../styles/theme';

const getDefaultTableLayout = (tbl, idx) => {
    const raw = tbl?.layout || {};
    const hasCoords =
        raw.x !== null &&
        raw.x !== undefined &&
        !isNaN(Number(raw.x)) &&
        raw.y !== null &&
        raw.y !== undefined &&
        !isNaN(Number(raw.y));
    if (hasCoords) {
        return {
            x: Number(raw.x),
            y: Number(raw.y),
            width: Math.min(40, Math.max(8, Number(raw.width) || 15)),
            height: Math.min(40, Math.max(8, Number(raw.height) || 15)),
            shape: raw.shape || 'rect',
            rotation: Number(raw.rotation) || 0,
        };
    }
    const cols = 4;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    return {
        x: 5 + col * 23,
        y: 8 + row * 24,
        width: 17,
        height: 17,
        shape: raw.shape || 'rect',
        rotation: Number(raw.rotation) || 0,
    };
};

const SLOT_PALETTE = {
    available: { bg: '#ECFDF5', border: '#10B981', text: '#065F46' },
    reserved: { bg: '#FEF2F2', border: '#EF4444', text: '#991B1B' },
    occupied_now: { bg: '#FFFBEB', border: '#F59E0B', text: '#92400E' },
    under_capacity: { bg: '#F1F5F9', border: '#94A3B8', text: '#64748B' },
    inactive: { bg: '#F8FAFC', border: '#CBD5E1', text: '#94A3B8' },
};

const LIVE_PALETTE = {
    available: { bg: '#ECFDF5', border: '#4CAF50', text: '#065F46' },
    occupied: { bg: '#FEF2F2', border: '#E53935', text: '#991B1B' },
    clearing: { bg: '#FFFBEB', border: '#FF9800', text: '#92400E' },
    reserved: { bg: '#EFF6FF', border: '#2196F3', text: '#1E40AF' },
    inactive: { bg: '#F8FAFC', border: '#CBD5E1', text: '#94A3B8' },
};

const FloorPlanPickerRN = ({
    mode = 'picker', // 'picker' | 'view'
    areas = [],
    tables = [],
    selectedTableIds = [],
    onChangeSelectedTableIds = null,
    combineTables = false,
    allowCapacityOverride = false,
    hideAreaTabs = false,
    loading = false,
    errorMessage = '',
    getTranslation,
}) => {
    const resolvedAreas = useMemo(() => {
        if (Array.isArray(areas) && areas.length > 0) {
            return areas.map((a) => ({
                areaid: Number(a.areaid),
                areaname: a.areaname || `${getTranslation('area')} ${a.areaid}`,
                tables: Array.isArray(a.tables)
                    ? a.tables
                    : tables.filter((tbl) => Number(tbl.areaid) === Number(a.areaid)),
            }));
        }
        const map = new Map();
        (tables || []).forEach((tbl) => {
            const aId = Number(tbl.areaid || 0);
            if (!map.has(aId)) {
                map.set(aId, {
                    areaid: aId,
                    areaname: tbl.areaname || getTranslation('mainarea'),
                    tables: [],
                });
            }
            map.get(aId).tables.push(tbl);
        });
        return Array.from(map.values());
    }, [areas, tables, getTranslation]);

    const [activeAreaId, setActiveAreaId] = useState(null);
    const [stageWidth, setStageWidth] = useState(0);
    const [inspectedTable, setInspectedTable] = useState(null);

    useEffect(() => {
        if (
            resolvedAreas.length > 0 &&
            (activeAreaId === null || !resolvedAreas.some((a) => a.areaid === activeAreaId))
        ) {
            setActiveAreaId(resolvedAreas[0].areaid);
        }
    }, [resolvedAreas, activeAreaId]);

    useEffect(() => {
        setInspectedTable(null);
    }, [tables, activeAreaId]);

    const currentArea = useMemo(
        () => resolvedAreas.find((a) => a.areaid === activeAreaId) || resolvedAreas[0] || null,
        [resolvedAreas, activeAreaId]
    );

    const visibleTables = useMemo(() => {
        if (hideAreaTabs) return tables || [];
        return currentArea && Array.isArray(currentArea.tables) ? currentArea.tables : [];
    }, [hideAreaTabs, tables, currentArea]);

    if (loading) {
        return (
            <View style={styles.loadingBox}>
                <ActivityIndicator size="small" color={theme.colors.primary} />
                <Text style={styles.loadingText}>{getTranslation('loadingtables')}</Text>
            </View>
        );
    }

    if (errorMessage) {
        return (
            <View style={styles.errorBanner}>
                <MaterialIcons name="info-outline" size={18} color="#B91C1C" />
                <Text style={styles.errorBannerText}>{errorMessage}</Text>
            </View>
        );
    }

    if (!visibleTables.length && !resolvedAreas.length) {
        return (
            <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>{getTranslation('notablesfounds')}</Text>
            </View>
        );
    }

    const stageHeight = stageWidth > 0 ? Math.max(210, Math.round((stageWidth * 9) / 16)) : 230;

    const handleNodePress = (tbl) => {
        if (mode === 'view') {
            setInspectedTable((prev) =>
                prev && Number(prev.tableid) === Number(tbl.tableid) ? null : tbl
            );
            return;
        }

        const state = tbl.slotState || (tbl.status === false ? 'inactive' : 'available');
        const canSelect = state === 'available' || (allowCapacityOverride && state === 'under_capacity');
        if (!canSelect) {
            setInspectedTable(tbl);
            return;
        }

        setInspectedTable(null);
        const tId = Number(tbl.tableid);
        if (!onChangeSelectedTableIds || !tId) return;

        if (combineTables) {
            const exists = selectedTableIds.includes(tId);
            onChangeSelectedTableIds(
                exists ? selectedTableIds.filter((id) => id !== tId) : [...selectedTableIds, tId]
            );
        } else {
            onChangeSelectedTableIds(selectedTableIds.includes(tId) ? [] : [tId]);
        }
    };

    return (
        <View style={styles.container}>
            {!hideAreaTabs && resolvedAreas.length > 0 && (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.areaTabsRow}
                >
                    {resolvedAreas.map((area) => {
                        const isActive = area.areaid === currentArea?.areaid;
                        const freeCount = area.tables.filter((item) =>
                            mode === 'view'
                                ? String(item.availiblity || '').toLowerCase().trim() === 'available'
                                : (item.slotState || 'available') === 'available'
                        ).length;
                        return (
                            <TouchableOpacity
                                key={area.areaid}
                                style={[styles.areaTab, isActive && styles.areaTabActive]}
                                onPress={() => setActiveAreaId(area.areaid)}
                                activeOpacity={0.75}
                            >
                                <Text style={[styles.areaTabText, isActive && styles.areaTabTextActive]}>
                                    {area.areaname}
                                </Text>
                                <View style={[styles.areaBadge, isActive && styles.areaBadgeActive]}>
                                    <Text style={[styles.areaBadgeText, isActive && styles.areaBadgeTextActive]}>
                                        {freeCount}/{area.tables.length}
                                    </Text>
                                </View>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            )}

            <View
                style={styles.canvasShell}
                onLayout={(e) => {
                    const innerW = Math.max(0, e.nativeEvent.layout.width - 28);
                    setStageWidth(innerW);
                }}
            >
                <View style={[styles.stage, { height: stageHeight }]}>
                    {stageWidth > 0 &&
                        visibleTables.map((tbl, idx) => {
                            const layout = getDefaultTableLayout(tbl, idx);
                            const tId = Number(tbl.tableid);
                            const isSelected = mode === 'picker' && selectedTableIds.includes(tId);

                            let palette;
                            let isDimmed = false;
                            if (isSelected) {
                                palette = { bg: theme.colors.primary, border: theme.colors.primary, text: '#FFFFFF' };
                            } else if (mode === 'view') {
                                const liveStatus = String(tbl.availiblity || 'available').toLowerCase().trim();
                                palette = LIVE_PALETTE[liveStatus] || LIVE_PALETTE.available;
                                isDimmed = tbl.status === false;
                            } else {
                                const state = tbl.slotState || (tbl.status === false ? 'inactive' : 'available');
                                palette = SLOT_PALETTE[state] || SLOT_PALETTE.available;
                                isDimmed =
                                    state === 'inactive' ||
                                    (state === 'under_capacity' && !allowCapacityOverride);
                            }

                            const leftPx = (layout.x / 100) * stageWidth;
                            const topPx = (layout.y / 100) * stageHeight;
                            const widthPx = (layout.width / 100) * stageWidth;
                            const heightPx = (layout.height / 100) * stageHeight;
                            const borderRadius =
                                layout.shape === 'round'
                                    ? Math.min(widthPx, heightPx) / 2
                                    : layout.shape === 'square'
                                        ? 6
                                        : 10;

                            const nextResTime = mode === 'view' ? tbl.nextReservationTime : null;

                            return (
                                <TouchableOpacity
                                    key={tbl.tableid || tbl._id || idx}
                                    activeOpacity={0.8}
                                    onPress={() => handleNodePress(tbl)}
                                    style={[
                                        styles.tableNode,
                                        {
                                            left: leftPx,
                                            top: topPx,
                                            width: widthPx,
                                            height: heightPx,
                                            borderRadius,
                                            backgroundColor: palette.bg,
                                            borderColor: palette.border,
                                            opacity: isDimmed ? 0.72 : 1,
                                            transform: layout.rotation ? [{ rotate: `${layout.rotation}deg` }] : undefined,
                                        },
                                    ]}
                                >
                                    <View
                                        style={[
                                            styles.nodeContent,
                                            layout.rotation ? { transform: [{ rotate: `${-layout.rotation}deg` }] } : null,
                                        ]}
                                    >
                                        <View style={styles.nodeTitleRow}>
                                            {isSelected && <MaterialIcons name="check-circle" size={11} color="#FFFFFF" />}
                                            {mode === 'picker' && tbl.slotState === 'reserved' && (
                                                <MaterialIcons name="lock" size={10} color={palette.text} />
                                            )}
                                            <Text style={[styles.nodeName, { color: palette.text }]} numberOfLines={1}>
                                                {tbl.tableno}
                                            </Text>
                                        </View>
                                        <Text style={[styles.nodeCap, { color: palette.text }]} numberOfLines={1}>
                                            {tbl.capacity}p
                                        </Text>
                                        {Boolean(nextResTime) && (
                                            <Text
                                                style={[
                                                    styles.nodeResTime,
                                                    { color: tbl.upcomingReservationWarning ? '#B45309' : palette.text },
                                                ]}
                                                numberOfLines={1}
                                            >
                                                {tbl.upcomingReservationWarning ? `⚠️ ${nextResTime}` : nextResTime}
                                            </Text>
                                        )}
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                </View>
            </View>

            {/* Inspected table info (locked reservation details in picker, or upcoming schedule in view) */}
            {inspectedTable && (
                <View style={styles.infoBanner}>
                    <MaterialIcons name="info-outline" size={18} color="#92400E" />
                    <View style={styles.infoBannerContent}>
                        <Text style={styles.infoBannerText}>
                            {inspectedTable.tableno} ({inspectedTable.capacity} {getTranslation('seats')}):{' '}
                            {mode === 'picker'
                                ? inspectedTable.conflictingReservation
                                    ? `#${inspectedTable.conflictingReservation.reservationid} · ${inspectedTable.conflictingReservation.customername || ''} (${inspectedTable.conflictingReservation.slotLabel || inspectedTable.conflictingReservation.reservationtime})`
                                    : inspectedTable.slotReason || getTranslation('unavailable')
                                : getTranslation(inspectedTable.availiblity)}
                        </Text>
                        {mode === 'view' &&
                            Array.isArray(inspectedTable.upcomingReservations) &&
                            inspectedTable.upcomingReservations.map((r, idx) => (
                                <Text key={r._id || idx} style={styles.infoSubText}>
                                    • {getTranslation('res')} #{r.reservationid} @ {r.reservationtime} — {r.customername || getTranslation('guest')} ({r.guest}p)
                                    {r.membership?.badgeText ? ` · ${r.membership.badgeText}` : ''}
                                </Text>
                            ))}
                    </View>
                </View>
            )}

            {/* Legend */}
            <View style={styles.legendRow}>
                {mode === 'view' ? (
                    <>
                        <LegendItem color="#ECFDF5" border="#4CAF50" label={getTranslation('available')} />
                        <LegendItem color="#FEF2F2" border="#E53935" label={getTranslation('occupied')} />
                        <LegendItem color="#FFFBEB" border="#FF9800" label={getTranslation('Clearing')} />
                        <LegendItem color="#EFF6FF" border="#2196F3" label={getTranslation('Reserved')} />
                    </>
                ) : (
                    <>
                        <LegendItem color="#ECFDF5" border="#10B981" label={getTranslation('available')} />
                        <LegendItem color={theme.colors.primary} border={theme.colors.primary} label={getTranslation('selected')} />
                        <LegendItem color="#FEF2F2" border="#EF4444" label={getTranslation('Reserved')} />
                        <LegendItem color="#FFFBEB" border="#F59E0B" label={getTranslation('occupied')} />
                        <LegendItem color="#F1F5F9" border="#94A3B8" label={getTranslation('smallcapacity')} />
                    </>
                )}
            </View>
        </View>
    );
};

const LegendItem = ({ color, border, label }) => (
    <View style={styles.legendItem}>
        <View style={[styles.legendDot, { backgroundColor: color, borderColor: border }]} />
        <Text style={styles.legendText}>{label}</Text>
    </View>
);

const styles = StyleSheet.create({
    container: {
        gap: 10,
    },
    loadingBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 14,
        borderRadius: 12,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    loadingText: {
        fontSize: 13,
        color: '#64748B',
        fontWeight: '600',
    },
    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 12,
        borderRadius: 10,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
    },
    errorBannerText: {
        flex: 1,
        fontSize: 13,
        fontWeight: '600',
        color: '#B91C1C',
    },
    emptyBox: {
        padding: 16,
        borderRadius: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderStyle: 'dashed',
        alignItems: 'center',
    },
    emptyText: {
        fontSize: 13,
        color: '#64748B',
    },
    areaTabsRow: {
        flexDirection: 'row',
        gap: 8,
        paddingVertical: 2,
    },
    areaTab: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#FFFFFF',
        borderWidth: 1.2,
        borderColor: '#CBD5E1',
    },
    areaTabActive: {
        backgroundColor: theme.colors.primary,
        borderColor: theme.colors.primary,
    },
    areaTabText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#334155',
    },
    areaTabTextActive: {
        color: '#FFFFFF',
    },
    areaBadge: {
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: 999,
        backgroundColor: '#E2E8F0',
    },
    areaBadgeActive: {
        backgroundColor: 'rgba(255,255,255,0.25)',
    },
    areaBadgeText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#334155',
    },
    areaBadgeTextActive: {
        color: '#FFFFFF',
    },
    canvasShell: {
        width: '100%',
        paddingHorizontal: 14,
        paddingVertical: 22,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
        backgroundColor: '#F8FAFC',
        overflow: 'hidden',
    },
    stage: {
        position: 'relative',
        width: '100%',
    },
    tableNode: {
        position: 'absolute',
        borderWidth: 1.8,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 2,
        elevation: 2,
    },
    nodeContent: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    nodeTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
    },
    nodeName: {
        fontSize: 11,
        fontWeight: '800',
    },
    nodeCap: {
        fontSize: 10,
        fontWeight: '600',
    },
    nodeResTime: {
        fontSize: 8.5,
        fontWeight: '700',
        marginTop: 1,
    },
    infoBanner: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        padding: 10,
        borderRadius: 10,
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
    },
    infoBannerText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#92400E',
    },
    infoBannerContent: {
        flex: 1,
        gap: 3,
    },
    infoSubText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#B45309',
    },
    legendRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        paddingTop: 2,
    },
    legendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    legendDot: {
        width: 10,
        height: 10,
        borderRadius: 3,
        borderWidth: 1.5,
    },
    legendText: {
        fontSize: 11.5,
        fontWeight: '600',
        color: '#475569',
    },
});

export default FloorPlanPickerRN;
