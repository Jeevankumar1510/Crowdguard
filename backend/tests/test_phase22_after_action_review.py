from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_after_action_review_returns_data() -> None:
    response = client.get("/api/v1/operations/after-action-review")

    assert response.status_code == 200
    payload = response.json()
    assert payload["title"]
    assert isinstance(payload["metrics"], list)
    assert isinstance(payload["items"], list)
    assert len(payload["metrics"]) >= 3
    assert len(payload["items"]) >= 2
    assert payload["items"][0]["phase"]
