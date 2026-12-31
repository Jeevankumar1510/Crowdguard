import os
import uuid
import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from app.config import get_settings
from app.database import SessionLocal
from app.models import VideoProcessingJob as VideoProcessingJobRecord
from redis import Redis
from redis.exceptions import RedisError
from rq import Queue
from rq.job import Job

try:
    import cv2  # type: ignore
except Exception:  # pragma: no cover - optional dependency
    cv2 = None

try:
    from ultralytics import YOLO  # type: ignore
except Exception:  # pragma: no cover - optional dependency
    YOLO = None

settings = get_settings()
logger = logging.getLogger("crowdguard.video")
UPLOAD_ROOT = Path(__file__).resolve().parent.parent / "uploads"
UPLOAD_ROOT.mkdir(exist_ok=True, parents=True)


@dataclass
class DetectionRecord:
    track_id: int | None
    label: str
    confidence: float
    bbox: list[float]
    timestamp_ms: int


@dataclass
class VideoProcessingJob:
    id: str
    filename: str
    original_name: str
    status: str = "queued"
    progress: int = 0
    message: str = "video queued for processing"
    frames_total: int | None = None
    frames_processed: int = 0
    error: str | None = None
    stored_path: str | None = None
    detections: list[dict[str, Any]] = field(default_factory=list)
    threat_detections: dict[str, list[dict[str, Any]]] = field(default_factory=dict)
    processing_mode: str = "live"
    created_at: str = ""
    updated_at: str = ""


def _job_payload(job: VideoProcessingJob) -> dict[str, Any]:
    return {
        "id": job.id,
        "filename": job.filename,
        "original_name": job.original_name,
        "status": job.status,
        "progress": job.progress,
        "message": job.message,
        "frames_total": job.frames_total,
        "frames_processed": job.frames_processed,
        "error": job.error,
        "stored_path": job.stored_path,
        "detections": job.detections,
        "threat_detections": job.threat_detections,
        "processing_mode": job.processing_mode,
        "created_at": job.created_at,
        "updated_at": job.updated_at,
    }


def _stamp() -> str:
    from datetime import datetime, timezone

    return datetime.now(timezone.utc).isoformat()


def list_jobs() -> list[dict[str, Any]]:
    session = SessionLocal()
    try:
        records = session.query(VideoProcessingJobRecord).order_by(VideoProcessingJobRecord.created_at).all()
        return [_job_payload(_record_to_job(record)) for record in records]
    finally:
        session.close()


def latest_threat_detections(detector_name: str) -> list[dict[str, Any]]:
    session = SessionLocal()
    try:
        records = (
            session.query(VideoProcessingJobRecord)
            .filter(VideoProcessingJobRecord.status == "completed")
            .order_by(VideoProcessingJobRecord.updated_at.desc())
            .all()
        )
        for record in records:
            detections = record.threat_detections.get(detector_name)
            if detections:
                return list(detections)
        return []
    finally:
        session.close()


def get_job(job_id: str) -> VideoProcessingJob | None:
    session = SessionLocal()
    try:
        record = session.get(VideoProcessingJobRecord, job_id)
        return _record_to_job(record) if record is not None else None
    finally:
        session.close()


def _record_to_job(record: VideoProcessingJobRecord) -> VideoProcessingJob:
    return VideoProcessingJob(
        id=record.id,
        filename=record.filename,
        original_name=record.original_name,
        status=record.status,
        progress=record.progress,
        message=record.message,
        frames_total=record.frames_total,
        frames_processed=record.frames_processed,
        error=record.error,
        stored_path=record.stored_path,
        detections=record.detections or [],
        threat_detections=record.threat_detections or {},
        processing_mode=record.processing_mode,
        created_at=record.created_at.isoformat(),
        updated_at=record.updated_at.isoformat(),
    )


def _persist_job(job: VideoProcessingJob) -> None:
    from datetime import datetime

    session = SessionLocal()
    try:
        record = session.get(VideoProcessingJobRecord, job.id)
        if record is None:
            raise RuntimeError(f"Video job {job.id} is missing from persistent storage")
        record.status = job.status
        record.progress = job.progress
        record.message = job.message
        record.frames_total = job.frames_total
        record.frames_processed = job.frames_processed
        record.error = job.error
        record.stored_path = job.stored_path
        record.detections = job.detections
        record.threat_detections = job.threat_detections
        record.processing_mode = job.processing_mode
        record.updated_at = datetime.fromisoformat(job.updated_at).replace(tzinfo=None)
        session.commit()
    finally:
        session.close()


