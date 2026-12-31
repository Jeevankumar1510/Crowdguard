from datetime import datetime, timezone

from app.database import SessionLocal
from app.models import AuditLog, Camera, DispatchAction, Incident, VideoProcessingJob
from app.schemas import (
    AfterActionReviewBoard,
    CommunicationsBoard,
    ComplianceBoard,
    ContinuityBoard,
    DispatchPlanItem,
    EmergencyDrillBoard,
    ExecutiveSummaryBoard,
    ExecutiveSummaryAlert,
    ExecutiveSummaryMetric,
    IncidentDrilldownBoard,
    IncidentDrilldownEntry,
    IncidentDrilldownMetric,
    OperationsBriefing,
    OperationalReadinessBoard,
    OperationalReadinessItem,
    OperationalReadinessMetric,
    ProjectCompletionBoard,
    ResourceAllocationBoard,
    ResourceAllocationItem,
    ResourceAllocationMetric,
    ResponseAuditBoard,
    ResponseAuditItem,
    ResponseAuditMetric,
    ResponsePlaybookBoard,
    ShiftHandoffBoard,
    SiteResilienceBoard,
    SiteResilienceItem,
    SiteResilienceMetric,
    TimelineEvent,
    CommandBoardMetric,
    CommandBoardStatus,
    EscalationAction,
    EscalationBoard,
)


def dispatch_plan() -> list[DispatchPlanItem]:
    session = SessionLocal()
    try:
        return [
            DispatchPlanItem(
                id=item.id,
                team=item.team,
                task=item.task,
                priority=item.priority,
                eta_minutes=item.eta_minutes,
                status=item.status,
                channel=item.channel,
                summary=item.summary,
            )
            for item in session.query(DispatchAction).order_by(DispatchAction.created_at.desc()).all()
        ]
    finally:
        session.close()


def operations_timeline() -> list[TimelineEvent]:
    session = SessionLocal()
    try:
        events = session.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(20).all()
        return [
            TimelineEvent(
                id=f"audit-{event.id}",
                timestamp=event.created_at.isoformat(),
                category=event.event_type,
                title=f"{event.method} {event.path}",
                detail=f"HTTP {event.status_code}",
                severity="info" if event.status_code < 400 else "medium",
                actor=event.user or "system",
            )
            for event in events
        ]
    finally:
        session.close()


def operations_briefing() -> OperationsBriefing:
    session = SessionLocal()
    try:
        open_incidents = session.query(Incident).filter(
            Incident.status.notin_(["resolved", "closed"])
        ).count()
        camera_count = session.query(Camera).count()
        status = "monitoring" if camera_count or open_incidents else "unavailable"
        return OperationsBriefing(
            title="Operations briefing",
            status=status,
            summary=(
                f"{open_incidents} open incident(s) and {camera_count} registered camera(s). "
                "Live stream telemetry is not connected."
            ),
            risk_level="unknown",
            confidence=0.0,
            priority="review" if open_incidents else "unavailable",
            owner="Unassigned",
            last_updated=datetime.now(timezone.utc).isoformat(),
            recommendations=[],
            checklist=[],
        )
    finally:
        session.close()


def command_board() -> tuple[list[CommandBoardMetric], list[CommandBoardStatus]]:
    session = SessionLocal()
    try:
        open_incidents = session.query(Incident).filter(
            Incident.status.notin_(["resolved", "closed"])
        ).order_by(Incident.created_at.desc()).all()
        queued_jobs = session.query(VideoProcessingJob).filter(
            VideoProcessingJob.status.in_(["queued", "processing"])
        ).count()
        cameras = session.query(Camera).all()
        metrics = [
            CommandBoardMetric(label="Open incidents", value=str(len(open_incidents)), trend="Persisted records", tone="amber"),
            CommandBoardMetric(label="Registered cameras", value=str(len(cameras)), trend="Inventory only", tone="cyan"),
            CommandBoardMetric(label="Video jobs queued", value=str(queued_jobs), trend="Redis worker queue", tone="violet"),
        ]
        statuses = [
            CommandBoardStatus(
                id=f"incident-{incident.id}",
                title=incident.title,
                status=incident.status,
                owner="Unassigned",
                summary=incident.notes or f"Persisted incident from {incident.source} at {incident.site}.",
                priority=incident.severity,
            )
            for incident in open_incidents
        ]
        statuses.extend(
            CommandBoardStatus(
                id=f"video-{job.id}",
                title=f"Video analysis: {job.filename}",
                status=job.status,
                owner="Video worker",
                summary=job.message,
                priority="medium",
            )
            for job in session.query(VideoProcessingJob)
            .filter(VideoProcessingJob.status.in_(["queued", "processing"]))
            .order_by(VideoProcessingJob.created_at.desc())
            .limit(5)
            .all()
        )
        return metrics, statuses
    finally:
        session.close()


