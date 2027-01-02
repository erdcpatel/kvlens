---
name: redis-insight-dev
description: >-
  Comprehensive development and architecture guide for RedisInsight Python.
  Use when developing, debugging, extending, or maintaining the RedisInsight Python
  codebase, including async Redis connection pooling, multi-node Redis clusters,
  non-blocking scan and unlink operations, FastAPI REST APIs, and modular Vite frontend modules.
---

# RedisInsight Python Development & Architecture Skill

This skill provides comprehensive instructions, code patterns, architectural references, and testing runbooks for developers and AI agents working on **RedisInsight Python**.

---

## 1. System Architecture & Component Roles

### Backend (`backend/app/`)
- **`backend/app/main.py`**:
  - FastAPI application entrypoint.
  - Registers REST routers (`/api/connections`, `/api/keys`, `/api/benchmark`, `/api/pubsub`).
  - Mounts compiled frontend static files from `frontend/dist/` (dev) or packaged `app/dist/` (wheel) with `GZipMiddleware`.
  - Configures CORS and application lifecycle events (`startup` / `shutdown`).
- **`backend/app/redis_manager.py`**:
  - Central manager for all Redis connections (`aioredis.Redis` and `redis.asyncio.cluster.RedisCluster`).
  - Sets `client_name="redisinsight-py"` on every connection.
  - Enforces non-blocking operations: cursor-based `SCAN` with `asyncio.Semaphore(25)`, batch `UNLINK`, and `MEMORY USAGE` analysis.
- **`backend/app/models.py`**:
  - Pydantic v2 schemas for connection configs, key inspection, bulk delete requests, slowlog records, benchmark results, and memory analysis.
- **`backend/app/db.py` & `backend/app/config_loader.py`**:
  - SQLite database (`connections.db`) with Fernet password encryption (`.secret.key`) and `config/connections.yaml` sync.
- **`backend/app/routers/`**:
  - `connections.py`, `keys.py`, `benchmark.py`, `pubsub.py`.

### Frontend (`frontend/src/`) — React 19 + TypeScript + Tailwind v4 + shadcn/ui
- **`frontend/src/lib/`**:
  - `api-client.ts`: Typed HTTP wrapper injecting `X-Connection-ID`, registering `AbortController`s with `connection-lifecycle.ts`, and discarding stale cross-cluster responses (`dropIfStale: true`).
  - `api-types.ts`: Generated from FastAPI OpenAPI via `npm run gen:api` (`openapi-typescript`).
  - `ws-types.ts`: Typed Pub/Sub WebSocket client & server frames.
  - `connection-lifecycle.ts`: Single `connId`-scoped registry for in-flight `AbortController`s and live `WebSocket`s (`abortByTag`, `teardownConnection`, `registerWebSocket`).
  - `format.ts`, `matchers.ts`, `utils.ts`: Formatting helpers & local regex/glob/substring matcher.
- **`frontend/src/stores/`**:
  - `connection-store.ts`: Connections CRUD, active connection switching (triggers `teardownConnection`), global vitals polling, and discovery.
  - `ui-store.ts`: Active workspace tab, sidebar collapse, theme toggle, Command Palette state, and active inspector/create dialogs.
- **`frontend/src/features/`**:
  - `layout/`: `AppShell`, `TopNavbar` (global vitals capsule + Diagnostics dropdown), `Sidebar`, `CommandPalette` (`Cmd/Ctrl+K`).
  - `connections/`: `ConnectionList`, `ConnectionCard`, `ConnectionFormDialog` (with Cluster Auto-Discovery & Test Connection).
  - `keys/`: `KeysWorkspace`, `KeysToolbar`, `KeysTable` (`@tanstack/react-virtual`), `KeysTree` (multi-delimiter tree with 200-cap pagination), `keys-worker.ts` (Web Worker), `NamespaceHygieneDialog`, `SelectionActionBar`, `ExportKeysDialog`, `BulkDeleteDialog`.
  - `inspector/`: `KeyInspectorSheet` (Slide-Over Sheet), `HashViewer` (`HSCAN` pagination), `StreamViewer` (ms timestamps + live filter), `CreateKeyDialog` (create & duplicate).
  - `memory/`, `slowlog/`, `clients/`, `topology/`, `benchmark/`, `pubsub/`: Lazy-loaded diagnostic workspaces guarded by `ClusterPromptCard` (Rule 6).


