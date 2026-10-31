import os
from dataclasses import dataclass, field
from typing import Any


@dataclass
class ThreatEvidence:
    kind: str
    confidence: float
    timestamp: str
    box: list[float] | None = None
    source: str = "detector"


@dataclass
class ThreatAssessment:
    detector: str
    status: str
    confidence_threshold: float
    detections: list[dict[str, Any]] = field(default_factory=list)
    evidence: list[ThreatEvidence] = field(default_factory=list)
    error: str | None = None
    configured: bool = False


def _now_iso() -> str:
    from datetime import datetime, timezone

    return datetime.now(timezone.utc).isoformat()


def fire_smoke_model_configured() -> bool:
    return bool(os.getenv("FIRE_SMOKE_MODEL_PATH"))


def weapon_model_configured() -> bool:
    return bool(os.getenv("WEAPON_DETECTOR_MODEL_PATH"))


def evaluate_fire_smoke(detections: list[dict[str, Any]] | None = None) -> ThreatAssessment:
    model_path = os.getenv("FIRE_SMOKE_MODEL_PATH")
    threshold = float(os.getenv("FIRE_SMOKE_CONFIDENCE_THRESHOLD", "0.60"))

    if not model_path:
        return ThreatAssessment(
            detector="fire_smoke",
            status="not_configured",
            confidence_threshold=threshold,
            detections=[],
            error=(
                "No compatible fire/smoke model is configured. Set FIRE_SMOKE_MODEL_PATH to a validated "
                "weights file that explicitly supports fire and/or smoke classes before enabling inference."
            ),
            configured=False,
        )

    return ThreatAssessment(
        detector="fire_smoke",
        status="detections_available" if detections else "configured",
        confidence_threshold=threshold,
        detections=detections or [],
        error=None if detections else "Model weights are configured; upload a video to run inference.",
        configured=True,
    )


def evaluate_weapon_detection(detections: list[dict[str, Any]] | None = None) -> ThreatAssessment:
    model_path = os.getenv("WEAPON_DETECTOR_MODEL_PATH")
    threshold = float(os.getenv("WEAPON_CONFIDENCE_THRESHOLD", "0.70"))

    if not model_path:
        return ThreatAssessment(
            detector="weapon",
            status="disabled",
            confidence_threshold=threshold,
            detections=[],
            error=(
                "Weapon detection is disabled until a compatible specialized detector model is configured and validated. "
                "Set WEAPON_DETECTOR_MODEL_PATH to enable it."
            ),
            configured=False,
        )

    return ThreatAssessment(
        detector="weapon",
        status="detections_available" if detections else "configured",
        confidence_threshold=threshold,
        detections=detections or [],
        error=None if detections else "Model weights are configured; upload a video to run inference.",
        configured=True,
    )
