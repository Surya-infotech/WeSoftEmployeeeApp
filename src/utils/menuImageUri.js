const isPlaceholderUri = (uri) =>
  uri.includes('via.placeholder') || uri.includes('placeholder.com');

/**
 * Resolve a menu/category/item image URL from API fields (absolute or relative to backend).
 */
export const resolveMenuImageUri = (sources, backendUrl) => {
  const list = Array.isArray(sources) ? sources : [sources];
  const base = (backendUrl || '').replace(/\/$/, '');

  for (const raw of list) {
    if (raw == null) continue;
    let t = typeof raw === 'string' ? raw.trim() : String(raw).trim();
    if (!t || isPlaceholderUri(t)) continue;

    if (t.startsWith('//')) {
      t = `https:${t}`;
    } else if (!/^https?:\/\//i.test(t) && base) {
      t = t.startsWith('/') ? `${base}${t}` : `${base}/${t}`;
    }

    if (t && !isPlaceholderUri(t)) return t;
  }
  return null;
};

export const isUsableMenuImageUri = (uri) => {
  if (!uri || typeof uri !== 'string') return false;
  const t = uri.trim();
  return t.length > 0 && !isPlaceholderUri(t);
};