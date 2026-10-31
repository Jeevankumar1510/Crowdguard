from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_emergency_drill_returns_data() -> None:
    response = client.get("/api/v1/operations/emergency-drill")

    assert response.status_code == 200
    payload = response.json()
    assert payload["title"]
    assert isinstance(payload["metrics"], list)
    assert isinstance(payload["items"], list)
    assert len(payload["metrics"]) >= 3
    assert len(payload["items"]) >= 2
    assert payload["items"][0]["scenario"]
