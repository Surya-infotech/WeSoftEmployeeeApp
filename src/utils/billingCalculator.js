/**
 * Centralized Cart Billing & Tax Breakdown Calculator for SavoryOps EmployeeApp.
 * Delegates shared billing math to `./billingCalculatorCore` with EmployeeApp hooks.
 */
import { computeCoreCartBilling } from "./billingCalculatorCore";
import { calculateLocalCouponDiscount } from "./couponService";
import { getOrderItemBaseLineAmount, isWeightedOrderItem } from "./scaleBarcodeParser";

const getEmployeeItemBaseAmount = (item) => getOrderItemBaseLineAmount(item);

export const computeCartBilling = (
  items,
  payload,
  selectedOrderType = null,
  appliedCoupon = null,
  decimalPlaces = undefined,
  appliedMembership = null
) =>
  computeCoreCartBilling(items, payload, selectedOrderType, appliedCoupon, {
    decimalPlaces,
    appliedMembership,
    couponCalculator: calculateLocalCouponDiscount,
    isWeightedFn: isWeightedOrderItem,
    getItemBaseAmountFn: getEmployeeItemBaseAmount,
    strictQuantityField: true,
    strictAddonPriceField: true,
    membershipMode: "employee",
    couponSnapshotMode: "employee",
    includeLoyaltyFields: false,
    emptyCartIncludeEmployeeLoyaltyZero: true,
  });
