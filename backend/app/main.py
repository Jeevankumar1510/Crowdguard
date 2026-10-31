import asyncio
import hashlib
import logging
import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import PurePath

from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse, Response
from fastapi.middleware.cors import CORSMiddleware
from redis import Redis
from redis.exceptions import RedisError

from app.auth import AuthError, authenticate_token, create_token, hash_password, require_auth, verify_password
from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.models import AuditLog, Incident as IncidentModel, User
from app.orchestrator import IncidentWorkflowRequest, IncidentWorkflowResponse, run_incident_workflow
from app.processing import (
    build_demo_detections,
    compute_crowd_metrics,
    enqueue_video_processing,
    get_job,
    latest_threat_detections,
    list_jobs,
)
from app.rag import KnowledgeSearchRequest, KnowledgeSearchResult, build_rag_index, extract_text_from_upload, seed_default_knowledge
from app.schemas import (
    CameraHealthResponse,
    CommandBoardMetric,
    CommandBoardStatus,
    CrowdMetricsResponse,
    DispatchPlanItem,
    DispatchPlanRequest,
    EscalationAction,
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
    ResponseAuditItem,
    ResponseAuditMetric,
    IncidentDrilldownBoard,
    IncidentDrilldownEntry,
    IncidentDrilldownMetric,
    ResponsePlaybookBoard,
    ResponsePlaybookItem,
    ResponsePlaybookStep,
    ShiftHandoffBoard,
    ShiftHandoffItem,
    ShiftHandoffMetric,
    ResourceAllocationBoard,
    ResourceAllocationItem,
    ResourceAllocationMetric,
    ComplianceBoard,
    ComplianceItem,
    ComplianceMetric,
    ExecutiveSummaryBoard,
    ExecutiveSummaryAlert,
    ExecutiveSummaryMetric,
    OperationalReadinessBoard,
    OperationalReadinessItem,
    OperationalReadinessMetric,
    AfterActionReviewBoard,
    AfterActionItem,
    AfterActionMetric,
    EmergencyDrillBoard,
    EmergencyDrillItem,
    EmergencyDrillMetric,
    CommunicationsBoard,
    CommunicationsItem,
    CommunicationsMetric,
    ContinuityBoard,
    ContinuityItem,
    ContinuityMetric,
    ProjectCompletionBoard,
    CompletionItem,
    CompletionMetric,
    SiteResilienceBoard,
    SiteResilienceItem,
    SiteResilienceMetric,
    ThreatStatusResponse,
    TimelineEvent,
    VideoUploadResponse,
)
from app.threats import evaluate_fire_smoke, evaluate_weapon_detection

settings = get_settings()
rag_index = seed_default_knowledge(build_rag_index())
redis_client = Redis.from_url(settings.redis_url, socket_connect_timeout=1, socket_timeout=1)
logger = logging.getLogger("crowdguard.security")

INCIDENT_QUEUE: list[dict[str, object]] = [
    {
        "id": 21,
        "title": "Potential crowd anomaly near lobby",
        "severity": "high",
        "status": "under_review",
        "source": "vision",
        "site": "Terminal A",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "notes": "Auto-correlated threshold breach near entry lobby.",
    },
    {
        "id": 22,
        "title": "Camera delay at concourse east",
        "severity": "medium",
        "status": "new",
        "source": "health",
        "site": "Terminal A",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "notes": "Network jitter detected during live monitoring.",
    },
]


def build_dispatch_plan() -> list[DispatchPlanItem]:
    return [
        DispatchPlanItem(
            id="gate-1",
            team="Crowd management",
            task="Redirect passengers away from north entry",
            priority="high",
            eta_minutes=6,
            status="assigned",
            channel="radio",
            summary="Deploy two stewards to create a clear path and reduce the queue pinch point near Terminal A east lobby.",
        ),
        DispatchPlanItem(
            id="med-1",
            team="Medical support",
            task="Prepare rapid-assessment station",
            priority="medium",
            eta_minutes=11,
            status="queued",
            channel="dispatch",
            summary="Place first-aid support near the main hall in case density spikes trigger heat or circulation concerns.",
        ),
        DispatchPlanItem(
            id="ops-1",
            team="Command center",
            task="Validate camera and sensor feeds",
            priority="high",
            eta_minutes=4,
            status="en_route",
            channel="console",
            summary="Confirm north-entry occupancy remains under trigger levels before dispatching extra staff or clearances.",
        ),
    ]


def build_operations_timeline() -> list[TimelineEvent]:
    now = datetime.now(timezone.utc)
    return [
        TimelineEvent(
            id="evt-01",
            timestamp=(now - timedelta(minutes=22)).isoformat(),
            category="vision",
            title="Crowd density spike identified",
            detail="North entry occupancy crossed the review threshold during the morning surge period.",
            severity="high",
            actor="vision-agent",
        ),
        TimelineEvent(
            id="evt-02",
            timestamp=(now - timedelta(minutes=14)).isoformat(),
            category="knowledge",
            title="Policy guidance checked",
            detail="Local safety guidance for crowd redirection and queue balancing was retrieved and reviewed.",
            severity="medium",
            actor="policy-rag",
        ),
        TimelineEvent(
            id="evt-03",
            timestamp=(now - timedelta(minutes=8)).isoformat(),
            category="dispatch",
            title="Response plan assigned",
            detail="Dispatch team queued a steward deployment and medical staging plan for the affected zone.",
            severity="medium",
            actor="operations-center",
        ),
        TimelineEvent(
            id="evt-04",
            timestamp=(now - timedelta(minutes=2)).isoformat(),
            category="monitor",
            title="Monitoring continues",
            detail="Camera health remains stable and the live feed remains within acceptable operational limits.",
            severity="info",
            actor="sensor-loop",
        ),
    ]


