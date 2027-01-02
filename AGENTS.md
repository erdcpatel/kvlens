# RedisInsight Python - AI Agent Guidelines

Welcome to the **RedisInsight Python** codebase. This document outlines core architectural patterns, safety invariants, and development rules to ensure seamless collaboration across AI agents and human engineers.

---

## 1. Project Overview & Architecture

RedisInsight Python (KVLens) is a lightweight, responsive Redis management and observability suite built with:
- **Backend**: Python 3.10+ with **FastAPI**, **AsyncIO**, and `redis-py` (supporting standalone `aioredis.Redis` and `redis.asyncio.cluster.RedisCluster`) under `backend/app/`.
- **Data Persistence**: Local SQLite database (`connections.db`) with Fernet (AES-128-CBC) password encryption, alongside declarative YAML configuration (`config/connections.yaml`).
- **Frontend**: **React 19 + TypeScript (strict) + Tailwind CSS v4 + shadcn/ui** (Radix primitives, Zustand with `subscribeWithSelector`, `@tanstack/react-virtual`, `cmdk`, `sonner`, `lucide-react`), linted/formatted with **Biome**, unit-tested with **Vitest**, E2E-tested with **Playwright**, and bundled via **Vite** into `frontend/dist/` (packaged as `app/dist/` in wheels).

### Directory Map
```
.
├── backend/
│   ├── run.py                    # Local Uvicorn dev server entrypoint
│   ├── app/
│   │   ├── main.py               # FastAPI app setup, GZip, static mount (frontend/dist or app/dist)
│   │   ├── redis_manager.py      # Centralized async Redis & Cluster connection pool manager
│   │   ├── db.py                 # SQLite repository with Fernet encryption
│   │   ├── config_loader.py      # YAML loader & synchronization engine
│   │   ├── models.py             # Pydantic v2 data models & request/response schemas
│   │   ├── cli.py                # `kvlens` CLI entrypoint
│   │   └── routers/
│   │       ├── connections.py    # Connection lifecycle, health check, topology, clients, slowlog
│   │       ├── keys.py           # Key browser, search, export, bulk-delete, inspection, memory
│   │       ├── benchmark.py      # Latency probe, core command bench, Lua profiler, cluster matrix
│   │       └── pubsub.py         # Redis Pub/Sub WebSocket streaming & message publishing
│   └── tests/                    # Backend pytest suite (135+ tests)
├── frontend/
│   ├── src/
│   │   ├── App.tsx               # Root provider shell & lazy workspace router
│   │   ├── index.css             # Tailwind v4 theme tokens & dark/light CSS variables
│   │   ├── components/
│   │   │   ├── ui/               # shadcn/ui Radix primitives (Button, Dialog, AlertDialog, Sheet, Command, etc.)
│   │   │   └── shared/           # ClusterPromptCard, EnvBadge, ReadOnlyLock, CopyButton, EmptyState
│   │   ├── features/             # Feature slices (keys, inspector, connections, layout, memory, slowlog, clients, topology, benchmark, pubsub)
│   │   ├── hooks/                # usePermissions (PROD / read-only gating)
│   │   ├── lib/                  # api-client, api-types (openapi-typescript), ws-types, connection-lifecycle, format, matchers, utils
│   │   └── stores/               # Zustand stores (connection-store, ui-store)
│   ├── e2e/                      # Playwright E2E test suite (01–05 specs against live Redis)
│   └── dist/                     # Compiled frontend assets served by FastAPI (gitignored; bundled into wheel)
├── docs/                         # Architecture records, UI/UX guidelines & local testing guide
├── scripts/                      # Local Redis orchestration & test automation scripts
└── pyproject.toml                # Hatchling wheel/sdist build & pytest configuration
```

---

## 2. Non-Negotiable Redis Safety Invariants

Redis is single-threaded. Blocking commands degrade cluster throughput and trigger failovers in production. **Never violate these safety rules**:

