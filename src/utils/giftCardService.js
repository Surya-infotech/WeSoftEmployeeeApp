const EMP_HEADERS = {
    'Content-Type': 'application/json',
    'x-user': 'admin',
};

export const extractGiftCardQrToken = (rawInput) => {
    const str = String(rawInput || '').trim();
    if (!str) return '';
    if (str.startsWith('GC1.')) {
        const directMatch = str.match(/^GC1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/);
        return directMatch ? directMatch[0] : '';
    }
    try {
        if (/^https?:\/\//i.test(str) || str.includes('claimToken=') || str.includes('qrToken=')) {
            const parsedUrl = str.startsWith('http')
                ? new URL(str)
                : new URL(`https://local.invalid/?${str.replace(/^\?/, '')}`);
            const paramToken =
                parsedUrl.searchParams.get('claimToken') ||
                parsedUrl.searchParams.get('qrToken') ||
                parsedUrl.searchParams.get('token');
            if (paramToken) {
                const cleanParam = String(paramToken).trim();
                if (cleanParam.startsWith('GC1.')) {
                    const paramMatch = cleanParam.match(/^GC1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/);
                    if (paramMatch) return paramMatch[0];
                }
            }
        }
    } catch {
        /* ignore URL parse error and try regex */
    }
    const embeddedMatch = str.match(/GC1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/);
    return embeddedMatch ? embeddedMatch[0] : '';
};

export const checkEmployeeGiftCardBalance = async ({
    backendUrl,
    ownerId,
    branchId,
    qrToken = '',
}) => {
    const cleanQr = extractGiftCardQrToken(qrToken);
    if (!backendUrl || !ownerId || !branchId || !cleanQr) {
        return { ok: false, status: 400, data: {} };
    }
    try {
        const res = await fetch(`${backendUrl}/Employee/Home/CheckGiftCardBalance/${ownerId}/${branchId}`, {
            method: 'POST',
            headers: EMP_HEADERS,
            body: JSON.stringify({ qrToken: cleanQr }),
        });
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok, status: res.status, data };
    } catch {
        return { ok: false, status: 500, data: {} };
    }
};
