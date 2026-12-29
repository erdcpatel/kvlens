import type { PubSubMessageFrame } from '@/lib/ws-types';

export interface PubSubDisplayMessage {
  uid: string;
  type: PubSubMessageFrame['type'];
  channel: string;
  pattern: string | null;
  data: string;
  isJson: boolean;
  prettyJson: string | null;
  timestamp: string;
  receivedAtSec: number;
  size: number;
}

export const MAX_PUBSUB_BUFFER = 1000;

export function parsePubSubDisplayMessage(
  frame: PubSubMessageFrame,
  uid: string,
): PubSubDisplayMessage {
  const dataStr = frame.data === null || frame.data === undefined ? '' : String(frame.data);
  let isJson = false;
  let prettyJson: string | null = null;
  const trimmed = dataStr.trim();
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      const parsed = JSON.parse(trimmed);
      isJson = true;
      prettyJson = JSON.stringify(parsed, null, 2);
    } catch {
      // Not valid JSON
    }
  }
  const tsMs = Date.parse(frame.timestamp);
  return {
    uid,
    type: frame.type,
    channel: frame.channel ?? '(unknown)',
    pattern: frame.pattern ?? null,
    data: dataStr,
    isJson,
    prettyJson,
    timestamp: frame.timestamp,
    receivedAtSec: Number.isNaN(tsMs) ? Math.floor(Date.now() / 1000) : Math.floor(tsMs / 1000),
    size: frame.size ?? new Blob([dataStr]).size,
  };
}

export function filterPubSubMessages(
  messages: PubSubDisplayMessage[],
  query: string,
): PubSubDisplayMessage[] {
  const q = query.trim().toLowerCase();
  if (!q) return messages;
  return messages.filter(
    (m) =>
      m.channel.toLowerCase().includes(q) ||
      (m.pattern ?? '').toLowerCase().includes(q) ||
      m.data.toLowerCase().includes(q),
  );
}

export function buildPubSubWsUrl(connId: string): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/api/ws/pubsub?conn_id=${encodeURIComponent(connId)}`;
}
