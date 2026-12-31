from typing import Any, Literal

from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=128)
    password: str = Field(min_length=1, max_length=256)


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: str = "CrowdGuard AI"
    database: str = "configured"


class CameraSummary(BaseModel):
    id: int
    name: str
    site: str
    status: str
    occupancy: int | None
    health_score: int | None


class IncidentSummary(BaseModel):
    id: int
    title: str
    severity: str
    status: str
    source: str
    created_at: str


class OverviewResponse(BaseModel):
    active_cameras: int = Field(default=0)
    total_groups: int | None = None
    average_density: float | None = None
    queue_time_minutes: int | None = None
    open_incidents: int = Field(default=0)
    camera_health: int | None = None
    cameras: list[CameraSummary] = []
    incidents: list[IncidentSummary] = []


class VideoUploadResponse(BaseModel):
    id: str
    filename: str
    original_name: str
    status: str
    progress: int = 0
    message: str
    created_at: str
    updated_at: str
    stored_path: str | None = None
    error: str | None = None


class JobStatusResponse(BaseModel):
    id: str
    filename: str
    status: str
    progress: int
    message: str
    frames_total: int | None = None
    frames_processed: int = 0
    detections: list[dict[str, Any]] = []
    threat_detections: dict[str, list[dict[str, Any]]] = {}
    processing_mode: str | None = None
    error: str | None = None


class CrowdMetricsResponse(BaseModel):
    current_visible_people: int
    unique_track_ids: int
    estimated_real_world_occupancy: int
    density: float
    potential_anomaly: bool
    motion_vector: float
    zone_counts: dict[str, int]
    processing_mode: str = "live"


class CameraHealthResponse(BaseModel):
    camera_id: int
    camera_name: str
    status: str
    stream_available: bool
    frame_delay_ms: int
    dropped_frames: int
    black_frame_ratio: float
    notes: str


class ThreatStatusResponse(BaseModel):
    detector: str
    status: str
    configured: bool
    confidence_threshold: float
    detections: list[dict[str, Any]] = []
    error: str | None = None


class IncidentCreateRequest(BaseModel):
    title: str
    severity: str = "medium"
    status: str = "new"
    source: str = "vision"
    site: str = "Unspecified"


class CameraCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    site: str = Field(min_length=1, max_length=128)


class CameraTelemetryUpdate(BaseModel):
    status: str = Field(min_length=1, max_length=32)
    occupancy: int | None = Field(ge=0)
    health_score: int | None = Field(ge=0, le=100)


class IncidentUpdateRequest(BaseModel):
    status: str = "under_review"
    notes: str | None = None


class IncidentRecord(BaseModel):
    id: int
    title: str
    severity: str
    status: str
    source: str
    site: str = "Unspecified"
    created_at: str
    notes: str | None = None


class DispatchPlanRequest(BaseModel):
    team: str
    task: str
    priority: str = "medium"
    eta_minutes: int = 10
    channel: str = "radio"
    summary: str | None = None


class DispatchPlanItem(BaseModel):
    id: str
    team: str
    task: str
    priority: str
    eta_minutes: int
    status: str = "assigned"
    channel: str = "radio"
    summary: str


class TimelineEvent(BaseModel):
    id: str
    timestamp: str
    category: str
    title: str
    detail: str
    severity: str = "info"
    actor: str = "system"


class OperationsBriefing(BaseModel):
    title: str
    status: str
    summary: str
    risk_level: str
    confidence: float
    priority: str
    owner: str
    last_updated: str
    recommendations: list[str]
    checklist: list[str]


class CommandBoardMetric(BaseModel):
    label: str
    value: str
    trend: str
    tone: str = "neutral"


class CommandBoardStatus(BaseModel):
    id: str
    title: str
    status: str
    owner: str
    eta_minutes: int | None = None
    summary: str
    priority: str = "medium"


class EscalationAction(BaseModel):
    id: str
    site: str
    owner: str
    action: str
    severity: str
    status: str
    eta_minutes: int | None = None
    evidence: list[str] = []


class EscalationBoard(BaseModel):
    title: str
    status: str
    summary: str
    escalations: list[EscalationAction] = []


class ResponseAuditMetric(BaseModel):
    label: str
    value: str
    delta: str
    tone: str = "neutral"


class ResponseAuditItem(BaseModel):
    id: str
    site: str
    metric: str
    status: str
    owner: str
    detail: str
    confidence: float | None


class ResponseAuditBoard(BaseModel):
    title: str
    status: str
    summary: str
    metrics: list[ResponseAuditMetric] = []
    items: list[ResponseAuditItem] = []


class SiteResilienceMetric(BaseModel):
    label: str
    value: str
    delta: str
    tone: str = "neutral"


class SiteResilienceItem(BaseModel):
    id: str
    site: str
    risk_level: str
    status: str
    owner: str
    coverage: int | None
    detail: str


class SiteResilienceBoard(BaseModel):
    title: str
    status: str
    summary: str
    metrics: list[SiteResilienceMetric] = []
    items: list[SiteResilienceItem] = []


class IncidentDrilldownMetric(BaseModel):
    label: str
    value: str
    delta: str
    tone: str = "neutral"


class IncidentDrilldownEntry(BaseModel):
    id: str
    title: str
    site: str
    severity: str
    status: str
    owner: str
    evidence: list[str] = []
    confidence: float | None


