/**
 * Cashier Menus screen — loading shimmers (ShimmerPlaceholder patterns).
 */
import { LinearGradient } from 'expo-linear-gradient';
import { Fragment } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';
import theme from '../../../../../styles/theme';

/** Layout dimensions — keep in sync with CashierMenuBrowsePanel styles */
export const CATEGORY_RAIL_WIDTH = 88;
export const CAT_CARD_IMAGE_H = 56;
export const CAT_CARD_INFO_MIN_H = 32;
export const ITEM_ACTION_SIZE = 32;
export const ITEM_ROW_IMG_W = 58;
export const ITEM_ROW_MIN_H = 60;
export const ITEM_ROW_THUMB_MIN_H = 58;

const cashierCategoryRailShimmerCountDefault = 9;
const cashierMenuListShimmerCountDefault = 10;
const cashierMenuItemListShimmerDefaultCount = 8;

const CATEGORY_RAIL_BG = ['rgba(138,177,125,0.08)', '#FAFCFA', '#F4F8F4'];

// —— Category rail cells (vertical strip) ——
export const CashierCategoryRailShimmer = ({
  cellCount = cashierCategoryRailShimmerCountDefault,
}) => (
  <Fragment>
    {Array.from({ length: cellCount }).map((_, i) => (
      <View key={i} style={rail.cellOuter}>
        <View style={rail.card}>
          <ShimmerPlaceholder style={rail.imgBand} autoRun={true} visible={false} />
          <View style={rail.footer}>
            <ShimmerPlaceholder style={rail.titleLine} autoRun={true} visible={false} />
          </View>
        </View>
      </View>
    ))}
  </Fragment>
);

const rail = StyleSheet.create({
  cellOuter: {
    width: '100%',
    marginBottom: theme.spacing.xs + 2,
  },
  card: {
    width: '100%',
    backgroundColor: theme.colors.backgroundGray,
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    ...theme.shadows.small,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
  },
  imgBand: {
    width: '100%',
    height: CAT_CARD_IMAGE_H,
    borderRadius: 0,
  },
  footer: {
    paddingHorizontal: 5,
    paddingVertical: theme.spacing.xs + 2,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: CAT_CARD_INFO_MIN_H,
    backgroundColor: theme.colors.card,
    borderBottomLeftRadius: theme.borderRadius.lg,
    borderBottomRightRadius: theme.borderRadius.lg,
  },
  titleLine: {
    width: '72%',
    height: 12,
    borderRadius: theme.borderRadius.xs,
  },
});

// —— Horizontal menu pills (CategoryList-style) ——
export const CashierCategoryListShimmer = ({
  pillCount = cashierMenuListShimmerCountDefault,
}) =>
  pillCount > 0
    ? [...Array.from({ length: pillCount }).keys()].flatMap((index) => {
        const pill = (
          <View key={`p-${index}`} style={pills.wrap}>
            <View style={pills.pill}>
              <ShimmerPlaceholder style={pills.avatar} autoRun={true} visible={false} />
              <ShimmerPlaceholder style={pills.label} autoRun={true} visible={false} />
            </View>
          </View>
        );
        if (index >= pillCount - 1) return [pill];
        return [pill, <View key={`sp-${index}`} style={pills.spacer} />];
      })
    : null;

const pills = StyleSheet.create({
  wrap: {
    marginRight: theme.spacing.sm + 2,
  },
  spacer: {
    width: theme.spacing.sm + 2,
  },
  pill: {
    paddingLeft: theme.spacing.sm,
    paddingRight: theme.spacing.lg - 2,
    paddingVertical: theme.spacing.sm - 2,
    borderRadius: theme.borderRadius.round,
    backgroundColor: theme.colors.backgroundGray,
    width: 120,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  label: {
    width: 60,
    height: 16,
    borderRadius: theme.borderRadius.base,
  },
});

// —— Single item row ——
const CashierMenuItemRowShimmer = () => (
  <LinearGradient colors={['#FFFFFF', '#FBFDF9']} style={row.card} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
    <View style={row.inner}>
      <ShimmerPlaceholder style={row.thumb} autoRun={true} visible={false} />
      <View style={row.middle}>
        <ShimmerPlaceholder style={row.title} autoRun={true} visible={false} />
        <ShimmerPlaceholder style={row.sub} autoRun={true} visible={false} />
        <ShimmerPlaceholder style={row.price} autoRun={true} visible={false} />
      </View>
      <View style={row.btns}>
        <ShimmerPlaceholder style={row.btn} autoRun={true} visible={false} />
        <ShimmerPlaceholder style={row.btn} autoRun={true} visible={false} />
      </View>
    </View>
  </LinearGradient>
);

const row = StyleSheet.create({
  card: {
    borderRadius: theme.borderRadius.md,
    marginBottom: theme.spacing.xs + 2,
    borderWidth: 1,
    borderColor: 'rgba(111,154,97,0.12)',
    overflow: 'hidden',
    ...theme.shadows.small,
    shadowOpacity: 0.05,
    elevation: 1,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingRight: theme.spacing.sm,
    paddingLeft: 0,
    minHeight: ITEM_ROW_MIN_H,
  },
  thumb: {
    width: ITEM_ROW_IMG_W,
    minHeight: ITEM_ROW_MIN_H,
    borderTopLeftRadius: 0,
    borderBottomLeftRadius: 0,
    borderTopRightRadius: theme.borderRadius.sm,
    borderBottomRightRadius: theme.borderRadius.sm,
  },
  middle: {
    flex: 1,
    justifyContent: 'center',
    marginRight: theme.spacing.sm,
    paddingVertical: theme.spacing.xs + 2,
    minHeight: ITEM_ROW_THUMB_MIN_H,
  },
  title: {
    width: '88%',
    height: 12,
    marginBottom: theme.spacing.sm - 2,
    borderRadius: theme.borderRadius.xs,
  },
  sub: {
    width: '62%',
    height: 11,
    marginBottom: theme.spacing.sm - 2,
    borderRadius: theme.borderRadius.xs,
  },
  price: {
    width: 56,
    height: 13,
    borderRadius: theme.borderRadius.xs,
  },
  btns: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.xs + 2,
    flexShrink: 0,
    justifyContent: 'center',
  },
  btn: {
    width: ITEM_ACTION_SIZE,
    height: ITEM_ACTION_SIZE,
    borderRadius: theme.borderRadius.md,
  },
});

