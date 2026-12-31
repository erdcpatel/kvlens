# Contributing to KVLens

Thank you for contributing! The `main` branch is protected—all changes go through feature branches and Pull Requests.

## Development Setup

See [docs/installation.md](docs/installation.md) for full setup instructions. Quick start:

```bash
git clone https://github.com/erdcpatel/kvlens.git
cd kvlens

python3 -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate

cd frontend && npm ci && npm run build && cd ..
python -m pip install -e ".[dev]"
```

## Non-Negotiable Redis Safety Rules

- Never use blocking Redis commands (`KEYS *`, unbounded `HGETALL`/`SMEMBERS`, or bulk `DEL`). Always use cursor-based `SCAN`/`HSCAN` and slot-isolated `UNLINK`.
- All mutating backend endpoints must declare `Depends(require_write_permission)`.
- Diagnostic tabs must never auto-fire Redis commands on cluster switch.
- Any open key inspector or dialog tied to cluster data must close/reset synchronously when switching clusters.

## Verification Checklist Before Opening a PR

1. **Python lint:** `ruff check backend`
2. **Frontend:** `cd frontend && npm run typecheck && npm run lint && npm test && npm run build`
3. **Backend:** `pytest -q`
4. **Package:** `python -m build --sdist --wheel && python -m twine check dist/*`
5. **Playwright E2E (if UI or cluster behavior changed):** `cd frontend && npm run test:e2e`
6. **Visual QA:** Check changed screens in both **Dark** and **Light** themes at `1440×900`.
7. **Docs:** Update `README.md`, `docs/installation.md`, or `docs/usage.md` for any new flags, env vars, or behavior changes.

## Opening a Pull Request

```bash
# make changes and run the relevant verification above
git switch -c feat/my-change
git push -u origin feat/my-change
gh pr create --fill
```