class IncidentDrilldownBoard(BaseModel):
    title: str
    status: str
    summary: str
    metrics: list[IncidentDrilldownMetric] = []
    entries: list[IncidentDrilldownEntry] = []


class ShiftHandoffMetric(BaseModel):
    label: str
    value: str
    delta: str
    tone: str = "neutral"


class ShiftHandoffItem(BaseModel):
    id: str
    from_shift: str
    to_shift: str
    owner: str
    mode: str
    status: str
    summary: str
    handoff_window: str


class ShiftHandoffBoard(BaseModel):
    title: str
    status: str
    summary: str
    metrics: list[ShiftHandoffMetric] = []
    items: list[ShiftHandoffItem] = []


class ResourceAllocationMetric(BaseModel):
    label: str
    value: str
    delta: str
    tone: str = "neutral"


class ResourceAllocationItem(BaseModel):
    id: str
    site: str
    unit: str
    owner: str
    assigned_count: int
    coverage: int | None
    status: str
    summary: str


class ResourceAllocationBoard(BaseModel):
    title: str
    status: str
    summary: str
    metrics: list[ResourceAllocationMetric] = []
    items: list[ResourceAllocationItem] = []


class ComplianceMetric(BaseModel):
    label: str
    value: str
    delta: str
    tone: str = "neutral"


class ComplianceItem(BaseModel):
    id: str
    area: str
    policy: str
    owner: str
    status: str
    confidence: float
    detail: str


class ComplianceBoard(BaseModel):
    title: str
    status: str
    summary: str
    metrics: list[ComplianceMetric] = []
    items: list[ComplianceItem] = []


class ExecutiveSummaryMetric(BaseModel):
    label: str
    value: str
    delta: str
    tone: str = "neutral"


class ExecutiveSummaryAlert(BaseModel):
    id: str
    title: str
    severity: str
    owner: str
    detail: str


class ExecutiveSummaryBoard(BaseModel):
    title: str
    status: str
    summary: str
    metrics: list[ExecutiveSummaryMetric] = []
    alerts: list[ExecutiveSummaryAlert] = []


class OperationalReadinessMetric(BaseModel):
    label: str
    value: str
    delta: str
    tone: str = "neutral"


class OperationalReadinessItem(BaseModel):
    id: str
    area: str
    owner: str
    readiness: str
    coverage: int | None
    status: str
    summary: str


class OperationalReadinessBoard(BaseModel):
    title: str
    status: str
    summary: str
    metrics: list[OperationalReadinessMetric] = []
    items: list[OperationalReadinessItem] = []


class AfterActionMetric(BaseModel):
    label: str
    value: str
    delta: str
    tone: str = "neutral"


class AfterActionItem(BaseModel):
    id: str
    phase: str
    owner: str
    status: str
    completion: int
    summary: str
    lessons: list[str] = []


class AfterActionReviewBoard(BaseModel):
    title: str
    status: str
    summary: str
    metrics: list[AfterActionMetric] = []
    items: list[AfterActionItem] = []


class EmergencyDrillMetric(BaseModel):
    label: str
    value: str
    delta: str
    tone: str = "neutral"


class EmergencyDrillItem(BaseModel):
    id: str
    scenario: str
    owner: str
    area: str
    status: str
    completion: int
    summary: str
    objectives: list[str] = []


class EmergencyDrillBoard(BaseModel):
    title: str
    status: str
    summary: str
    metrics: list[EmergencyDrillMetric] = []
    items: list[EmergencyDrillItem] = []


class CommunicationsMetric(BaseModel):
    label: str
    value: str
    delta: str
    tone: str = "neutral"


class CommunicationsItem(BaseModel):
    id: str
    channel: str
    audience: str
    owner: str
    status: str
    readiness: str
    priority: str
    summary: str


class CommunicationsBoard(BaseModel):
    title: str
    status: str
    summary: str
    metrics: list[CommunicationsMetric] = []
    items: list[CommunicationsItem] = []


class ContinuityMetric(BaseModel):
    label: str
    value: str
    delta: str
    tone: str = "neutral"


class ContinuityItem(BaseModel):
    id: str
    site: str
    service: str
    owner: str
    status: str
    coverage: int
    priority: str
    summary: str


class ContinuityBoard(BaseModel):
    title: str
    status: str
    summary: str
    metrics: list[ContinuityMetric] = []
    items: list[ContinuityItem] = []


class CompletionMetric(BaseModel):
    label: str
    value: str
    delta: str
    tone: str = "neutral"


class CompletionItem(BaseModel):
    id: str
    area: str
    owner: str
    status: str
    completion: int
    summary: str


class ProjectCompletionBoard(BaseModel):
    title: str
    status: str
    summary: str
    metrics: list[CompletionMetric] = []
    items: list[CompletionItem] = []


class ResponsePlaybookStep(BaseModel):
    id: str
    name: str
    owner: str
    duration_minutes: int
    status: str
    summary: str


class ResponsePlaybookItem(BaseModel):
    id: str
    title: str
    trigger: str
    priority: str
    steps: list[ResponsePlaybookStep] = []


class ResponsePlaybookBoard(BaseModel):
    title: str
    status: str
    summary: str
    items: list[ResponsePlaybookItem] = []