def escalation_board() -> EscalationBoard:
    session = SessionLocal()
    try:
        incidents = session.query(Incident).filter(
            Incident.status.notin_(["resolved", "closed"])
        ).order_by(Incident.created_at.desc()).all()
        return EscalationBoard(
            title="Incident escalation",
            status="monitoring" if incidents else "clear",
            summary=f"{len(incidents)} persisted incident(s) require review; no automatic dispatch decision is made.",
            escalations=[
                EscalationAction(
                    id=f"incident-{incident.id}",
                    site=incident.site,
                    owner="Unassigned",
                    action=f"Review: {incident.title}",
                    severity=incident.severity,
                    status=incident.status,
                    evidence=[incident.notes] if incident.notes else [f"Recorded source: {incident.source}"],
                )
                for incident in incidents
            ],
        )
    finally:
        session.close()


def response_audit_board() -> ResponseAuditBoard:
    session = SessionLocal()
    try:
        events = session.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(10).all()
        authentication_denials = session.query(AuditLog).filter(
            AuditLog.event_type == "authentication_denied"
        ).count()
        application_errors = session.query(AuditLog).filter(
            AuditLog.status_code >= 400,
            AuditLog.event_type != "authentication_denied",
        ).count()
        return ResponseAuditBoard(
            title="HTTP audit activity",
            status="available" if events else "unavailable",
            summary="Authentication denials are separated from other HTTP error responses.",
            metrics=[
                ResponseAuditMetric(
                    label="Recorded requests",
                    value=str(session.query(AuditLog).count()),
                    delta="Persistent HTTP audit log",
                    tone="cyan",
                ),
                ResponseAuditMetric(
                    label="Application errors",
                    value=str(application_errors),
                    delta="HTTP 4xx/5xx excluding auth denials",
                    tone="amber" if application_errors else "emerald",
                ),
                ResponseAuditMetric(
                    label="Authentication denials",
                    value=str(authentication_denials),
                    delta="Rejected protected-resource requests",
                    tone="amber" if authentication_denials else "emerald",
                ),
            ],
            items=[
                ResponseAuditItem(
                    id=f"audit-{event.id}",
                    site="Unspecified",
                    metric=f"{event.method} {event.path}",
                    status=f"HTTP {event.status_code}",
                    owner=event.user or "system",
                    detail=event.details or event.event_type,
                    confidence=None,
                )
                for event in events
            ],
        )
    finally:
        session.close()


def site_resilience_board() -> SiteResilienceBoard:
    session = SessionLocal()
    try:
        cameras = session.query(Camera).order_by(Camera.id).all()
        return SiteResilienceBoard(
            title="Camera inventory",
            status="available" if cameras else "unavailable",
            summary="Camera records are persisted; resilience and live feed availability are not measured.",
            metrics=[
                SiteResilienceMetric(
                    label="Registered cameras",
                    value=str(len(cameras)),
                    delta="Inventory count",
                    tone="cyan",
                )
            ],
            items=[
                SiteResilienceItem(
                    id=f"camera-{camera.id}",
                    site=camera.site,
                    risk_level="unknown" if camera.health_score is None else (
                        "high" if camera.health_score < 50 else "medium" if camera.health_score < 80 else "low"
                    ),
                    status=camera.status,
                    owner="Unassigned",
                    coverage=camera.health_score,
                    detail=(
                        f"Health score recorded: {camera.health_score}%."
                        if camera.health_score is not None
                        else "No health or stream coverage measurements have been recorded."
                    ),
                )
                for camera in cameras
            ],
        )
    finally:
        session.close()


def incident_drilldown_board() -> IncidentDrilldownBoard:
    session = SessionLocal()
    try:
        incidents = session.query(Incident).order_by(Incident.created_at.desc()).limit(20).all()
        open_count = sum(incident.status.casefold() not in {"resolved", "closed"} for incident in incidents)
        return IncidentDrilldownBoard(
            title="Persisted incident records",
            status="available" if incidents else "clear",
            summary="Incident entries come from the database; confidence is not inferred from missing evidence.",
            metrics=[
                IncidentDrilldownMetric(label="Recorded incidents", value=str(len(incidents)), delta="Latest 20", tone="cyan"),
                IncidentDrilldownMetric(label="Open incidents", value=str(open_count), delta="Not resolved or closed", tone="amber"),
            ],
            entries=[
                IncidentDrilldownEntry(
                    id=f"incident-{incident.id}",
                    title=incident.title,
                    site=incident.site,
                    severity=incident.severity,
                    status=incident.status,
                    owner="Unassigned",
                    evidence=[incident.notes] if incident.notes else [f"Recorded source: {incident.source}"],
                    confidence=None,
                )
                for incident in incidents
            ],
        )
    finally:
        session.close()


def response_playbook_board() -> ResponsePlaybookBoard:
    return ResponsePlaybookBoard(
        title="Response playbooks",
        status="not_configured",
        summary="No persisted playbook records are configured.",
        items=[],
    )


