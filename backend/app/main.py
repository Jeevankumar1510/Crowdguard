import asyncio
import hashlib
import logging
import os
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import PurePath

from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse, Response
from fastapi.middleware.cors import CORSMiddleware
from redis import Redis
from redis.exceptions import RedisError
from qdrant_client.http.exceptions import ApiException, ResponseHandlingException

from app.auth import AuthError, authenticate_token, create_token, hash_password, require_auth, verify_password
from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.models import AuditLog, Camera as CameraModel, DispatchAction, Incident as IncidentModel, User
from app.orchestrator import IncidentWorkflowRequest, IncidentWorkflowResponse, run_incident_workflow
from app import operational_boards
from app.processing import (
    compute_crowd_metrics,
    enqueue_video_processing,
    get_job,
    latest_threat_detections,
    list_jobs,
)
from app.rag import KnowledgeSearchRequest, KnowledgeSearchResult, build_rag_index, extract_text_from_upload, seed_default_knowledge
from app.schemas import (
    CameraHealthResponse,
    CameraCreateRequest,
    CameraTelemetryUpdate,
    CommandBoardMetric,
    CommandBoardStatus,
    CrowdMetricsResponse,
    DispatchPlanItem,
    DispatchPlanRequest,
    EscalationBoard,
    HealthResponse,
    IncidentCreateRequest,
    IncidentRecord,
    IncidentUpdateRequest,
    LoginRequest,
    JobStatusResponse,
    OperationsBriefing,
    OverviewResponse,
    ResponseAuditBoard,
    IncidentDrilldownBoard,
    ResponsePlaybookBoard,
    ShiftHandoffBoard,
    ResourceAllocationBoard,
    ComplianceBoard,
    ExecutiveSummaryBoard,
    OperationalReadinessBoard,
    AfterActionReviewBoard,
    EmergencyDrillBoard,
    CommunicationsBoard,
    ContinuityBoard,
    ProjectCompletionBoard,
    SiteResilienceBoard,
    ThreatStatusResponse,
    TimelineEvent,
    VideoUploadResponse,
)
from app.threats import evaluate_fire_smoke, evaluate_weapon_detection
from app.processing import VideoQueueUnavailable

settings = get_settings()
rag_index = build_rag_index()
redis_client = Redis.from_url(settings.redis_url, socket_connect_timeout=1, socket_timeout=1)
logger = logging.getLogger("crowdguard.security")

def ensure_seed_users() -> None:
    username = os.getenv("ADMIN_USERNAME", "").strip()
    password = os.getenv("ADMIN_PASSWORD", "")
    if not username and not password:
        if settings.environment == "production" and settings.require_auth:
            session = SessionLocal()
            try:
                active_admin = session.query(User).filter(User.role == "admin", User.is_active.is_(True)).first()
                if active_admin is None:
                    raise RuntimeError("No active admin exists; create one with python -m app.auth_cli")
            finally:
                session.close()
        return
    if not username or not password:
        raise RuntimeError("Set both ADMIN_USERNAME and ADMIN_PASSWORD to bootstrap the administrator")

    session = SessionLocal()
    try:
        existing = session.query(User).filter(User.username == username).first()
        if existing is None:
            user = User(username=username, password_hash=hash_password(password), role="admin", is_active=True)
            session.add(user)
            session.commit()
    finally:
        session.close()


def log_audit_event(event_type: str, method: str, path: str, status_code: int, user: str | None = None, details: str | None = None) -> None:
    session = SessionLocal()
    try:
        entry = AuditLog(
            event_type=event_type,
            method=method,
            path=path,
            status_code=status_code,
            user=user,
            details=details,
            created_at=datetime.now(timezone.utc),
        )
        session.add(entry)
        session.commit()
    finally:
        session.close()


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.validate()
    if settings.auto_create_schema:
        Base.metadata.create_all(bind=engine)
    rag_index.initialize()
    seed_default_knowledge(rag_index)
    ensure_seed_users()
    yield


