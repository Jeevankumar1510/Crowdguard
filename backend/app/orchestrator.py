import uuid
from typing import Any

from pydantic import BaseModel, Field

from app.rag import HybridRAGIndex, build_rag_index, seed_default_knowledge


class IncidentWorkflowRequest(BaseModel):
    site: str = "Terminal A"
    camera_id: int = 1
    incident_title: str = "Crowd anomaly assessment"
    crowd_density: float = 0.61
    occupancy: int = 178
    camera_health: int = 96
    active_threats: list[str] = Field(default_factory=list)
    knowledge_query: str | None = "crowd density threshold"


class WorkflowStep(BaseModel):
    name: str
    status: str
    summary: str


class IncidentWorkflowResponse(BaseModel):
    workflow_id: str
    status: str
    route: str
    risk_level: str
    confidence: float
    summary: str
    recommendation: str
    evidence: list[str]
    steps: list[WorkflowStep]


def _normalise_threats(values: list[str]) -> list[str]:
    return [value.strip().lower() for value in values if value and value.strip()]


def _risk_score(request: IncidentWorkflowRequest) -> float:
    density_risk = request.crowd_density * 55.0
    occupancy_risk = max(0.0, (request.occupancy - 140) * 0.3)
    health_risk = max(0.0, (100 - request.camera_health) * 0.8)
    threat_risk = len(_normalise_threats(request.active_threats)) * 18.0
    return min(100.0, density_risk + occupancy_risk + health_risk + threat_risk)


def _route_for_risk(risk_score: float) -> str:
    if risk_score >= 75:
        return "dispatch"
    if risk_score >= 50:
        return "review"
    return "monitor"


def _risk_level_for_risk(risk_score: float) -> str:
    if risk_score >= 75:
        return "high"
    if risk_score >= 50:
        return "medium"
    return "low"


def _build_recommendation(route: str, risk_level: str) -> str:
    if route == "dispatch":
        return "Dispatch the nearest response team, verify the safest egress routes, and open a live supervisor review immediately."
    if route == "review":
        return "Correlate the current camera and occupancy signals with the policy references and assign a human review before escalating."
    return "Continue monitoring the area and keep a watch on occupancy and motion trends until the next review window."


def _fetch_policy_guidance(query: str | None, knowledge_index: HybridRAGIndex | None = None) -> list[str]:
    if not query:
        return ["Policy guidance is ready for manual review at the site operations desk."]

    rag = knowledge_index or build_rag_index()
    rag.initialize()
    seed_default_knowledge(rag)
    matches = rag.retrieve(query, limit=2)
    if not matches:
        return ["Fallback policy guidance is available from the local CrowdGuard safety briefings."]
    return [f"{result.document_name}: {result.excerpt.strip()}" for result in matches]


def run_incident_workflow(
    request: IncidentWorkflowRequest,
    knowledge_index: HybridRAGIndex | None = None,
) -> IncidentWorkflowResponse:
    threat_values = _normalise_threats(request.active_threats)
    risk_score = _risk_score(request)
    route = _route_for_risk(risk_score)
    risk_level = _risk_level_for_risk(risk_score)
    confidence = round(min(0.99, max(0.55, risk_score / 100.0)), 3)

    evidence = [
        f"Crowd density is {request.crowd_density:.2f}, which is {'above' if request.crowd_density >= 0.7 else 'within'} the monitored alert threshold.",
        f"Recorded occupancy is {request.occupancy} people for camera {request.camera_id} at {request.site}.",
        f"Camera health is {request.camera_health}% and may {'degrade event confidence' if request.camera_health < 85 else 'be stable'}.",
    ]
    if threat_values:
        evidence.append(f"Threat indicators detected: {', '.join(threat_values)}.")
    else:
        evidence.append("No active threat detector flags were reported in the incoming signal set.")

    policy_guidance = _fetch_policy_guidance(request.knowledge_query, knowledge_index)
    evidence.extend(policy_guidance[:2])

    summary = (
        f"{request.site} is showing a {risk_level} risk profile for {request.incident_title}. "
        f"The combined signal score is {risk_score:.0f}/100 with a recommended route of {route}."
    )

    steps = [
        WorkflowStep(name="validate_signals", status="ok", summary="Signal inputs were normalized and risk thresholds were checked."),
        WorkflowStep(name="correlate_findings", status="ok", summary="Crowd density, camera health, and threat indicators were correlated into a weighted risk score."),
        WorkflowStep(name="policy_lookup", status="ok", summary="Local policy guidance was reviewed for escalation and incident response support."),
        WorkflowStep(name="decision", status="ok", summary=f"Recommendation generated: {route} the event at a {risk_level} confidence level."),
    ]

    return IncidentWorkflowResponse(
        workflow_id=f"wf-{uuid.uuid4().hex[:12]}",
        status="ready",
        route=route,
        risk_level=risk_level,
        confidence=confidence,
        summary=summary,
        recommendation=_build_recommendation(route, risk_level),
        evidence=evidence,
        steps=steps,
    )