---

## 2. Redis Operations: Strict Safety Runbook

When implementing features that interact with Redis:

### A. Scanning Keys
```python
# ALWAYS use async cursor SCAN with a Semaphore
sem = asyncio.Semaphore(25)

async def scan_worker(node, cursor, pattern, count):
    async with sem:
        return await node.scan(cursor=cursor, match=pattern, count=count)
```
- Never call `KEYS *`.
- In cluster mode, iterate over `client.get_primaries()` to scan each shard independently.
- Yield to the event loop using `await asyncio.sleep(0)` every few batches during extensive keyspace traversal to prevent starvation of other async handlers.

### B. Deleting Keys
- Always use `UNLINK` instead of `DEL`.
- On Redis Clusters, never issue multi-key commands across keys that may map to different hash slots.
- Partition keys by hash slot using `key_slot()`; a single multi-key command may only contain same-slot keys.

### C. Enforcing Read-Only Mode
- Mutating FastAPI router functions must declare the `require_write_permission` dependency:
```python
@router.delete("/keys/{key}")
async def delete_key(
    key: str,
    conn_id: str,
    _perm: bool = Depends(require_write_permission)
):
    ...
```

### D. Cluster Switching Lifecycle & Zero Auto-Command Firing
- When a user switches to another cluster (`useConnectionStore.getState().selectConnection(id)`):
  - `teardownConnection(previousConnId)` in `frontend/src/lib/connection-lifecycle.ts` immediately aborts all in-flight `AbortController`s and closes any open Pub/Sub `WebSocket` for the previous cluster.
  - **ONLY** the landing screen (Keys Browser) automatically scans keys.
  - All diagnostic workspaces (**Memory Studio**, **Benchmark Studio**, **Slowlog Profiler**, **Connected Clients**, **Cluster Topology**, **Pub/Sub Studio**) reset local state in a `useEffect([activeConnectionId])` hook and render `<ClusterPromptCard />` until the user explicitly clicks the action button.
  - All API requests pass `{ connId: activeConnectionId, dropIfStale: true, tag }` to `apiClient`, which automatically drops out-of-order responses from a previous cluster.

### E. In-Flight Scan Cancellation via `connection-lifecycle.ts`
- Pass a `tag` (e.g. `'memory-scan'`) to `apiClient.post(...)`, and call `abortByTag('memory-scan')` from the UI's visible **Cancel Scan** button:
  ```ts
  const res = await apiClient.post<MemoryAnalysisResponse>('/api/memory/analyze', payload, {
    connId: activeConnectionId,
    dropIfStale: true,
    tag: 'memory-scan',
  });
  // Cancel button handler:
  abortByTag('memory-scan');
  ```
- Pass `signal: currentSignal` in `fetch(url, { signal })`.
- Catch `AbortError` explicitly and restore safe state without displaying error modals:
  ```javascript
  if (err.name === "AbortError") {
    renderMemoryProfilingSafeguardUI({ notice: "Memory scan was cancelled." });
    return;
  }
  ```

### F. Stateless Multi-User Connection Scoping
- In multi-user container environments, Redis connections are routed statelessly:
  - Backend uses FastAPI dependency `get_target_conn_id`:
    1. Inspects `X-Connection-ID` header.
    2. Inspects `conn_id` query parameter.
    3. Falls back to SQLite active connection.
  - The frontend `window.fetch` interceptor automatically attaches `X-Connection-ID: <activeId>` on all outgoing calls.
  - Client instance pools are cached up to `REDIS_MAX_CONNECTIONS` (default 10) in `redis_manager.py`.

---

## 3. Delimiter & Key Tokenization Rules

