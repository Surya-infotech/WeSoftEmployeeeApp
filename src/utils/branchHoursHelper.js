/**
 * Branch operating hours and after-hours order type restrictions helper
 * Matches Owner Web implementation (PosOrder.jsx)
 */

/**
 * Checks whether a given order type is blocked outside branch operating hours.
 * 
 * @param {string} orderTypeName - Name of the order type (e.g. "Quick Order", "Dine-in", "Takeaway", "Delivery")
 * @param {object|null} branchStatus - Branch status object returned from backend
 * @param {object|null} afterHoursOrdering - After-hours ordering setting object
 * @returns {boolean} - true if blocked, false if allowed
 */
export const isOrderTypeBlockedAfterHours = (orderTypeName, branchStatus, afterHoursOrdering) => {
  if (!branchStatus) return false;
  const isBranchClosed = branchStatus.isOpen === false;
  if (!isBranchClosed) return false;

  const isAfterHours = Boolean(afterHoursOrdering?.status ?? branchStatus.isAfterHours);
  if (!isAfterHours) return true;

  const allowedList = (
    afterHoursOrdering?.allowedOrderTypes ||
    branchStatus.allowedOrderTypes ||
    []
  ).map((t) => String(t).toLowerCase().trim());

  const nameNormalized = String(orderTypeName || '').toLowerCase().trim();
  return !allowedList.includes(nameNormalized);
};
