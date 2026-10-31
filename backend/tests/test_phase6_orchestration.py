from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_incident_workflow_route_and_recommendation() -> None:
    response = client.post(
        "/api/v1/workflows/incident-correlation",
        json={
            "site": "Terminal A",
            "camera_id": 1,
            "incident_title": "Crowd anomaly at north entry",
            "crowd_density": 0.82,
            "occupancy": 240,
            "camera_health": 72,
            "active_threats": ["fire_smoke"],
            "knowledge_query": "crowd density threshold review",
        },
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ready"
    assert payload["risk_level"] in {"medium", "high"}
    assert payload["route"] in {"review", "dispatch"}
    assert payload["summary"]
    assert payload["recommendation"]
    assert len(payload["steps"]) >= 4
