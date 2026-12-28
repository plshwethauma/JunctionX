import time

from fastapi.testclient import TestClient

from backend.database import store
from backend.main import app, manager
from backend.simulation import manager as module


def wait(client, url, states):
    deadline = time.monotonic() + 40
    while time.monotonic() < deadline:
        result = client.get(url).json()
        assert result["status"] != "error", result.get("error")
        if result["status"] in states:
            return result
        time.sleep(0.05)
    raise AssertionError("Timeout")


def test_session(tmp_path, monkeypatch):
    for m in [store, module]:
        monkeypatch.setattr(m, "RESULTS", tmp_path)
    url = "/api/simulation/"
    with TestClient(app) as client:
        assert client.get("/api/health").json()["sumo"]
        assert client.post(url + "start", json={"duration": 1}).status_code == 422
        assert client.post(
            url + "start", json={"duration": 240, "speed": 32}
        ).is_success
        assert client.post(url + "start", json={}).status_code == 409
        wait(client, url + "state", ["running"])
        with client.websocket_connect("/ws/simulation") as socket:
            assert socket.receive_json()["status"] == "running"
        assert client.post(url + "pause").is_success
        assert client.put(url + "surge", json=dict(axis="EW")).is_success
        assert client.post(url + "resume").is_success
        while manager.state["time"] < 85 and manager.state["status"] == "running":
            time.sleep(0.05)
        assert client.get(url + "decisions").json()["reason"] == "Predictive"
        assert client.get(url + "metrics").json()["processed"] > 0
        assert client.get(url + "predictions").json()[0]["actual"]
        assert client.post(url + "stop").is_success
        wait(client, url + "state", ["stopped"])
        manager.worker.join()
        key = client.post(
            "/api/compare", json=dict(duration=240, scenario="uneven")
        ).json()["id"]
        job = wait(client, "/api/compare/" + key, ["completed"])
        assert len(job["results"]) == 3
        assert all(r["processed"] > 0 for r in job["results"])
        assert len(client.get("/api/export/" + key).text.splitlines()) == 4
    with TestClient(app) as client:
        assert len(client.get("/api/history").json()) == 2