1. **Zero Blocking Commands**:
   - **NEVER** use `KEYS *`. Always use cursor-based `SCAN` with pattern matching and chunks (`COUNT 50-1000`).
   - **NEVER** use blocking `DEL` for multi-key or bulk operations. Always use `UNLINK` to reclaim memory in background threads.
   - For collection inspections (`HSCAN`, `SSCAN`, `ZSCAN`), always paginate with cursors. Do not use unbound `HGETALL` or `SMEMBERS`.
2. **Cluster Cross-Slot Safety**:
   - Redis Clusters reject multi-key commands if keys belong to different hash slots (`CROSSSLOT Keys in request don't hash to the same slot`).
   - In `bulk_unlink_keys` or cluster multi-key commands, partition keys by hash slot using `key_slot()`; a single multi-key command may only contain same-slot keys.
3. **Concurrency Limiting**:
   - Keyspace scanning and memory profiling must throttle concurrent requests using `asyncio.Semaphore(25)` and yield to the event loop (`asyncio.sleep(0)`) during large scans.
4. **Client Self-Identification**:
   - All Redis connections initiated by this tool must configure `client_name="redisinsight-py"`.
5. **Hybrid Read-Only Mode & PROD Protection**:
   - All mutating endpoints (`DELETE /api/keys/*`, `PUT /api/keys/*`, `DELETE /api/clients/*`, `POST /api/keys/bulk-delete`) **MUST** use the FastAPI dependency `require_write_permission`.
   - Connections with `environment: "PROD"` default to read-only mode to prevent accidental operational mishaps.
6. **Zero Auto-Command Firing on Cluster Switch**:
   - When switching clusters, **only the landing screen (Keys Browser)** automatically scans keys.
   - Diagnostic tabs (**Memory Studio**, **Benchmark Studio**, **Slowlog Profiler**, **Connected Clients**, **Cluster Topology**, **Pub/Sub Studio**) **MUST NEVER** automatically fire background Redis queries or scans.
   - Diagnostic tabs must immediately reset to clean state and display a dedicated **Target Cluster Prompt Card** showing cluster name, endpoint, environment badge, and an explicit action button (e.g. *Load Memory Overview*, *Fetch Slowlog Entries*, *Fetch Connected Clients*, *Load Cluster Topology*, *Connect Pub/Sub Stream*).
   - Any out-of-order response arriving from a previous cluster must be discarded (`state.selectedConnectionId !== targetConnId`).
7. **In-Flight Cancellation (`AbortController`)**:
   - Long-running keyspace scans (Memory Studio sampled/deep scans) must accept an `AbortSignal`.
   - The UI must render a visible "Cancel Scan" button.
   - Switching clusters while a scan is in-flight must cancel the running controller immediately without triggering error modals.
8. **Stateless Multi-User Container Routing**:
   - Containerized multi-user deployments isolate concurrent users via the `X-Connection-ID` HTTP header (or `?conn_id=` query param) using FastAPI dependency `get_target_conn_id`.
   - The frontend `window.fetch` interceptor automatically injects `X-Connection-ID` for the active tab's selected cluster.
   - Backend on-demand connection pool manages up to `REDIS_MAX_CONNECTIONS` (default 10) simultaneous client instances.

---

## 3. Frontend Architecture & Modular Conventions

1. **Modular Feature-Slice Organization**:
   - UI code is partitioned into React feature slices under `frontend/src/features/<domain>/`.
   - Shared state lives in Zustand stores (`frontend/src/stores/connection-store.ts`, `frontend/src/stores/ui-store.ts`, and `frontend/src/features/keys/keys-store.ts`).
   - All REST calls go through `frontend/src/lib/api-client.ts` (auto-injecting `X-Connection-ID`, attaching `AbortController`, and dropping stale cross-cluster responses via `dropIfStale: true`).
   - Connection teardown (aborting all in-flight fetches + closing registered Pub/Sub WebSockets) is centralized in `frontend/src/lib/connection-lifecycle.ts`.
   - Backend API types are generated from FastAPI OpenAPI via `cd frontend && npm run gen:api` into `frontend/src/lib/api-types.ts`; WebSocket frames are typed in `frontend/src/lib/ws-types.ts`.
