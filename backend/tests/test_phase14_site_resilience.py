from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_site_resilience_board_returns_site_summary() -> None:
    response = client.get("/api/v1/operations/site-resilience")

    assert response.status_code == 200
    payload = response.json()
    assert payload["title"]
    assert isinstance(payload["metrics"], list)
    assert isinstance(payload["items"], list)
    assert payload["status"] == "available"
    assert payload["metrics"][0]["value"] == "1"
    assert payload["items"][0]["site"] == "Test site"
    assert payload["items"][0]["coverage"] == 92
