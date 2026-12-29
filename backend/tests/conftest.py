"""Isolate pytest runs from the developer's local connections.db and .secret.key."""

import atexit
import os
import shutil
import tempfile
from pathlib import Path

_TMP_DIR = Path(tempfile.mkdtemp(prefix="kvlens_pytest_"))
os.environ.setdefault("REDIS_DB_PATH", str(_TMP_DIR / "connections.db"))
os.environ.setdefault("REDIS_SECRET_KEY_FILE", str(_TMP_DIR / ".secret.key"))


def _cleanup_tmp_dir() -> None:
    shutil.rmtree(_TMP_DIR, ignore_errors=True)


atexit.register(_cleanup_tmp_dir)
