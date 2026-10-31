from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_incident_queue_supports_create_and_update() -> None:
    create_response = client.post(
        "/api/v1/incidents",
        json={
            "title": "Queue pressure at west concourse",
            "severity": "medium",
            "status": "new",
            "source": "vision",
            "site": "Terminal B",
        },
    )
    assert create_response.status_code == 200
    payload = create_response.json()
    assert payload["title"] == "Queue pressure at west concourse"
    assert payload["status"] == "new"

    update_response = client.patch(
        f"/api/v1/incidents/{payload['id']}",
        json={"status": "resolved", "notes": "Reviewed and cleared by operations."},
    )
    assert update_response.status_code == 200
    updated = update_response.json()
    assert updated["status"] == "resolved"
    assert updated["notes"] == "Reviewed and cleared by operations."
