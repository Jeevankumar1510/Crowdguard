from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_incident_drilldown_board_returns_event_details() -> None:
    response = client.get("/api/v1/operations/incident-drilldown")

    assert response.status_code == 200
    payload = response.json()
    assert payload["title"]
    assert isinstance(payload["metrics"], list)
    assert isinstance(payload["entries"], list)
    assert len(payload["metrics"]) == 2
    assert len(payload["entries"]) == 1
    assert payload["entries"][0]["title"] == "Persisted source test"
    assert payload["entries"][0]["site"] == "Test site"