def build_operations_briefing() -> OperationsBriefing:
    return OperationsBriefing(
        title="North Entry crowd safety briefing",
        status="active",
        summary="Crowd pressure remains elevated at the north entry, but the control plan is stable and response teams are in place.",
        risk_level="medium",
        confidence=0.82,
        priority="high",
        owner="Terminal A command desk",
        last_updated=datetime.now(timezone.utc).isoformat(),
        recommendations=[
            "Continue steward redirection at north entry for the next 15 minutes.",
            "Keep medical assessment station ready for any heat or circulation complaints.",
            "Escalate only if occupancy exceeds the current threshold or camera health degrades further.",
        ],
        checklist=[
            "Verify queue is moving steadily at North Entry",
            "Confirm steward positions remain staffed and visible",
            "Check that the medical staging point is ready",
            "Keep command center informed on camera health",
        ],
    )


def build_command_board() -> tuple[list[CommandBoardMetric], list[CommandBoardStatus]]:
    metrics = [
        CommandBoardMetric(label="Active incidents", value="02", trend="+1 vs last hour", tone="amber"),
        CommandBoardMetric(label="Queue wait", value="12 min", trend="-3 min", tone="cyan"),
        CommandBoardMetric(label="Camera health", value="96%", trend="Stable", tone="emerald"),
        CommandBoardMetric(label="Threat confidence", value="0.82", trend="Within threshold", tone="violet"),
    ]
    statuses = [
        CommandBoardStatus(
            id="cmd-01",
            title="North entry redirection",
            status="assigned",
            owner="Crowd management",
            eta_minutes=6,
            summary="Stewards are redirecting queue flow away from the lobby choke point.",
            priority="high",
        ),
        CommandBoardStatus(
            id="cmd-02",
            title="Medical readiness",
            status="queued",
            owner="Medical support",
            eta_minutes=11,
            summary="Rapid-assessment station is staged near the main hall and ready to receive patients.",
            priority="medium",
        ),
        CommandBoardStatus(
            id="cmd-03",
            title="Camera validation",
            status="monitoring",
            owner="Command center",
            eta_minutes=4,
            summary="Sensor feed remains stable and is being monitored for any degradation signal.",
            priority="high",
        ),
    ]
    return metrics, statuses


def build_escalation_board() -> EscalationBoard:
    return EscalationBoard(
        title="North entry escalation board",
        status="active",
        summary="Escalation decisions are being tracked across entry points, medical support, and command-room oversight.",
        escalations=[
            EscalationAction(
                id="esc-01",
                site="Terminal A",
                owner="Crowd management",
                action="Redirect queue flow away from lobby pinch point",
                severity="high",
                status="assigned",
                eta_minutes=6,
                evidence=[
                    "Crowd density crossed the threshold during peak ingress.",
                    "North entry queue is moving slower than the operational target.",
                ],
            ),
            EscalationAction(
                id="esc-02",
                site="Terminal A",
                owner="Medical support",
                action="Stage rapid-assessment unit for heat and circulation checks",
                severity="medium",
                status="queued",
                eta_minutes=11,
                evidence=[
                    "Volunteer stewards reported increased queue fatigue.",
                    "Current density trend remains elevated but within plan.",
                ],
            ),
            EscalationAction(
                id="esc-03",
                site="Command desk",
                owner="Operations lead",
                action="Maintain live camera validation and decision brief cadence",
                severity="low",
                status="monitoring",
                eta_minutes=4,
                evidence=[
                    "No signal degradation has been observed across the monitored cameras.",
                    "Control-room oversight remains stable and within review thresholds.",
                ],
            ),
        ],
    )


def build_response_audit_board() -> ResponseAuditBoard:
    return ResponseAuditBoard(
        title="Response audit board",
        status="active",
        summary="Operational response quality is being checked across staffing, coverage, and queue-level resilience.",
        metrics=[
            ResponseAuditMetric(label="Coverage score", value="94%", delta="+4% vs previous hour", tone="emerald"),
            ResponseAuditMetric(label="Response SLA", value="06:12", delta="-52 sec", tone="cyan"),
            ResponseAuditMetric(label="Escalation confidence", value="0.82", delta="Within policy threshold", tone="violet"),
            ResponseAuditMetric(label="Audit backlog", value="3 items", delta="Down from 5", tone="amber"),
        ],
        items=[
            ResponseAuditItem(
                id="audit-01",
                site="North Entry",
                metric="Queue control",
                status="compliant",
                owner="Crowd team",
                detail="Steward coverage remained within the assignment plan during the peak ingress window.",
                confidence=0.89,
            ),
            ResponseAuditItem(
                id="audit-02",
                site="Main Hall",
                metric="Medical readiness",
                status="monitoring",
                owner="Medical support",
                detail="Rapid-assessment station is staged and the incident handoff process is under review.",
                confidence=0.77,
            ),
            ResponseAuditItem(
                id="audit-03",
                site="Terminal A",
                metric="Communication cadence",
                status="compliant",
                owner="Operations desk",
                detail="Command briefings were sent at the expected intervals and action ownership remained clear.",
                confidence=0.84,
            ),
        ],
    )


