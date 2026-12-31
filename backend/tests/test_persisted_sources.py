from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_camera_inventory_and_telemetry_are_persisted() -> None:
    created = client.post(
        "/api/v1/cameras",
        json={"name": "Integration camera", "site": "Test site"},
    )
    assert created.status_code == 200
    camera = created.json()
    assert camera["status"] == "unknown"
    assert camera["occupancy"] is None
    assert camera["health_score"] is None

    updated = client.put(
        f"/api/v1/cameras/{camera['id']}/telemetry",
        json={"status": "online", "occupancy": 17, "health_score": 92},
    )
    assert updated.status_code == 200
    assert updated.json()["occupancy"] == 17
    assert updated.json()["health_score"] == 92

    overview = client.get("/api/v1/dashboard/overview").json()
    persisted_camera = next(item for item in overview["cameras"] if item["id"] == camera["id"])
    assert persisted_camera["status"] == "online"
    assert overview["active_cameras"] >= 1


def test_incident_site_and_dispatch_action_are_persisted() -> None:
    incident_response = client.post(
        "/api/v1/incidents",
        json={
            "title": "Persisted source test",
            "severity": "medium",
            "status": "new",
            "source": "operator",
            "site": "Test site",
        },
    )
    assert incident_response.status_code == 200
    incident = incident_response.json()
    assert incident["site"] == "Test site"

    escalation = client.get("/api/v1/operations/escalation-board").json()
    assert any(item["id"] == f"incident-{incident['id']}" for item in escalation["escalations"])

    dispatch_response = client.post(
        "/api/v1/operations/dispatch",
        json={"team": "Test team", "task": "Persist this task", "eta_minutes": 8},
    )
    assert dispatch_response.status_code == 200
    dispatch = dispatch_response.json()
    listed_dispatches = client.get("/api/v1/operations/dispatch-plan").json()
    assert any(item["id"] == dispatch["id"] for item in listed_dispatches)
