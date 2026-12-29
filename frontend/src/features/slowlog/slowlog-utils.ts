import type { components } from '@/lib/api-types';

export type SlowlogEntry = components['schemas']['SlowlogEntry'];
export type TimeHorizon = 'all' | '5m' | '15m' | '1h' | '24h';

export const TIME_HORIZON_SECONDS: Record<TimeHorizon, number | null> = {
  all: null,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '24h': 86400,
};

/**
 * Filter slowlog entries by Time Horizon window and command/client search query.
 */
export function filterSlowlogEntries(
  entries: SlowlogEntry[],
  horizon: TimeHorizon,
  query: string,
  nowSec = Math.floor(Date.now() / 1000),
): SlowlogEntry[] {
  const windowSec = TIME_HORIZON_SECONDS[horizon];
  const cutoff = windowSec !== null ? nowSec - windowSec : null;
  const q = query.trim().toLowerCase();

  return entries.filter((entry) => {
    if (cutoff !== null && entry.timestamp < cutoff) {
      return false;
    }
    if (!q) return true;
    const cmdStr = entry.command.join(' ').toLowerCase();
    return (
      cmdStr.includes(q) ||
      (entry.client_ip ?? '').toLowerCase().includes(q) ||
      (entry.client_name ?? '').toLowerCase().includes(q) ||
      (entry.node ?? '').toLowerCase().includes(q)
    );
  });
}

/**
 * Normalize Redis SLOWLOG command tokens: standalone Redis may return a single
 * space-joined command string inside a 1-element array.
 */
export function tokenizeSlowlogCommand(command: string[]): string[] {
  if (command.length === 1 && command[0] && command[0].includes(' ')) {
    return command[0].trim().split(/\s+/);
  }
  return command;
}

/**
 * Extract Lua script details (script body, KEYS, ARGV) for EVAL / EVALSHA commands.
 */
export function extractLuaInfo(command: string[]): {
  isLua: boolean;
  verb: string;
  scriptOrSha: string;
  numKeys: number;
  keys: string[];
  argv: string[];
} | null {
  const tokens = tokenizeSlowlogCommand(command);
  if (tokens.length < 3) return null;
  const verb = (tokens[0] ?? '').toUpperCase();
  if (verb !== 'EVAL' && verb !== 'EVALSHA' && verb !== 'EVAL_RO' && verb !== 'EVALSHA_RO') {
    return null;
  }
  const scriptOrSha = tokens[1] ?? '';
  const numKeys = Math.max(0, Number.parseInt(tokens[2] ?? '0', 10) || 0);
  const rest = tokens.slice(3);
  return {
    isLua: true,
    verb,
    scriptOrSha,
    numKeys,
    keys: rest.slice(0, numKeys),
    argv: rest.slice(numKeys),
  };
}

/**
 * Build CSV content for slowlog export with spreadsheet formula injection neutralization.
 */
export function buildSlowlogCsv(entries: SlowlogEntry[]): string {
  const esc = (v: string | number | null | undefined) => {
    const raw = String(v ?? '');
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const header = ['ID', 'Timestamp', 'Duration_ms', 'Command', 'Client_IP', 'Client_Name', 'Node'];
  const rows = entries.map((e) =>
    [
      esc(e.id),
      esc(e.time_str),
      esc(e.duration_ms.toFixed(2)),
      esc(e.command.join(' ')),
      esc(e.client_ip ?? ''),
      esc(e.client_name ?? ''),
      esc(e.node ?? ''),
    ].join(','),
  );
  return [header.join(','), ...rows].join('\n');
}
