import { describe, expect, it } from 'vitest';
import { buildHashRoute, parseHashRoute } from './ui-store';

describe('ui-store hash routing', () => {
  it('parses workspace tab and optional key from URL hash', () => {
    expect(parseHashRoute('#/keys')).toEqual({ tab: 'keys', key: null });
    expect(parseHashRoute('#/memory')).toEqual({ tab: 'memory', key: null });
    expect(parseHashRoute('#/keys?key=user%3A1001')).toEqual({
      tab: 'keys',
      key: 'user:1001',
    });
    expect(parseHashRoute('#/unknown')).toEqual({ tab: 'keys', key: null });
  });

  it('builds URL hash with encoded key', () => {
    expect(buildHashRoute('slowlog', null)).toBe('#/slowlog');
    expect(buildHashRoute('keys', 'session:abc:123')).toBe('#/keys?key=session%3Aabc%3A123');
  });
});
