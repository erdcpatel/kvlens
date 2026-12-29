import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  formatDurationMs,
  formatIdleTime,
  formatNumber,
  formatRelativeTime,
  formatTtl,
} from './format';
import { buildKeyMatcher } from './matchers';

describe('format utilities', () => {
  it('formats bytes cleanly', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.00 KB');
    expect(formatBytes(1024 * 1024 * 1.5)).toBe('1.50 MB');
  });

  it('formats TTL and idle times', () => {
    expect(formatTtl(-1)).toBe('No TTL');
    expect(formatTtl(-2)).toBe('Expired');
    expect(formatTtl(45)).toBe('45s');
    expect(formatTtl(125)).toBe('2m 5s');
    expect(formatIdleTime(3660)).toBe('1h 1m');
  });

  it('formats durations and numbers', () => {
    expect(formatDurationMs(0.4)).toBe('400µs');
    expect(formatDurationMs(12.34)).toBe('12.3ms');
    expect(formatNumber(12345)).toBe((12345).toLocaleString());
  });

  it('formats relative time for both Unix seconds and milliseconds', () => {
    const nowMs = Date.now();
    expect(formatRelativeTime(nowMs - 2000)).toBe('just now');
    expect(formatRelativeTime(Math.floor((nowMs - 120_000) / 1000))).toBe('2m ago');
    expect(formatRelativeTime(nowMs - 7200_000)).toBe('2h ago');
  });
});

describe('buildKeyMatcher', () => {
  it('matches globs, regex literals, and substrings', () => {
    const glob = buildKeyMatcher('user:*:profile');
    expect(glob('user:42:profile')).toBe(true);
    expect(glob('order:42:profile')).toBe(false);

    const regex = buildKeyMatcher('/^sess:[0-9]+$/');
    expect(regex('sess:123')).toBe(true);
    expect(regex('sess:abc')).toBe(false);

    const sub = buildKeyMatcher('CACHE');
    expect(sub('app:cache:items')).toBe(true);
  });
});
