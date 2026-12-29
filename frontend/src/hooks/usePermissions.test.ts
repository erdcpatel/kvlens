import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { type ConnectionOut, useConnectionStore } from '@/stores/connection-store';
import { usePermissions } from './usePermissions';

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
    is_active: true,
    is_connected: true,
    is_selected: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('usePermissions', () => {
  beforeEach(() => {
    useConnectionStore.getState()._resetForTests();
  });

  it('defaults PROD connections to read-only and requires typed confirm', () => {
    useConnectionStore.setState({
      activeConnectionId: 'prod-1',
      connections: [
        makeConn({
          id: 'prod-1',
          name: 'Prod Cluster',
          env: 'PROD',
          conn_type: 'cluster',
          read_only: true,
        }),
      ],
      status: {
        connected: true,
        env: 'PROD',
        read_only: true,
        conn_type: 'cluster',
        is_cluster: true,
      },
    });

    const { result } = renderHook(() => usePermissions());
    expect(result.current.isProd).toBe(true);
    expect(result.current.isReadOnly).toBe(true);
    expect(result.current.requiresTypedConfirm).toBe(true);
  });

  it('allows writes on non-read-only LOCAL connections', () => {
    useConnectionStore.setState({
      activeConnectionId: 'local-1',
      connections: [makeConn({ id: 'local-1', name: 'Local Redis', env: 'LOCAL' })],
      status: {
        connected: true,
        env: 'LOCAL',
        read_only: false,
        conn_type: 'standalone',
        is_cluster: false,
      },
    });

    const { result } = renderHook(() => usePermissions());
    expect(result.current.isProd).toBe(false);
    expect(result.current.isReadOnly).toBe(false);
    expect(result.current.requiresTypedConfirm).toBe(false);
  });
});
