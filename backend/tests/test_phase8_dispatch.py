from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_dispatch_plan_returns_response_actions() -> None:
    response = client.get("/api/v1/operations/dispatch-plan")

    assert response.status_code == 200
    payload = response.json()
    assert isinstance(payload, list)
    assert len(payload) >= 2
    assert payload[0]["team"]
    assert payload[0]["task"]
    assert payload[0]["eta_minutes"] > 0


def test_dispatch_create_endpoint_accepts_custom_actions() -> None:
    response = client.post(
        "/api/v1/operations/dispatch",
        json={
            "team": "Escalation Desk",
            "task": "Coordinate executive communications",
            "priority": "medium",
            "eta_minutes": 15,
            "channel": "console",
            "summary": "Brief operations leadership on the current crowd-safety assessment.",
        },
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["team"] == "Escalation Desk"
    assert payload["status"] == "assigned"
    assert payload["priority"] == "medium"