When grouping keys in the Virtual Folder tree:
1. Support multiple active delimiters simultaneously (`:`, `/`, `.`, `-`, `_`, `::`, `#`, `|`).
2. Always sort delimiters by length descending (`delim.length` descending) before tokenization so multi-character sequences (e.g. `::`) are not prematurely broken up by single-character delimiters (e.g. `:`).
3. Store chosen delimiters per connection in `localStorage` with key `redis_insight_tree_delimiters_<connId>`.

---

## 4. UI/UX Architecture & In-Pane Identity

1. **Global Context Single Source of Truth & Dual-Theme Contrast**:
   - Active connection metadata (name, environment badge, read-only lock, node count, DBSIZE, memory, latency) is retained **solely in the bottom `StatusBar`** (`vitals-capsule`) and Left Sidebar (`Sidebar.tsx`).
   - Key inspection (`KeyInspectorSheet.tsx`) uses Layout 1 inline split-pane inside `KeysWorkspace.tsx` and a right `<Sheet />` overlay from diagnostic tabs.
   - **Obsidian Craft (dark) / Daylight Paper (light) WCAG AA/AAA Rule**: Always pair accent text classes with both light and dark shades (e.g. `text-cyan-700 dark:text-cyan-300`, `text-amber-800 dark:text-amber-300`, `text-emerald-700 dark:text-emerald-400`, `text-purple-700 dark:text-purple-300`, `text-red-700 dark:text-red-400`).
2. **Redis Stream Inspector Standards**:
   - Parse millisecond timestamps from Stream IDs (`<timestamp>-<seq>`), rendering full date/time and relative time tags (`1S AGO`).
   - Provide an instant client-side search/filter in `StreamViewer.tsx` matching IDs, field names, and values with live count badges.
   - Provide one-click `<CopyButton />` controls for Entry ID and full Entry JSON.
3. **Number & Memory Formatting**:
   - Format numbers using `.toLocaleString()` (e.g., `1,000`, `25,400`).
   - Format byte memory with standard binary units (`B`, `KB`, `MB`, `GB`) to 2 decimal places.

---

## 5. Configuration, Flags & Environment Variables

| Variable / Flag | Default | Description |
| :--- | :--- | :--- |
| `APP_READONLY` | `false` | Global read-only enforcement across all connections. |
| `REDIS_ENCRYPTION_KEY` | *(Auto-generated)* | Fernet AES-128 key for password encryption. Stored locally in `.secret.key`. |
| `REDIS_CONNECTIONS_FILE` | `config/connections.yaml` | Path to declarative YAML connections file. Synced to SQLite on startup. |
| `REDIS_MAX_CONNECTIONS` | `10` | Maximum concurrent active Redis client pools maintained in multi-user containers. |
| `PORT` / `APP_PORT` / `UVICORN_PORT` | `8001` | HTTP server listening port. |
| `HOST` / `APP_HOST` / `UVICORN_HOST` | `0.0.0.0` | HTTP server bind host. |
| `environment: "PROD"` | — | Connections marked `PROD` automatically default to `read_only: true` unless explicitly overridden. |

---

## 6. Local Testing & Verification Runbook

### Environment Setup
- Python 3.10+ virtualenv (`.venv` in repo root; `pytest` picks up `pythonpath = ["backend"]` from `pyproject.toml`)
- Standalone Redis: `127.0.0.1:6379`
- 6-Node Redis Cluster: Ports `7000-7005` (managed via `./scripts/manage_local_redis.sh` or Docker `--network host`)
  - *Note on macOS*: macOS AirPlay Receiver listens on port 7000 (`afs3-fileserver`). Cluster tests verify port availability and gracefully skip port 7000 if occupied or not running.

### Build & Verify Frontend
```bash
cd frontend
npm run typecheck && npm run lint && npm test && npm run build
```

### Run Backend Pytest Suite
```bash
pytest -q
```
Expected: 135+ tests pass (136 passed when 6-node cluster is running on port 7000).

### Run Playwright Browser E2E Tests
```bash
cd frontend
npm run test:e2e
```
Expected: 6/6 specs pass (including `06_cluster_popups_and_switching.spec.js` when 6-node Redis Cluster is running on port 7000).

---