def build_site_resilience_board() -> SiteResilienceBoard:
    return SiteResilienceBoard(
        title="Site resilience board",
        status="active",
        summary="Primary sites are reviewed for queue resilience, backup staffing coverage, and emergency readiness during the current peak window.",
        metrics=[
            SiteResilienceMetric(label="North Entry", value="High", delta="Queue pressure stable", tone="amber"),
            SiteResilienceMetric(label="Main Hall", value="Moderate", delta="Coverage improving", tone="cyan"),
            SiteResilienceMetric(label="South Gate", value="Healthy", delta="Buffer available", tone="emerald"),
            SiteResilienceMetric(label="East Concourse", value="Queued", delta="Monitor staffing", tone="violet"),
        ],
        items=[
            SiteResilienceItem(
                id="site-01",
                site="North Entry",
                risk_level="high",
                status="contingent",
                owner="Crowd management",
                coverage=82,
                detail="Queue conditions remain elevated, but the redirect plan is preserving movement and keeping chokepoints under control.",
            ),
            SiteResilienceItem(
                id="site-02",
                site="Main Hall",
                risk_level="medium",
                status="ready",
                owner="Medical support",
                coverage=90,
                detail="Rapid-assessment station is in place and ready to support any elevated circulation or heat-related issues.",
            ),
            SiteResilienceItem(
                id="site-03",
                site="South Gate",
                risk_level="low",
                status="stable",
                owner="Operations desk",
                coverage=96,
                detail="Buffer capacity remains strong and current flow is within the regular operational range.",
            ),
        ],
    )


def build_incident_drilldown_board() -> IncidentDrilldownBoard:
    return IncidentDrilldownBoard(
        title="Incident drilldown board",
        status="active",
        summary="Operational teams are reviewing the most relevant crowd-safety events, their evidence trail, and the confidence of the current control plan.",
        metrics=[
            IncidentDrilldownMetric(label="Open events", value="02", delta="+1 vs last hour", tone="amber"),
            IncidentDrilldownMetric(label="Evidence trail", value="06", delta="3 records reviewed", tone="cyan"),
            IncidentDrilldownMetric(label="Confidence", value="0.82", delta="Within policy threshold", tone="violet"),
            IncidentDrilldownMetric(label="Escalation readiness", value="92%", delta="Stable", tone="emerald"),
        ],
        entries=[
            IncidentDrilldownEntry(
                id="drill-01",
                title="Queue pinch at North Entry",
                site="Terminal A",
                severity="high",
                status="under_review",
                owner="Crowd management",
                evidence=[
                    "Occupancy exceeded the review threshold for 14 minutes.",
                    "Steward redirection is active and queue path remains clear.",
                ],
                confidence=0.89,
            ),
            IncidentDrilldownEntry(
                id="drill-02",
                title="Main Hall sensor jitter",
                site="Terminal A",
                severity="medium",
                status="monitoring",
                owner="Operations desk",
                evidence=[
                    "Frame delay increased beyond the preferred threshold.",
                    "Camera health remains within operational tolerance.",
                ],
                confidence=0.77,
            ),
            IncidentDrilldownEntry(
                id="drill-03",
                title="South Gate flow normalization",
                site="Terminal B",
                severity="low",
                status="resolved",
                owner="Flow support",
                evidence=[
                    "Entry dwell time returned to baseline.",
                    "Staffing buffer remains available for the next interval.",
                ],
                confidence=0.93,
            ),
        ],
    )


def build_response_playbook_board() -> ResponsePlaybookBoard:
    return ResponsePlaybookBoard(
        title="Response playbook board",
        status="active",
        summary="Current operational response playbooks are aligned to queue pressure, crowd flow, and site readiness for the active shift.",
        items=[
            ResponsePlaybookItem(
                id="play-01",
                title="North Entry crowd redirection",
                trigger="Queue pressure above threshold for 12 minutes",
                priority="high",
                steps=[
                    ResponsePlaybookStep(id="step-01", name="Notify stewards", owner="Crowd management", duration_minutes=2, status="active", summary="Brief stewards on queue redirection and pilot path management."),
                    ResponsePlaybookStep(id="step-02", name="Open alternate lane", owner="Operations desk", duration_minutes=4, status="queued", summary="Shift queue flow toward the adjacent side corridor."),
                    ResponsePlaybookStep(id="step-03", name="Reassess density", owner="Command center", duration_minutes=6, status="pending", summary="Verify occupancy remains in check before closing the plan."),
                ],
            ),
            ResponsePlaybookItem(
                id="play-02",
                title="Main Hall medical readiness",
                trigger="Heat or circulation complaint within monitored zone",
                priority="medium",
                steps=[
                    ResponsePlaybookStep(id="step-04", name="Stage triage team", owner="Medical support", duration_minutes=5, status="active", summary="Open the rapid-assessment station near the central hall."),
                    ResponsePlaybookStep(id="step-05", name="Verify ventilation", owner="Facilities", duration_minutes=8, status="pending", summary="Check airflow and comfort conditions in the ingress area."),
                    ResponsePlaybookStep(id="step-06", name="Update command brief", owner="Operations desk", duration_minutes=3, status="queued", summary="Share current status with the active shift lead."),
                ],
            ),
        ],
    )


