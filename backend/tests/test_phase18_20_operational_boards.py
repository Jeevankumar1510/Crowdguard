from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_resource_allocation_board_returns_data() -> None:
    response = client.get("/api/v1/operations/resource-allocation")

    assert response.status_code == 200
    payload = response.json()
    assert payload["title"]
    assert isinstance(payload["metrics"], list)
    assert isinstance(payload["items"], list)
    assert payload["status"] == "available"
    assert any(item["unit"] == "Test team" for item in payload["items"])


def test_compliance_board_returns_data() -> None:
    response = client.get("/api/v1/operations/compliance")

    assert response.status_code == 200
    payload = response.json()
    assert payload["title"]
    assert isinstance(payload["metrics"], list)
    assert isinstance(payload["items"], list)
    assert payload["status"] == "not_configured"
    assert payload["items"] == []


def test_executive_summary_board_returns_data() -> None:
    response = client.get("/api/v1/operations/executive-summary")

    assert response.status_code == 200
    payload = response.json()
    assert payload["title"]
    assert isinstance(payload["metrics"], list)
    assert isinstance(payload["alerts"], list)
    assert payload["status"] == "available"
    assert any(alert["title"] == "Persisted source test" for alert in payload["alerts"])
