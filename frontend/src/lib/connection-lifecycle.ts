/**
 * Unified `connId`-scoped lifecycle owner for all in-flight HTTP AbortControllers
 * and live WebSocket handles (Pub/Sub).
 *
 * Switching the active connection aborts every in-flight request and closes every
 * live WebSocket belonging to prior connections in one atomic place.
 */

interface TrackedController {
  controller: AbortController;
  connId: string | null;
  tag?: string;
}

interface TrackedSocket {
  ws: WebSocket;
  connId: string | null;
}

let activeConnectionId: string | null = null;
const controllers = new Set<TrackedController>();
const sockets = new Set<TrackedSocket>();

export function getActiveConnectionId(): string | null {
  return activeConnectionId;
}

export function isCurrentConnection(connId: string | null): boolean {
  return connId === activeConnectionId;
}

/**
 * Update the active connection ID and immediately tear down all in-flight
 * HTTP requests and live WebSockets belonging to other connections.
 */
export function switchActiveConnection(nextConnId: string | null): void {
  if (nextConnId === activeConnectionId) {
    return;
  }
  const previousConnId = activeConnectionId;
  activeConnectionId = nextConnId;
  teardownConnection(previousConnId);
  for (const entry of Array.from(controllers)) {
    if (entry.connId !== null && entry.connId !== nextConnId) {
      controllers.delete(entry);
      if (!entry.controller.signal.aborted) {
        entry.controller.abort('connection-switched');
      }
    }
  }
  for (const entry of Array.from(sockets)) {
    if (entry.connId !== null && entry.connId !== nextConnId) {
      sockets.delete(entry);
      try {
        if (
          entry.ws.readyState === WebSocket.OPEN ||
          entry.ws.readyState === WebSocket.CONNECTING
        ) {
          entry.ws.close(1000, 'connection-switched');
        }
      } catch {
        // Ignore close errors on already-closed sockets
      }
    }
  }
}

/**
 * Abort all tracked HTTP controllers and close all tracked WebSockets
 * associated with `connId` (or all tracked resources if `connId` is omitted).
 */
export function teardownConnection(connId?: string | null): void {
  for (const entry of Array.from(controllers)) {
    if (connId === undefined || entry.connId === connId) {
      controllers.delete(entry);
      if (!entry.controller.signal.aborted) {
        entry.controller.abort('connection-switched');
      }
    }
  }

  for (const entry of Array.from(sockets)) {
    if (connId === undefined || entry.connId === connId) {
      sockets.delete(entry);
      try {
        if (
          entry.ws.readyState === WebSocket.OPEN ||
          entry.ws.readyState === WebSocket.CONNECTING
        ) {
          entry.ws.close(1000, 'connection-switched');
        }
      } catch {
        // Ignore close errors on already-closed sockets
      }
    }
  }
}

/**
 * Abort all tracked HTTP controllers matching a tag (e.g., 'keys-scan', 'memory-scan').
 */
export function abortByTag(tag: string): void {
  for (const entry of Array.from(controllers)) {
    if (entry.tag === tag) {
      controllers.delete(entry);
      if (!entry.controller.signal.aborted) {
        entry.controller.abort(`tag-aborted:${tag}`);
      }
    }
  }
}

/**
 * Create and register a connId-scoped AbortController.
 * Call `release()` in a `finally` block once the request finishes.
 */
export function createScopedAbortController(
  connId: string | null = activeConnectionId,
  tag?: string,
): { controller: AbortController; release: () => void } {
  const controller = new AbortController();
  const entry: TrackedController = { controller, connId, tag };
  controllers.add(entry);
  return {
    controller,
    release: () => {
      controllers.delete(entry);
    },
  };
}

/**
 * Register a live WebSocket so it is automatically closed on cluster switch.
 * Returns an unregister cleanup function.
 */
export function registerWebSocket(connId: string | null, ws: WebSocket): () => void {
  const entry: TrackedSocket = { ws, connId };
  sockets.add(entry);
  const cleanup = () => {
    sockets.delete(entry);
  };
  ws.addEventListener('close', cleanup, { once: true });
  return cleanup;
}

/**
 * Reset all internal state (primarily for unit tests).
 */
export function _resetLifecycleForTests(): void {
  teardownConnection();
  activeConnectionId = null;
}
