import { describe, expect, it } from 'vitest';
import {
  buildSlowlogCsv,
  extractLuaInfo,
  filterSlowlogEntries,
  type SlowlogEntry,
} from './slowlog-utils';

const sampleEntries: SlowlogEntry[] = [
  {
    id: 10,
    timestamp: 1_700_000_000,
    time_str: '2023-11-14 22:13:20',
    duration_us: 15_200,
    duration_ms: 15.2,
    command: ['EVAL', 'return redis.call("GET", KEYS[1])', '1', 'session:42', 'arg1'],
    client_ip: '127.0.0.1:51234',
    client_name: 'api-worker',
    node: '127.0.0.1:7000',
  },
  {
    id: 9,
    timestamp: 1_699_999_000,
    time_str: '2023-11-14 21:56:40',
    duration_us: 4_500,
    duration_ms: 4.5,
    command: ['HGETALL', 'user:99'],
    client_ip: '10.0.0.5:40000',
    client_name: 'billing',
    node: '127.0.0.1:7001',
  },
];

describe('slowlog-utils', () => {
  it('filters entries by Time Horizon window', () => {
    const nowSec = 1_700_000_100; // 100s after entry #10, 1100s after entry #9
    expect(filterSlowlogEntries(sampleEntries, '5m', '', nowSec).map((e) => e.id)).toEqual([10]);
    expect(filterSlowlogEntries(sampleEntries, '1h', '', nowSec).map((e) => e.id)).toEqual([10, 9]);
  });

  it('filters entries by command, client name, or node', () => {
    expect(filterSlowlogEntries(sampleEntries, 'all', 'hgetall')).toHaveLength(1);
    expect(filterSlowlogEntries(sampleEntries, 'all', 'api-worker')).toHaveLength(1);
    expect(filterSlowlogEntries(sampleEntries, 'all', '7001')).toHaveLength(1);
  });

  it('extracts Lua script, KEYS, and ARGV from EVAL commands', () => {
    const lua = extractLuaInfo(sampleEntries[0].command);
    expect(lua).not.toBeNull();
    expect(lua?.verb).toBe('EVAL');
    expect(lua?.keys).toEqual(['session:42']);
    expect(lua?.argv).toEqual(['arg1']);
    expect(extractLuaInfo(sampleEntries[1].command)).toBeNull();
  });

  it('builds properly quoted CSV output', () => {
    const csv = buildSlowlogCsv(sampleEntries);
    expect(csv).toContain('ID,Timestamp,Duration_ms,Command,Client_IP,Client_Name,Node');
    expect(csv).toContain('"HGETALL user:99"');
    expect(csv).toContain('""GET""');
  });
});
