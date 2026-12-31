# Installation & Configuration Guide

This guide covers all ways to install, configure, and run **KVLens**—from standard PyPI installs to source builds, declarative YAML/JSON configuration, `.env` secret interpolation, and containerized deployments.

---

## Prerequisites

- **Python:** 3.10, 3.11, 3.12, or 3.13
- **Redis:** Standalone, Sentinel, or Redis Cluster (Redis 5, 6, 7, or 8)
- **Node.js 18+:** Only required if building the frontend from source

---

## 1. Install from PyPI (Recommended)

```bash
pip install kvlens
kvlens --port 8001
```

### Run without installing (`uvx`)

```bash
uvx kvlens --port 8001
```

### Upgrade to the latest version

```bash
pip install --upgrade kvlens
# or with uvx
uvx --refresh kvlens --port 8001
```

---

## 2. Install from Source (Development)

```bash
git clone https://github.com/erdcpatel/kvlens.git
cd kvlens

# Create and activate a virtual environment
python3 -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate

# Install backend dependencies
pip install -r backend/requirements.txt

# Build the React 19 + TypeScript + Tailwind v4 frontend
cd frontend
npm install
npm run build
cd ..

# Launch the backend server (serves frontend/dist/)
python3 backend/run.py
```

Open `http://127.0.0.1:8001` in your browser.

For frontend hot-reload during development:

```bash
# Terminal 1: FastAPI backend
python3 backend/run.py

# Terminal 2: Vite dev server
cd frontend && npm run dev
```

### Optional Extras

Install test and development tooling:

```bash
pip install -e ".[dev]"
```

*(Note: Build `frontend/dist/` first with `cd frontend && npm run build`, since the Hatchling package includes compiled frontend assets.)*

---

## 3. Declarative External Configuration (YAML / JSON)

You can predefine connections in a YAML or JSON file and sync them into KVLens's encrypted local SQLite store on startup:

```yaml
connections:
  - name: "Local Redis"
    environment: "LOCAL"
    type: "standalone"
    host: "127.0.0.1"
    port: 6379
    db: 0

  - name: "Dev 6-Node Cluster"
    environment: "DEV"
    type: "cluster"
    nodes:
      - host: "127.0.0.1"
        port: 7000
      - host: "127.0.0.1"
        port: 7001
    password: "${DEV_REDIS_PASSWORD:-}"
    use_tls: false

  - name: "Prod Analytics"
    environment: "PROD"   # Defaults to read_only: true automatically
    type: "standalone"
    host: "redis.prod.internal"
    port: 6379
    password: "${PROD_REDIS_PASSWORD}"
    use_tls: true
```

### Config File Discovery Order

When `--connections-file` / `REDIS_CONNECTIONS_FILE` is **not** set, KVLens searches in order from the current working directory (PyPI install) or repository root (dev):

1. `config/connections.yaml`
2. `config/connections.yml`
3. `connections.yaml`
4. `connections.yml`
5. `config/connections.json`
6. `connections.json`

Pass an explicit path anytime:

```bash
kvlens --connections-file /etc/kvlens/connections.yaml
```

### Secrets via `.env`

KVLens automatically loads a `.env` file (checking next to `REDIS_CONNECTIONS_FILE` first, then `cwd/.env`, then repo root `.env`) and expands `${VAR}` and `${VAR:-default}` inside YAML/JSON connection definitions:

```bash
DEV_REDIS_PASSWORD=my_secure_dev_password
PROD_REDIS_PASSWORD=my_secure_prod_password
```

Stored passwords in SQLite are encrypted with **Fernet (AES-128-CBC + HMAC-SHA256)**.

---

## 4. Docker / Container Deployment

Externalize state paths so container restarts preserve saved connections and encryption keys:

```bash
REDIS_DB_PATH=/data/connections.db \
REDIS_SECRET_KEY_FILE=/data/.secret.key \
REDIS_CONNECTIONS_FILE=/etc/kvlens/connections.yaml \
REDIS_MAX_CONNECTIONS=10 \
APP_READONLY=true \
LOG_LEVEL=INFO \
kvlens --host 0.0.0.0 --port 8001
```

You can also inject the Fernet encryption key directly without a key file using `REDIS_INSIGHT_SECRET_KEY`.

---

## 5. Troubleshooting

| Symptom | Cause & Fix |
| :--- | :--- |
| **`Port 8001 already in use`** | Pass a different port with `kvlens --port 8080`. |
| **macOS port `7000` cluster test fails** | macOS AirPlay Receiver (`ControlCenter`) occupies TCP `7000`. Use ports like `7100–7105` for local Redis Clusters. |
| **Editable install fails with `Forced include not found: frontend/dist`** | Run `cd frontend && npm install && npm run build` first, or install backend deps with `pip install -r backend/requirements.txt`. |
| **Cannot edit/delete keys on a `PROD` connection** | Connections with `environment: "PROD"` default to `read_only: true` for safety. Explicitly set `read_only: false` only if writes are required. |
| **`--connections-file` changes not appearing** | Click **Reload YAML** in the sidebar header or restart `kvlens`. Verify the path with `kvlens --connections-file /abs/path/to/connections.yaml`. |