2. **Workspace Tabs, Split-Pane Inspector & Modals**:
   - Heavy workspaces are code-split via `React.lazy` + `Suspense` inside `AppShell.tsx` and use scrollable root containers (`h-full overflow-y-auto`).
   - On the **Keys** tab, key inspection renders as a docked right **Master-Detail Split Pane** (`KeyInspectorPanel mode="docked"` in `KeysWorkspace.tsx`, `w-[46%] min-w-[360px] max-w-[640px]`, zero backdrop) with `↑`/`↓` keyboard navigation and `Escape` close. On diagnostic tabs, `KeyInspectorSheet.tsx` renders as a right **Slide-Over Sheet** (`z-index: 1050`).
   - Confirmation and action dialogs (`Dialog`, `AlertDialog`) use `z-index: 1100` (overlay) / `1110` (content) so they layer reliably above the Slide-Over Sheet.
   - All non-blocking notifications use `sonner` (`toast.success` / `toast.error` / `toast.warning` / `toast.info`). Native `window.alert()`, `window.confirm()`, and `window.prompt()` are strictly forbidden.
3. **Global Context Single Source of Truth & Zero Redundancy**:
   - Active cluster telemetry (connection status dot, name, env badge, read-only lock, node count, DB size, memory, latency, loaded count) lives **solely in the `28px` Bottom Status Bar** (`StatusBar.tsx`) and Left Sidebar (`224px`).
   - `TopNavbar.tsx` (`44px`) stays minimal: sidebar toggle + workspace tabs + `⌘K` command palette + theme toggle.
   - Sub-headers, subtitle badge clusters, and inner target capsules are stripped from workspace tab panes to reclaim vertical screen space and prevent state drift.
4. **Multi-Delimiter Tree Invariants**:
   - The Virtual Folder Tree supports multiple simultaneous delimiters with custom delimiter chips.
   - Always sort delimiters in **descending length order** before tokenizing keys (e.g. `::` must match before `:`).
   - Persist delimiter sets per connection in `localStorage` (`redis_insight_tree_delimiters_<connId>`).
5. **Redis Stream Inspector Standards**:
   - Redis Stream values must never be cast as generic arrays (`[object Object]`).
   - Parse millisecond timestamps from Stream IDs (`<timestamp>-<seq>`), rendering full date/time and relative time tags (`1S AGO`).
   - Provide an instant client-side search/filter (`#streamFilterInput`) matching IDs, field names, and values with live count badges.
   - Provide one-click copy buttons for Entry ID and full Entry JSON with visual checkmark feedback.
6. **Number & Metric Formatting**:
   - Always format large numbers with `.toLocaleString()` (e.g., `1,000`, `25,400`).
   - Format byte memory with standard units (`B`, `KB`, `MB`, `GB`) to 2 decimal places.
7. **Zero Native Browser Popups, Toast & Dialog System**:
   - **NEVER** use native blocking browser dialogs (`window.alert()`, `window.confirm()`, `window.prompt()`).
   - Use `sonner` (`toast.success`, `toast.error`, `toast.warning`, `toast.info`) for non-blocking notifications.
   - Use shadcn/ui Radix `<AlertDialog />` and `<Dialog />` for user confirmations and inputs.
   - Copy buttons use `<CopyButton />` (`frontend/src/components/shared/CopyButton.tsx`) for in-place checkmark feedback with resilient clipboard fallback.
8. **Large Keyspace Performance (100K - 1M Keys)**:
   - Tables and trees use **virtual windowing** via `@tanstack/react-virtual` (`KeysTable.tsx` at `44px` row height, `KeysTree.tsx` at `36px` row height).
   - In Virtual Folder Tree View, lazily render sub-hierarchies only upon expansion, capping rendered children at 200 per folder.