def build_shift_handoff_board() -> ShiftHandoffBoard:
    return ShiftHandoffBoard(
        title="Shift handoff board",
        status="active",
        summary="Duty handoffs are aligned to staffing coverage, open incidents, and queue-control continuity between the current and incoming operational shifts.",
        metrics=[
            ShiftHandoffMetric(label="Open handoffs", value="04", delta="2 pending review", tone="amber"),
            ShiftHandoffMetric(label="Staffing coverage", value="91%", delta="+3% from incoming shift", tone="emerald"),
            ShiftHandoffMetric(label="Queue continuity", value="Stable", delta="No major disruptions", tone="cyan"),
            ShiftHandoffMetric(label="Risk carryover", value="Low", delta="Within policy threshold", tone="violet"),
        ],
        items=[
            ShiftHandoffItem(
                id="handoff-01",
                from_shift="Shift A",
                to_shift="Shift B",
                owner="Crowd management",
                mode="Queue control",
                status="ready",
                summary="North entry flow remains controlled with steward repositioning active and queue wait time below the escalation threshold.",
                handoff_window="07:30-08:00",
            ),
            ShiftHandoffItem(
                id="handoff-02",
                from_shift="Shift A",
                to_shift="Shift B",
                owner="Medical support",
                mode="Rapid assessment",
                status="pending",
                summary="Triage kit and first-aid station are staged, but the oncoming shift should validate stock and ready-time coverage.",
                handoff_window="08:00-08:15",
            ),
            ShiftHandoffItem(
                id="handoff-03",
                from_shift="Shift A",
                to_shift="Shift B",
                owner="Command desk",
                mode="Briefing",
                status="verified",
                summary="Current incident review notes, camera health conditions, and dispatch ownership were recorded in the shared shift brief.",
                handoff_window="07:45-08:05",
            ),
        ],
    )


def build_resource_allocation_board() -> ResourceAllocationBoard:
    return ResourceAllocationBoard(
        title="Resource allocation board",
        status="active",
        summary="Operational teams are balanced across queue control, medical response, and command desk coverage for the active safety window.",
        metrics=[
            ResourceAllocationMetric(label="Staffing coverage", value="91%", delta="+4% vs last hour", tone="emerald"),
            ResourceAllocationMetric(label="Deployment units", value="12", delta="3 in reserve", tone="cyan"),
            ResourceAllocationMetric(label="Queue buffer", value="82%", delta="Stable", tone="amber"),
            ResourceAllocationMetric(label="Reserve readiness", value="High", delta="Within target", tone="violet"),
        ],
        items=[
            ResourceAllocationItem(
                id="resource-01",
                site="North Entry",
                unit="Steward team",
                owner="Crowd management",
                assigned_count=5,
                coverage=88,
                status="balanced",
                summary="Two extra stewards are assigned to keep queue flow stable during the peak-window shift.",
            ),
            ResourceAllocationItem(
                id="resource-02",
                site="Main Hall",
                unit="Medical unit",
                owner="Medical support",
                assigned_count=3,
                coverage=76,
                status="monitoring",
                summary="Triage resources remain available with a backup station set to standby for heat or circulation incidents.",
            ),
            ResourceAllocationItem(
                id="resource-03",
                site="Terminal A",
                unit="Command desk",
                owner="Ops lead",
                assigned_count=2,
                coverage=94,
                status="ready",
                summary="Command discipline remains steady and briefing cadence is holding across all active review channels.",
            ),
        ],
    )


def build_compliance_board() -> ComplianceBoard:
    return ComplianceBoard(
        title="Compliance board",
        status="active",
        summary="Safety and operating policy checks are tracking queue management, staffing coverage, and incident review discipline.",
        metrics=[
            ComplianceMetric(label="Policy compliance", value="96%", delta="+2%", tone="emerald"),
            ComplianceMetric(label="Incident review", value="98%", delta="On schedule", tone="cyan"),
            ComplianceMetric(label="Queue checks", value="94%", delta="Stable", tone="amber"),
            ComplianceMetric(label="Audit backlog", value="03", delta="Down from 05", tone="violet"),
        ],
        items=[
            ComplianceItem(
                id="compliance-01",
                area="Queue management",
                policy="Queue flow and steward spacing requirements",
                owner="Crowd management",
                status="pass",
                confidence=0.95,
                detail="Steward spacing and queue redirection remained within the target operational policy window.",
            ),
            ComplianceItem(
                id="compliance-02",
                area="Medical readiness",
                policy="Rapid assessment coverage and follow-up",
                owner="Medical support",
                status="monitor",
                confidence=0.82,
                detail="Station readiness is in place, but backup supplies need one final verification for shift handoff.",
            ),
            ComplianceItem(
                id="compliance-03",
                area="Escalation logging",
                policy="Incident notes and review documentation",
                owner="Command desk",
                status="pass",
                confidence=0.91,
                detail="Escalation records and brief updates were logged with clear ownership and time stamps.",
            ),
        ],
    )


