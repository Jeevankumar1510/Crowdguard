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
    assert len(payload["items"]) >= 2


def test_compliance_board_returns_data() -> None:
    response = client.get("/api/v1/operations/compliance")

    assert response.status_code == 200
    payload = response.json()
    assert payload["title"]
    assert isinstance(payload["metrics"], list)
    assert isinstance(payload["items"], list)
    assert payload["items"][0]["area"]


def test_executive_summary_board_returns_data() -> None:
    response = client.get("/api/v1/operations/executive-summary")

    assert response.status_code == 200
    payload = response.json()
    assert payload["title"]
    assert isinstance(payload["metrics"], list)
    assert isinstance(payload["alerts"], list)
    assert payload["alerts"][0]["title"]
