import Constants from 'expo-constants';

const getBaseUrl = (overrideUrl) =>
  overrideUrl ||
  Constants.expoConfig?.extra?.BACKEND_URL ||
  Constants.manifest?.extra?.BACKEND_URL ||
  '';

export const PLAN_ICON_NAMES = {
  crown: 'workspace-premium',
  card_membership: 'card-membership',
  star: 'star',
  diamond: 'diamond',
  verified: 'verified',
  loyalty: 'loyalty',
  award: 'emoji-events',
  bolt: 'bolt',
};

export const normalizeMemberCode = (code) => String(code || '').trim().toUpperCase();

const buildEndpointUrl = (baseUrl, rolePath, action, ownerId, branchId) => {
  const clean = String(rolePath || 'Cashier').trim().toLowerCase();
  if (clean === 'waiter') {
    return `${baseUrl}/Employee/Cart/${action}/${ownerId}/${branchId}`;
  }
  return `${baseUrl}/Employee/Cart/Cashier/${action}/${ownerId}/${branchId}`;
};

export const validateMembershipForOrder = async ({
  backendUrl,
  ownerId,
  branchId,
  memberCode = '',
  membershipId = null,
  phone = '',
  customerId = null,
  orderType = '',
  subtotal = 0,
  items = [],
  channel = 'employee_app',
  rolePath = 'Cashier',
} = {}) => {
  const baseUrl = getBaseUrl(backendUrl);
  if (!baseUrl || !ownerId || !branchId) {
    return { valid: false, enabled: false, membership: null, membershipDiscountAmount: 0 };
  }

  const url = buildEndpointUrl(baseUrl, rolePath, 'ValidateMembership', ownerId, branchId);
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
    body: JSON.stringify({
      memberCode: normalizeMemberCode(memberCode),
      membershipId,
      phone: String(phone || '').trim(),
      customerId,
      ordertype: orderType,
      subtotalprice: Number(subtotal) || 0,
      items: Array.isArray(items)
        ? items.map((it) => ({
            itemid: Number(it.itemid ?? it.itemId),
            itemname: it.itemname || it.name || '',
            price: Number(it.price ?? it.itemprice ?? 0),
            qty: Number(it.quantity ?? it.qty ?? 1) || 1,
          }))
        : [],
      channel,
    }),
  });

  const data = await response.json().catch(() => ({}));
  return {
    valid: Boolean(response.ok && data?.valid && data?.membership),
    enabled: Boolean(data?.enabled),
    membership: data?.membership || null,
    membershipDiscountAmount: Number(data?.membershipDiscountAmount || 0),
    orderDiscount: Number(data?.orderDiscount || 0),
    allowanceSavings: Number(data?.allowanceSavings || 0),
    allowCouponStacking: Boolean(data?.allowCouponStacking),
    totalSavings: Number(data?.totalSavings || data?.membershipDiscountAmount || 0),
    benefits: data?.benefits || {},
    message: data?.message || '',
  };
};
