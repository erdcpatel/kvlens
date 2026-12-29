# KVLens Architecture Decision Records & Migration Cutover Guide

This document records the core architectural decisions behind the KVLens v0.2.0 React + TypeScript + shadcn/ui migration and provides the cutover checklist for landing `feat/react-shadcn-migration` into `main`.

---

## ADR-001: `backend/` + `frontend/` Repository Layout & Wheel Packaging

- **Decision**: Separate Python backend (`backend/app/`, `backend/tests/`, `backend/run.py`) from the React frontend (`frontend/src/`, `frontend/e2e/`, `frontend/dist/`).
- **Packaging**: Configure Hatchling in `pyproject.toml` with:
  - `[tool.hatch.build] artifacts = ["/frontend/dist"]` so `python -m build` includes gitignored frontend build output in both sdist and wheel.
  - `[tool.hatch.build.targets.wheel.force-include] "frontend/dist" = "app/dist"` so `kvlens` serves the compiled SPA directly from installed wheels.
- **Compatibility**: Root `.gitignore` anchors `/lib/` and `/lib64/` (plus `!frontend/src/lib/`) so Python build ignores never shadow `frontend/src/lib/`.

---

## ADR-002: React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui + Biome

- **Decision**: Replace ~17,000 lines of imperative vanilla JavaScript and monolithic CSS with strict TypeScript React feature slices under `frontend/src/features/`.
- **State & Virtualization**:
  - Zustand with `subscribeWithSelector` for cross-cutting connection, UI, and keyspace state.
  - `@tanstack/react-virtual` for 60fps flat table & multi-delimiter tree rendering with a 100,000-key browser memory ceiling.
  - Dedicated Web Worker (`frontend/src/features/keys/keys-worker.ts`) for namespace distribution and key hygiene linting with zero Redis round-trips.
  - `React.lazy` + `Suspense` code-splitting for every workspace tab.
- **Accessibility & Safety**:
  - Radix UI primitives (`Dialog`, `AlertDialog`, `Sheet`, `DropdownMenu`, `Tooltip`, `Command`) + `sonner` toasts eliminate all native browser dialogs (`alert`/`confirm`/`prompt`).
  - Dialog overlays layer at `z-index: 1100`/`1110` above `KeyInspectorSheet` (`z-index: 1050`).

---

## ADR-003: Typed API Contract & Centralized Connection Lifecycle

- **Decision**: Keep all FastAPI `/api/*` and `/api/ws/pubsub` backend contracts unchanged.
- **Contract Generation**: `cd frontend && npm run gen:api` generates `frontend/src/lib/api-types.ts` directly from FastAPI OpenAPI using `openapi-typescript`. WebSocket frames live in `frontend/src/lib/ws-types.ts`.
- **Lifecycle Spine**: `frontend/src/lib/connection-lifecycle.ts` owns all per-`connId` `AbortController`s and Pub/Sub `WebSocket`s.
  - Switching clusters calls `teardownConnection(prevConnId)` to abort in-flight scans and close live streams immediately.
  - `apiClient` attaches `X-Connection-ID` and drops stale out-of-order responses (`dropIfStale: true`).
  - Every diagnostic workspace resets on `activeConnectionId` change and renders `<ClusterPromptCard />` (Rule 6 — zero automatic diagnostic commands on cluster switch).

---

## Cutover Checklist (`feat/react-shadcn-migration` → `main`)

1. [ ] Merge [PR #35](https://github.com/erdcpatel/kvlens/pull/35) (Phase 6 QA & E2E) and the Phase 7 Docs PR into `feat/react-shadcn-migration`.
2. [ ] Verify full CI / local release gate on `feat/react-shadcn-migration`:
   - `cd frontend && npm run typecheck && npm run lint && npm test && npm run build`
   - `pytest -q` (135+ passed)
   - `cd frontend && npm run test:e2e` (5/5 Playwright E2E suites passed against live Redis)
   - `python -m build` (verify `kvlens-*.whl` contains `app/dist/index.html` and serves HTTP 200)
3. [ ] Open final cutover PR: `feat/react-shadcn-migration` → `main`.
4. [ ] Bump version in `backend/app/__init__.py` to `0.2.0` and tag `v0.2.0` after merge to trigger `.github/workflows/publish.yml`.