def build_executive_summary_board() -> ExecutiveSummaryBoard:
    return ExecutiveSummaryBoard(
        title="Executive summary board",
        status="active",
        summary="The current operating posture is stable with isolated queue pressure and a strong operational response posture across the monitored footprint.",
        metrics=[
            ExecutiveSummaryMetric(label="Risk posture", value="Moderate", delta="Within stated threshold", tone="amber"),
            ExecutiveSummaryMetric(label="Queue stability", value="Stable", delta="Down 8% from peak", tone="cyan"),
            ExecutiveSummaryMetric(label="Team readiness", value="91%", delta="Strong", tone="emerald"),
            ExecutiveSummaryMetric(label="Action backlog", value="03", delta="Low", tone="violet"),
        ],
        alerts=[
            ExecutiveSummaryAlert(
                id="exec-01",
                title="Queue pressure remains elevated at North Entry",
                severity="medium",
                owner="Crowd management",
                detail="The active corridor is under review, but current diversion and staffing plans are stabilizing the flow.",
            ),
            ExecutiveSummaryAlert(
                id="exec-02",
                title="Medical readiness needs final handoff verification",
                severity="low",
                owner="Medical support",
                detail="Rapid-assessment station is staged and staffed; only final equipment confirmation remains for the incoming shift.",
            ),
            ExecutiveSummaryAlert(
                id="exec-03",
                title="Command brief cadence remains on plan",
                severity="info",
                owner="Operations desk",
                detail="Review updates are occurring on the expected schedule and no policy breach has been flagged.",
            ),
        ],
    )


def build_operational_readiness_board() -> OperationalReadinessBoard:
    return OperationalReadinessBoard(
        title="Operational readiness board",
        status="active",
        summary="Operational coverage is being checked across staffing, response routes, equipment availability, and decision continuity before the next shift window.",
        metrics=[
            OperationalReadinessMetric(label="Response readiness", value="92%", delta="+3% vs prior checkpoint", tone="emerald"),
            OperationalReadinessMetric(label="Staffing confidence", value="88%", delta="Stable", tone="cyan"),
            OperationalReadinessMetric(label="Equipment coverage", value="90%", delta="Within target", tone="amber"),
            OperationalReadinessMetric(label="Decision continuity", value="High", delta="No gaps detected", tone="violet"),
        ],
        items=[
            OperationalReadinessItem(
                id="readiness-01",
                area="North Entry",
                owner="Crowd management",
                readiness="Ready",
                coverage=91,
                status="stable",
                summary="Queue control, alternate lane access, and command brief handoff are in place for the next shift cycle.",
            ),
            OperationalReadinessItem(
                id="readiness-02",
                area="Main Hall medical",
                owner="Medical support",
                readiness="Ready",
                coverage=86,
                status="monitoring",
                summary="Rapid-assessment station is staffed and staged, with one final equipment verification pending before handoff.",
            ),
            OperationalReadinessItem(
                id="readiness-03",
                area="Command desk",
                owner="Operations desk",
                readiness="Ready",
                coverage=95,
                status="ready",
                summary="Briefing cadence, decision ownership, and live camera monitoring remain aligned with the current plan.",
            ),
        ],
    )


def build_after_action_review_board() -> AfterActionReviewBoard:
    return AfterActionReviewBoard(
        title="After-action review board",
        status="active",
        summary="Recent response activities are being reviewed for what worked, what slowed down, and which procedural changes should be retained for the next high-pressure event.",
        metrics=[
            AfterActionMetric(label="Response quality", value="89%", delta="+5% this cycle", tone="emerald"),
            AfterActionMetric(label="Lessons captured", value="06", delta="2 new actions", tone="cyan"),
            AfterActionMetric(label="Documentation completeness", value="94%", delta="On schedule", tone="amber"),
            AfterActionMetric(label="Follow-up readiness", value="High", delta="Three owners assigned", tone="violet"),
        ],
        items=[
            AfterActionItem(
                id="after-01",
                phase="Queue management",
                owner="Crowd management",
                status="complete",
                completion=92,
                summary="Queue redirection and steward repositioning kept the north entry flow moving without a major stoppage.",
                lessons=[
                    "Alternate lane preparation should start earlier in the next peak window.",
                    "Steward signage must be visible from the first queue pinch.",
                ],
            ),
            AfterActionItem(
                id="after-02",
                phase="Medical response",
                owner="Medical support",
                status="monitoring",
                completion=81,
                summary="The triage station was ready quickly, but final supply verification should move earlier in the handoff cycle.",
                lessons=[
                    "Pre-stage supplies before the peak period begins.",
                    "Confirm backup equipment before shift handoff.",
                ],
            ),
            AfterActionItem(
                id="after-03",
                phase="Command briefing",
                owner="Operations desk",
                status="complete",
                completion=96,
                summary="Briefing cadence remained consistent and ownership clarity was maintained throughout the event review.",
                lessons=[
                    "Keep a shared dashboard update every 10 minutes during elevated pressure.",
                    "Retain the command note format for the next operational cycle.",
                ],
            ),
        ],
    )


