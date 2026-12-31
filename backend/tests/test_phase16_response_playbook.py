from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_response_playbook_returns_steps() -> None:
    response = client.get("/api/v1/operations/response-playbook")

    assert response.status_code == 200
    payload = response.json()
    assert payload["title"]
    assert isinstance(payload["items"], list)
    assert payload["status"] == "not_configured"
    assert payload["items"] == []
