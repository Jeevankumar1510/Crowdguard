import time

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_video_upload_returns_job_metadata() -> None:
    response = client.post(
        "/api/v1/videos/upload",
        files={"file": ("sample.mp4", b"fake-video-bytes-for-test", "video/mp4")},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["filename"] == "sample.mp4"
    assert payload["status"] in {"queued", "processing", "failed"}
    assert payload["id"]


def test_video_status_report_handles_model_not_configured() -> None:
    response = client.post(
        "/api/v1/videos/upload",
        files={"file": ("demo.mp4", b"video-frame-fake-data-2", "video/mp4")},
    )
    job_id = response.json()["id"]

    for _ in range(20):
        status_response = client.get(f"/api/v1/videos/{job_id}/status")
        if status_response.json()["status"] in {"failed", "completed"}:
            break
        time.sleep(0.1)

    payload = client.get(f"/api/v1/videos/{job_id}/status").json()
    assert payload["id"] == job_id
    assert payload["status"] in {"failed", "completed", "processing", "queued"}


def test_video_upload_rejects_unsupported_formats() -> None:
    response = client.post(
        "/api/v1/videos/upload",
        files={"file": ("notvideo.txt", b"this is not video", "text/plain")},
    )
    assert response.status_code == 400