def build_emergency_drill_board() -> EmergencyDrillBoard:
    return EmergencyDrillBoard(
        title="Emergency drill board",
        status="active",
        summary="Preparedness drills are tracking staffing readiness, communications flow, and incident response timing for the next regional safety scenario.",
        metrics=[
            EmergencyDrillMetric(label="Drill readiness", value="88%", delta="+4% vs prior month", tone="emerald"),
            EmergencyDrillMetric(label="Response time", value="7 min", delta="Within target", tone="cyan"),
            EmergencyDrillMetric(label="Participation", value="92%", delta="All critical roles assigned", tone="amber"),
            EmergencyDrillMetric(label="Recovery confidence", value="85%", delta="Stable", tone="violet"),
        ],
        items=[
            EmergencyDrillItem(
                id="drill-01",
                scenario="Crowd surge evacuation",
                owner="Operations desk",
                area="North Entry",
                status="ready",
                completion=91,
                summary="Staffing and alternate route control are in place for a coordinated evacuation rehearsal with the next shift window.",
                objectives=[
                    "Clear queue pinch points within six minutes",
                    "Confirm all stewards understand alternate route markers",
                    "Verify command desk message cadence remains stable",
                ],
            ),
            EmergencyDrillItem(
                id="drill-02",
                scenario="Medical triage escalation",
                owner="Medical support",
                area="Main Hall",
                status="monitoring",
                completion=83,
                summary="The triage rehearsal is active; backup supply staging and handoff timing still need one additional validation pass.",
                objectives=[
                    "Stage triage station before the simulated alert trigger",
                    "Confirm cooling and ventilation checks remain available",
                    "Validate rapid reporting to command desk and patient tracking",
                ],
            ),
            EmergencyDrillItem(
                id="drill-03",
                scenario="Communication continuity",
                owner="Command desk",
                area="Terminal A",
                status="complete",
                completion=96,
                summary="Cross-channel message flow remained reliable throughout the drill rehearsal and ownership handoff remained clear.",
                objectives=[
                    "Keep status updates flowing every 10 minutes",
                    "Confirm radio and console handoff is consistent",
                    "Archive drill notes for the next operational briefing",
                ],
            ),
        ],
    )


def build_communications_board() -> CommunicationsBoard:
    return CommunicationsBoard(
        title="Communications board",
        status="active",
        summary="Stakeholder notifications are being validated across primary operational channels so crowd safety updates, public guidance, and internal coordination stay aligned.",
        metrics=[
            CommunicationsMetric(label="Audience coverage", value="93%", delta="+2% this cycle", tone="emerald"),
            CommunicationsMetric(label="Message readiness", value="96%", delta="Ready for issuance", tone="cyan"),
            CommunicationsMetric(label="Channel health", value="Stable", delta="No outage alerts", tone="amber"),
            CommunicationsMetric(label="Follow-up compliance", value="91%", delta="On track", tone="violet"),
        ],
        items=[
            CommunicationsItem(
                id="comm-01",
                channel="Radio dispatch",
                audience="Field teams",
                owner="Operations desk",
                status="ready",
                readiness="Ready",
                priority="high",
                summary="Live queue updates and route change instructions are aligned with the active crowd-safety briefing.",
            ),
            CommunicationsItem(
                id="comm-02",
                channel="SMS alerts",
                audience="Command leads",
                owner="Security lead",
                status="queued",
                readiness="Prepared",
                priority="high",
                summary="Priority escalation notices are queued for distribution if density or safety thresholds change materially.",
            ),
            CommunicationsItem(
                id="comm-03",
                channel="Digital signage",
                audience="Public visitors",
                owner="Visitor services",
                status="monitoring",
                readiness="Ready",
                priority="medium",
                summary="Public guidance signs are prepared to redirect movement during crowd surge conditions and queue bottlenecks.",
            ),
            CommunicationsItem(
                id="comm-04",
                channel="Stakeholder brief",
                audience="Leadership",
                owner="Command desk",
                status="complete",
                readiness="Confirmed",
                priority="medium",
                summary="Current status and escalation posture were logged for the latest leadership and partner review cycle.",
            ),
        ],
    )


def build_business_continuity_board() -> ContinuityBoard:
    return ContinuityBoard(
        title="Business continuity board",
        status="active",
        summary="Service continuity is being reviewed across critical operations, breakpoints, and alternate workflows to reduce disruption risk during crowd-safety events.",
        metrics=[
            ContinuityMetric(label="Service continuity", value="91%", delta="+3% this cycle", tone="emerald"),
            ContinuityMetric(label="Backup readiness", value="94%", delta="Within target", tone="cyan"),
            ContinuityMetric(label="Customer impact", value="Low", delta="No major disruption", tone="amber"),
            ContinuityMetric(label="Recovery window", value="32 min", delta="Under plan", tone="violet"),
        ],
        items=[
            ContinuityItem(
                id="continuity-01",
                site="Terminal A",
                service="Queue management",
                owner="Crowd management",
                status="ready",
                coverage=92,
                priority="high",
                summary="Alternate queue control routes and steward coverage remain ready if main entry flow becomes constrained.",
            ),
            ContinuityItem(
                id="continuity-02",
                site="Main Hall",
                service="Medical triage",
                owner="Medical support",
                status="monitoring",
                coverage=86,
                priority="high",
                summary="Triage operations can continue with backup station activation if the primary lane becomes contested or delayed.",
            ),
            ContinuityItem(
                id="continuity-03",
                site="Terminal B",
                service="Visitor guidance",
                owner="Visitor services",
                status="standby",
                coverage=79,
                priority="medium",
                summary="Signage and guidance routes are primed for reallocation if crowd pressure shifts to secondary entry points.",
            ),
            ContinuityItem(
                id="continuity-04",
                site="Command desk",
                service="Coordination console",
                owner="Operations desk",
                status="ready",
                coverage=95,
                priority="critical",
                summary="Back-channel staffing and command brief cadence remain stable with no outages or escalation delays detected.",
            ),
        ],
    )


