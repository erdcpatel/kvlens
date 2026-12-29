"""End-to-end tests for CLI flags (--version, --host, --port, --readonly, --connections-file, --reload)
and runtime environment variables (REDIS_CONNECTIONS_FILE, APP_READONLY, LOG_LEVEL, LOG_FILE, REDIS_MAX_CONNECTIONS)."""

import os
import subprocess
import sys
from pathlib import Path
from unittest.mock import patch

from app import __version__
from app.cli import main as cli_main
from app.config_loader import find_config_file, is_app_readonly, sync_connections_from_config
from app.db import init_db, list_connections
from app.logger import setup_logging


def test_cli_version_flag():
    proc = subprocess.run(
        [sys.executable, "-m", "app.cli", "--version"],
        capture_output=True,
        text=True,
        env={**os.environ, "PYTHONPATH": str(Path(__file__).resolve().parents[1])},
    )
    assert proc.returncode == 0
    assert f"kvlens {__version__}" in proc.stdout


def test_cli_host_port_reload_readonly_connections_file(monkeypatch, tmp_path):
    cfg = tmp_path / "custom.yaml"
    cfg.write_text("connections: []\n", encoding="utf-8")

    monkeypatch.setattr(
        sys,
        "argv",
        [
            "kvlens",
            "--host",
            "0.0.0.0",
            "--port",
            "9099",
            "--readonly",
            "--reload",
            "--connections-file",
            str(cfg),
        ],
    )

    with patch.dict(os.environ, {}, clear=False), patch("app.cli.uvicorn.run") as mock_run:
        os.environ.pop("APP_READONLY", None)
        os.environ.pop("REDIS_CONNECTIONS_FILE", None)
        cli_main()
        mock_run.assert_called_once_with("app.main:app", host="0.0.0.0", port=9099, reload=True)
        assert os.environ["APP_READONLY"] == "true"
        assert is_app_readonly() is True
        assert os.environ["REDIS_CONNECTIONS_FILE"] == str(cfg)
        assert find_config_file() == cfg


def test_dotenv_loaded_from_connections_file_dir(tmp_path):
    env_file = tmp_path / ".env"
    env_file.write_text('CUSTOM_CLI_SECRET="s3cr3t-from-dotenv"\n', encoding="utf-8")
    cfg = tmp_path / "dotenv.yaml"
    cfg.write_text(
        """
connections:
  - name: "DotEnv Redis"
    environment: "DEV"
    type: "standalone"
    host: "127.0.0.1"
    port: 6398
    password: "${CUSTOM_CLI_SECRET}"
""",
        encoding="utf-8",
    )
    init_db()
    with patch.dict(os.environ, {"REDIS_CONNECTIONS_FILE": str(cfg)}, clear=False):
        os.environ.pop("CUSTOM_CLI_SECRET", None)
        result = sync_connections_from_config()
        assert result["loaded"] == 1
        assert os.environ.get("CUSTOM_CLI_SECRET") == "s3cr3t-from-dotenv"
        matched = [c for c in list_connections() if c["name"] == "DotEnv Redis"]
        assert len(matched) == 1
        assert matched[0]["has_password"] is True


def test_cli_host_port_env_fallbacks(monkeypatch):
    monkeypatch.setenv("APP_HOST", "127.0.0.2")
    monkeypatch.setenv("APP_PORT", "9123")
    monkeypatch.delenv("HOST", raising=False)
    monkeypatch.delenv("PORT", raising=False)
    monkeypatch.setattr(sys, "argv", ["kvlens"])

    with patch("app.cli.uvicorn.run") as mock_run:
        cli_main()

    mock_run.assert_called_once_with("app.main:app", host="127.0.0.2", port=9123, reload=False)


def test_redis_connections_file_env_loads_custom_yaml(monkeypatch, tmp_path):
    cfg = tmp_path / "override.yaml"
    cfg.write_text(
        """
connections:
  - name: "Override Flag Redis"
    environment: "DEV"
    type: "standalone"
    host: "127.0.0.1"
    port: 6399
    db: 3
""",
        encoding="utf-8",
    )
    init_db()
    monkeypatch.setenv("REDIS_CONNECTIONS_FILE", str(cfg))

    result = sync_connections_from_config()
    assert result["loaded"] == 1
    assert result["file"] == str(cfg)
    names = [c["name"] for c in list_connections()]
    assert "Override Flag Redis" in names


def test_missing_explicit_connections_file_does_not_fallback(monkeypatch, tmp_path):
    missing = tmp_path / "does-not-exist.yaml"
    monkeypatch.setenv("REDIS_CONNECTIONS_FILE", str(missing))

    assert find_config_file() is None
    result = sync_connections_from_config()
    assert result["loaded"] == 0
    assert result["file"] is None


def test_log_level_and_log_file_env(monkeypatch, tmp_path):
    log_path = tmp_path / "kvlens.log"
    monkeypatch.setenv("LOG_LEVEL", "DEBUG")
    monkeypatch.setenv("LOG_FILE", str(log_path))

    setup_logging()
    import logging

    logging.getLogger("redis_insight").debug("cli-flag-log-test-marker")
    for h in logging.getLogger().handlers:
        h.flush()

    assert log_path.exists()
    assert "cli-flag-log-test-marker" in log_path.read_text(encoding="utf-8")