app = FastAPI(
    title="CrowdGuard AI",
    version="0.1.0",
    description="Multi-agent crowd safety intelligence API",
    docs_url=None if settings.environment == "production" else "/docs",
    redoc_url=None if settings.environment == "production" else "/redoc",
    openapi_url=None if settings.environment == "production" else "/openapi.json",
    lifespan=lifespan,
)

@app.get("/", tags=["meta"])
def read_root() -> dict[str, str]:
    return {"service": settings.app_name, "status": "online"}


@app.post("/api/v1/auth/login", tags=["security"])
def login(request: LoginRequest, response: Response, http_request: Request) -> dict[str, str]:
    if settings.environment != "test":
        source_ip = http_request.client.host if http_request.client else "unknown"
        source_key = hashlib.sha256(source_ip.encode("utf-8")).hexdigest()
        try:
            limiter = redis_client.pipeline()
            limiter.incr(f"auth-login:{source_key}")
            limiter.expire(f"auth-login:{source_key}", 60, nx=True)
            attempts, _ = limiter.execute()
        except RedisError as exc:
            if settings.environment == "production":
                raise HTTPException(status_code=503, detail="Authentication rate limiter is unavailable") from exc
            logger.warning("Authentication rate limiter unavailable in non-production environment", exc_info=True)
        else:
            if int(attempts) > 5:
                raise HTTPException(status_code=429, detail="Too many sign-in attempts; try again in one minute")

    session = SessionLocal()
    try:
        user = session.query(User).filter(User.username == request.username).first()
        if user is None or not user.is_active or not verify_password(request.password, user.password_hash):
            raise HTTPException(status_code=401, detail="Invalid credentials")
        token = create_token(user.username, {"role": user.role, "user_id": user.id})
        response.set_cookie(
            key="crowdguard_access_token",
            value=token,
            max_age=settings.jwt_expire_minutes * 60,
            httponly=True,
            secure=settings.environment == "production",
            samesite="strict",
            path="/",
        )
        return {"token_type": "cookie"}
    finally:
        session.close()


@app.get("/api/v1/auth/me", tags=["security"])
def current_user(request: Request) -> dict[str, str]:
    principal = getattr(request.state, "user", None)
    if principal is None:
        raise HTTPException(status_code=401, detail="Authentication required")
    return {"username": str(principal["sub"]), "role": str(principal.get("role", "operator"))}


@app.post("/api/v1/auth/logout", tags=["security"])
def logout(response: Response) -> dict[str, str]:
    response.delete_cookie(
        key="crowdguard_access_token",
        httponly=True,
        secure=settings.environment == "production",
        samesite="strict",
        path="/",
    )
    return {"status": "signed_out"}


@app.get("/api/v1/health", response_model=HealthResponse, tags=["meta"])
def health_check() -> HealthResponse:
    return HealthResponse(status="ok", service=settings.app_name, database="configured")


def add_security_headers(response: Response) -> Response:
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    if settings.environment == "production":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


@app.middleware("http")
async def audit_middleware(request: Request, call_next):
    start = datetime.now(timezone.utc)
    public_paths = {"/", "/api/v1/health", "/api/v1/auth/login"}
    documentation_paths = set() if settings.environment == "production" else {"/docs", "/redoc", "/openapi.json"}
    if (
        settings.require_auth
        and request.method != "OPTIONS"
        and request.url.path not in public_paths
        and request.url.path not in documentation_paths
    ):
        auth_header = request.headers.get("authorization", "")
        scheme, _, bearer_token = auth_header.partition(" ")
        token = bearer_token if scheme.lower() == "bearer" else request.cookies.get("crowdguard_access_token", "")
        if not token:
            response = JSONResponse(status_code=401, content={"detail": "Authentication required"})
            log_audit_event("authentication_denied", request.method, request.url.path, 401, details="Missing bearer token")
            return add_security_headers(response)
        try:
            current_user = authenticate_token(token)
        except AuthError as exc:
            response = JSONResponse(status_code=401, content={"detail": str(exc)})
            log_audit_event("authentication_denied", request.method, request.url.path, 401, details=str(exc))
            return add_security_headers(response)
        request.state.user = current_user
    response = await call_next(request)
    principal = getattr(request.state, "user", None)
    log_audit_event(
        event_type="http_request",
        method=request.method,
        path=request.url.path,
        status_code=response.status_code,
        user=principal.get("sub") if principal else None,
        details=f"{request.method} {request.url.path} {response.status_code}",
    )
    elapsed_ms = int((datetime.now(timezone.utc) - start).total_seconds() * 1000)
    response.headers["X-Response-Time-ms"] = str(elapsed_ms)
    return add_security_headers(response)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.allowed_origins.split(",") if origin.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/v1/security/audit-log", tags=["security"])
