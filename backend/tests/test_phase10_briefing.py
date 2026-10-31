from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_operations_briefing_returns_control_summary() -> None:
    response = client.get("/api/v1/operations/briefing")

    assert response.status_code == 200
    payload = response.json()
    assert payload["title"]
    assert payload["status"] in {"active", "monitoring", "idle"}
    assert payload["risk_level"] in {"low", "medium", "high"}
    assert len(payload["recommendations"]) >= 2
    assert len(payload["checklist"]) >= 2
