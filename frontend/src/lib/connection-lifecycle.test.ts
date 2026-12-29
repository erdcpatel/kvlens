import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  _resetLifecycleForTests,
  abortByTag,
  createScopedAbortController,
  getActiveConnectionId,
  registerWebSocket,
  switchActiveConnection,
} from './connection-lifecycle';

describe('connection-lifecycle', () => {
  beforeEach(() => {
    _resetLifecycleForTests();
  });

  it('aborts controllers and closes websockets on connection switch', () => {
    switchActiveConnection('c1');
    const { controller } = createScopedAbortController('c1', 'memory-scan');

    const closeMock = vi.fn();
    const fakeWs = {
      readyState: WebSocket.OPEN,
      close: closeMock,
      addEventListener: vi.fn(),
    } as unknown as WebSocket;

    registerWebSocket('c1', fakeWs);

    switchActiveConnection('c2');
    expect(getActiveConnectionId()).toBe('c2');
    expect(controller.signal.aborted).toBe(true);
    expect(closeMock).toHaveBeenCalledWith(1000, 'connection-switched');
  });

  it('aborts controllers selectively by tag', () => {
    switchActiveConnection('c1');
    const scan = createScopedAbortController('c1', 'keys-scan');
    const mem = createScopedAbortController('c1', 'memory-scan');

    abortByTag('keys-scan');
    expect(scan.controller.signal.aborted).toBe(true);
    expect(mem.controller.signal.aborted).toBe(false);
  });
});