def audit_log(principal: dict[str, object] = Depends(require_auth)) -> list[dict[str, object]]:
    if principal.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Administrator role required")
    session = SessionLocal()
    try:
        entries = session.query(AuditLog).order_by(AuditLog.id.desc()).limit(20).all()
        return [
            {
                "id": entry.id,
                "event_type": entry.event_type,
                "method": entry.method,
                "path": entry.path,
                "status_code": entry.status_code,
                "user": entry.user,
                "details": entry.details,
                "created_at": entry.created_at.isoformat() if hasattr(entry.created_at, "isoformat") else str(entry.created_at),
            }
            for entry in entries
        ]
    finally:
        session.close()


@app.get("/api/v1/dashboard/overview", response_model=OverviewResponse, tags=["dashboard"])
def dashboard_overview() -> OverviewResponse:
    session = SessionLocal()
    try:
        cameras = session.query(CameraModel).order_by(CameraModel.id).all()
        incidents = session.query(IncidentModel).order_by(IncidentModel.created_at.desc()).limit(10).all()
        health_scores = [camera.health_score for camera in cameras if camera.health_score is not None]
        return OverviewResponse(
            active_cameras=sum(camera.status.casefold() in {"online", "healthy"} for camera in cameras),
            open_incidents=sum(incident.status.casefold() not in {"resolved", "closed"} for incident in incidents),
            camera_health=round(sum(health_scores) / len(health_scores)) if health_scores else None,
            cameras=[
                {
                    "id": camera.id,
                    "name": camera.name,
                    "site": camera.site,
                    "status": camera.status,
                    "occupancy": camera.occupancy,
                    "health_score": camera.health_score,
                }
                for camera in cameras
            ],
            incidents=[
                {
                    "id": incident.id,
                    "title": incident.title,
                    "severity": incident.severity,
                    "status": incident.status,
                    "source": incident.source,
                    "created_at": incident.created_at.isoformat(),
                }
                for incident in incidents
            ],
        )
    finally:
        session.close()


@app.get("/api/v1/analytics/overview", response_model=OverviewResponse, tags=["analytics"])
def analytics_overview() -> OverviewResponse:
    return dashboard_overview()


@app.post("/api/v1/videos/upload", response_model=VideoUploadResponse, tags=["video"])
async def upload_video(file: UploadFile = File(...)) -> VideoUploadResponse:
    allowed_extensions = {".mp4", ".mov", ".avi", ".mkv", ".webm"}
    max_file_size = settings.max_upload_bytes

    if not file.filename:
        raise HTTPException(status_code=400, detail="A filename is required")

    safe_name = PurePath(file.filename).name
    if safe_name != file.filename:
        raise HTTPException(status_code=400, detail="Unsafe file name")

    if os.path.splitext(safe_name)[1].lower() not in allowed_extensions:
        raise HTTPException(status_code=400, detail="Unsupported video format")

    contents = await file.read(max_file_size + 1)
    if len(contents) > max_file_size:
        raise HTTPException(status_code=413, detail=f"Video exceeds the {max_file_size // (1024 * 1024)}MB upload limit")

    try:
        job = await asyncio.to_thread(enqueue_video_processing, safe_name, contents, file.content_type)
    except VideoQueueUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return VideoUploadResponse(
        id=job.id,
        filename=job.filename,
        original_name=job.original_name,
        status=job.status,
        progress=job.progress,
        message=job.message,
        created_at=job.created_at,
        updated_at=job.updated_at,
        stored_path=job.stored_path,
        error=job.error,
    )


