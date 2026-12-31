from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_command_board_returns_metrics_and_statuses() -> None:
    response = client.get("/api/v1/operations/command-board")

    assert response.status_code == 200
    payload = response.json()
    assert isinstance(payload["metrics"], list)
    assert isinstance(payload["statuses"], list)
    assert len(payload["metrics"]) == 3
    assert payload["metrics"][0]["label"] == "Open incidents"
    assert int(payload["metrics"][0]["value"]) >= 1
    assert any(status["id"].startswith("incident-") for status in payload["statuses"])
