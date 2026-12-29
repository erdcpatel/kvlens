/**
 * High-performance key matcher supporting:
 * 1. Regex literals (`/pattern/flags`)
 * 2. Glob patterns (`*`, `?`)
 * 3. Regex syntax (`^`, `$`, `[...]`, `(...)`, `|`, `+`)
 * 4. Fast case-insensitive substring fallback
 */

export type KeyMatcher = (key: string) => boolean;

export function buildKeyMatcher(rawQuery: string): KeyMatcher {
  const query = rawQuery.trim();
  if (!query || query === '*') {
    return () => true;
  }

  // 1. Explicit regex literal `/pattern/flags`
  if (query.startsWith('/') && query.lastIndexOf('/') > 0) {
    const lastSlash = query.lastIndexOf('/');
    const pattern = query.slice(1, lastSlash);
    const flags = query.slice(lastSlash + 1) || 'i';
    try {
      const re = new RegExp(pattern, flags);
      return (key) => re.test(key);
    } catch {
      // Fall through to substring
    }
  }

  // 2. Glob pattern with `*` or `?` (without regex anchors)
  if ((query.includes('*') || query.includes('?')) && !/[[\]()|^$+]/.test(query)) {
    const escaped = query.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    const regexStr = `^${escaped.replace(/\*/g, '.*').replace(/\?/g, '.')}$`;
    try {
      const re = new RegExp(regexStr, 'i');
      return (key) => re.test(key);
    } catch {
      // Fall through
    }
  }

  // 3. Explicit regex syntax characters
  if (/[[\]()|^$+]/.test(query)) {
    try {
      const re = new RegExp(query, 'i');
      return (key) => re.test(key);
    } catch {
      // Fall through to substring
    }
  }

  // 4. Case-insensitive substring
  const lower = query.toLowerCase();
  return (key) => key.toLowerCase().includes(lower);
}
