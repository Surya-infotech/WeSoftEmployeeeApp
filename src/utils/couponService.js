import Constants from 'expo-constants';

const getBaseUrl = (overrideUrl) =>
  overrideUrl ||
  Constants.expoConfig?.extra?.BACKEND_URL ||
  Constants.manifest?.extra?.BACKEND_URL ||
  '';

export const normalizeCouponCode = (code) => String(code || '').trim().toUpperCase();

const normalizeOrderTypeKey = (ot) => {
  const s = typeof ot === 'object' ? (ot?.ordertypename || ot?.ordertypeid || '') : (ot || '');
  return String(s).trim().toLowerCase().replace(/[\s_-]+/g, '');
};

/**
 * Mirrors server `computeCouponDiscount` in `utils/orderBillingRecalculator.js`
 * with min-order guard.
 */
export const calculateLocalCouponDiscount = (coupon, subtotal, decimalPlaces = 2) => {
  const sub = Math.max(0, Number(subtotal) || 0);
  if (!coupon || sub <= 0) return 0;

  const minOrder = Number(coupon.minorderamount ?? coupon.minOrderAmount ?? 0) || 0;
  if (minOrder > 0 && sub < minOrder) {
    return 0;
  }

  let raw = 0;
  const type = String(coupon.discounttype || '').toLowerCase();
  const val = Number(coupon.discountvalue ?? coupon.discountValue ?? 0) || 0;

  if (type === 'percentage') {
    raw = sub * (val / 100);
    const cap = Number(coupon.maxdiscountamount ?? coupon.maxDiscountAmount ?? 0) || 0;
    if (cap > 0) {
      raw = Math.min(raw, cap);
    }
  } else if (val > 0) {
    raw = val;
  } else if (coupon.discountAmount != null || coupon.discountamount != null) {
    raw = Number(coupon.discountAmount ?? coupon.discountamount) || 0;
  }

  const clamped = Math.min(sub, Math.max(0, raw));
  return parseFloat(clamped.toFixed(decimalPlaces));
};

/**
 * Checks locally whether an already-applied coupon still satisfies minimum order
 * amount and order type constraints when the cart or order type changes.
 */
export const checkAppliedCouponEligibility = (coupon, { subtotal = 0, orderType = '' } = {}) => {
  if (!coupon || !coupon.couponcode) return { valid: true };
  const sub = Number(subtotal) || 0;
  const minOrder = Number(coupon.minorderamount ?? coupon.minOrderAmount ?? 0) || 0;
  if (sub <= 0 || (minOrder > 0 && sub < minOrder)) {
    return { valid: false, reason: 'min_order', minorderamount: minOrder };
  }

  const allowedTypes = Array.isArray(coupon.ordertypes) ? coupon.ordertypes : [];
  if (allowedTypes.length > 0 && orderType) {
    const targetKey = normalizeOrderTypeKey(orderType);
    const matches = allowedTypes.some((t) => normalizeOrderTypeKey(t) === targetKey);
    if (!matches) {
      return { valid: false, reason: 'order_type', ordertypes: allowedTypes };
    }
  }

  return { valid: true };
};

const buildCartEndpointUrl = (baseUrl, rolePath, action, ownerId, branchId) => {
  const clean = String(rolePath || 'Cashier').trim().toLowerCase();
  if (clean === 'waiter') {
    return `${baseUrl}/Employee/Cart/${action}/${ownerId}/${branchId}`;
  }
  if (clean === 'home') {
    return `${baseUrl}/Employee/Home/${action}/${ownerId}/${branchId}`;
  }
  return `${baseUrl}/Employee/Cart/Cashier/${action}/${ownerId}/${branchId}`;
};

export const fetchAvailableCoupons = async ({
  backendUrl,
  ownerId,
  branchId,
  orderType = '',
  subtotal = 0,
  phone = '',
  customerId = null,
  channel = 'employee_app',
  rolePath = 'Cashier',
} = {}) => {
  const baseUrl = getBaseUrl(backendUrl);
  if (!baseUrl || !ownerId || !branchId) {
    return { ok: false, enabled: false, coupons: [] };
  }

  const pathPrefix = buildCartEndpointUrl(baseUrl, rolePath, 'GetAvailableCoupons', ownerId, branchId);

  const params = new URLSearchParams();
  if (orderType) params.set('ordertype', String(orderType));
  if (subtotal !== undefined && subtotal !== null) params.set('subtotalprice', String(Number(subtotal) || 0));
  if (phone) params.set('phone', String(phone).trim());
  if (customerId !== undefined && customerId !== null && String(customerId).trim() !== '') {
    params.set('customerid', String(customerId));
  }
  if (channel) params.set('channel', channel);

  const response = await fetch(`${pathPrefix}?${params.toString()}`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return {
      ok: false,
      enabled: Boolean(data?.enabled),
      coupons: [],
      message: data?.message || '',
    };
  }

  return {
    ok: true,
    enabled: data?.enabled !== false,
    coupons: Array.isArray(data?.coupons) ? data.coupons : [],
    message: data?.message || '',
  };
};

export const validateCouponCode = async ({
  backendUrl,
  ownerId,
  branchId,
  couponCode,
  orderType = '',
  subtotal = 0,
  phone = '',
  customerId = null,
  channel = 'employee_app',
  rolePath = 'Cashier',
} = {}) => {
  const baseUrl = getBaseUrl(backendUrl);
  const cleanCode = normalizeCouponCode(couponCode);
  if (!baseUrl || !ownerId || !branchId || !cleanCode) {
    return { valid: false, message: '', messageKey: 'couponcoderequired' };
  }

  const url = buildCartEndpointUrl(baseUrl, rolePath, 'ValidateCoupon', ownerId, branchId);

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
    body: JSON.stringify({
      couponcode: cleanCode,
      ordertype: orderType || '',
      subtotalprice: Number(subtotal) || 0,
      phone: phone ? String(phone).trim() : '',
      customerid: customerId ?? null,
      channel,
    }),
  });

  const data = await response.json().catch(() => ({}));
  return {
    valid: Boolean(response.ok && data?.valid),
    message: data?.message || '',
    discountAmount: Number(data?.discountAmount) || 0,
    coupon: data?.coupon || null,
  };
};

export const applyCouponToOrder = async ({
  backendUrl,
  orderId,
  ownerId,
  employeeId,
  couponCode = '',
  removeCoupon = false,
  channel = 'employee_app',
} = {}) => {
  const baseUrl = getBaseUrl(backendUrl);
  if (!baseUrl || !orderId || !ownerId) {
    return { ok: false, message: '', messageKey: 'missingorderparameters' };
  }

  const empSegment = employeeId || '0';
  const url = `${baseUrl}/Employee/Order/Cashier/ApplyCoupon/${orderId}/${ownerId}/${empSegment}`;
  const response = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
    body: JSON.stringify({
      couponcode: removeCoupon ? '' : normalizeCouponCode(couponCode),
      removeCoupon: Boolean(removeCoupon),
      channel,
    }),
  });

  const data = await response.json().catch(() => ({}));
  return {
    ok: response.ok,
    message: data?.message || '',
    order: data?.order || null,
    discountAmount: Number(data?.discountAmount) || 0,
    coupon: data?.coupon || null,
  };
};