@app.get("/api/v1/videos/jobs", tags=["video"])
def list_video_jobs() -> list[dict[str, object]]:
    return list_jobs()


@app.get("/api/v1/videos/{job_id}/status", response_model=JobStatusResponse, tags=["video"])
def get_video_job_status(job_id: str) -> JobStatusResponse:
    job = get_job(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Video processing job not found")

    return JobStatusResponse(
        id=job.id,
        filename=job.filename,
        status=job.status,
        progress=job.progress,
        message=job.message,
        frames_total=job.frames_total,
        frames_processed=job.frames_processed,
        detections=job.detections,
        threat_detections=job.threat_detections,
        processing_mode=job.processing_mode,
        error=job.error,
    )


@app.get("/api/v1/analytics/crowd", response_model=CrowdMetricsResponse, tags=["analytics"])
def crowd_metrics() -> CrowdMetricsResponse:
    completed_jobs = [job for job in list_jobs() if job["status"] == "completed"]
    latest_job = completed_jobs[-1] if completed_jobs else None
    metrics = compute_crowd_metrics(latest_job["detections"]) if latest_job else {
        "current_visible_people": 0,
        "unique_track_ids": 0,
        "estimated_real_world_occupancy": 0,
        "density": 0.0,
        "potential_anomaly": False,
        "motion_vector": 0.0,
        "zone_counts": {"north": 0, "main": 0, "south": 0},
        "processing_mode": "unavailable",
    }
    if latest_job:
        metrics["processing_mode"] = latest_job["processing_mode"]
    return CrowdMetricsResponse(
        current_visible_people=metrics["current_visible_people"],
        unique_track_ids=metrics["unique_track_ids"],
        estimated_real_world_occupancy=metrics["estimated_real_world_occupancy"],
        density=metrics["density"],
        potential_anomaly=metrics["potential_anomaly"],
        motion_vector=metrics["motion_vector"],
        zone_counts=metrics["zone_counts"],
        processing_mode=metrics["processing_mode"],
    )


@app.get("/api/v1/cameras/health", response_model=list[CameraHealthResponse], tags=["monitoring"])
def camera_health() -> list[CameraHealthResponse]:
    session = SessionLocal()
    try:
        cameras = session.query(CameraModel).order_by(CameraModel.id).all()
        return [
            CameraHealthResponse(
                camera_id=camera.id,
                camera_name=camera.name,
                status=camera.status,
                stream_available=False,
                frame_delay_ms=0,
                dropped_frames=0,
                black_frame_ratio=0.0,
                notes="No live stream telemetry has been recorded.",
            )
            for camera in cameras
        ]
    finally:
        session.close()


@app.get("/api/v1/threats/fire-smoke", response_model=ThreatStatusResponse, tags=["threats"])
def fire_smoke_threat_status() -> ThreatStatusResponse:
    assessment = evaluate_fire_smoke(latest_threat_detections("fire_smoke"))
    return ThreatStatusResponse(
        detector=assessment.detector,
        status=assessment.status,
        configured=assessment.configured,
        confidence_threshold=assessment.confidence_threshold,
        detections=[detection for detection in assessment.detections],
        error=assessment.error,
    )


@app.get("/api/v1/threats/weapon", response_model=ThreatStatusResponse, tags=["threats"])
def weapon_threat_status() -> ThreatStatusResponse:
    assessment = evaluate_weapon_detection(latest_threat_detections("weapon"))
    return ThreatStatusResponse(
        detector=assessment.detector,
        status=assessment.status,
        configured=assessment.configured,
        confidence_threshold=assessment.confidence_threshold,
        detections=[detection for detection in assessment.detections],
        error=assessment.error,
    )


@app.get("/api/v1/knowledge/health", tags=["knowledge"])
def knowledge_health() -> dict[str, object]:
    return rag_index.health()


@app.post("/api/v1/knowledge/search", response_model=list[KnowledgeSearchResult], tags=["knowledge"])
def search_knowledge(request: KnowledgeSearchRequest) -> list[KnowledgeSearchResult]:
    try:
        return rag_index.retrieve(request.query, limit=request.limit)
    except (ApiException, ResponseHandlingException) as exc:
        raise HTTPException(status_code=503, detail="Knowledge retrieval service is unavailable") from exc


@app.post("/api/v1/knowledge/upload", tags=["knowledge"])
async def upload_knowledge_document(file: UploadFile = File(...)) -> dict[str, object]:
    if not file.filename:
        raise HTTPException(status_code=400, detail="A filename is required")

    safe_name = PurePath(file.filename).name
    if safe_name != file.filename:
        raise HTTPException(status_code=400, detail="Unsafe file name")

    contents = await file.read(settings.max_upload_bytes + 1)
    if len(contents) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"Document exceeds the {settings.max_upload_bytes // (1024 * 1024)}MB upload limit",
        )
    try:
        text, _ = extract_text_from_upload(safe_name, contents)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    try:
        chunks = rag_index.ingest_text(safe_name, text, f"upload://{safe_name}", section="uploaded")
    except (ApiException, ResponseHandlingException) as exc:
        raise HTTPException(status_code=503, detail="Knowledge retrieval service is unavailable") from exc
    return {"document_name": safe_name, "chunks_ingested": len(chunks), "status": "indexed"}


