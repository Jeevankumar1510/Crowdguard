from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_operations_briefing_returns_control_summary() -> None:
    response = client.get("/api/v1/operations/briefing")

    assert response.status_code == 200
    payload = response.json()
    assert payload["title"]
    assert payload["status"] == "monitoring"
    assert payload["risk_level"] == "unknown"
    assert "open incident" in payload["summary"]
    assert payload["recommendations"] == []
    assert payload["checklist"] == []
