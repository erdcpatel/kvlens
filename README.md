# KVLens

Lightweight, non-blocking web workbench for **Redis®** and **Redis Cluster** built with FastAPI, AsyncIO, and React 19.

[![PyPI version](https://img.shields.io/pypi/v/kvlens.svg)](https://pypi.org/project/kvlens/)
[![Python versions](https://img.shields.io/pypi/pyversions/kvlens.svg)](https://pypi.org/project/kvlens/)
[![CI](https://img.shields.io/github/actions/workflow/status/erdcpatel/kvlens/ci.yml?branch=main&label=CI)](https://github.com/erdcpatel/kvlens/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/erdcpatel/kvlens/blob/main/LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/erdcpatel/kvlens.svg?style=social)](https://github.com/erdcpatel/kvlens)

> **Trademark Notice:** *Redis is a registered trademark of Redis Ltd. KVLens is an independent open-source project and is not affiliated with, endorsed by, or sponsored by Redis Ltd.*

---

## Overview

KVLens gives developers and SREs a fast, production-safe browser UI for inspecting, diagnosing, and operating Standalone, Sentinel, and multi-node Redis Cluster deployments—without installing Electron apps or risking blocking commands on live traffic.

- **Non-blocking by design:** Cursor-based `SCAN`, throttled `MEMORY USAGE`, slot-isolated batch `UNLINK`, and `PROD` connections locked to read-only by default.
- **High-density key explorer:** Virtualized flat table & multi-delimiter folder tree (100K+ keys), instant local glob/regex filtering, saved views, namespace hygiene linting, and CSV/TXT export.
- **Rich key inspector:** Docked or full-screen inspector with collapsible JSON **Tree / Pretty / Raw** views, in-value search (`⌘F`), Stream timestamp parsing, paginated Hashes, and quick TTL presets.
- **Built-in observability:** Memory & BigKeys studio with TTL expiry forecast and persistent-key leak audit, cluster-wide Slowlog profiler with Lua zoom, native Benchmark studio, Connected Clients (`[THIS APP]` badge), Topology & replica sync drift, and live Pub/Sub WebSocket streaming.
- **Multi-cluster & dark/light:** Simultaneous connection caps, clear `ACTIVE` vs `LIVE` indicators, pinned active banner during search/filtering, and **Obsidian Craft (dark)** + **Daylight Paper (light)** themes.

---

## Installation

```bash
pip install kvlens
```

Or run instantly without a global install using [`uvx`](https://docs.astral.sh/uv/):

```bash
uvx kvlens --port 8001
```

For building from source, system prerequisites, external YAML/JSON config, `.env` secrets, and container deployments, see **[Installation Guide](https://github.com/erdcpatel/kvlens/blob/main/docs/installation.md)**.

---

## Quickstart

Launch KVLens locally and open `http://127.0.0.1:8001` in your browser:

```bash
# Start on default port 8001
kvlens

# Or bind custom host/port with a declarative config and strict read-only mode
kvlens --host 0.0.0.0 --port 8080 --readonly --connections-file ./connections.yaml
```

Programmatic startup from Python is just as simple:

```python
import uvicorn
from app.main import app

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8001)
```

---

## Documentation

- **[Installation & Configuration](https://github.com/erdcpatel/kvlens/blob/main/docs/installation.md)** — PyPI, `uvx`, source build, YAML/JSON config, `.env` secrets, Docker env vars, and troubleshooting.
- **[Usage & Feature Guide](https://github.com/erdcpatel/kvlens/blob/main/docs/usage.md)** — Deep walkthrough of Keys Browser, JSON Tree Inspector, Memory/Leak Audit, Slowlog, Benchmark Studio, Pub/Sub, Read-Only mode, and full CLI/env reference.
- **[Local Testing Guide](https://github.com/erdcpatel/kvlens/blob/main/docs/LOCAL_TESTING.md)** — Running standalone & 6-node cluster tests, Vitest, and Playwright E2E.
- **[Architecture Records](https://github.com/erdcpatel/kvlens/blob/main/docs/ARCHITECTURE_RECORDS.md)** & **[UI/UX Guidelines](https://github.com/erdcpatel/kvlens/blob/main/docs/UI_UX_GUIDELINES.md)**
- **[Releases & Changelog](https://github.com/erdcpatel/kvlens/releases)**
- **[Issue Tracker](https://github.com/erdcpatel/kvlens/issues)**

---

## Contributing

Contributions are welcome via feature branches and pull requests against `main`. Before opening a PR, run the frontend checks, backend pytest suite, and Playwright E2E tests as described in the [Local Testing Guide](https://github.com/erdcpatel/kvlens/blob/main/docs/LOCAL_TESTING.md).

See the [contribution guide](https://github.com/erdcpatel/kvlens/blob/main/CONTRIBUTING.md), [Code of Conduct](https://github.com/erdcpatel/kvlens/blob/main/CODE_OF_CONDUCT.md), and [security policy](https://github.com/erdcpatel/kvlens/blob/main/SECURITY.md).

## License

MIT License — free for personal and commercial use. See [LICENSE](https://github.com/erdcpatel/kvlens/blob/main/LICENSE) for details.
