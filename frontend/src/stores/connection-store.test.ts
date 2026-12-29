import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  _resetLifecycleForTests,
  createScopedAbortController,
  getActiveConnectionId,
  registerWebSocket,
} from '@/lib/connection-lifecycle';
import { type ConnectionOut, useConnectionStore } from './connection-store';

function makeConn(overrides: Partial<ConnectionOut> & { id: string; name: string }): ConnectionOut {
  return {
    host: '127.0.0.1',
    port: 6379,
    db: 0,
    use_tls: false,
    env: 'LOCAL',
    conn_type: 'standalone',
    source: 'ui',
    read_only: false,
    has_password: false,
    is_active: false,
    is_connected: true,
    is_selected: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('useConnectionStore', () => {
  beforeEach(() => {
    _resetLifecycleForTests();
    useConnectionStore.getState()._resetForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('aborts in-flight requests and closes WebSockets of previous connection on selectCluster', async () => {
    useConnectionStore.setState({
      connections: [
        makeConn({ id: 'c1', name: 'Cluster 1', port: 6379, env: 'LOCAL' }),
        makeConn({ id: 'c2', name: 'Cluster 2', port: 6380, env: 'DEV' }),
      ],
      activeConnectionId: 'c1',
    });

    const { controller: oldCtrl } = createScopedAbortController('c1', 'memory-scan');
    const closeSpy = vi.fn();
    registerWebSocket('c1', {
      readyState: 1,
      close: closeSpy,
      addEventListener: vi.fn(),
    } as unknown as WebSocket);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/connections/c2/select')) {
        return jsonResponse({
          status: {
            connected: true,
            connection_id: 'c2',
            connection_name: 'Cluster 2',
            env: 'DEV',
            read_only: false,
            conn_type: 'standalone',
            is_cluster: false,
            dbsize: 42,
            latency_ms: 1.5,
          },
        });
      }
      if (url.includes('/api/connections')) {
        return jsonResponse([
          makeConn({ id: 'c1', name: 'Cluster 1', port: 6379, env: 'LOCAL' }),
          makeConn({ id: 'c2', name: 'Cluster 2', port: 6380, env: 'DEV', is_selected: true }),
        ]);
      }
      return jsonResponse({});
    });

    await useConnectionStore.getState().selectCluster('c2');

    expect(oldCtrl.signal.aborted).toBe(true);
    expect(closeSpy).toHaveBeenCalledWith(1000, 'connection-switched');
    expect(getActiveConnectionId()).toBe('c2');
    expect(useConnectionStore.getState().activeConnectionId).toBe('c2');
    expect(useConnectionStore.getState().status?.dbsize).toBe(42);
  });

  it('never fires diagnostic endpoints when switching clusters', async () => {
    const calledUrls: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      calledUrls.push(url);
      if (url.includes('/select')) return jsonResponse({ status: 'selected' });
      if (url.includes('/api/status')) {
        return jsonResponse({
          connected: true,
          connection_id: 'c2',
          connection_name: 'C2',
          conn_type: 'standalone',
          is_cluster: false,
        });
      }
      return jsonResponse({});
    });

    useConnectionStore.setState({
      connections: [makeConn({ id: 'c2', name: 'C2', port: 6380, env: 'PROD' })],
    });

    await useConnectionStore.getState().selectCluster('c2');

    const forbidden = [
      '/api/memory',
      '/api/slowlog',
      '/api/clients',
      '/api/topology',
      '/api/benchmark',
      '/api/pubsub',
    ];
    for (const bad of forbidden) {
      expect(calledUrls.some((u) => u.includes(bad))).toBe(false);
    }
  });
});