## 7. Adding New Analytical Workspace Tabs

To add a new analytical diagnostic surface:
1. Add the tab ID to `WorkspaceTab` in `frontend/src/stores/ui-store.ts` and register it in `TopNavbar.tsx` and `AppShell.tsx` via `React.lazy`.
2. Create `frontend/src/features/<feature>/<Feature>Workspace.tsx` with a zero-fetch `<ClusterPromptCard />` shown whenever switching connections (Rule 6).
3. Wire connection-change reset logic via `useConnectionStore.subscribe(...)` (discarding stale cross-cluster responses via `dropIfStale: true`).
4. In `frontend/e2e/`, add Playwright E2E assertions for tab switching, prompt display, and explicit query execution.

---

## 8. Pub/Sub Studio Architecture & WebSocket Streaming

Redis Pub/Sub Studio provides real-time event streaming and message inspection:
- **WebSocket Streaming**: `/api/ws/pubsub?conn_id=<id>` creates a dedicated background subscription instance. For Redis Cluster, creates a dedicated `aioredis.Redis` connection directly to a cluster node.
- **Dynamic Subscriptions**: Clients send `{"action": "subscribe", "channel": "..."}` or `{"action": "psubscribe", "pattern": "..."}`.
- **Clean Lifecycle**: Unsubscribes and closes pubsub cleanly on disconnect with zero dangling connections.
- **Message Publishing**: `POST /api/pubsub/publish` requires write permissions (`require_write_permission`) and returns receiver count. Supports standalone Redis (`client.publish`) and Redis Cluster (`client.execute_command("PUBLISH", ..., target_nodes="default")`).
- **Zero Auto-Command on Switch**: Shows Target Cluster Prompt Card until user explicitly connects.
- **Rich Message Cards**: Displays channel pill, pattern pill, relative time, JSON detection, byte size, and copy feedback.

---

## 9. UI/UX, Performance & Toast Standards

1. **Zero Native Alerts & Dialog System**: Never use `window.alert()`, `window.confirm()`, or `window.prompt()`. Always use `sonner` toasts (`toast.success`/`error`/`warning`/`info`) and shadcn/ui `<AlertDialog />` / `<Dialog />`.
2. **In-Place Copy Feedback**: Use `<CopyButton />` (`frontend/src/components/shared/CopyButton.tsx`), which includes clipboard fallback for unprivileged/HTTP environments.
3. **Large Keyspace Performance (100K - 1M Keys)**:
   - Tables and trees use virtual windowing via `@tanstack/react-virtual` (`KeysTable.tsx` at `44px`, `KeysTree.tsx` at `36px`).
   - In Virtual Folder Tree View, lazily render sub-hierarchies only upon expansion, capping rendered children at 200 per folder.
4. **Dual-Mode Keyspace Search & In-Memory Instant Filter**:
   - `searchScope: "local"` executes regex/glob/substring filtering against in-memory key rows in `< 1ms` (~0.2ms) without making network calls to Redis.
   - Matcher supports Regex literals (`/pattern/flags`), Glob patterns (`*`, `?`), and case-insensitive substrings.
   - Smart fallback automatically falls back to remote Redis cluster `SCAN` if 0 local keys match and user presses Enter, or if `Shift+Enter` is pressed.
5. **Browser Memory Safety Ceiling Guard (100,000 Keys Limit)**:
   - Guards against browser memory exhaustion by pausing key accumulation when loaded keys reach the safety ceiling (default 100,000).
   - Renders `#memoryLimitBanner` and transforms Load More into a disabled `Memory Ceiling (100,000)` button with an explicit `Raise Ceiling` (+100,000) option.
7. **FastAPI Response Gzip Compression**:
   - `GZipMiddleware(minimum_size=1000)` automatically compresses all API payloads >= 1KB, providing 85–90% network transfer reduction for keyspace queries.
8. **Web Worker Keyspace Indexing & Namespace Studio**:
   - Multi-threaded Web Worker (`frontend/src/features/keys/keys-worker.ts`) performs background regex evaluation, prefix tokenization, and key hygiene analysis without freezing the browser's UI thread.
