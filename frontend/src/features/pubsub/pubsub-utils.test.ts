import { describe, expect, it } from 'vitest';
import { filterPubSubMessages, parsePubSubDisplayMessage } from './pubsub-utils';

describe('pubsub-utils', () => {
  it('detects and pretty-prints JSON payloads', () => {
    const msg = parsePubSubDisplayMessage(
      {
        type: 'message',
        channel: 'orders:created',
        pattern: null,
        data: '{"id":42,"ok":true}',
        timestamp: '2026-12-29T06:00:00Z',
        size: 19,
      },
      'ps-1',
    );
    expect(msg.isJson).toBe(true);
    expect(msg.prettyJson).toContain('"id": 42');
  });

  it('handles plain text payloads and filters across channel/pattern/data', () => {
    const m1 = parsePubSubDisplayMessage(
      {
        type: 'pmessage',
        channel: 'alerts:cpu',
        pattern: 'alerts:*',
        data: 'high load',
        timestamp: '2026-12-29T06:00:00Z',
        size: 9,
      },
      'ps-2',
    );
    const m2 = parsePubSubDisplayMessage(
      {
        type: 'message',
        channel: 'chat:general',
        pattern: null,
        data: 'hello world',
        timestamp: '2026-12-29T06:00:01Z',
        size: 11,
      },
      'ps-3',
    );
    expect(m1.isJson).toBe(false);
    expect(filterPubSubMessages([m1, m2], 'alerts:*')).toHaveLength(1);
    expect(filterPubSubMessages([m1, m2], 'hello')).toHaveLength(1);
  });
});
