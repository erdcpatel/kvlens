import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient, StaleConnectionError } from './api-client';
import { _resetLifecycleForTests, switchActiveConnection } from './connection-lifecycle';

describe('apiClient', () => {
  beforeEach(() => {
    _resetLifecycleForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('injects X-Connection-ID header from active connection', async () => {
    switchActiveConnection('conn-alpha');
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const data = await apiClient.get<{ ok: boolean }>('/api/status');
    expect(data).toEqual({ ok: true });

    const [, init] = fetchMock.mock.calls[0];
    const headers = init.headers as Headers;
    expect(headers.get('X-Connection-ID')).toBe('conn-alpha');
  });

  it('omits X-Connection-ID when explicit connId is null', async () => {
    switchActiveConnection('conn-alpha');
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await apiClient.get('/api/connections', { connId: null });
    const [, init] = fetchMock.mock.calls[0];
    const headers = init.headers as Headers;
    expect(headers.get('X-Connection-ID')).toBeNull();
  });

  it('maps FastAPI JSON error detail into ApiError', async () => {
    switchActiveConnection('conn-1');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(
        async () =>
          new Response(JSON.stringify({ detail: 'Write rejected: read-only mode' }), {
            status: 403,
            headers: { 'content-type': 'application/json' },
          }),
      ),
    );

    await expect(apiClient.delete('/api/keys/foo')).rejects.toThrow(ApiError);
    await expect(apiClient.delete('/api/keys/foo')).rejects.toMatchObject({
      status: 403,
      detail: 'Write rejected: read-only mode',
    });
  });

  it('aborts in-flight request when active connection switches', async () => {
    switchActiveConnection('conn-1');
    let capturedSignal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((_url: string, init: RequestInit) => {
        capturedSignal = init.signal ?? undefined;
        return new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }),
    );

    const promise = apiClient.get('/api/keys');
    switchActiveConnection('conn-2');

    expect(capturedSignal?.aborted).toBe(true);
    await expect(promise).rejects.toThrow();
  });

  it('discards stale response if connection switched before resolution', async () => {
    switchActiveConnection('conn-1');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => {
        switchActiveConnection('conn-2');
        return new Response(JSON.stringify({ keys: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }),
    );

    await expect(apiClient.get('/api/keys')).rejects.toThrow(StaleConnectionError);
  });

  it('forwards external AbortSignal cancellation', async () => {
    switchActiveConnection('conn-1');
    const external = new AbortController();
    let capturedSignal: AbortSignal | undefined;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((_url: string, init: RequestInit) => {
        capturedSignal = init.signal ?? undefined;
        return new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }),
    );

    const promise = apiClient.get('/api/memory/scan', { signal: external.signal });
    external.abort('user-cancel');

    expect(capturedSignal?.aborted).toBe(true);
    await expect(promise).rejects.toThrow();
  });
});