9. **Visual Loading Indicators & Progress Shimmer**:
   - Long-running scans must activate the animated glassmorphic shimmer bar (`#keysLoadingShimmer` / `.scan-progress-shimmer`) directly above the table.
   - `#scanStatusText` must display an active spinning badge with live cursor progress (`Scanning cursor: <cursor>`).
   - Initial scans must display a centered `.table-loading-card` with double-ring spinner instead of an empty table.
10. **Dual-Mode Keyspace Search & Zero-Network Local Filtering**:
    - `searchScope: "local"` filters already-loaded keys client-side in `< 1ms` (~0.2ms) with **zero network calls** to Redis.
    - High-performance matcher supports Regex literals (`/pattern/flags`), Glob patterns (`*`, `?`), regex character syntax, and case-insensitive substrings.
    - Shows live match telemetry badge (`#searchMatchCountBadge`) and integrated clear button (`#btnClearSearchQuery`).
    - Smart fallback: When a query yields 0 local matches, pressing `Enter` or clicking the fallback button `[🌐 Scan Redis Cluster for "..."]` automatically triggers a cluster `SCAN`. `Shift+Enter` always triggers remote SCAN.
11. **Browser Memory Safety Ceiling Guards (100K Limit)**:
    - Automatically pauses key accumulation when loaded keys reach the safety ceiling (default `100,000`).
    - Displays amber `#memoryLimitBanner` and locks the Load More button to `Memory Ceiling (100,000)` to preserve 60fps rendering and prevent tab crashes.
12. **FastAPI Gzip Compression & Payload Optimization**:
    - Automatic HTTP compression (`GZipMiddleware`, `minimum_size=1000`) compresses all API payloads >= 1KB (including key scans with repeated prefixes), achieving 85–90% bandwidth reduction.
13. **Web Worker Keyspace Indexing & Namespace / Hygiene Studio**:
    - Intensive regex matching, prefix tokenization, and key hygiene analysis are offloaded to a dedicated Web Worker (`frontend/src/features/keys/keys-worker.ts`), keeping the UI at a locked 60fps.
    - **Keyspace Namespace & Hygiene Studio** (`NamespaceHygieneDialog.tsx`) provides instant prefix share breakdown (with 1-click filtering) and key hygiene linting (whitespace, double/trailing delimiters, long keys > 128 chars) with **zero Redis cluster queries**.
14. **Responsive Keys Actions Bar & Zero Horizontal Clipping**:
    - `.keys-actions-bar` uses compact gaps (`0.35rem`) and padding (`0.3rem 0.5rem`) so all controls (`View Mode`, `Auto Refresh`, `Refresh`, `Batch`, `Load More`, `Namespaces`, `Export`, `Bulk Delete`) fit comfortably on desktop without orphan button line wrapping.
    - Status telemetry is formatted compactly (`Loaded X / Y keys`) to preserve screen real estate.
    - TTL filter dropdown (`.ttl-filter-control-wrap`) sits flush next to the Redis Type filter pills.
15. **Slowlog Time Horizon Profiling, Export & Command Zoom Inspector**:
    - The Slowlog Profiler provides an interactive Time Window selector (`All`, `5m`, `15m`, `1h`, `24h`) with cyan active indicators, enabling operators to inspect slow commands executed within the last $X$ minutes.
    - Renders relative time tags (`15s ago`, `2m ago`, `1h ago`) directly below the ISO timestamp for instant cognitive orientation without extra Redis round-trips.
    - **Export Slowlog (JSON & CSV)**: Export modal inside `SlowlogWorkspace.tsx` supporting structured JSON and spreadsheet-compatible CSV across filtered or all loaded buffer entries.
    - **Command Zoom & Detailed Inspector**: 1-click command inspection dialog displaying vitals, full raw command, arguments breakdown table, dedicated Lua script zoom box with KEYS/ARGV extraction, and Redis server-side truncation notice (explaining the `SLOWLOG_ENTRY_MAX_STRING = 128` C engine limit).