def mark_video_job_failed(
    rq_job: Job,
    connection: Redis,
    exc_type: type[BaseException],
    exc_value: BaseException,
    traceback: Any,
) -> None:
    if not rq_job.args:
        logger.error("RQ video job %s failed without a database job id", rq_job.id)
        return
    job = get_job(str(rq_job.args[0]))
    if job is None:
        logger.error("RQ video job %s has no matching database record", rq_job.id)
        return
    job.status = "failed"
    job.progress = 0
    job.error = f"{exc_type.__name__}: {exc_value}"
    job.message = "Worker execution failed"
    job.updated_at = _stamp()
    _persist_job(job)


def estimate_video_frames(video_path: Path) -> int | None:
    if cv2 is None:
        return None
    capture = cv2.VideoCapture(str(video_path))
    if not capture.isOpened():
        return None
    total = int(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    capture.release()
    return total or None


def compute_crowd_metrics(detections: list[dict[str, Any]]) -> dict[str, Any]:
    processing_mode = "synthetic" if any(item.get("source") == "synthetic_demo" for item in detections) else "yolo_bytetrack"
    if not detections:
        return {
            "current_visible_people": 0,
            "unique_track_ids": 0,
            "estimated_real_world_occupancy": 0,
            "density": 0.0,
            "motion_vector": 0.0,
            "potential_anomaly": False,
            "zone_counts": {"north": 0, "main": 0, "south": 0},
            "processing_mode": processing_mode,
        }

    track_ids = {int(d["track_id"]) for d in detections if d.get("track_id") is not None}
    visible_people = max(len(detections), len(track_ids))
    zone_counts = {"north": 0, "main": 0, "south": 0}
    centers = []

    for detection in detections:
        bbox = detection.get("bbox", [0.0, 0.0, 0.0, 0.0])
        x1, y1, x2, y2 = bbox
        center_x = (x1 + x2) / 2.0
        center_y = (y1 + y2) / 2.0
        centers.append((center_x, center_y))

        if center_x < 0.34:
            zone_counts["north"] += 1
        elif center_x < 0.68:
            zone_counts["main"] += 1
        else:
            zone_counts["south"] += 1

    density = min(1.0, sum((max(0.0, x2 - x1) * max(0.0, y2 - y1)) for d in detections for x1, y1, x2, y2 in [d.get("bbox", [0.0, 0.0, 0.0, 0.0])]) / 1.7)
    base_motion = 0.0
    if len(centers) >= 2:
        xs = [c[0] for c in centers]
        ys = [c[1] for c in centers]
        base_motion = float((max(xs) - min(xs) + max(ys) - min(ys)) / 2.0)

    potential_anomaly = density > 0.68 and base_motion > 0.22
    estimated_real_world_occupancy = max(visible_people, len(track_ids) * 2, int(visible_people * 1.5))

    return {
        "current_visible_people": visible_people,
        "unique_track_ids": len(track_ids),
        "estimated_real_world_occupancy": estimated_real_world_occupancy,
        "density": round(density, 3),
        "motion_vector": round(base_motion, 3),
        "potential_anomaly": potential_anomaly,
        "zone_counts": zone_counts,
        "processing_mode": processing_mode,
    }


def build_demo_detections() -> list[dict[str, Any]]:
    detections: list[dict[str, Any]] = []
    for index in range(12):
        track_id = (index % 5) + 1
        x1 = 0.12 + ((index * 0.07) % 0.55)
        y1 = 0.18 + ((index * 0.09) % 0.36)
        width = 0.12 + (index % 3) * 0.03
        height = 0.20 + (index % 4) * 0.04
        detections.append(
            {
                "track_id": track_id,
                "label": "person",
                "confidence": round(0.82 + (index % 5) * 0.03, 3),
                "bbox": [round(x1, 3), round(y1, 3), round(min(x1 + width, 0.96), 3), round(min(y1 + height, 0.96), 3)],
                "timestamp_ms": index * 1000,
                "source": "synthetic_demo",
            }
        )
    return detections


def resolve_detector_config() -> tuple[str | None, str]:
    model_path = settings.yolo_model_path
    tracker_name = os.getenv("BYTETRACK_MODEL_NAME", "bytetrack.yaml")
    return model_path, tracker_name


def _process_video_with_yolo(job: VideoProcessingJob, video_path: Path, model_path: str, tracker_name: str) -> None:
    if YOLO is None:
        raise RuntimeError("ultralytics is not installed; install backend/requirements-vision.txt to enable YOLO inference")
    if not video_path.is_file():
        raise FileNotFoundError("Stored video file is missing")

    model = YOLO(model_path)
    total_frames = estimate_video_frames(video_path)
    video_fps = 30.0
    if cv2 is not None:
        capture = cv2.VideoCapture(str(video_path))
        if capture.isOpened():
            reported_fps = float(capture.get(cv2.CAP_PROP_FPS) or 0)
            if reported_fps > 0:
                video_fps = reported_fps
        capture.release()
    job.frames_total = total_frames
    job.detections = []
    job.frames_processed = 0

    for frame_index, result in enumerate(
        model.track(
            source=str(video_path),
            tracker=tracker_name,
            persist=True,
            stream=True,
            verbose=False,
        )
    ):
        job.frames_processed = frame_index + 1
        boxes = result.boxes
        if boxes is not None and len(boxes) > 0:
            xyxy = boxes.xyxy.cpu().tolist()
            confidences = boxes.conf.cpu().tolist()
            class_ids = boxes.cls.int().cpu().tolist()
            track_ids = boxes.id.int().cpu().tolist() if boxes.id is not None else [None] * len(xyxy)
            height, width = result.orig_shape
            names = result.names

            for coordinates, confidence, class_id, track_id in zip(xyxy, confidences, class_ids, track_ids, strict=True):
                label = str(names.get(class_id, class_id))
                if label.casefold() != "person":
                    continue
                x1, y1, x2, y2 = coordinates
                job.detections.append(
                    {
                        "track_id": track_id,
                        "label": label,
                        "confidence": round(float(confidence), 4),
                        "bbox": [
                            round(x1 / width, 6),
                            round(y1 / height, 6),
                            round(x2 / width, 6),
                            round(y2 / height, 6),
                        ],
                        "timestamp_ms": int(frame_index * 1000 / video_fps),
                        "source": "yolo_bytetrack",
                    }
                )

        if total_frames:
            job.progress = min(95, 20 + int(job.frames_processed / total_frames * 75))
        job.updated_at = _stamp()
        if job.frames_processed % 25 == 0:
            _persist_job(job)

    job.progress = 100
    job.status = "completed"
    job.processing_mode = "yolo_bytetrack"
    job.message = "Video processing completed with configured YOLO detector and tracker"
    job.updated_at = _stamp()


def _infer_threat_model(
    video_path: Path,
    model_path: str,
    detector_name: str,
    class_labels: set[str],
    confidence_threshold: float,
) -> list[dict[str, Any]]:
    if YOLO is None:
        raise RuntimeError("ultralytics is not installed; install backend/requirements-vision.txt to enable threat inference")

    model = YOLO(model_path)
    detections: list[dict[str, Any]] = []
    for frame_index, result in enumerate(
        model.predict(source=str(video_path), stream=True, conf=confidence_threshold, verbose=False)
    ):
        boxes = result.boxes
        if boxes is None or len(boxes) == 0:
            continue
        xyxy = boxes.xyxy.cpu().tolist()
        confidences = boxes.conf.cpu().tolist()
        class_ids = boxes.cls.int().cpu().tolist()
        height, width = result.orig_shape
        for coordinates, confidence, class_id in zip(xyxy, confidences, class_ids, strict=True):
            label = str(result.names.get(class_id, class_id)).casefold()
            if label not in class_labels:
                continue
            x1, y1, x2, y2 = coordinates
            detections.append(
                {
                    "kind": label,
                    "confidence": round(float(confidence), 4),
                    "bbox": [
                        round(x1 / width, 6),
                        round(y1 / height, 6),
                        round(x2 / width, 6),
                        round(y2 / height, 6),
                    ],
                    "timestamp_ms": int(frame_index * 1000 / 30),
                    "source": detector_name,
                    "review_required": True,
                }
            )
    return detections


def _process_configured_threat_models(job: VideoProcessingJob, video_path: Path) -> None:
    job.threat_detections = {}
    configured_models = (
        (
            "fire_smoke",
            settings.fire_smoke_model_path,
            {"fire", "smoke"},
            float(os.getenv("FIRE_SMOKE_CONFIDENCE_THRESHOLD", "0.60")),
        ),
        (
            "weapon",
            settings.weapon_detector_model_path,
            {"weapon", "gun", "knife", "pistol", "rifle", "handgun"},
            float(os.getenv("WEAPON_CONFIDENCE_THRESHOLD", "0.70")),
        ),
    )
    for detector_name, model_path, class_labels, threshold in configured_models:
        if model_path:
            if not 0 <= threshold <= 1:
                raise ValueError(f"{detector_name} confidence threshold must be between 0 and 1")
            job.threat_detections[detector_name] = _infer_threat_model(
                video_path,
                model_path,
                detector_name,
                class_labels,
                threshold,
            )


def process_video_job(job_id: str) -> VideoProcessingJob:
    job = get_job(job_id)
    if job is None:
        raise RuntimeError(f"Video job {job_id} is missing from persistent storage")
    job.status = "processing"
    job.progress = 5
    job.message = "validating video and detector configuration"
    job.updated_at = _stamp()
    _persist_job(job)

    try:
        model_path, tracker_name = resolve_detector_config()
        video_path = Path(job.stored_path) if job.stored_path else None

        if video_path is None:
            raise FileNotFoundError("Stored video file is missing")

        has_threat_model = bool(settings.fire_smoke_model_path or settings.weapon_detector_model_path)
        if model_path is None and has_threat_model:
            job.progress = 20
            job.message = "running configured specialized threat models"
            job.updated_at = _stamp()
            _process_configured_threat_models(job, video_path)
            job.frames_total = estimate_video_frames(video_path)
            job.frames_processed = job.frames_total or 0
            job.progress = 100
            job.status = "completed"
            job.processing_mode = "threat_models"
            job.message = "Configured threat models completed; all detections require human review"
            job.updated_at = _stamp()
            _persist_job(job)
            return job

        if model_path is None:
            if not settings.allow_stub_detection:
                raise RuntimeError("No YOLO model configured. Set YOLO_MODEL_PATH to a validated weights file.")
            job.frames_total = estimate_video_frames(video_path) or 12
            job.detections = build_demo_detections()
            job.frames_processed = job.frames_total
            job.progress = 100
            job.status = "completed"
            job.processing_mode = "synthetic"
            job.message = "Synthetic development observations; no model inference was performed"
            job.updated_at = _stamp()
            _persist_job(job)
            return job

        if video_path is None:
            raise FileNotFoundError("Stored video file is missing")
        job.progress = 20
        job.message = "running YOLO person detector and ByteTrack tracker"
        job.updated_at = _stamp()
        _process_video_with_yolo(job, video_path, model_path, tracker_name)
        job.updated_at = _stamp()
        if has_threat_model:
            _process_configured_threat_models(job, video_path)
        _persist_job(job)
        return job

    except Exception as exc:  # pragma: no cover - exercise via tests with configured envs
        job.status = "failed"
        job.error = str(exc)
        job.message = "processing failed"
        job.progress = 0
        job.updated_at = _stamp()
        _persist_job(job)
        return job


class VideoQueueUnavailable(RuntimeError):
    pass


def enqueue_video_processing(filename: str, contents: bytes, content_type: str | None = None) -> VideoProcessingJob:
    from datetime import datetime, timezone

    file_suffix = os.path.splitext(filename)[1].lower() or ".mp4"
    safe_name = os.path.basename(filename) or f"video-{uuid.uuid4().hex}{file_suffix}"
    unique_name = f"{uuid.uuid4().hex}{file_suffix}"
    stored_path = UPLOAD_ROOT / unique_name
    stored_path.write_bytes(contents)

    now = datetime.now(timezone.utc)
    job = VideoProcessingJob(
        id=uuid.uuid4().hex[:12],
        filename=safe_name,
        original_name=safe_name,
        status="queued",
        progress=0,
        message="video received and queued for processing",
        stored_path=str(stored_path),
        processing_mode="live",
        created_at=now.isoformat(),
        updated_at=now.isoformat(),
    )
    session = SessionLocal()
    try:
        session.add(
            VideoProcessingJobRecord(
                id=job.id,
                filename=job.filename,
                original_name=job.original_name,
                status=job.status,
                progress=job.progress,
                message=job.message,
                frames_total=job.frames_total,
                frames_processed=job.frames_processed,
                error=job.error,
                stored_path=job.stored_path,
                detections=job.detections,
                threat_detections=job.threat_detections,
                processing_mode=job.processing_mode,
                created_at=now.replace(tzinfo=None),
                updated_at=now.replace(tzinfo=None),
            )
        )
        session.commit()
    finally:
        session.close()

    try:
        redis_connection = Redis.from_url(settings.redis_url, socket_connect_timeout=1, socket_timeout=1)
        queue = Queue("video-processing", connection=redis_connection, default_timeout=24 * 60 * 60)
        queue.enqueue_call(
            process_video_job,
            args=(job.id,),
            job_id=job.id,
            timeout=24 * 60 * 60,
            result_ttl=0,
            on_failure=mark_video_job_failed,
        )
    except RedisError as exc:
        job.status = "failed"
        job.error = "Video processing queue is unavailable"
        job.message = "Unable to enqueue video for processing"
        job.progress = 0
        job.updated_at = _stamp()
        _persist_job(job)
        stored_path.unlink(missing_ok=True)
        raise VideoQueueUnavailable(job.error) from exc
    return job