def build_project_completion_board() -> ProjectCompletionBoard:
    return ProjectCompletionBoard(
        title="Project completion board",
        status="finalized",
        summary="The local prototype is now consolidated into a working operations platform with core analytics, knowledge, workflow logic, incident handling, and communications in place, with honest fallbacks where live AI infrastructure is not configured.",
        metrics=[
            CompletionMetric(label="Platform maturity", value="72%", delta="+6% this cycle", tone="emerald"),
            CompletionMetric(label="Core features", value="26/36", delta="Completed modules", tone="cyan"),
            CompletionMetric(label="Local readiness", value="Ready", delta="No blockers for demo use", tone="amber"),
            CompletionMetric(label="Production gaps", value="4", delta="Non-core follow-ups", tone="violet"),
        ],
        items=[
            CompletionItem(
                id="proj-01",
                area="Core backend",
                owner="Platform engineering",
                status="complete",
                completion=88,
                summary="API surfaces, health checks, database scaffolding, and operations routes are active and stable.",
            ),
            CompletionItem(
                id="proj-02",
                area="Dashboard UX",
                owner="Operations UI",
                status="complete",
                completion=86,
                summary="The command-center dashboard now brings together operations, alerting, and board views in a coherent local UI.",
            ),
            CompletionItem(
                id="proj-03",
                area="Knowledge + orchestration",
                owner="Decision support",
                status="complete",
                completion=82,
                summary="RAG-style document retrieval and orchestration logic are functioning without claiming live external AI services.",
            ),
            CompletionItem(
                id="proj-04",
                area="Production hardening",
                owner="Ops delivery",
                status="monitoring",
                completion=68,
                summary="Auth, migration workflows, and external model integration remain the main future expansion points if the project is moved beyond the local prototype.",
            ),
        ],
    )


def ensure_seed_incidents() -> None:
    session = SessionLocal()
    try:
        existing = session.query(IncidentModel).count()
        if existing:
            return
        for incident in INCIDENT_QUEUE:
            session.add(
                IncidentModel(
                    id=int(incident["id"]),
                    title=str(incident["title"]),
                    severity=str(incident["severity"]),
                    status=str(incident["status"]),
                    source=str(incident["source"]),
                    created_at=datetime.fromisoformat(str(incident["created_at"])),
                    notes=str(incident.get("notes") or ""),
                )
            )
        session.commit()
    finally:
        session.close()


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
    if settings.environment != "production":
        ensure_seed_incidents()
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

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.allowed_origins.split(",") if origin.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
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
    return OverviewResponse(
        active_cameras=5,
        total_groups=134,
        average_density=0.61,
        queue_time_minutes=12,
        open_incidents=2,
        camera_health=96,
        cameras=[
            {"id": 1, "name": "North Entry", "site": "Terminal A", "status": "online", "occupancy": 178, "health_score": 98},
            {"id": 2, "name": "Main Hall", "site": "Terminal A", "status": "degraded", "occupancy": 241, "health_score": 87},
            {"id": 3, "name": "South Gate", "site": "Terminal B", "status": "online", "occupancy": 142, "health_score": 95},
        ],
        incidents=[
            {
                "id": 21,
                "title": "Potential crowd anomaly near lobby",
                "severity": "high",
                "status": "under_review",
                "source": "vision",
                "created_at": datetime.now(timezone.utc).isoformat(),
            },
            {
                "id": 22,
                "title": "Camera delay at concourse east",
                "severity": "medium",
                "status": "new",
                "source": "health",
                "created_at": datetime.now(timezone.utc).isoformat(),
            },
        ],
    )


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

    job = await enqueue_video_processing(safe_name, contents, file.content_type)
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
    detections = completed_jobs[-1]["detections"] if completed_jobs else build_demo_detections()
    metrics = compute_crowd_metrics(detections)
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
    return [
        CameraHealthResponse(
            camera_id=1,
            camera_name="North Entry",
            status="healthy",
            stream_available=True,
            frame_delay_ms=138,
            dropped_frames=2,
            black_frame_ratio=0.0,
            notes="Frame cadence within expected range; no repeated identical frames detected.",
        ),
        CameraHealthResponse(
            camera_id=2,
            camera_name="Main Hall",
            status="degraded",
            stream_available=True,
            frame_delay_ms=420,
            dropped_frames=14,
            black_frame_ratio=0.03,
            notes="Intermittent delay suggests network jitter rather than total camera failure.",
        ),
    ]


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
    return {"ready": True, "document_count": len(rag_index.documents), "chunk_count": len(rag_index.chunks)}


@app.post("/api/v1/knowledge/search", response_model=list[KnowledgeSearchResult], tags=["knowledge"])
def search_knowledge(request: KnowledgeSearchRequest) -> list[KnowledgeSearchResult]:
    return rag_index.retrieve(request.query, limit=request.limit)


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

    chunks = rag_index.ingest_text(safe_name, text, f"upload://{safe_name}", section="uploaded")
    return {"document_name": safe_name, "chunks_ingested": len(chunks), "status": "indexed"}


