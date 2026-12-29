"""Regression test: deleting an active connection must NOT auto-dial offline peers."""

from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient

from app.main import app


def test_delete_active_connection_does_not_autodial_offline_peer():
    client = TestClient(app)
    active_conn = {
        "id": "conn-active",
        "name": "Active Local",
        "host": "127.0.0.1",
        "port": 6379,
        "is_active": True,
    }
    offline_peer = {
        "id": "conn-offline",
        "name": "Offline Prod",
        "host": "unreachable.internal",
        "port": 6379,
        "is_active": False,
    }

    with (
        patch("app.routers.connections.get_connection", return_value=active_conn),
        patch("app.routers.connections.delete_connection", return_value=True),
        patch("app.routers.connections.list_connections", return_value=[offline_peer]),
        patch(
            "app.routers.connections.redis_manager.disconnect_connection",
            new_callable=AsyncMock,
        ) as mock_disconnect,
        patch(
            "app.routers.connections.redis_manager.activate_connection",
            new_callable=AsyncMock,
        ) as mock_activate,
    ):
        resp = client.delete("/api/connections/conn-active")

    assert resp.status_code == 200
    assert resp.json()["success"] is True
    mock_disconnect.assert_awaited_once_with("conn-active")
    mock_activate.assert_not_called()
