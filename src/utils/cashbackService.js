const EMP_HEADERS = {
    'Content-Type': 'application/json',
    'x-user': 'admin',
};

export const lookupEmployeeCustomerWallet = async ({
    backendUrl,
    ownerId,
    branchId,
    phone = '',
    customerId = null,
    orderAmount = 0,
    hasCoupon = false,
    hasMembership = false,
    hasLoyaltyPoints = false,
}) => {
    if (!backendUrl || !ownerId || !branchId) return null;
    try {
        const params = new URLSearchParams();
        if (phone) params.set('phone', String(phone).trim());
        if (customerId != null) params.set('customerId', String(customerId));
        if (Number(orderAmount) > 0) params.set('orderAmount', String(orderAmount));
        if (hasCoupon) params.set('hasCoupon', 'true');
        if (hasMembership) params.set('hasMembership', 'true');
        if (hasLoyaltyPoints) params.set('hasLoyaltyPoints', 'true');
        const qs = params.toString();
        const res = await fetch(
            `${backendUrl}/Employee/Home/LookupCustomerWallet/${ownerId}/${branchId}${qs ? `?${qs}` : ''}`,
            { method: 'GET', headers: EMP_HEADERS }
        );
        const data = await res.json().catch(() => null);
        return res.ok ? data : null;
    } catch {
        return null;
    }
};