@app.get("/api/v1/cameras", tags=["monitoring"])
def list_cameras() -> list[dict[str, object]]:
    session = SessionLocal()
    try:
        return [
            {
                "id": camera.id,
                "name": camera.name,
                "site": camera.site,
                "status": camera.status,
                "occupancy": camera.occupancy,
                "health_score": camera.health_score,
            }
            for camera in session.query(CameraModel).order_by(CameraModel.id).all()
        ]
    finally:
        session.close()


@app.post("/api/v1/cameras", tags=["monitoring"])
def create_camera(request: CameraCreateRequest) -> dict[str, object]:
    session = SessionLocal()
    try:
        camera = CameraModel(name=request.name, site=request.site)
        session.add(camera)
        session.commit()
        session.refresh(camera)
        return {
            "id": camera.id,
            "name": camera.name,
            "site": camera.site,
            "status": camera.status,
            "occupancy": camera.occupancy,
            "health_score": camera.health_score,
        }
    finally:
        session.close()


@app.put("/api/v1/cameras/{camera_id}/telemetry", tags=["monitoring"])
def update_camera_telemetry(camera_id: int, request: CameraTelemetryUpdate) -> dict[str, object]:
    session = SessionLocal()
    try:
        camera = session.get(CameraModel, camera_id)
        if camera is None:
            raise HTTPException(status_code=404, detail="Camera not found")
        camera.status = request.status
        camera.occupancy = request.occupancy
        camera.health_score = request.health_score
        session.commit()
        return {
            "id": camera.id,
            "name": camera.name,
            "site": camera.site,
            "status": camera.status,
            "occupancy": camera.occupancy,
            "health_score": camera.health_score,
        }
    finally:
        session.close()


@app.get("/api/v1/incidents", response_model=list[IncidentRecord], tags=["incidents"])
def list_incidents() -> list[IncidentRecord]:
    session = SessionLocal()
    try:
        incidents = session.query(IncidentModel).order_by(IncidentModel.id.desc()).all()
        return [
            IncidentRecord(
                id=incident.id,
                title=incident.title,
                severity=incident.severity,
                status=incident.status,
                source=incident.source,
                site=incident.site,
                created_at=incident.created_at.isoformat() if hasattr(incident.created_at, "isoformat") else str(incident.created_at),
                notes=incident.notes,
            )
            for incident in incidents
        ]
    finally:
        session.close()