16. **Surgical Single-Key Deletion & Ghost-Row Elimination**:
    - Single-key deletions from both the keys table and the Slide-Over inspector drawer execute surgical deletions (`removeKeySurgically(keyName)`), directly splicing the deleted key from `state.keysTableRows` and `state.loadedKeysSet`, decrementing counters, and re-rendering without triggering a blocking `resetAndScan()`.
    - Centered confirmation dialogs use `z-index: 1100` to layer reliably above the Slide-Over inspector drawer (`z-index: 1050`).
17. **Sticky Table Headers in Virtual Windowing**:
    - Table column headers (`thead th`) use `position: sticky; top: 0; background: var(--bg-surface); z-index: 20;` with dynamic top/bottom `<tbody id="keysTableBody">` spacers so headers stay pinned and column alignment remains locked during virtual scrolling.
18. **Virtual Tree View Folder Child Pagination (200 Cap)**:
    - Large namespace folders cap rendered child keys to 200 per folder with an incremental `[Show next 200 keys...]` toggle, preventing DOM lockup when expanding large namespaces (>10,000 keys).
19. **Live Pub/Sub Studio & Zero-Leak WebSocket Streaming**:
    - Dedicated live message stream supporting dynamic channel (`SUBSCRIBE`) and glob pattern (`PSUBSCRIBE`) subscriptions via bidirectional WebSocket (`/api/ws/pubsub`).
    - Dedicated background connection cleanly unsubscribes and closes on client disconnect with zero resource leaks.
    - Redis Cluster topology resilience: for Redis Cluster, instantiates a dedicated `aioredis.Redis` connection to the target cluster node for subscriptions and uses `execute_command("PUBLISH", ..., target_nodes="default")` for cluster broadcasts.
    - Zero auto-command firing on cluster switch with dedicated Target Cluster Prompt Card.
    - Message inspection cards render channel badges, relative time tags, payload byte size, JSON format detection, 1-click clipboard copy with feedback, pause/resume buffering, and real-time client-side message filtering.
    - Protected message publishing (`POST /api/pubsub/publish`) requiring write permissions with JSON beautifier.

---

## 4. Configuration, Environment Variables & Flags

| Flag / Environment Variable | Default | Description |
| :--- | :--- | :--- |
| `--readonly` / `APP_READONLY` | `false` | When `true` (`1`/`true`/`yes`), enforces strict global read-only mode across all connections. |
| `--connections-file` / `REDIS_CONNECTIONS_FILE` | *(auto-discovered)* | Path to declarative YAML/JSON connection definitions (`config/connections.yaml`, etc.). Synced to SQLite on startup. |
| `REDIS_DB_PATH` | `connections.db` | Override SQLite database file path. |
| `REDIS_SECRET_KEY_FILE` | `.secret.key` | Override Fernet AES-128 key file path. |
| `REDIS_INSIGHT_SECRET_KEY` | *(auto-generated)* | Direct Fernet AES-128 key via environment variable (bypasses key file). |
| `REDIS_MAX_CONNECTIONS` | `10` | Maximum concurrent active Redis client pools maintained in multi-user containers. |
| `--port` / `PORT` / `APP_PORT` | `8001` | HTTP server listening port. |
| `--host` / `HOST` / `APP_HOST` | `127.0.0.1` | HTTP server bind host. |
| `LOG_LEVEL` | `INFO` | Logging level (`DEBUG`, `INFO`, `WARNING`, `ERROR`). |
| `LOG_FILE` | *(stdout)* | Optional file path for structured server logs. |
| `environment: "PROD"` | — | Connections marked `PROD` automatically default to `read_only: true` unless explicitly overridden. |

---