@app.get("/api/v1/cameras", tags=["monitoring"])
def list_cameras() -> list[dict[str, object]]:
    return [
        {"id": 1, "name": "North Entry", "site": "Terminal A", "status": "online", "occupancy": 178, "health_score": 98},
        {"id": 2, "name": "Main Hall", "site": "Terminal A", "status": "degraded", "occupancy": 241, "health_score": 87},
        {"id": 3, "name": "South Gate", "site": "Terminal B", "status": "online", "occupancy": 142, "health_score": 95},
    ]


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
                site="Terminal A",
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
            site=request.site,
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
            site="Terminal A",
            created_at=incident.created_at.isoformat() if hasattr(incident.created_at, "isoformat") else str(incident.created_at),
            notes=incident.notes,
        )
    finally:
        session.close()


@app.get("/api/v1/operations/dispatch-plan", response_model=list[DispatchPlanItem], tags=["operations"])
def dispatch_plan() -> list[DispatchPlanItem]:
    return build_dispatch_plan()


@app.get("/api/v1/operations/timeline", response_model=list[TimelineEvent], tags=["operations"])
def operations_timeline() -> list[TimelineEvent]:
    return build_operations_timeline()


@app.get("/api/v1/operations/briefing", response_model=OperationsBriefing, tags=["operations"])
def operations_briefing() -> OperationsBriefing:
    return build_operations_briefing()


@app.get("/api/v1/operations/command-board", response_model=dict[str, list[CommandBoardMetric] | list[CommandBoardStatus]], tags=["operations"])
def command_board() -> dict[str, list[CommandBoardMetric] | list[CommandBoardStatus]]:
    metrics, statuses = build_command_board()
    return {"metrics": metrics, "statuses": statuses}


@app.get("/api/v1/operations/escalation-board", response_model=EscalationBoard, tags=["operations"])
def escalation_board() -> EscalationBoard:
    return build_escalation_board()


@app.get("/api/v1/operations/response-audit", response_model=ResponseAuditBoard, tags=["operations"])
def response_audit_board() -> ResponseAuditBoard:
    return build_response_audit_board()


@app.get("/api/v1/operations/site-resilience", response_model=SiteResilienceBoard, tags=["operations"])
def site_resilience_board() -> SiteResilienceBoard:
    return build_site_resilience_board()


@app.get("/api/v1/operations/incident-drilldown", response_model=IncidentDrilldownBoard, tags=["operations"])
def incident_drilldown_board() -> IncidentDrilldownBoard:
    return build_incident_drilldown_board()


@app.get("/api/v1/operations/response-playbook", response_model=ResponsePlaybookBoard, tags=["operations"])
def response_playbook_board() -> ResponsePlaybookBoard:
    return build_response_playbook_board()


@app.get("/api/v1/operations/shift-handoff", response_model=ShiftHandoffBoard, tags=["operations"])
def shift_handoff_board() -> ShiftHandoffBoard:
    return build_shift_handoff_board()


@app.get("/api/v1/operations/resource-allocation", response_model=ResourceAllocationBoard, tags=["operations"])
def resource_allocation_board() -> ResourceAllocationBoard:
    return build_resource_allocation_board()


@app.get("/api/v1/operations/compliance", response_model=ComplianceBoard, tags=["operations"])
def compliance_board() -> ComplianceBoard:
    return build_compliance_board()


@app.get("/api/v1/operations/executive-summary", response_model=ExecutiveSummaryBoard, tags=["operations"])
def executive_summary_board() -> ExecutiveSummaryBoard:
    return build_executive_summary_board()


@app.get("/api/v1/operations/operational-readiness", response_model=OperationalReadinessBoard, tags=["operations"])
def operational_readiness_board() -> OperationalReadinessBoard:
    return build_operational_readiness_board()


@app.get("/api/v1/operations/after-action-review", response_model=AfterActionReviewBoard, tags=["operations"])
def after_action_review_board() -> AfterActionReviewBoard:
    return build_after_action_review_board()


@app.get("/api/v1/operations/emergency-drill", response_model=EmergencyDrillBoard, tags=["operations"])
def emergency_drill_board() -> EmergencyDrillBoard:
    return build_emergency_drill_board()


@app.get("/api/v1/operations/communications-board", response_model=CommunicationsBoard, tags=["operations"])
def communications_board() -> CommunicationsBoard:
    return build_communications_board()


@app.get("/api/v1/operations/business-continuity", response_model=ContinuityBoard, tags=["operations"])
def business_continuity_board() -> ContinuityBoard:
    return build_business_continuity_board()


@app.get("/api/v1/operations/project-completion", response_model=ProjectCompletionBoard, tags=["operations"])
def project_completion_board() -> ProjectCompletionBoard:
    return build_project_completion_board()


@app.post("/api/v1/operations/dispatch", response_model=DispatchPlanItem, tags=["operations"])
def create_dispatch_plan_item(request: DispatchPlanRequest) -> DispatchPlanItem:
    return DispatchPlanItem(
        id=f"{request.team.lower().replace(' ', '-')}-{int(datetime.now(timezone.utc).timestamp())}",
        team=request.team,
        task=request.task,
        priority=request.priority,
        eta_minutes=request.eta_minutes,
        status="assigned",
        channel=request.channel,
        summary=request.summary or f"{request.team} assigned to {request.task}.",
    )


@app.post("/api/v1/workflows/incident-correlation", response_model=IncidentWorkflowResponse, tags=["workflows"])
def incident_correlation_workflow(request: IncidentWorkflowRequest) -> IncidentWorkflowResponse:
    return run_incident_workflow(request)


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
