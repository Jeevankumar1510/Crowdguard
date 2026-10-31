from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_command_board_returns_metrics_and_statuses() -> None:
    response = client.get("/api/v1/operations/command-board")

    assert response.status_code == 200
    payload = response.json()
    assert isinstance(payload["metrics"], list)
    assert isinstance(payload["statuses"], list)
    assert len(payload["metrics"]) >= 2
    assert len(payload["statuses"]) >= 2
    assert payload["metrics"][0]["label"]
    assert payload["statuses"][0]["title"]