## 5. Mandatory Pre-Commit & Pre-Push Verification Checklist

Every AI agent and human engineer **MUST** review and complete this checklist before committing or pushing changes:

```markdown
### Pre-Commit & Pre-Push Checklist
- [ ] 1. Frontend Quality & Build: Run `cd frontend && npm run typecheck && npm run lint && npm test && npm run build` (0 TypeScript/Biome errors, all Vitest suites passing, Vite bundle written to `frontend/dist/`).
- [ ] 2. Backend Automated Tests: Run `pytest -q` from repo root (136+ tests passing).
- [ ] 3. Playwright E2E Tests: Run `cd frontend && npm run test:e2e` against live Redis (all 6 E2E suites passing; run with unique suffixes + `try/finally` cleanup so local `connections.db` stays clean).
- [ ] 4. Dual-Theme & Root-Cause QA:
      - [ ] Keep `@custom-variant dark (&:where(.dark, .dark *));` in `frontend/src/index.css` so Tailwind v4 `dark:*` tracks `.dark`, not OS `prefers-color-scheme`.
      - [ ] Zero unpaired `text-*-200/300/400` utilities (always pair with light-mode `text-*-700/800`).
      - [ ] Verify Light mode under forced OS `colorScheme: 'dark'` when touching theme/contrast styles.
      - [ ] When fixing a bug pattern, grep the whole repo for sibling occurrences before closing out.
- [ ] 5. Adversarial Lifecycle Checks (for modal/connection changes):
      - [ ] Confirm deleting an active connection never auto-dials an offline peer.
      - [ ] Confirm open dialogs (`BulkDeleteDialog`, `CreateKeyDialog`, `SelectionActionBar`, `KeyInspectorSheet`) reset/close cleanly on `activeConnectionId` switch and ignore abort/stale errors.
- [ ] 6. Packaging Check (on build/config changes): Run `python -m build` and verify `app/dist/index.html` is bundled inside the wheel.
- [ ] 7. Documentation & Skills Synchronization:
      - [ ] `AGENTS.md` updated with new rules, architectural conventions, or flags.
      - [ ] `.agents/skills/redis-insight-dev/SKILL.md` updated with new runbooks, module APIs, or testing recipes.
      - [ ] `docs/ARCHITECTURE_RECORDS.md` / `docs/UI_UX_GUIDELINES.md` / `README.md` updated when applicable.
- [ ] 8. Git Branch Protection:
      - [ ] Verify active branch is NOT `main` (`git branch --show-current`).
      - [ ] Direct pushes to `main` are strictly forbidden.
      - [ ] Push to feature branch (`git push -u origin <branch-name>`) and open PR.
```

---

## 6. Git Workflow & PR-Only Invariants (Never Push to `main`)

For package releases and dependency automation, follow `docs/release-automation.md`.
Do not publish without explicit owner approval or promote artifacts other than the
verified TestPyPI candidate.

1. **Direct Pushes to `main` are Strictly Forbidden**:
   - Never run `git push origin main` or commit directly to `main`.
   - GitHub branch protection is enforced on `main` (`enforce_admins: true`, PR review required, deletions and force-pushes blocked).
2. **Feature Branching**:
   - Always create a dedicated branch (e.g. `feature/...`, `fix/...`, `docs/...`).
   - Complete the Mandatory Pre-Commit Checklist before pushing the branch.
3. **Merge Exclusively via Pull Request**:
   - Push the feature branch to GitHub (`git push -u origin <branch-name>`).
   - Create a Pull Request against `main` using `gh pr create` or the GitHub interface.
   - All merges into `main` must go through a PR.

---

## 7. Skills & Specialized Guides

For detailed architectural runbooks, consult the workspace skill:
- **`redis-insight-dev`**: `.agents/skills/redis-insight-dev/SKILL.md` (deep architectural patterns, endpoint contracts, diagnostic profilers, cluster matrix recipes, and UI/UX design rules).


