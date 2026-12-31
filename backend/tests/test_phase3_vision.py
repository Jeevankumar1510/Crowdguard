from fastapi.testclient import TestClient

from app.main import app
from app.processing import build_demo_detections, compute_crowd_metrics

client = TestClient(app)


def test_crowd_metrics_are_computed_from_structured_detections() -> None:
    detections = build_demo_detections()
    metrics = compute_crowd_metrics(detections)

    assert metrics["current_visible_people"] > 0
    assert metrics["unique_track_ids"] > 0
    assert metrics["estimated_real_world_occupancy"] >= metrics["current_visible_people"]
    assert 0.0 <= metrics["density"] <= 1.0
    assert isinstance(metrics["zone_counts"], dict)


def test_camera_health_endpoint_returns_metrics() -> None:
    response = client.get("/api/v1/cameras/health")
    assert response.status_code == 200
    payload = response.json()
    assert len(payload) >= 1
    assert payload[0]["stream_available"] is False
    assert "No live stream telemetry" in payload[0]["notes"]


def test_analytics_endpoint_returns_crowd_summary() -> None:
    response = client.get("/api/v1/analytics/crowd")
    assert response.status_code == 200
    payload = response.json()
    assert payload["current_visible_people"] == 0
    assert payload["processing_mode"] == "unavailable"
