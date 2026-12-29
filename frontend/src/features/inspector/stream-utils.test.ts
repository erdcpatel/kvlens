import { describe, expect, it } from 'vitest';
import {
  filterStreamEntries,
  normalizeStreamEntries,
  parseStreamIdTimestamp,
} from './stream-utils';

describe('stream-utils', () => {
  it('parses millisecond timestamp and relative time from Redis Stream ID', () => {
    const tenSecondsAgo = Date.now() - 10_000;
    const res = parseStreamIdTimestamp(`${tenSecondsAgo}-0`);
    expect(res.timestampMs).toBe(tenSecondsAgo);
    expect(res.formattedDate).toContain('UTC');
    expect(res.relativeTime).toContain('AGO');
  });

  it('normalizes both object and tuple stream entries without [object Object]', () => {
    const entries = normalizeStreamEntries([
      { id: '1700000000000-0', fields: { event: 'order_created', amount: 42 } },
      ['1700000001000-1', { event: 'payment_ok' }],
    ]);
    expect(entries).toHaveLength(2);
    expect(entries[0].fields).toEqual({ event: 'order_created', amount: '42' });
    expect(entries[1].id).toBe('1700000001000-1');
  });

  it('filters stream entries by ID, field name, or value', () => {
    const entries = normalizeStreamEntries([
      { id: '1700000000000-0', fields: { user: 'alice', action: 'login' } },
      { id: '1700000001000-1', fields: { user: 'bob', action: 'logout' } },
    ]);
    expect(filterStreamEntries(entries, 'alice')).toHaveLength(1);
    expect(filterStreamEntries(entries, '1700000001000')).toHaveLength(1);
    expect(filterStreamEntries(entries, 'action')).toHaveLength(2);
  });
});
