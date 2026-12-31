"use client";

import { type ChangeEvent, type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { SignInCard } from "@/components/dashboard/sign-in-card";
import type { VideoJobSummary } from "@/components/dashboard/video-jobs-panel";
import { DashboardOverviewPanel } from "@/components/dashboard/dashboard-overview-panel";
import { DetailedWorkspace } from "@/components/dashboard/detailed-workspace";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

async function authenticatedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  const url = String(input).replace("http://localhost:8000", API_BASE_URL);
  return globalThis.fetch(url, { ...init, headers, credentials: "include" });
}

function formatDisplayTime(value: string | null | undefined) {
  if (!value) {
    return "--:--";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "--:--";
  }

  return parsed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

const defaultOverview = {
  active_cameras: 0,
  total_groups: null as number | null,
  average_density: null as number | null,
  queue_time_minutes: null as number | null,
  open_incidents: 0,
  camera_health: null as number | null,
  cameras: [] as Array<{ id: number; name: string; site: string; status: string; occupancy: number | null; health_score: number | null }>,
  incidents: [] as Array<{ id: number; title: string; severity: string; status: string; source: string; created_at: string }>,
};

export default function Home() {
  const fetch = authenticatedFetch;
  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginPending, setLoginPending] = useState(false);
  const [overview, setOverview] = useState(defaultOverview);
  const [selectedIncidentId, setSelectedIncidentId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [videoJobs, setVideoJobs] = useState<VideoJobSummary[]>([]);
  const [crowdMetrics, setCrowdMetrics] = useState({
    current_visible_people: 0,
    unique_track_ids: 0,
    estimated_real_world_occupancy: 0,
    density: 0,
    potential_anomaly: false,
    motion_vector: 0,
    zone_counts: { north: 0, main: 0, south: 0 },
    processing_mode: "unavailable",
  });
  const [cameraHealth, setCameraHealth] = useState<
    Array<{
      camera_id: number;
      camera_name: string;
      status: string;
      frame_delay_ms: number;
      notes?: string;
    }>
  >([]);
  const [threatStatus, setThreatStatus] = useState({
    fire_smoke: { status: "not_configured", configured: false },
    weapon: { status: "disabled", configured: false },
  });
  const [knowledgeQuery, setKnowledgeQuery] = useState("crowd density threshold");
  const [knowledgeResults, setKnowledgeResults] = useState<Array<{
    chunk_id: string;
    document_name: string;
    section: string;
    excerpt: string;
    score: number;
    source: string;
    citation_valid: boolean;
  }>>([]);
  const [knowledgeStatus, setKnowledgeStatus] = useState<{ ready: boolean; document_count: number; chunk_count: number } | null>(null);
  const [knowledgeLoading, setKnowledgeLoading] = useState(false);
  const [knowledgeUploadMessage, setKnowledgeUploadMessage] = useState<string | null>(null);
  const [workflowState, setWorkflowState] = useState({
    workflow_id: "",
    status: "idle",
    route: "monitor",
    risk_level: "unknown",
    confidence: 0,
    summary: "Awaiting workflow analysis.",
    recommendation: "No recommendation available.",
    evidence: [] as string[],
    steps: [] as Array<{ name: string; status: string; summary: string }>,
  });
  const [dispatchPlan, setDispatchPlan] = useState<Array<{
    id: string;
    team: string;
    task: string;
    priority: string;
    eta_minutes: number;
    status: string;
    channel: string;
    summary: string;
  }>>([]);
  const [operationsTimeline, setOperationsTimeline] = useState<Array<{
    id: string;
    timestamp: string;
    category: string;
    title: string;
    detail: string;
    severity: string;
    actor: string;
  }>>([]);
  const [operationsBriefing, setOperationsBriefing] = useState({
    title: "Operations briefing",
    status: "idle",
    summary: "Awaiting operational brief.",
    risk_level: "unknown",
    confidence: 0,
    priority: "unavailable",
    owner: "Unassigned",
    last_updated: "",
    recommendations: [] as string[],
    checklist: [] as string[],
  });
  const [commandBoard, setCommandBoard] = useState({
    metrics: [] as Array<{ label: string; value: string; trend: string; tone: string }>,
    statuses: [] as Array<{ id: string; title: string; status: string; owner: string; eta_minutes?: number | null; summary: string; priority: string }>,
  });
  const [escalationBoard, setEscalationBoard] = useState({
    title: "Escalation board",
    status: "idle",
    summary: "Awaiting escalation updates.",
    escalations: [] as Array<{ id: string; site: string; owner: string; action: string; severity: string; status: string; eta_minutes?: number | null; evidence: string[] }>,
  });
  const [responseAuditBoard, setResponseAuditBoard] = useState({
    title: "Response audit board",
    status: "idle",
    summary: "Awaiting response-quality review.",
    metrics: [] as Array<{ label: string; value: string; delta: string; tone: string }>,
    items: [] as Array<{ id: string; site: string; metric: string; status: string; owner: string; detail: string; confidence: number | null }>,
  });
  const [siteResilienceBoard, setSiteResilienceBoard] = useState({
    title: "Site resilience board",
    status: "idle",
    summary: "Awaiting site resilience review.",
    metrics: [] as Array<{ label: string; value: string; delta: string; tone: string }>,
    items: [] as Array<{ id: string; site: string; risk_level: string; status: string; owner: string; coverage: number | null; detail: string }>,
  });
  const [incidentDrilldownBoard, setIncidentDrilldownBoard] = useState({
    title: "Incident drilldown board",
    status: "idle",
    summary: "Awaiting incident drilldown review.",
    metrics: [] as Array<{ label: string; value: string; delta: string; tone: string }>,
    entries: [] as Array<{ id: string; title: string; site: string; severity: string; status: string; owner: string; evidence: string[]; confidence: number | null }>,
  });
  const [responsePlaybookBoard, setResponsePlaybookBoard] = useState({
    title: "Response playbook board",
    status: "idle",
    summary: "Awaiting playbook review.",
    items: [] as Array<{ id: string; title: string; trigger: string; priority: string; steps: Array<{ id: string; name: string; owner: string; duration_minutes: number; status: string; summary: string }> }>,
  });
  const [shiftHandoffBoard, setShiftHandoffBoard] = useState({
    title: "Shift handoff board",
    status: "idle",
    summary: "Awaiting shift handoff review.",
    metrics: [] as Array<{ label: string; value: string; delta: string; tone: string }>,
    items: [] as Array<{ id: string; from_shift: string; to_shift: string; owner: string; mode: string; status: string; summary: string; handoff_window: string }>,
  });
  const [resourceAllocationBoard, setResourceAllocationBoard] = useState({
    title: "Resource allocation board",
    status: "idle",
    summary: "Awaiting resource allocation review.",
    metrics: [] as Array<{ label: string; value: string; delta: string; tone: string }>,
    items: [] as Array<{ id: string; site: string; unit: string; owner: string; assigned_count: number; coverage: number | null; status: string; summary: string }>,
  });
  const [complianceBoard, setComplianceBoard] = useState({
    title: "Compliance board",
    status: "idle",
    summary: "Awaiting compliance review.",
    metrics: [] as Array<{ label: string; value: string; delta: string; tone: string }>,
    items: [] as Array<{ id: string; area: string; policy: string; owner: string; status: string; confidence: number; detail: string }>,
  });
  const [executiveSummaryBoard, setExecutiveSummaryBoard] = useState({
    title: "Executive summary board",
    status: "idle",
    summary: "Awaiting executive brief.",
    metrics: [] as Array<{ label: string; value: string; delta: string; tone: string }>,
    alerts: [] as Array<{ id: string; title: string; severity: string; owner: string; detail: string }>,
  });
  const [operationalReadinessBoard, setOperationalReadinessBoard] = useState({
    title: "Operational readiness board",
    status: "idle",
    summary: "Awaiting operational readiness review.",
    metrics: [] as Array<{ label: string; value: string; delta: string; tone: string }>,
    items: [] as Array<{ id: string; area: string; owner: string; readiness: string; coverage: number | null; status: string; summary: string }>,
  });
  const [afterActionReviewBoard, setAfterActionReviewBoard] = useState({
    title: "After-action review board",
    status: "idle",
    summary: "Awaiting after-action review.",
    metrics: [] as Array<{ label: string; value: string; delta: string; tone: string }>,
    items: [] as Array<{ id: string; phase: string; owner: string; status: string; completion: number; summary: string; lessons: string[] }>,
  });
  const [emergencyDrillBoard, setEmergencyDrillBoard] = useState({
    title: "Emergency drill board",
    status: "idle",
    summary: "Awaiting drill readiness review.",
    metrics: [] as Array<{ label: string; value: string; delta: string; tone: string }>,
    items: [] as Array<{ id: string; scenario: string; owner: string; area: string; status: string; completion: number; summary: string; objectives: string[] }>,
  });
  const [communicationsBoard, setCommunicationsBoard] = useState({
    title: "Communications board",
    status: "idle",
    summary: "Awaiting communications readiness review.",
    metrics: [] as Array<{ label: string; value: string; delta: string; tone: string }>,
    items: [] as Array<{ id: string; channel: string; audience: string; owner: string; status: string; readiness: string; priority: string; summary: string }>,
  });
  const [businessContinuityBoard, setBusinessContinuityBoard] = useState({
    title: "Business continuity board",
    status: "idle",
    summary: "Awaiting continuity review.",
    metrics: [] as Array<{ label: string; value: string; delta: string; tone: string }>,
    items: [] as Array<{ id: string; site: string; service: string; owner: string; status: string; coverage: number; priority: string; summary: string }>,
  });
  const [projectCompletionBoard, setProjectCompletionBoard] = useState({
    title: "Project completion board",
    status: "idle",
    summary: "Awaiting completion review.",
    metrics: [] as Array<{ label: string; value: string; delta: string; tone: string }>,
    items: [] as Array<{ id: string; area: string; owner: string; status: string; completion: number; summary: string }>,
  });

  const refreshVideoJobs = useCallback(async () => {
    const response = await fetch("http://localhost:8000/api/v1/videos/jobs");
    if (!response.ok) {
      throw new Error("Unable to refresh video jobs");
    }
    setVideoJobs(await response.json());
  }, [fetch]);

  useEffect(() => {
    void fetch("http://localhost:8000/api/v1/auth/me")
      .then((response) => setIsAuthenticated(response.ok))
      .catch(() => setIsAuthenticated(false))
      .finally(() => setAuthReady(true));
  }, [fetch]);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginPending(true);
    setLoginError(null);
    try {
      const response = await fetch("http://localhost:8000/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: loginUsername, password: loginPassword }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.detail ?? "Sign-in failed");
      }
      setIsAuthenticated(true);
      setLoginPassword("");
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "Sign-in failed");
    } finally {
      setLoginPending(false);
    }
  }

  function handleLogout() {
    void fetch("http://localhost:8000/api/v1/auth/logout", { method: "POST" })
      .finally(() => setIsAuthenticated(false));
  }

  async function handleVideoUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setUploading(true);
    setUploadMessage(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("http://localhost:8000/api/v1/videos/upload", {
        method: "POST",
        body: formData,
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.detail ?? "Upload failed");
      }
      setUploadMessage(`Queued ${payload.filename} as job ${payload.id}`);
      void refreshVideoJobs().catch((error: unknown) => {
        setApiError(error instanceof Error ? error.message : "Unable to refresh video jobs");
      });
    } catch (error) {
      setUploadMessage(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  const refreshIncidentQueue = useCallback(async () => {
    try {
      const response = await fetch("http://localhost:8000/api/v1/incidents");
      if (!response.ok) {
        return;
      }
      const payload = await response.json();
      setOverview((current) => ({ ...current, incidents: payload }));
    } catch {
      // no-op: incident queue remains as last known state
    }
  }, [fetch]);

  const refreshKnowledgeStatus = useCallback(async () => {
    try {
      const response = await fetch("http://localhost:8000/api/v1/knowledge/health");
      if (!response.ok) {
        return;
      }
      const payload = await response.json();
      setKnowledgeStatus(payload);
    } catch {
      // no-op: knowledge retrieval is optional during early local startup
    }
  }, [fetch]);

  const handleKnowledgeSearch = useCallback(async (query: string) => {
    if (!query.trim()) {
      return;
    }

    setKnowledgeLoading(true);
    try {
      const response = await fetch("http://localhost:8000/api/v1/knowledge/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query: query.trim(), limit: 3 }),
      });

      if (!response.ok) {
        throw new Error("Knowledge search failed");
      }

      const payload = await response.json();
      setKnowledgeResults(payload);
    } catch (error) {
      setKnowledgeResults([]);
      setKnowledgeUploadMessage(error instanceof Error ? error.message : "Knowledge search failed");
    } finally {
      setKnowledgeLoading(false);
    }
  }, [fetch]);

  async function handleKnowledgeUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setKnowledgeUploadMessage(null);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch("http://localhost:8000/api/v1/knowledge/upload", {
        method: "POST",
        body: formData,
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.detail ?? "Knowledge upload failed");
      }
      setKnowledgeUploadMessage(`Indexed ${payload.document_name} (${payload.chunks_ingested} chunks)`);
      await refreshKnowledgeStatus();
      await handleKnowledgeSearch(knowledgeQuery);
    } catch (error) {
      setKnowledgeUploadMessage(error instanceof Error ? error.message : "Knowledge upload failed");
    } finally {
      event.target.value = "";
    }
  }

  async function advanceIncidentStatus(incidentId: number, nextStatus: string) {
    try {
      const response = await fetch(`http://localhost:8000/api/v1/incidents/${incidentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, notes: `Updated by operations review to ${nextStatus}.` }),
      });
      if (!response.ok) {
        throw new Error("Unable to update incident");
      }
      await refreshIncidentQueue();
    } catch {
      // no-op; UI retains current queue state until refresh
    }
  }

  useEffect(() => {
    if (!authReady || !isAuthenticated) {
      return;
    }
    let ignore = false;

    async function loadOverview() {
      try {
        const [overviewResponse, metricsResponse, healthResponse, jobsResponse, fireResponse, weaponResponse, dispatchResponse, timelineResponse, briefingResponse, commandBoardResponse, escalationBoardResponse, responseAuditBoardResponse, siteResilienceBoardResponse, incidentDrilldownBoardResponse, responsePlaybookBoardResponse, shiftHandoffBoardResponse, resourceAllocationBoardResponse, complianceBoardResponse, executiveSummaryBoardResponse, operationalReadinessBoardResponse, afterActionReviewBoardResponse, emergencyDrillBoardResponse, communicationsBoardResponse, businessContinuityBoardResponse, projectCompletionBoardResponse] = await Promise.all([
          fetch("http://localhost:8000/api/v1/dashboard/overview"),
          fetch("http://localhost:8000/api/v1/analytics/crowd"),
          fetch("http://localhost:8000/api/v1/cameras/health"),
          fetch("http://localhost:8000/api/v1/videos/jobs"),
          fetch("http://localhost:8000/api/v1/threats/fire-smoke"),
          fetch("http://localhost:8000/api/v1/threats/weapon"),
          fetch("http://localhost:8000/api/v1/operations/dispatch-plan"),
          fetch("http://localhost:8000/api/v1/operations/timeline"),
          fetch("http://localhost:8000/api/v1/operations/briefing"),
          fetch("http://localhost:8000/api/v1/operations/command-board"),
          fetch("http://localhost:8000/api/v1/operations/escalation-board"),
          fetch("http://localhost:8000/api/v1/operations/response-audit"),
          fetch("http://localhost:8000/api/v1/operations/site-resilience"),
          fetch("http://localhost:8000/api/v1/operations/incident-drilldown"),
          fetch("http://localhost:8000/api/v1/operations/response-playbook"),
          fetch("http://localhost:8000/api/v1/operations/shift-handoff"),
          fetch("http://localhost:8000/api/v1/operations/resource-allocation"),
          fetch("http://localhost:8000/api/v1/operations/compliance"),
          fetch("http://localhost:8000/api/v1/operations/executive-summary"),
          fetch("http://localhost:8000/api/v1/operations/operational-readiness"),
          fetch("http://localhost:8000/api/v1/operations/after-action-review"),
          fetch("http://localhost:8000/api/v1/operations/emergency-drill"),
          fetch("http://localhost:8000/api/v1/operations/communications-board"),
          fetch("http://localhost:8000/api/v1/operations/business-continuity"),
          fetch("http://localhost:8000/api/v1/operations/project-completion"),
        ]);

        if (!overviewResponse.ok || !metricsResponse.ok || !healthResponse.ok || !jobsResponse.ok || !fireResponse.ok || !weaponResponse.ok || !dispatchResponse.ok || !timelineResponse.ok || !briefingResponse.ok || !commandBoardResponse.ok || !escalationBoardResponse.ok || !responseAuditBoardResponse.ok || !siteResilienceBoardResponse.ok || !incidentDrilldownBoardResponse.ok || !responsePlaybookBoardResponse.ok || !shiftHandoffBoardResponse.ok || !resourceAllocationBoardResponse.ok || !complianceBoardResponse.ok || !executiveSummaryBoardResponse.ok || !operationalReadinessBoardResponse.ok || !afterActionReviewBoardResponse.ok || !emergencyDrillBoardResponse.ok || !communicationsBoardResponse.ok || !businessContinuityBoardResponse.ok || !projectCompletionBoardResponse.ok) {
          throw new Error("API request failed");
        }

        const overviewData = await overviewResponse.json();
        const metricsData = await metricsResponse.json();
        const healthData = await healthResponse.json();
        const jobsData = await jobsResponse.json();
        const fireData = await fireResponse.json();
        const weaponData = await weaponResponse.json();
        const dispatchData = await dispatchResponse.json();
        const timelineData = await timelineResponse.json();
        const briefingData = await briefingResponse.json();
        const commandBoardData = await commandBoardResponse.json();
        const escalationBoardData = await escalationBoardResponse.json();
        const responseAuditBoardData = await responseAuditBoardResponse.json();
        const siteResilienceBoardData = await siteResilienceBoardResponse.json();
        const incidentDrilldownBoardData = await incidentDrilldownBoardResponse.json();
        const responsePlaybookBoardData = await responsePlaybookBoardResponse.json();
        const shiftHandoffBoardData = await shiftHandoffBoardResponse.json();
        const resourceAllocationBoardData = await resourceAllocationBoardResponse.json();
        const complianceBoardData = await complianceBoardResponse.json();
        const executiveSummaryBoardData = await executiveSummaryBoardResponse.json();
        const operationalReadinessBoardData = await operationalReadinessBoardResponse.json();
        const afterActionReviewBoardData = await afterActionReviewBoardResponse.json();
        const emergencyDrillBoardData = await emergencyDrillBoardResponse.json();
        const communicationsBoardData = await communicationsBoardResponse.json();
        const businessContinuityBoardData = await businessContinuityBoardResponse.json();
        const projectCompletionBoardData = await projectCompletionBoardResponse.json();

        if (!ignore) {
          setApiError(null);
          setOverview(overviewData);
          setCrowdMetrics(metricsData);
          setCameraHealth(healthData);
          setVideoJobs(jobsData);
          setThreatStatus({
            fire_smoke: { status: fireData.status, configured: fireData.configured },
            weapon: { status: weaponData.status, configured: weaponData.configured },
          });
          setDispatchPlan(dispatchData ?? []);
          setOperationsTimeline(timelineData ?? []);
          setOperationsBriefing(briefingData ?? { title: "Operations briefing", status: "idle", summary: "Awaiting operational brief.", risk_level: "unknown", confidence: 0, priority: "unavailable", owner: "Unassigned", last_updated: "", recommendations: [], checklist: []});
          setCommandBoard(commandBoardData ?? { metrics: [], statuses: [] });
          setEscalationBoard(escalationBoardData ?? { title: "Escalation board", status: "idle", summary: "Awaiting escalation updates.", escalations: [] });
          setResponseAuditBoard(responseAuditBoardData ?? { title: "Response audit board", status: "idle", summary: "Awaiting response-quality review.", metrics: [], items: [] });
          setSiteResilienceBoard(siteResilienceBoardData ?? { title: "Site resilience board", status: "idle", summary: "Awaiting site resilience review.", metrics: [], items: [] });
          setIncidentDrilldownBoard(incidentDrilldownBoardData ?? { title: "Incident drilldown board", status: "idle", summary: "Awaiting incident drilldown review.", metrics: [], entries: [] });
          setResponsePlaybookBoard(responsePlaybookBoardData ?? { title: "Response playbook board", status: "idle", summary: "Awaiting playbook review.", items: [] });
          setShiftHandoffBoard(shiftHandoffBoardData ?? { title: "Shift handoff board", status: "idle", summary: "Awaiting shift handoff review.", metrics: [], items: [] });
          setResourceAllocationBoard(resourceAllocationBoardData ?? { title: "Resource allocation board", status: "idle", summary: "Awaiting resource allocation review.", metrics: [], items: [] });
          setComplianceBoard(complianceBoardData ?? { title: "Compliance board", status: "idle", summary: "Awaiting compliance review.", metrics: [], items: [] });
          setExecutiveSummaryBoard(executiveSummaryBoardData ?? { title: "Executive summary board", status: "idle", summary: "Awaiting executive brief.", metrics: [], alerts: [] });
          setOperationalReadinessBoard(operationalReadinessBoardData ?? { title: "Operational readiness board", status: "idle", summary: "Awaiting operational readiness review.", metrics: [], items: [] });
          setAfterActionReviewBoard(afterActionReviewBoardData ?? { title: "After-action review board", status: "idle", summary: "Awaiting after-action review.", metrics: [], items: [] });
          setEmergencyDrillBoard(emergencyDrillBoardData ?? { title: "Emergency drill board", status: "idle", summary: "Awaiting drill readiness review.", metrics: [], items: [] });
          setCommunicationsBoard(communicationsBoardData ?? { title: "Communications board", status: "idle", summary: "Awaiting communications readiness review.", metrics: [], items: [] });
          setBusinessContinuityBoard(businessContinuityBoardData ?? { title: "Business continuity board", status: "idle", summary: "Awaiting continuity review.", metrics: [], items: [] });
          setProjectCompletionBoard(projectCompletionBoardData ?? { title: "Project completion board", status: "idle", summary: "Awaiting completion review.", metrics: [], items: [] });
          const measuredCamera = overviewData.cameras?.find(
            (camera: typeof defaultOverview.cameras[number]) =>
              camera.occupancy !== null && camera.health_score !== null,
          );
          if (measuredCamera && metricsData.processing_mode !== "unavailable") {
            const workflowRequest = {
              site: measuredCamera.site,
              camera_id: measuredCamera.id,
              incident_title: overviewData.incidents?.[0]?.title ?? "Measured camera review",
              crowd_density: metricsData.density,
              occupancy: measuredCamera.occupancy,
              camera_health: measuredCamera.health_score,
              active_threats: [
                ...(fireData?.detections?.length ? ["fire_smoke"] : []),
                ...(weaponData?.detections?.length ? ["weapon"] : []),
              ],
              knowledge_query: "crowd density threshold safety review",
            };
            const workflowResponse = await fetch("http://localhost:8000/api/v1/workflows/incident-correlation", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(workflowRequest),
            });

            if (workflowResponse.ok) {
              const workflowData = await workflowResponse.json();
              setWorkflowState(workflowData);
            }
          } else {
            setWorkflowState((current) => ({
              ...current,
              status: "unavailable",
              risk_level: "unknown",
              confidence: 0,
              summary: "Workflow analysis requires measured camera telemetry and completed video analysis.",
              recommendation: "Connect a camera, record telemetry, and complete a video analysis before requesting a risk assessment.",
              evidence: [],
              steps: [],
            }));
          }
        }
        if (!ignore) {
          await Promise.all([
            refreshIncidentQueue(),
            refreshKnowledgeStatus(),
            handleKnowledgeSearch("crowd density threshold"),
          ]);
        }
      } catch {
        if (!ignore) {
          setApiError("Unable to load operational data. The dashboard is showing the last saved values.");
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    void loadOverview();
    return () => {
      ignore = true;
    };
  }, [authReady, isAuthenticated, fetch, refreshIncidentQueue, refreshKnowledgeStatus, handleKnowledgeSearch, refreshVideoJobs]);

  const incidentSummary = useMemo(
    () =>
      overview.incidents.map((incident) => ({
        ...incident,
        label: incident.severity.toUpperCase(),
      })),
    [overview.incidents],
  );
  const crowdDataAvailable = crowdMetrics.processing_mode !== "unavailable";
  const selectedIncident =
    overview.incidents.find((incident) => incident.id === selectedIncidentId) ?? overview.incidents[0];

  if (!authReady) {
    return <main className="min-h-screen bg-[#020817] text-slate-50" />;
  }

  if (!isAuthenticated) {
    return (
      <SignInCard
        username={loginUsername}
        password={loginPassword}
        error={loginError}
        pending={loginPending}
        onUsernameChange={setLoginUsername}
        onPasswordChange={setLoginPassword}
        onSubmit={handleLogin}
      />
    );
  }

  return (
    <main className="dashboard-shell min-h-screen bg-[#020817] text-slate-50">
      <DashboardSidebar loading={loading} openIncidents={overview.open_incidents} />

      <div className="overview-main">
        <div className="mx-auto max-w-[1600px] px-4 pb-10 sm:px-6 lg:px-8">
          <DashboardHeader onLogout={handleLogout} />
          {apiError ? <p role="status" className="mb-4 rounded-lg border border-amber-700/50 bg-amber-950/30 px-4 py-3 text-sm text-amber-200">{apiError}</p> : null}

          <DashboardOverviewPanel
            overview={overview}
            cameraHealth={cameraHealth}
            uploading={uploading}
            uploadMessage={uploadMessage}
            handleVideoUpload={handleVideoUpload}
            crowdDataAvailable={crowdDataAvailable}
            crowdMetrics={crowdMetrics}
            threatStatus={threatStatus}
            knowledgeStatus={knowledgeStatus}
            workflowState={workflowState}
            incidentSummary={incidentSummary}
            selectedIncident={selectedIncident}
            setSelectedIncidentId={setSelectedIncidentId}
            advanceIncidentStatus={advanceIncidentStatus}
            formatDisplayTime={formatDisplayTime}
          />
          <DetailedWorkspace
            overview={overview}
            crowdMetrics={crowdMetrics}
            cameraHealth={cameraHealth}
            threatStatus={threatStatus}
            uploading={uploading}
            uploadMessage={uploadMessage}
            handleVideoUpload={handleVideoUpload}
            knowledgeQuery={knowledgeQuery}
            setKnowledgeQuery={setKnowledgeQuery}
            handleKnowledgeSearch={handleKnowledgeSearch}
            knowledgeLoading={knowledgeLoading}
            knowledgeStatus={knowledgeStatus}
            handleKnowledgeUpload={handleKnowledgeUpload}
            knowledgeUploadMessage={knowledgeUploadMessage}
            knowledgeResults={knowledgeResults}
            videoJobs={videoJobs}
            refreshVideoJobs={refreshVideoJobs}
            setApiError={setApiError}
            incidentSummary={incidentSummary}
            advanceIncidentStatus={advanceIncidentStatus}
            dispatchPlan={dispatchPlan}
            operationsBriefing={operationsBriefing}
            commandBoard={commandBoard}
            operationsTimeline={operationsTimeline}
            workflowState={workflowState}
            loading={loading}
            formatDisplayTime={formatDisplayTime}
            escalationBoard={escalationBoard}
            responseAuditBoard={responseAuditBoard}
            siteResilienceBoard={siteResilienceBoard}
            incidentDrilldownBoard={incidentDrilldownBoard}
            responsePlaybookBoard={responsePlaybookBoard}
            shiftHandoffBoard={shiftHandoffBoard}
            resourceAllocationBoard={resourceAllocationBoard}
            complianceBoard={complianceBoard}
            executiveSummaryBoard={executiveSummaryBoard}
            operationalReadinessBoard={operationalReadinessBoard}
            afterActionReviewBoard={afterActionReviewBoard}
            emergencyDrillBoard={emergencyDrillBoard}
            communicationsBoard={communicationsBoard}
            businessContinuityBoard={businessContinuityBoard}
            projectCompletionBoard={projectCompletionBoard}
          />
      </div>
      </div>
    </main>
  );
}
