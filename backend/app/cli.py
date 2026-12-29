"""CLI entry point for KVLens."""

import argparse
import os
import uvicorn

from app import __version__


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="kvlens",
        description="KVLens — Lightweight, non-blocking web workbench for Redis and Redis Cluster.",
    )
    parser.add_argument("--version", action="version", version=f"kvlens {__version__}")
    parser.add_argument(
        "--host",
        default=os.environ.get("HOST") or os.environ.get("APP_HOST") or "127.0.0.1",
        help="Bind host (default: 127.0.0.1)",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=int(os.environ.get("PORT") or os.environ.get("APP_PORT") or 8001),
        help="Listening port (default: 8001)",
    )
    parser.add_argument(
        "--readonly",
        action="store_true",
        help="Enforce global read-only mode across all connections",
    )
    parser.add_argument(
        "--connections-file",
        default=None,
        help="Path to declarative YAML/JSON connections file",
    )
    parser.add_argument(
        "--reload",
        action="store_true",
        help="Enable auto-reload (development only)",
    )
    args = parser.parse_args()

    if args.readonly:
        os.environ["APP_READONLY"] = "true"
    if args.connections_file:
        os.environ["REDIS_CONNECTIONS_FILE"] = args.connections_file

    uvicorn.run("app.main:app", host=args.host, port=args.port, reload=args.reload)


if __name__ == "__main__":
    main()
