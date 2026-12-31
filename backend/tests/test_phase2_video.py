from fastapi.testclient import TestClient
from redis.exceptions import ConnectionError as RedisConnectionError

from app.main import app
from app.processing import get_job

client = TestClient(app)


class InMemoryTestQueue:
    def __init__(self, *args, **kwargs) -> None:
        pass

    def enqueue_call(self, *args, **kwargs) -> None:
        return None


class UnavailableTestQueue:
    def __init__(self, *args, **kwargs) -> None:
        pass

    def enqueue_call(self, *args, **kwargs) -> None:
        raise RedisConnectionError("test Redis outage")


def test_video_upload_returns_persisted_job_metadata(monkeypatch, tmp_path) -> None:
    monkeypatch.setattr("app.processing.Queue", InMemoryTestQueue)
    monkeypatch.setattr("app.processing.UPLOAD_ROOT", tmp_path)
    response = client.post(
        "/api/v1/videos/upload",
        files={"file": ("sample.mp4", b"fake-video-bytes-for-test", "video/mp4")},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["filename"] == "sample.mp4"
    assert payload["status"] == "queued"
    assert payload["id"]
    assert get_job(payload["id"]) is not None


def test_video_status_survives_independent_database_reads(monkeypatch, tmp_path) -> None:
    monkeypatch.setattr("app.processing.Queue", InMemoryTestQueue)
    monkeypatch.setattr("app.processing.UPLOAD_ROOT", tmp_path)
    response = client.post(
        "/api/v1/videos/upload",
        files={"file": ("demo.mp4", b"video-frame-fake-data-2", "video/mp4")},
    )
    job_id = response.json()["id"]

    payload = client.get(f"/api/v1/videos/{job_id}/status").json()
    assert payload["id"] == job_id
    assert payload["status"] == "queued"


def test_video_upload_rejects_unsupported_formats() -> None:
    response = client.post(
        "/api/v1/videos/upload",
        files={"file": ("notvideo.txt", b"this is not video", "text/plain")},
    )
    assert response.status_code == 400


def test_video_upload_reports_queue_outage(monkeypatch, tmp_path) -> None:
    monkeypatch.setattr("app.processing.Queue", UnavailableTestQueue)
    monkeypatch.setattr("app.processing.UPLOAD_ROOT", tmp_path)
    response = client.post(
        "/api/v1/videos/upload",
        files={"file": ("queue-down.mp4", b"fake-video-bytes", "video/mp4")},
    )

    assert response.status_code == 503
    assert response.json()["detail"] == "Video processing queue is unavailable"
