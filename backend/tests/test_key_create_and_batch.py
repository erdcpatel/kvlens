import pytest
from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient
from app.main import app


client = TestClient(app)


def _mock_redis_client():
    mock = AsyncMock()
    mock.exists.return_value = 0
    mock.set.return_value = True
    mock.hset.return_value = 1
    mock.rpush.return_value = 2
    mock.sadd.return_value = 2
    mock.zadd.return_value = 2
    mock.expire.return_value = True
    mock.persist.return_value = True
    mock.unlink.return_value = 1
    return mock


def test_create_string_key_with_ttl():
    mock_redis = _mock_redis_client()
    with patch("app.routers.keys.redis_manager.get_client", return_value=mock_redis), \
         patch("app.dependencies.redis_manager.is_conn_read_only", return_value=False):
        res = client.post("/api/keys", json={
            "key": "demo:str",
            "type": "string",
            "value": '{"ok": true}',
            "ttl": 300
        })
    assert res.status_code == 201
    assert res.json() == {"success": True, "key": "demo:str", "type": "string", "ttl": 300}
    mock_redis.set.assert_awaited_once_with("demo:str", '{"ok": true}', ex=300)


def test_create_key_conflict_when_exists():
    mock_redis = _mock_redis_client()
    mock_redis.exists.return_value = 1
    with patch("app.routers.keys.redis_manager.get_client", return_value=mock_redis), \
         patch("app.dependencies.redis_manager.is_conn_read_only", return_value=False):
        res = client.post("/api/keys", json={
            "key": "existing:key",
            "type": "string",
            "value": "abc",
            "overwrite": False
        })
    assert res.status_code == 409
    assert "already exists" in res.json()["detail"].lower()


def test_create_key_overwrite_unlinks_first():
    mock_redis = _mock_redis_client()
    mock_redis.exists.return_value = 1
    with patch("app.routers.keys.redis_manager.get_client", return_value=mock_redis), \
         patch("app.dependencies.redis_manager.is_conn_read_only", return_value=False):
        res = client.post("/api/keys", json={
            "key": "existing:key",
            "type": "hash",
            "fields": [{"field": "name", "value": "alice"}],
            "overwrite": True,
            "ttl": 60
        })
    assert res.status_code == 201
    mock_redis.unlink.assert_awaited_once_with("existing:key")
    mock_redis.hset.assert_awaited_once_with("existing:key", mapping={"name": "alice"})
    mock_redis.expire.assert_awaited_once_with("existing:key", 60)


def test_create_list_set_zset_keys():
    mock_redis = _mock_redis_client()
    with patch("app.routers.keys.redis_manager.get_client", return_value=mock_redis), \
         patch("app.dependencies.redis_manager.is_conn_read_only", return_value=False):
        r_list = client.post("/api/keys", json={"key": "demo:list", "type": "list", "items": ["a", "b"]})
        r_set = client.post("/api/keys", json={"key": "demo:set", "type": "set", "items": ["x", "y"]})
        r_zset = client.post("/api/keys", json={
            "key": "demo:zset",
            "type": "zset",
            "members": [{"member": "p1", "score": 10.5}]
        })
    assert r_list.status_code == 201
    assert r_set.status_code == 201
    assert r_zset.status_code == 201
    mock_redis.rpush.assert_awaited_once_with("demo:list", "a", "b")
    mock_redis.sadd.assert_awaited_once_with("demo:set", "x", "y")
    mock_redis.zadd.assert_awaited_once_with("demo:zset", {"p1": 10.5})


def test_create_key_invalid_type():
    mock_redis = _mock_redis_client()
    with patch("app.routers.keys.redis_manager.get_client", return_value=mock_redis), \
         patch("app.dependencies.redis_manager.is_conn_read_only", return_value=False):
        res = client.post("/api/keys", json={"key": "bad:type", "type": "hyperloglog"})
    assert res.status_code == 400


def test_batch_ttl_update_and_validation():
    mock_redis = _mock_redis_client()
    with patch("app.routers.keys.redis_manager.get_client", return_value=mock_redis), \
         patch("app.dependencies.redis_manager.is_conn_read_only", return_value=False):
        r_bad = client.post("/api/keys/batch/ttl", json={"keys": ["a"], "seconds": 0})
        assert r_bad.status_code == 400

        r_exp = client.post("/api/keys/batch/ttl", json={"keys": ["k1", "k2"], "seconds": 120})
        assert r_exp.status_code == 200
        assert r_exp.json() == {"success": True, "updated": 2, "failed": 0, "seconds": 120}

        r_persist = client.post("/api/keys/batch/ttl", json={"keys": ["k1"], "seconds": -1})
        assert r_persist.status_code == 200
        assert r_persist.json()["updated"] == 1


def test_batch_unlink_and_prod_guard():
    mock_redis = _mock_redis_client()
    with patch("app.routers.keys.redis_manager.get_client", return_value=mock_redis), \
         patch("app.routers.keys.redis_manager.get_conn_info", return_value={"name": "prod", "env": "PROD"}), \
         patch("app.dependencies.redis_manager.is_conn_read_only", return_value=False):
        r_blocked = client.post("/api/keys/batch/unlink", json={"keys": ["k1", "k2"]})
        assert r_blocked.status_code == 400
        assert "PROD" in r_blocked.json()["detail"]

        r_ok = client.post("/api/keys/batch/unlink", json={"keys": ["k1", "k2"], "confirmed_env": "PROD"})
        assert r_ok.status_code == 200
        assert r_ok.json()["unlinked_count"] == 2


def test_readonly_blocks_create_and_batch_mutations():
    with patch("app.dependencies.redis_manager.is_conn_read_only", return_value=True):
        assert client.post("/api/keys", json={"key": "k", "type": "string", "value": "v"}).status_code == 403
        assert client.post("/api/keys/batch/ttl", json={"keys": ["k"], "seconds": 60}).status_code == 403
        assert client.post("/api/keys/batch/unlink", json={"keys": ["k"]}).status_code == 403
