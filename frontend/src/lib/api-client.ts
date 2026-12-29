import {
  createScopedAbortController,
  getActiveConnectionId,
  isCurrentConnection,
} from './connection-lifecycle';

export class ApiError extends Error {
  status: number;
  detail: string;
  body: unknown;

  constructor(status: number, detail: string, body?: unknown) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.body = body;
  }
}

export class StaleConnectionError extends Error {
  requestConnId: string | null;
  activeConnId: string | null;

  constructor(requestConnId: string | null, activeConnId: string | null) {
    super('Response discarded because active connection changed');
    this.name = 'StaleConnectionError';
    this.requestConnId = requestConnId;
    this.activeConnId = activeConnId;
  }
}

export function isAbortOrStaleError(err: unknown): boolean {
  if (err instanceof StaleConnectionError) return true;
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (err instanceof Error && err.name === 'AbortError') return true;
  return false;
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  /** Override the X-Connection-ID header. Pass `null` to omit header; defaults to active connection. */
  connId?: string | null;
  /** If true (default when connId is scoped), reject responses if activeConnectionId changed in flight. */
  dropIfStale?: boolean;
  /** Optional lifecycle tag so callers can cancel via `abortByTag(tag)`. */
  tag?: string;
  /** JSON body (automatically serialized and Content-Type set). */
  json?: unknown;
  /** Raw body (e.g. FormData or string). */
  body?: BodyInit | null;
  /** Query parameters appended to path. */
  params?: Record<string, string | number | boolean | null | undefined>;
}

function buildUrl(path: string, params?: ApiRequestOptions['params']): string {
  if (!params) return path;
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) {
      search.set(k, String(v));
    }
  }
  const qs = search.toString();
  if (!qs) return path;
  return path.includes('?') ? `${path}&${qs}` : `${path}?${qs}`;
}

async function parseErrorDetail(res: Response): Promise<{ detail: string; body: unknown }> {
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      const data = await res.json();
      if (data && typeof data === 'object') {
        if (typeof (data as { detail?: unknown }).detail === 'string') {
          return { detail: (data as { detail: string }).detail, body: data };
        }
        if (Array.isArray((data as { detail?: unknown }).detail)) {
          const msgs = (data as { detail: Array<{ msg?: string }> }).detail
            .map((d) => d.msg || JSON.stringify(d))
            .join('; ');
          return { detail: msgs || res.statusText, body: data };
        }
      }
      return { detail: res.statusText || `HTTP ${res.status}`, body: data };
    } catch {
      return { detail: res.statusText || `HTTP ${res.status}`, body: null };
    }
  }
  try {
    const text = await res.text();
    return { detail: text || res.statusText || `HTTP ${res.status}`, body: text };
  } catch {
    return { detail: res.statusText || `HTTP ${res.status}`, body: null };
  }
}

function mergeSignals(
  scoped: AbortController,
  external?: AbortSignal | null,
): { signal: AbortSignal; cleanup: () => void } {
  if (!external) {
    return { signal: scoped.signal, cleanup: () => {} };
  }
  if (external.aborted) {
    scoped.abort(external.reason);
    return { signal: scoped.signal, cleanup: () => {} };
  }
  const onExternalAbort = () => scoped.abort(external.reason);
  external.addEventListener('abort', onExternalAbort, { once: true });
  return {
    signal: scoped.signal,
    cleanup: () => external.removeEventListener('abort', onExternalAbort),
  };
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const {
    connId: explicitConnId,
    dropIfStale,
    tag,
    json,
    body,
    params,
    headers: initHeaders,
    signal: externalSignal,
    ...rest
  } = options;

  const targetConnId = explicitConnId !== undefined ? explicitConnId : getActiveConnectionId();
  const shouldDropIfStale = dropIfStale ?? explicitConnId === undefined;

  const { controller, release } = createScopedAbortController(targetConnId, tag);
  const { signal, cleanup } = mergeSignals(controller, externalSignal);

  const headers = new Headers(initHeaders);
  if (targetConnId) {
    headers.set('X-Connection-ID', targetConnId);
  }
  let requestBody: BodyInit | null | undefined = body;
  if (json !== undefined) {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    requestBody = JSON.stringify(json);
  }

  try {
    const url = buildUrl(path, params);
    const res = await fetch(url, {
      ...rest,
      headers,
      body: requestBody,
      signal,
    });

    if (shouldDropIfStale && !isCurrentConnection(targetConnId)) {
      throw new StaleConnectionError(targetConnId, getActiveConnectionId());
    }

    if (!res.ok) {
      const { detail, body: errBody } = await parseErrorDetail(res);
      throw new ApiError(res.status, detail, errBody);
    }

    if (res.status === 204) {
      return undefined as T;
    }

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      return (await res.json()) as T;
    }
    return (await res.text()) as T;
  } finally {
    cleanup();
    release();
  }
}

export async function apiDownload(
  path: string,
  options: ApiRequestOptions = {},
): Promise<{ blob: Blob; filename: string | null }> {
  const {
    connId: explicitConnId,
    tag,
    json,
    body,
    params,
    headers: initHeaders,
    signal: externalSignal,
    ...rest
  } = options;

  const targetConnId = explicitConnId !== undefined ? explicitConnId : getActiveConnectionId();
  const { controller, release } = createScopedAbortController(targetConnId, tag);
  const { signal, cleanup } = mergeSignals(controller, externalSignal);

  const headers = new Headers(initHeaders);
  if (targetConnId) {
    headers.set('X-Connection-ID', targetConnId);
  }
  let requestBody: BodyInit | null | undefined = body;
  if (json !== undefined) {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    requestBody = JSON.stringify(json);
  }

  try {
    const res = await fetch(buildUrl(path, params), {
      ...rest,
      headers,
      body: requestBody,
      signal,
    });

    if (!res.ok) {
      const { detail, body: errBody } = await parseErrorDetail(res);
      throw new ApiError(res.status, detail, errBody);
    }

    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="?([^";\n]+)"?/i);
    const filename = match ? match[1] : null;
    const blob = await res.blob();
    return { blob, filename };
  } finally {
    cleanup();
    release();
  }
}

export const apiClient = {
  get: <T>(path: string, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, json?: unknown, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'POST', json }),
  put: <T>(path: string, json?: unknown, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'PUT', json }),
  patch: <T>(path: string, json?: unknown, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'PATCH', json }),
  delete: <T>(path: string, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'DELETE' }),
  download: apiDownload,
};
