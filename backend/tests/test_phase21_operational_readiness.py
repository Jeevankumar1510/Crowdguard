from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_operational_readiness_returns_data() -> None:
    response = client.get("/api/v1/operations/operational-readiness")

    assert response.status_code == 200
    payload = response.json()
    assert payload["title"]
    assert isinstance(payload["metrics"], list)
    assert isinstance(payload["items"], list)
    assert payload["status"] == "partial"
    assert len(payload["metrics"]) == 2
    assert payload["items"][0]["area"] == "Camera inventory"