@app.post("/api/v1/incidents", response_model=IncidentRecord, tags=["incidents"])
def create_incident(request: IncidentCreateRequest) -> IncidentRecord:
    session = SessionLocal()
    try:
        incident = IncidentModel(
            title=request.title,
            severity=request.severity,
            status=request.status,
            source=request.source,
            site=request.site,
            created_at=datetime.now(timezone.utc),
            notes=None,
        )
        session.add(incident)
        session.commit()
        session.refresh(incident)
        return IncidentRecord(
            id=incident.id,
            title=incident.title,
            severity=incident.severity,
            status=incident.status,
            source=incident.source,
            site=incident.site,
            created_at=incident.created_at.isoformat(),
            notes=incident.notes,
        )
    finally:
        session.close()


@app.patch("/api/v1/incidents/{incident_id}", response_model=IncidentRecord, tags=["incidents"])
def update_incident(incident_id: int, request: IncidentUpdateRequest) -> IncidentRecord:
    session = SessionLocal()
    try:
        incident = session.query(IncidentModel).filter(IncidentModel.id == incident_id).first()
        if incident is None:
            raise HTTPException(status_code=404, detail="Incident not found")
        incident.status = request.status
        if request.notes is not None:
            incident.notes = request.notes
        session.commit()
        session.refresh(incident)
        return IncidentRecord(
            id=incident.id,
            title=incident.title,
            severity=incident.severity,
            status=incident.status,
            source=incident.source,
            site=incident.site,
            created_at=incident.created_at.isoformat() if hasattr(incident.created_at, "isoformat") else str(incident.created_at),
            notes=incident.notes,
        )
    finally:
        session.close()


@app.get("/api/v1/operations/dispatch-plan", response_model=list[DispatchPlanItem], tags=["operations"])
def dispatch_plan() -> list[DispatchPlanItem]:
    return operational_boards.dispatch_plan()


@app.get("/api/v1/operations/timeline", response_model=list[TimelineEvent], tags=["operations"])
def operations_timeline() -> list[TimelineEvent]:
    return operational_boards.operations_timeline()


@app.get("/api/v1/operations/briefing", response_model=OperationsBriefing, tags=["operations"])
def operations_briefing() -> OperationsBriefing:
    return operational_boards.operations_briefing()


@app.get("/api/v1/operations/command-board", response_model=dict[str, list[CommandBoardMetric] | list[CommandBoardStatus]], tags=["operations"])
def command_board() -> dict[str, list[CommandBoardMetric] | list[CommandBoardStatus]]:
    metrics, statuses = operational_boards.command_board()
    return {"metrics": metrics, "statuses": statuses}


@app.get("/api/v1/operations/escalation-board", response_model=EscalationBoard, tags=["operations"])
def escalation_board() -> EscalationBoard:
    return operational_boards.escalation_board()


@app.get("/api/v1/operations/response-audit", response_model=ResponseAuditBoard, tags=["operations"])
def response_audit_board() -> ResponseAuditBoard:
    return operational_boards.response_audit_board()


@app.get("/api/v1/operations/site-resilience", response_model=SiteResilienceBoard, tags=["operations"])
def site_resilience_board() -> SiteResilienceBoard:
    return operational_boards.site_resilience_board()


@app.get("/api/v1/operations/incident-drilldown", response_model=IncidentDrilldownBoard, tags=["operations"])
def incident_drilldown_board() -> IncidentDrilldownBoard:
    return operational_boards.incident_drilldown_board()


@app.get("/api/v1/operations/response-playbook", response_model=ResponsePlaybookBoard, tags=["operations"])
def response_playbook_board() -> ResponsePlaybookBoard:
    return operational_boards.response_playbook_board()


@app.get("/api/v1/operations/shift-handoff", response_model=ShiftHandoffBoard, tags=["operations"])
def shift_handoff_board() -> ShiftHandoffBoard:
    return operational_boards.shift_handoff_board()


@app.get("/api/v1/operations/resource-allocation", response_model=ResourceAllocationBoard, tags=["operations"])
def resource_allocation_board() -> ResourceAllocationBoard:
    return operational_boards.resource_allocation_board()


@app.get("/api/v1/operations/compliance", response_model=ComplianceBoard, tags=["operations"])
def compliance_board() -> ComplianceBoard:
    return operational_boards.compliance_board()


