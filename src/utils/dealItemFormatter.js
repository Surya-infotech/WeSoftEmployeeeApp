/**
 * Utility to format included items in a Deal / Combo / Unlimited Meal
 * Matches Owner Web implementation
 */

const formatDealItemText = (it, bundletype) => {
    if (!it) return '';
    const isUnlimitedDeal = String(bundletype || '').toLowerCase() === 'unlimited';
    const isItemUnlimited = isUnlimitedDeal && Boolean(it.isunlimited ?? it.isUnlimited);
    const qty = it.quantity ?? it.qty ?? 1;
    const name = it.itemname || it.name || '';

    if (isItemUnlimited) {
        return name;
    }

    return `${qty}x ${name}`;
};

export const formatDealItemsSummary = (items, bundletype) => {
    if (!Array.isArray(items) || items.length === 0) return '';
    return items.map((it) => formatDealItemText(it, bundletype)).filter(Boolean).join(', ');
};

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export const formatDealSchedule = (availability, getTranslation = null) => {
    if (!availability) return '';
    const t = (key) => (typeof getTranslation === 'function' ? getTranslation(key) : key);
    const type = availability.availabilityType;
    if (type === 'Weekly') {
        const days = Array.isArray(availability.availableDays) ? availability.availableDays : [];
        if (days.length === 0 || days.length === 7) return t('alldays');
        return days.map((d) => (DAY_KEYS[d] ? t(DAY_KEYS[d]) : d)).join(', ');
    }
    if (type === 'Custom Date') {
        const start = availability.startDate || '';
        const end = availability.endDate || '';
        if (start && end) return `${start} - ${end}`;
        if (start) return `${t('starts')} ${start}`;
        if (end) return `${t('until')} ${end}`;
    }
    if (type === 'Always') {
        return t('alldays');
    }
    return '';
};

export const formatMealSessions = (sessions) => {
    if (!Array.isArray(sessions) || sessions.length === 0) return '';
    return sessions.join(', ');
};
