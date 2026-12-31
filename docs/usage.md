# Usage & Feature Guide

Comprehensive reference for **KVLens** CLI flags, environment variables, and workspace features.

---

## CLI Flags

```bash
kvlens [OPTIONS]
```

| Flag | Env Fallback | Default | Description |
| :--- | :--- | :--- | :--- |
| `--version` | — | — | Print `kvlens <version>` and exit. |
| `--host` | `HOST` / `APP_HOST` | `127.0.0.1` | Bind host (`0.0.0.0` for containers/LAN). |
| `--port` | `PORT` / `APP_PORT` | `8001` | HTTP server listening port. |
| `--readonly` | `APP_READONLY` | `false` | Enforce global read-only mode across all connections. |
| `--connections-file` | `REDIS_CONNECTIONS_FILE` | *(auto-discovered)* | Path to declarative YAML/JSON connections file. |
| `--reload` | — | `false` | Enable Uvicorn auto-reload (development only). |

## Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `APP_READONLY` | `false` | `1`/`true`/`yes` enforces strict read-only mode globally. |
| `REDIS_CONNECTIONS_FILE` | *(auto-discovered)* | Explicit path to YAML/JSON connection definitions. |
| `REDIS_DB_PATH` | `connections.db` | Override SQLite database path. |
| `REDIS_SECRET_KEY_FILE` | `.secret.key` | Override Fernet AES-128 key file path. |
| `REDIS_INSIGHT_SECRET_KEY` | *(auto-generated)* | Pass Fernet key directly via env var (bypasses key file). |
| `REDIS_MAX_CONNECTIONS` | `10` | Max concurrent active Redis client pools in multi-user containers. |
| `HOST` / `APP_HOST` | `127.0.0.1` | HTTP bind host fallback. |
| `PORT` / `APP_PORT` | `8001` | HTTP listening port fallback. |
| `LOG_LEVEL` | `INFO` | Logging verbosity (`DEBUG`, `INFO`, `WARNING`, `ERROR`). |
| `LOG_FILE` | *(stdout)* | Optional structured log output path. |

---

## Core Workspaces

### 1. Connections & Multi-Cluster Sidebar
- **Active vs. Live clarity:** When multiple clusters are connected simultaneously, the currently focused cluster displays a bold **`ACTIVE`** badge and pinned banner directly below the sidebar filter—even when search/filtering hides its card. Background connected clusters show a quieter **`LIVE`** pill.
- **Cluster Auto-Discovery:** Enter a single seed node and click **Discover Nodes** to query `CLUSTER NODES` / `CLUSTER INFO` and populate masters and replicas automatically. When editing saved/YAML clusters, KVLens securely reuses the stored encrypted password.
- **Simultaneous Connection Cap:** Limit open connection pools (`1`, `2`, `3`, `5`, `10`, `20`) from the sidebar header.
- **Resizable Sidebar:** Drag the right edge (`240px–480px`, persisted in `localStorage`).

### 2. Keys Browser (`Table` & `Tree`)
- **Dual-Mode Search:**
  - **Local (default):** Instant client-side filtering (`< 1ms`, zero Redis traffic) supporting substrings, glob (`user:*`), and regex (`/order:\d+/`).
  - **Remote:** Press `Shift+Enter` (or click **Scan Redis Cluster** when local yields 0 matches) to execute a cursor-based `SCAN`.
- **Visual Hierarchy:**
  - Flat `Table` view dims namespace prefixes and highlights the leaf key name.
  - Virtual `Tree` view groups keys using configurable multi-character delimiters (`::`, `:`, `/`, `.`, `-`, `_`, longest-first precedence), lazily renders up to 200 children per folder, and includes 1-click folder **Filter**.
- **Saved Views & Filters:** Combine inline semantic **Type** pills (`STR`, `HASH`, `LIST`, `SET`, `ZSET`, `STREAM`, `JSON`), **TTL** dropdown (`All`, `Expiring`, `Persistent`), and saved view chips persisted per connection.
- **Controls:** Explicit batch size selector (`50`–`5000`), `Load More`, `Refresh`, configurable `Auto On/Off` polling (`5s/10s/30s/60s`), and a `100,000`-key browser safety ceiling with explicit `+100,000` raise option.
- **Namespace & Hygiene Studio:** Client-side Web Worker analysis (zero Redis calls) showing prefix share distribution and naming anti-patterns (whitespace, double/trailing delimiters, keys > 128 chars).
- **Multi-Select Bulk Actions:** Select rows (with `Shift+Click` ranges) to set TTL, export CSV, or `UNLINK` selected keys safely.
- **Safeguarded Bulk Delete & Export:** Dry-run preview with exact-count confirmation (plus typing `PROD` on production connections), using slot-isolated `UNLINK` per primary node. Export loaded or matched keys as CSV or TXT.