@app.get("/api/v1/operations/executive-summary", response_model=ExecutiveSummaryBoard, tags=["operations"])
def executive_summary_board() -> ExecutiveSummaryBoard:
    return operational_boards.executive_summary_board()


@app.get("/api/v1/operations/operational-readiness", response_model=OperationalReadinessBoard, tags=["operations"])
def operational_readiness_board() -> OperationalReadinessBoard:
    return operational_boards.operational_readiness_board()


@app.get("/api/v1/operations/after-action-review", response_model=AfterActionReviewBoard, tags=["operations"])
def after_action_review_board() -> AfterActionReviewBoard:
    return operational_boards.after_action_review_board()


@app.get("/api/v1/operations/emergency-drill", response_model=EmergencyDrillBoard, tags=["operations"])
def emergency_drill_board() -> EmergencyDrillBoard:
    return operational_boards.emergency_drill_board()


@app.get("/api/v1/operations/communications-board", response_model=CommunicationsBoard, tags=["operations"])
def communications_board() -> CommunicationsBoard:
    return operational_boards.communications_board()


@app.get("/api/v1/operations/business-continuity", response_model=ContinuityBoard, tags=["operations"])
def business_continuity_board() -> ContinuityBoard:
    return operational_boards.business_continuity_board()


@app.get("/api/v1/operations/project-completion", response_model=ProjectCompletionBoard, tags=["operations"])
def project_completion_board() -> ProjectCompletionBoard:
    return operational_boards.project_completion_board()


@app.post("/api/v1/operations/dispatch", response_model=DispatchPlanItem, tags=["operations"])
def create_dispatch_plan_item(request: DispatchPlanRequest) -> DispatchPlanItem:
    item_id = uuid.uuid4().hex
    session = SessionLocal()
    try:
        item = DispatchAction(
            id=item_id,
            team=request.team,
            task=request.task,
            priority=request.priority,
            eta_minutes=request.eta_minutes,
            status="assigned",
            channel=request.channel,
            summary=request.summary or f"{request.team} assigned to {request.task}.",
            created_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
        session.add(item)
        session.commit()
        return DispatchPlanItem(
            id=item.id,
            team=item.team,
            task=item.task,
            priority=item.priority,
            eta_minutes=item.eta_minutes,
            status=item.status,
            channel=item.channel,
            summary=item.summary,
        )
    finally:
        session.close()


@app.post("/api/v1/workflows/incident-correlation", response_model=IncidentWorkflowResponse, tags=["workflows"])
def incident_correlation_workflow(request: IncidentWorkflowRequest) -> IncidentWorkflowResponse:
    return run_incident_workflow(request, rag_index)


@app.websocket("/ws/operations")
async def operations_socket(websocket: WebSocket) -> None:
    principal: dict[str, object] | None = None
    if settings.require_auth:
        auth_header = websocket.headers.get("authorization", "")
        scheme, _, bearer_token = auth_header.partition(" ")
        token = bearer_token if scheme.lower() == "bearer" else websocket.cookies.get("crowdguard_access_token", "")
        if not token:
            log_audit_event("websocket_auth_denied", "WS", "/ws/operations", 401, details="Missing session")
            await websocket.close(code=4401, reason="Authentication required")
            return
        try:
            principal = authenticate_token(token)
        except AuthError as exc:
            log_audit_event("websocket_auth_denied", "WS", "/ws/operations", 401, details=str(exc))
            await websocket.close(code=4401, reason="Invalid or expired token")
            return
    await websocket.accept()
    log_audit_event(
        "websocket_connected",
        "WS",
        "/ws/operations",
        200,
        user=str(principal["sub"]) if principal else None,
    )
    await websocket.send_json({"type": "status", "message": "Connected to CrowdGuard AI operations stream"})
    try:
        while True:
            await asyncio.sleep(15)
            await websocket.send_json(
                {
                    "type": "heartbeat",
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "summary": "Monitoring queue stable",
                }
            )
    except WebSocketDisconnect:
        return