// —— Item list body (FlatList empty) ——
export const CashierMenuItemListShimmer = ({
  rowCount = cashierMenuItemListShimmerDefaultCount,
}) => (
  <View style={list.wrap}>
    {Array.from({ length: rowCount }).map((_, i) => (
      <CashierMenuItemRowShimmer key={i} />
    ))}
  </View>
);

const list = StyleSheet.create({
  wrap: {
    paddingTop: 4,
    width: '100%',
  },
});

// —— Full browse shell (initial load) ——
const CashierMenuBrowseShimmer = ({
  categoryCellCount = cashierCategoryRailShimmerCountDefault,
  menuPillCount = cashierMenuListShimmerCountDefault,
  itemRowCount = cashierMenuItemListShimmerDefaultCount,
}) => (
  <View style={shell.root}>
    <View style={shell.outerRow}>
      <View style={shell.categoryRail}>
        <LinearGradient
          pointerEvents="none"
          colors={CATEGORY_RAIL_BG}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <ScrollView
          style={shell.categoryScroll}
          contentContainerStyle={shell.categoryScrollContent}
          showsVerticalScrollIndicator
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
        >
          <CashierCategoryRailShimmer cellCount={categoryCellCount} />
        </ScrollView>
      </View>

      <View style={shell.mainPane}>
        <View style={shell.menuBar}>
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            style={shell.menuListScroll}
            contentContainerStyle={shell.menuListScrollInner}
            keyboardShouldPersistTaps="handled"
          >
            <CashierCategoryListShimmer pillCount={menuPillCount} />
          </ScrollView>
        </View>

        <ScrollView
          style={shell.itemsPane}
          contentContainerStyle={shell.flatContent}
          nestedScrollEnabled
          showsVerticalScrollIndicator
          keyboardShouldPersistTaps="handled"
        >
          <CashierMenuItemListShimmer rowCount={itemRowCount} />
        </ScrollView>
      </View>
    </View>
  </View>
);

const shell = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  outerRow: {
    flex: 1,
    flexDirection: 'row',
    minHeight: 0,
  },
  categoryRail: {
    width: CATEGORY_RAIL_WIDTH,
    flexGrow: 0,
    flexShrink: 0,
    position: 'relative',
    overflow: 'hidden',
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: theme.colors.borderLight,
    paddingBottom: theme.spacing.sm,
  },
  categoryScroll: {
    flex: 1,
  },
  categoryScrollContent: {
    paddingTop: theme.spacing.xs,
    paddingHorizontal: 5,
    paddingBottom: theme.spacing.md,
  },
  mainPane: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    flexDirection: 'column',
    backgroundColor: 'transparent',
  },
  menuBar: {
    flexShrink: 0,
    justifyContent: 'flex-start',
    alignItems: 'stretch',
    paddingTop: theme.spacing.sm,
    backgroundColor: 'transparent',
  },
  menuListScroll: {
    alignSelf: 'stretch',
    paddingVertical: theme.spacing.xs,
    marginBottom: theme.spacing.sm,
  },
  menuListScrollInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingLeft: theme.spacing.sm,
    paddingRight: theme.spacing.sm,
    minHeight: 52,
  },
  itemsPane: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
  },
  flatContent: {
    paddingHorizontal: theme.spacing.sm,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xxl,
  },
});

export default CashierMenuBrowseShimmer;
