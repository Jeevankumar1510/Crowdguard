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
    assert payload["status"] == "not_configured"
    assert payload["metrics"] == []
    assert payload["items"] == []
