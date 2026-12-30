"""Regression test: discovering cluster nodes for a saved connection uses stored credentials."""

from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient

from app.main import app


def test_discover_cluster_uses_saved_credentials_when_password_omitted():
    client = TestClient(app)
    saved = {
        "id": "conn-cluster-1",
        "name": "Secured Cluster",
        "host": "127.0.0.1",
        "port": 7000,
        "username": "redis-admin",
        "password": "decrypted-secret-value",
        "use_tls": True,
    }
    mock_result = {
        "success": True,
        "cluster_state": "ok",
        "total_nodes": 6,
        "masters_count": 3,
        "replicas_count": 3,
        "assigned_slots": 16384,
        "nodes": [],
        "error": None,
    }

    with (
        patch("app.routers.connections.get_connection", return_value=saved),
        patch(
            "app.routers.connections.redis_manager.discover_cluster_nodes",
            new_callable=AsyncMock,
            return_value=mock_result,
        ) as mock_discover,
    ):
        resp = client.post(
            "/api/connections/conn-cluster-1/discover-cluster",
            json={"host": "127.0.0.1", "port": 7000, "username": "redis-admin", "use_tls": True},
        )

    assert resp.status_code == 200
    assert resp.json()["success"] is True
    mock_discover.assert_awaited_once_with(
        host="127.0.0.1",
        port=7000,
        username="redis-admin",
        password="decrypted-secret-value",
        use_tls=True,
    )
