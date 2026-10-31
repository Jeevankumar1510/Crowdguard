from fastapi.testclient import TestClient

from app.main import app
from app.threats import evaluate_fire_smoke, evaluate_weapon_detection

client = TestClient(app)


def test_fire_smoke_detector_reports_unconfigured_state() -> None:
    assessment = evaluate_fire_smoke()
    assert assessment.detector == "fire_smoke"
    assert assessment.status in {"not_configured", "ready"}
    assert assessment.confidence_threshold >= 0.0


def test_weapon_detector_reports_disabled_when_unconfigured() -> None:
    assessment = evaluate_weapon_detection()
    assert assessment.detector == "weapon"
    assert assessment.status in {"disabled", "ready"}


def test_threat_endpoints_are_available() -> None:
    fire_response = client.get("/api/v1/threats/fire-smoke")
    weapon_response = client.get("/api/v1/threats/weapon")

    assert fire_response.status_code == 200
    assert weapon_response.status_code == 200
    assert fire_response.json()["detector"] == "fire_smoke"
    assert weapon_response.json()["detector"] == "weapon"