9. **Responsive Keys Actions Bar & Zero Horizontal Clipping**:
   - `.keys-actions-bar` uses `flex-wrap: wrap; gap: 0.45rem;` to ensure buttons (`Batch`, `Load More`, `Namespaces`, `Export`, `Bulk Delete`) never clip or require horizontal scrolling.
   - Status telemetry is formatted compactly (`Loaded X / Y keys`) to preserve screen real estate.

---

## 10. Production Release & Multi-Cluster QA Standards (Mandatory)

For the release approval, candidate provenance, and dependency automation
runbook, see `docs/release-automation.md`.

This package is live on PyPI (`kvlens`). Apply these checks proactively on every UI/UX or state-management change without waiting to be reminded:

1. **Cluster-Switch Overlay Hygiene**:
   - Any open key inspector (`activeDetailKey`), dialog, or sheet tied to cluster data **must close or reset synchronously** inside `connection-store.ts` before `activeConnectionId` flips — never rely solely on a React `useEffect` that can fire a stale `GET /api/keys/detail` against the new cluster.
2. **Active vs. Connected Cluster Clarity**:
   - With multiple simultaneous connections (e.g., 5+ active clusters), visually separate the single **ACTIVE** target cluster (strong border, `ACTIVE` badge with pulsing dot, pinned sidebar banner that stays visible even during search/filtering, and cluster name visible on `1280px–1440px` viewports in `TopNavbar.tsx`) from background **LIVE** connected clusters.
3. **Toolbar Visual Hierarchy**:
   - Group toolbar controls with subtle vertical dividers (`View Mode | Telemetry & Fetch | Polling | Tools`). Keep read-only status metrics (`Loaded X / Y keys`) borderless/calm rather than button-styled, distinguish active toggles with tinted accents, and soften disabled buttons so they never outweigh active actions.
4. **Full Visual + Live Verification Before Push**:
   - Never rely solely on unit tests or build success. Capture and inspect **both Dark and Light** screenshots at `1440×900` across the changed screens, verify interactive states (cluster switch with inspector open, JSON Tree/Pretty/Raw, fullscreen expand/collapse, in-value search), and confirm zero console/network errors before raising a PR.

---

## 11. Mandatory Pre-Commit & Pre-Push Checklist

Before committing or pushing any code, verify and complete this checklist:

```markdown
- [ ] 1. Frontend Checks & Build: `cd frontend && npm run typecheck && npm run lint && npm test && npm run build` (0 errors; `frontend/dist/` is gitignored).
- [ ] 2. Backend Pytest: `pytest -q` (135+ tests passed).
- [ ] 3. Playwright E2E: `cd frontend && npm run test:e2e` (all standalone + cluster specs passed).
- [ ] 4. Dual-Theme & Multi-Cluster Visual QA: Verify changed screens in Dark & Light modes at `1440×900`, including switching between multiple live clusters with overlays open.
- [ ] 5. Documentation & Skills Synchronization:
      - `AGENTS.md` updated with any new architecture rules, flags, or modules.
      - `.agents/skills/redis-insight-dev/SKILL.md` updated with new runbooks or APIs.
      - `docs/UI_UX_GUIDELINES.md` updated with new UI components, styles, or patterns.
      - `README.md` updated with new features, flags, or configs.
      - `docs/LOCAL_TESTING.md` updated with any test changes.
- [ ] 6. Git Branch Protection:
      - Active branch is NOT `main` (`git branch --show-current`).
      - Push to feature branch and open PR via `gh pr create`.
```

---

## 12. Git Workflow & PR-Only Invariants

1. **Zero Direct Pushes to `main`**:
   - `main` is protected on GitHub (`enforce_admins: true`, PR required, deletions and force pushes disabled).
   - Direct `git push origin main` will fail.
2. **Branching & PR Process**:
   - Create a feature branch: `git checkout -b <branch-name>`.
   - Complete the Mandatory Pre-Commit Checklist.
   - Push feature branch: `git push -u origin <branch-name>`.
   - Open a Pull Request: `gh pr create --title "..." --body "..."`.


