from pathlib import Path

from app import processing
from app.processing import VideoProcessingJob, _process_video_with_yolo


class FakeTensor:
    def __init__(self, value):
        self.value = value

    def cpu(self):
        return self

    def int(self):
        return FakeTensor([[int(item) for item in row] for row in self.value] if isinstance(self.value[0], list) else [int(item) for item in self.value])

    def tolist(self):
        return self.value


class FakeBoxes:
    xyxy = FakeTensor([[10.0, 20.0, 50.0, 80.0]])
    conf = FakeTensor([0.91])
    cls = FakeTensor([0])
    id = FakeTensor([7])

    def __len__(self):
        return 1


class FakeResult:
    boxes = FakeBoxes()
    orig_shape = (100, 200)
    names = {0: "person"}


class FakeModel:
    def track(self, **kwargs):
        assert kwargs["tracker"] == "bytetrack.yaml"
        assert kwargs["persist"] is True
        yield FakeResult()


def test_configured_yolo_and_bytetrack_produce_real_result_records(monkeypatch, tmp_path: Path) -> None:
    video_path = tmp_path / "sample.mp4"
    video_path.write_bytes(b"placeholder for mocked inference")
    monkeypatch.setattr(processing, "YOLO", lambda _path: FakeModel())
    job = VideoProcessingJob(
        id="test-job",
        filename=video_path.name,
        original_name=video_path.name,
        stored_path=str(video_path),
    )

    _process_video_with_yolo(job, video_path, "weights.pt", "bytetrack.yaml")

    assert job.status == "completed"
    assert job.processing_mode == "yolo_bytetrack"
    assert job.detections == [
        {
            "track_id": 7,
            "label": "person",
            "confidence": 0.91,
            "bbox": [0.05, 0.2, 0.25, 0.8],
            "timestamp_ms": 0,
            "source": "yolo_bytetrack",
        }
    ]