### 3. Key Inspector (Docked, Slide-Over & Full-Screen)
- **Cluster-Switch Safe:** Automatically closes and resets whenever you switch, disconnect, or delete the active cluster—zero stale `"key not found"` errors.
- **Multi-View JSON Viewer (`Tree` / `Pretty` / `Raw`):**
  - Collapsible interactive **Tree** with `Expand`, `Collapse`, `L1`/`L2` depth buttons, summary pills (`3 items`, `2 keys`), and hover actions to copy JSON path (`$.a.b`) or value.
  - Syntax-highlighted **Pretty** mode with word-wrap toggle and **Raw** string mode.
  - Live JSON validation with **Format / Minify** buttons in **Edit** mode.
- **In-Value Search (`⌘F` / `Ctrl+F`):** Match count (`1 / 6`) with `Prev` / `Next` jump (`Enter` / `Shift+Enter`) for JSON & String (auto-expands matching branches in Tree mode), and instant row filtering for List / Set / ZSet.
- **Full-Screen & Resizable:** Click the expand button (`Maximize2`) to inspect large payloads full-viewport (`Escape` collapses back to docked first, then closes). Drag the left edge of the docked pane to resize.
- **Stream & Hash Inspectors:** Millisecond timestamp parsing + live filter + copy ID/JSON for Streams; cursor-paginated `HSCAN` (200 fields/page) with field search for Hashes.
- **TTL Controls:** Numeric input, **Persist** (`-1`), and quick presets (`5m`, `1h`, `1d`).
- **Cluster Slot Metadata:** Displays CRC16 hash slot (`#slot`), owning node, `OBJECT IDLETIME`, encoding, and memory bytes.

### 4. Diagnostic & Observability Workspaces
> **Safety invariant:** Diagnostic tabs never auto-fire Redis commands when switching clusters. Each displays a target cluster prompt card until explicitly triggered.

- **Memory & BigKeys Studio:** Live memory/RSS/fragmentation overview, sampled or confirmed deep scans (`AbortController` cancellable), TTL expiry horizon & space reclaim forecast, **Persistent Keys Leak Audit** with 1-click jump to Keys Browser, and Top 50 BigKeys leaderboard.
- **Slowlog Profiler:** Cluster-wide `SLOWLOG GET`, time-window selector (`All`, `5m`, `15m`, `1h`, `24h`), relative timestamps, JSON/CSV export, Command Zoom dialog with Lua `KEYS`/`ARGV` extraction, and truncation notice (`SLOWLOG_ENTRY_MAX_STRING = 128`).
- **Connected Clients:** Live `CLIENT LIST` with `[THIS APP]` badge (`client_name="redisinsight-py"`), search, and protected `CLIENT KILL`.
- **Cluster Topology:** Node roles, link states, slot ranges, role/search filters, and **Keyspace Distribution & Master/Replica Sync Drift** matrix.
- **Benchmark Studio:** Network RTT probe (p50/p95/p99), core command suite (auto-cleanup via `UNLINK`), Lua script profiler with atomicity warning (>5ms), and cross-node Cluster Matrix outlier detector.
- **Live Pub/Sub Studio:** Bidirectional WebSocket streaming (`/api/ws/pubsub`), channel (`SUBSCRIBE`) & pattern (`PSUBSCRIBE`) chips, pause/resume buffering, JSON detection, filtering, and protected publishing.

---

## Hybrid Read-Only & PROD Protection

- Set `APP_READONLY=true` (`--readonly`) for global read-only mode, or `read_only: true` per connection.
- Connections tagged `environment: "PROD"` automatically default to read-only unless explicitly overridden.
- All mutating backend endpoints (`POST`/`PUT`/`DELETE` on keys, TTL, hash fields, bulk delete, client kill, slowlog reset, Pub/Sub publish, write benchmarks) enforce `require_write_permission` and return **HTTP 403 Forbidden** in read-only mode.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Cmd/Ctrl + K` | Open Command Palette |
| `Alt + 1..7` | Switch workspace tabs |
| `Alt + B` | Toggle sidebar |
| `↑` / `↓` | Navigate keys in Keys Browser |
| `Cmd/Ctrl + F` | Open in-value search inside Key Inspector |
| `Enter` / `Shift + Enter` | Next / Previous match in inspector search (or Remote SCAN in search bar) |
| `Escape` | Collapse full-screen inspector → close inspector/dialog |
