from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_operations_timeline_returns_sequence_of_events() -> None:
    response = client.get("/api/v1/operations/timeline")

    assert response.status_code == 200
    payload = response.json()
    assert isinstance(payload, list)
    assert len(payload) >= 3
    assert payload[0]["title"]
    assert payload[0]["category"]
    assert payload[0]["timestamp"]