def shift_handoff_board() -> ShiftHandoffBoard:
    return ShiftHandoffBoard(
        title="Shift handoff",
        status="not_configured",
        summary="No shift handoff records are available.",
        metrics=[],
        items=[],
    )


def resource_allocation_board() -> ResourceAllocationBoard:
    session = SessionLocal()
    try:
        actions = session.query(DispatchAction).order_by(DispatchAction.created_at.desc()).all()
        return ResourceAllocationBoard(
            title="Persisted dispatch actions",
            status="available" if actions else "unavailable",
            summary="Actions are persisted; personnel availability and site coverage are not measured.",
            metrics=[
                ResourceAllocationMetric(
                    label="Dispatch actions",
                    value=str(len(actions)),
                    delta="Recorded assignments",
                    tone="cyan",
                )
            ],
            items=[
                ResourceAllocationItem(
                    id=action.id,
                    site="Unspecified",
                    unit=action.team,
                    owner="Unassigned",
                    assigned_count=1,
                    coverage=None,
                    status=action.status,
                    summary=action.task,
                )
                for action in actions
            ],
        )
    finally:
        session.close()


def compliance_board() -> ComplianceBoard:
    return ComplianceBoard(
        title="Compliance",
        status="not_configured",
        summary="No compliance evidence or assessment records are configured.",
        metrics=[],
        items=[],
    )


def executive_summary_board() -> ExecutiveSummaryBoard:
    session = SessionLocal()
    try:
        incidents = session.query(Incident).filter(
            Incident.status.notin_(["resolved", "closed"])
        ).order_by(Incident.created_at.desc()).limit(10).all()
        cameras = session.query(Camera).count()
        jobs = session.query(VideoProcessingJob).filter(
            VideoProcessingJob.status.in_(["queued", "processing"])
        ).count()
        return ExecutiveSummaryBoard(
            title="Operational summary",
            status="available" if incidents or cameras or jobs else "unavailable",
            summary="Summary of persisted incidents, camera inventory, and video queue only.",
            metrics=[
                ExecutiveSummaryMetric(label="Open incidents", value=str(len(incidents)), delta="Persisted records", tone="amber"),
                ExecutiveSummaryMetric(label="Registered cameras", value=str(cameras), delta="Live status unavailable", tone="cyan"),
                ExecutiveSummaryMetric(label="Queued video jobs", value=str(jobs), delta="Redis worker queue", tone="violet"),
            ],
            alerts=[
                ExecutiveSummaryAlert(
                    id=f"incident-{incident.id}",
                    title=incident.title,
                    severity=incident.severity,
                    owner="Unassigned",
                    detail=f"{incident.status} · {incident.site}",
                )
                for incident in incidents
            ],
        )
    finally:
        session.close()


def operational_readiness_board() -> OperationalReadinessBoard:
    session = SessionLocal()
    try:
        cameras = session.query(Camera).count()
        queued_jobs = session.query(VideoProcessingJob).filter(
            VideoProcessingJob.status.in_(["queued", "processing"])
        ).count()
        return OperationalReadinessBoard(
            title="Operational readiness",
            status="partial" if cameras or queued_jobs else "unavailable",
            summary="Readiness is limited to registered inventory and queue records; live monitoring is not connected.",
            metrics=[
                OperationalReadinessMetric(label="Camera inventory", value=str(cameras), delta="Registered cameras", tone="cyan"),
                OperationalReadinessMetric(label="Video queue", value=str(queued_jobs), delta="Queued or processing", tone="violet"),
            ],
            items=[
                OperationalReadinessItem(
                    id="camera-inventory",
                    area="Camera inventory",
                    owner="Unassigned",
                    readiness="unknown" if cameras == 0 else "registered",
                    coverage=None,
                    status="not_connected",
                    summary="No live camera feed telemetry is available.",
                )
            ] if cameras else [],
        )
    finally:
        session.close()


def after_action_review_board() -> AfterActionReviewBoard:
    return AfterActionReviewBoard(
        title="After-action review",
        status="not_configured",
        summary="No persisted after-action review records are available.",
        metrics=[],
        items=[],
    )


def emergency_drill_board() -> EmergencyDrillBoard:
    return EmergencyDrillBoard(
        title="Emergency drills",
        status="not_configured",
        summary="No persisted emergency drill records are available.",
        metrics=[],
        items=[],
    )


def communications_board() -> CommunicationsBoard:
    return CommunicationsBoard(
        title="Communications",
        status="not_configured",
        summary="No communications channel or readiness records are configured.",
        metrics=[],
        items=[],
    )


def business_continuity_board() -> ContinuityBoard:
    return ContinuityBoard(
        title="Business continuity",
        status="not_configured",
        summary="No business continuity records are configured.",
        metrics=[],
        items=[],
    )


def project_completion_board() -> ProjectCompletionBoard:
    return ProjectCompletionBoard(
        title="Project completion",
        status="not_configured",
        summary="No persisted project milestone records are available.",
        metrics=[],
        items=[],
    )
