import { formatRelativeTime } from '@/lib/format';

export interface ParsedStreamEntry {
  id: string;
  timestampMs: number | null;
  formattedDate: string | null;
  relativeTime: string | null;
  fields: Record<string, string>;
}

/**
 * Parse a Redis Stream ID (`<ms>-<seq>`) into a millisecond timestamp, formatted date, and relative tag.
 */
export function parseStreamIdTimestamp(id: string): {
  timestampMs: number | null;
  formattedDate: string | null;
  relativeTime: string | null;
} {
  const dashIdx = id.indexOf('-');
  const msStr = dashIdx === -1 ? id : id.slice(0, dashIdx);
  const ms = Number(msStr);
  if (!Number.isFinite(ms) || ms <= 0) {
    return { timestampMs: null, formattedDate: null, relativeTime: null };
  }
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) {
    return { timestampMs: null, formattedDate: null, relativeTime: null };
  }
  return {
    timestampMs: ms,
    formattedDate: date.toISOString().replace('T', ' ').replace('Z', ' UTC'),
    relativeTime: formatRelativeTime(Math.floor(ms / 1000)).toUpperCase(),
  };
}

/**
 * Normalize backend Redis Stream entries (either `{ id, fields }` or `[id, fields]`) into typed objects.
 */
export function normalizeStreamEntries(raw: unknown): ParsedStreamEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: ParsedStreamEntry[] = [];

  for (const item of raw) {
    let id = '';
    let rawFields: unknown = {};

    if (Array.isArray(item) && item.length >= 2) {
      id = String(item[0]);
      rawFields = item[1];
    } else if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      id = String(obj.id ?? '');
      rawFields = obj.fields ?? obj.data ?? {};
    }

    if (!id) continue;

    const fields: Record<string, string> = {};
    if (rawFields && typeof rawFields === 'object' && !Array.isArray(rawFields)) {
      for (const [k, v] of Object.entries(rawFields as Record<string, unknown>)) {
        fields[k] = typeof v === 'string' ? v : JSON.stringify(v);
      }
    }

    const parsed = parseStreamIdTimestamp(id);
    entries.push({
      id,
      ...parsed,
      fields,
    });
  }

  return entries;
}

/**
 * Client-side filter across Stream entry ID, field names, and field values.
 */
export function filterStreamEntries(
  entries: ParsedStreamEntry[],
  query: string,
): ParsedStreamEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter((entry) => {
    if (entry.id.toLowerCase().includes(q)) return true;
    for (const [k, v] of Object.entries(entry.fields)) {
      if (k.toLowerCase().includes(q) || v.toLowerCase().includes(q)) {
        return true;
      }
    }
    return false;
  });
}
