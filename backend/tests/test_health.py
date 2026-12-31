from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_root_service_responds() -> None:
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["status"] == "online"


def test_health_endpoint() -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_dashboard_overview() -> None:
    response = client.get("/api/v1/dashboard/overview")
    assert response.status_code == 200
    payload = response.json()
    assert payload["active_cameras"] == 0
    assert payload["cameras"] == []
    assert payload["incidents"] == []
    assert payload["camera_health"] is None
