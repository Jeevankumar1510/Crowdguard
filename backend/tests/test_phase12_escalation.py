from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_escalation_board_returns_action_cards() -> None:
    response = client.get("/api/v1/operations/escalation-board")

    assert response.status_code == 200
    payload = response.json()
    assert payload["title"]
    assert isinstance(payload["escalations"], list)
    assert len(payload["escalations"]) >= 2
    assert payload["escalations"][0]["site"]
    assert payload["escalations"][0]["owner"]
