"use client";

import { type ChangeEvent, type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Bot,
  Camera,
  CheckCircle2,
  ChevronRight,
  Circle,
  Crosshair,
  FileText,
  Flame,
  LayoutDashboard,
  Radio,
  Settings,
  ShieldCheck,
  Siren,
  Users,
  Video,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

async function authenticatedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  const url = String(input).replace("http://localhost:8000", API_BASE_URL);
  return globalThis.fetch(url, { ...init, headers, credentials: "include" });
}

const occupancyTrend = [
  { time: "08:00", density: 0.28 },
  { time: "09:00", density: 0.42 },
  { time: "10:00", density: 0.56 },
  { time: "11:00", density: 0.63 },
  { time: "12:00", density: 0.68 },
  { time: "13:00", density: 0.71 },
  { time: "14:00", density: 0.64 },
];

const zoneLoad = [
  { name: "North", value: 78 },
  { name: "Main", value: 92 },
  { name: "South", value: 67 },
  { name: "West", value: 58 },
];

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
  active_cameras: 5,
  total_groups: 134,
  average_density: 0.61,
  queue_time_minutes: 12,
  open_incidents: 2,
  camera_health: 96,
  cameras: [
    { id: 1, name: "North Entry", site: "Terminal A", status: "online", occupancy: 178, health_score: 98 },
    { id: 2, name: "Main Hall", site: "Terminal A", status: "degraded", occupancy: 241, health_score: 87 },
    { id: 3, name: "South Gate", site: "Terminal B", status: "online", occupancy: 142, health_score: 95 },
  ],
  incidents: [
    { id: 21, title: "Potential crowd anomaly near lobby", severity: "high", status: "under_review", source: "vision", created_at: "2026-10-31T09:45:00Z" },
    { id: 22, title: "Camera delay at concourse east", severity: "medium", status: "new", source: "health", created_at: "2026-10-31T09:32:00Z" },
  ],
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
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [crowdMetrics, setCrowdMetrics] = useState({
    current_visible_people: 12,
    unique_track_ids: 5,
    estimated_real_world_occupancy: 18,
    density: 0.42,
    potential_anomaly: false,
    motion_vector: 0.27,
    zone_counts: { north: 4, main: 5, south: 3 },
    processing_mode: "synthetic",
  });
  const [cameraHealth, setCameraHealth] = useState<
    Array<{
      camera_id: number;
      camera_name: string;
      status: string;
      frame_delay_ms: number;
      notes?: string;
    }>
  >([
    { camera_id: 1, camera_name: "North Entry", status: "healthy", frame_delay_ms: 138, notes: "Frame cadence within expected range." },
    { camera_id: 2, camera_name: "Main Hall", status: "degraded", frame_delay_ms: 420, notes: "Intermittent network jitter detected." },
  ]);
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
    risk_level: "low",
    confidence: 0,
    summary: "Awaiting workflow analysis.",
    recommendation: "Continue monitoring current conditions.",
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
    risk_level: "low",
    confidence: 0,
    priority: "medium",
    owner: "Command desk",
    last_updated: "2026-10-31T00:00:00Z",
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
    items: [] as Array<{ id: string; site: string; metric: string; status: string; owner: string; detail: string; confidence: number }>,
  });
  const [siteResilienceBoard, setSiteResilienceBoard] = useState({
    title: "Site resilience board",
    status: "idle",
    summary: "Awaiting site resilience review.",
    metrics: [] as Array<{ label: string; value: string; delta: string; tone: string }>,
    items: [] as Array<{ id: string; site: string; risk_level: string; status: string; owner: string; coverage: number; detail: string }>,
  });
  const [incidentDrilldownBoard, setIncidentDrilldownBoard] = useState({
    title: "Incident drilldown board",
    status: "idle",
    summary: "Awaiting incident drilldown review.",
    metrics: [] as Array<{ label: string; value: string; delta: string; tone: string }>,
    entries: [] as Array<{ id: string; title: string; site: string; severity: string; status: string; owner: string; evidence: string[]; confidence: number }>,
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
    items: [] as Array<{ id: string; site: string; unit: string; owner: string; assigned_count: number; coverage: number; status: string; summary: string }>,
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
    items: [] as Array<{ id: string; area: string; owner: string; readiness: string; coverage: number; status: string; summary: string }>,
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
        const [overviewResponse, metricsResponse, healthResponse, fireResponse, weaponResponse, dispatchResponse, timelineResponse, briefingResponse, commandBoardResponse, escalationBoardResponse, responseAuditBoardResponse, siteResilienceBoardResponse, incidentDrilldownBoardResponse, responsePlaybookBoardResponse, shiftHandoffBoardResponse, resourceAllocationBoardResponse, complianceBoardResponse, executiveSummaryBoardResponse, operationalReadinessBoardResponse, afterActionReviewBoardResponse, emergencyDrillBoardResponse, communicationsBoardResponse, businessContinuityBoardResponse, projectCompletionBoardResponse] = await Promise.all([
          fetch("http://localhost:8000/api/v1/dashboard/overview"),
          fetch("http://localhost:8000/api/v1/analytics/crowd"),
          fetch("http://localhost:8000/api/v1/cameras/health"),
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

        if (!overviewResponse.ok || !metricsResponse.ok || !healthResponse.ok || !fireResponse.ok || !weaponResponse.ok || !dispatchResponse.ok || !timelineResponse.ok || !briefingResponse.ok || !commandBoardResponse.ok || !escalationBoardResponse.ok || !responseAuditBoardResponse.ok || !siteResilienceBoardResponse.ok || !incidentDrilldownBoardResponse.ok || !responsePlaybookBoardResponse.ok || !shiftHandoffBoardResponse.ok || !resourceAllocationBoardResponse.ok || !complianceBoardResponse.ok || !executiveSummaryBoardResponse.ok || !operationalReadinessBoardResponse.ok || !afterActionReviewBoardResponse.ok || !emergencyDrillBoardResponse.ok || !communicationsBoardResponse.ok || !businessContinuityBoardResponse.ok || !projectCompletionBoardResponse.ok) {
          throw new Error("API request failed");
        }

        const overviewData = await overviewResponse.json();
        const metricsData = await metricsResponse.json();
        const healthData = await healthResponse.json();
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
          setOverview(overviewData);
          setCrowdMetrics(metricsData);
          setCameraHealth(healthData);
          setThreatStatus({
            fire_smoke: { status: fireData.status, configured: fireData.configured },
            weapon: { status: weaponData.status, configured: weaponData.configured },
          });
          setDispatchPlan(dispatchData ?? []);
          setOperationsTimeline(timelineData ?? []);
          setOperationsBriefing(briefingData ?? { title: "Operations briefing", status: "idle", summary: "Awaiting operational brief.", risk_level: "low", confidence: 0, priority: "medium", owner: "Command desk", last_updated: "2026-10-31T00:00:00Z", recommendations: [], checklist: []});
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
          const workflowRequest = {
            site: overviewData.cameras?.[0]?.site ?? "Terminal A",
            camera_id: overviewData.cameras?.[0]?.id ?? 1,
            incident_title: overviewData.incidents?.[0]?.title ?? "Crowd anomaly assessment",
            crowd_density: metricsData.density ?? 0.61,
            occupancy: overviewData.cameras?.[0]?.occupancy ?? 178,
            camera_health: overviewData.camera_health ?? 96,
            active_threats: [
              ...(fireData?.configured ? ["fire_smoke"] : []),
              ...(weaponData?.configured ? ["weapon"] : []),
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
          setOverview(defaultOverview);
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
  }, [authReady, isAuthenticated, fetch, refreshIncidentQueue, refreshKnowledgeStatus, handleKnowledgeSearch]);

  const incidentSummary = useMemo(
    () =>
      overview.incidents.map((incident) => ({
        ...incident,
        label: incident.severity.toUpperCase(),
      })),
    [overview.incidents],
  );
  const selectedIncident =
    overview.incidents.find((incident) => incident.id === selectedIncidentId) ?? overview.incidents[0];

  if (!authReady) {
    return <main className="min-h-screen bg-[#020817] text-slate-50" />;
  }

  if (!isAuthenticated) {
    return (
      <main className="signin-shell flex min-h-screen items-center justify-center bg-[#020817] px-4 text-slate-50">
        <Card className="w-full max-w-md border-slate-800 bg-slate-950/90">
          <CardHeader>
            <CardTitle className="text-2xl">CrowdGuard AI</CardTitle>
            <CardDescription>Sign in to access the safety operations dashboard.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={handleLogin}>
              <label className="block space-y-2 text-sm text-slate-300">
                Username
                <input
                  autoComplete="username"
                  required
                  value={loginUsername}
                  onChange={(event) => setLoginUsername(event.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 outline-none focus:border-cyan-400"
                />
              </label>
              <label className="block space-y-2 text-sm text-slate-300">
                Password
                <input
                  autoComplete="current-password"
                  required
                  type="password"
                  value={loginPassword}
                  onChange={(event) => setLoginPassword(event.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 outline-none focus:border-cyan-400"
                />
              </label>
              {loginError ? <p role="alert" className="text-sm text-rose-300">{loginError}</p> : null}
              <Button className="w-full" type="submit" disabled={loginPending}>
                {loginPending ? "Signing in..." : "Sign in"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="dashboard-shell min-h-screen bg-[#020817] text-slate-50">
      <aside className="overview-sidebar">
        <a href="#overview" className="overview-brand">
          <span className="overview-brand-mark"><ShieldCheck className="h-5 w-5" /></span>
          <span><strong>CrowdGuard</strong><small>AI OPERATIONS</small></span>
        </a>
        <nav aria-label="Dashboard navigation" className="overview-nav">
          {[
            { label: "Dashboard", href: "#overview", icon: LayoutDashboard },
            { label: "Live monitoring", href: "#monitoring", icon: Video },
            { label: "Incidents", href: "#incidents", icon: Siren },
            { label: "AI agents", href: "#agents", icon: Bot },
            { label: "Analytics", href: "#analytics", icon: BarChart3 },
            { label: "Reports", href: "#workspace", icon: FileText },
            { label: "Knowledge base", href: "#workspace", icon: BookOpen },
            { label: "Settings", href: "#workspace", icon: Settings },
          ].map(({ label, href, icon: Icon }, index) => (
            <a key={label} href={href} className={`overview-nav-link${index === 0 ? " is-active" : ""}`}>
              <Icon className="h-4 w-4" />
              <span>{label}</span>
              {label === "Incidents" && overview.open_incidents > 0 ? (
                <span className="overview-nav-count">{overview.open_incidents}</span>
              ) : null}
            </a>
          ))}
        </nav>
        <div className="overview-sidebar-status">
          <span className={`overview-status-dot${loading ? " is-pending" : ""}`} />
          <span><strong>{loading ? "Syncing systems" : "System status"}</strong><small>{loading ? "Connecting to API" : "Connected to API"}</small></span>
        </div>
      </aside>

      <div className="overview-main">
        <div className="mx-auto max-w-[1600px] px-4 pb-10 sm:px-6 lg:px-8">
          <header className="mb-8 flex flex-col gap-4 border-b border-slate-800 pb-6 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.28em] text-cyan-400">CrowdGuard AI</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight">Security operations dashboard</h1>
            </div>
            <div className="flex items-center gap-3">
              <Button variant="secondary" className="gap-2">
                <ShieldCheck className="h-4 w-4" />
                Status: Stable
              </Button>
              <Button variant="outline" className="gap-2">
                <Activity className="h-4 w-4" />
                Live feed
              </Button>
              <Button variant="outline" onClick={handleLogout}>Sign out</Button>
            </div>
          </header>

          <div id="overview" className="space-y-5 pt-5">
            <section aria-label="Key safety metrics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {[
                { label: "Active cameras", value: overview.active_cameras, meta: `${overview.camera_health}% camera health`, icon: Camera, tone: "green" },
                { label: "People visible", value: crowdMetrics.current_visible_people.toLocaleString(), meta: `${crowdMetrics.unique_track_ids} tracked IDs`, icon: Users, tone: "blue" },
                { label: "Crowd density", value: crowdMetrics.density.toFixed(2), meta: crowdMetrics.potential_anomaly ? "Review recommended" : "Current estimate", icon: Activity, tone: crowdMetrics.potential_anomaly ? "amber" : "green" },
                { label: "Fire / smoke", value: threatStatus.fire_smoke.configured ? "Ready" : "Not configured", meta: threatStatus.fire_smoke.status.replaceAll("_", " "), icon: Flame, tone: threatStatus.fire_smoke.configured ? "green" : "slate" },
                { label: "Weapon detector", value: threatStatus.weapon.configured ? "Ready" : "Not configured", meta: threatStatus.weapon.status.replaceAll("_", " "), icon: Crosshair, tone: threatStatus.weapon.configured ? "green" : "slate" },
              ].map(({ label, value, meta, icon: Icon, tone }) => (
                <article key={label} className="overview-metric">
                  <span className={`overview-metric-icon tone-${tone}`}><Icon className="h-[18px] w-[18px]" /></span>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500">{label}</p>
                    <p className="mt-1 truncate text-lg font-bold leading-tight text-slate-900">{value}</p>
                    <p className="mt-1 truncate text-[11px] text-slate-500">{meta}</p>
                  </div>
                </article>
              ))}
            </section>

            <section className="grid gap-4 xl:grid-cols-[1.45fr_0.85fr_0.9fr]">
              <Card id="monitoring" className="overview-card overflow-hidden">
                <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
                  <div>
                    <CardTitle className="text-sm text-slate-900">Live monitoring</CardTitle>
                    <CardDescription className="mt-1">Camera availability and video analysis</CardDescription>
                  </div>
                  <span className="overview-live-badge"><Circle className="h-2 w-2 fill-current" /> {cameraHealth.length ? "SYSTEM READY" : "NO FEEDS"}</span>
                </CardHeader>
                <CardContent>
                  <label className="overview-video-placeholder">
                    <input type="file" accept="video/mp4,video/quicktime,video/x-msvideo,video/x-matroska,video/webm" className="sr-only" onChange={handleVideoUpload} />
                    <span className="overview-video-grid" aria-hidden="true" />
                    <span className="overview-video-content">
                      <span className="overview-video-icon"><Video className="h-6 w-6" /></span>
                      <strong>{uploading ? "Uploading video..." : "No live stream connected"}</strong>
                      <span>{uploadMessage ?? "Select a video clip to run model-backed analysis."}</span>
                      <span className="overview-upload-cta">{uploading ? "Please wait" : "Choose video"}</span>
                    </span>
                    <span className="overview-video-label"><Radio className="h-3 w-3" /> Preview unavailable</span>
                  </label>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {overview.cameras.slice(0, 2).map((camera) => (
                      <div key={camera.id} className="overview-camera-row">
                        <Camera className="h-4 w-4 text-slate-400" />
                        <span className="min-w-0 flex-1 truncate"><strong>{camera.name}</strong><small>{camera.site} · {camera.occupancy} people</small></span>
                        <span className={`overview-camera-state ${camera.status === "online" ? "state-online" : "state-warning"}`}>{camera.status}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="overview-card">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm text-slate-900">AI capabilities</CardTitle>
                  <CardDescription className="mt-1">Model and service readiness</CardDescription>
                </CardHeader>
                <CardContent className="space-y-1">
                  {[
                    { label: "Person detector", detail: "Crowd detection and tracking", ready: crowdMetrics.processing_mode !== "synthetic", icon: Users },
                    { label: "Fire / smoke", detail: "Specialized detector", ready: threatStatus.fire_smoke.configured, icon: Flame },
                    { label: "Weapon detector", detail: "Specialized detector", ready: threatStatus.weapon.configured, icon: Crosshair },
                    { label: "Knowledge base", detail: `${knowledgeStatus?.document_count ?? 0} indexed documents`, ready: Boolean(knowledgeStatus?.ready), icon: BookOpen },
                    { label: "Incident workflow", detail: workflowState.status.replaceAll("_", " "), ready: workflowState.status !== "idle", icon: Bot },
                  ].map(({ label, detail, ready, icon: Icon }) => (
                    <div key={label} className="overview-capability">
                      <span className={`overview-capability-icon ${ready ? "is-ready" : "is-unconfigured"}`}><Icon className="h-4 w-4" /></span>
                      <span className="min-w-0 flex-1"><strong>{label}</strong><small>{detail}</small></span>
                      <span className={`overview-capability-status ${ready ? "text-emerald-700" : "text-slate-400"}`}>{ready ? "Ready" : "Setup"}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card id="alerts" className="overview-card">
                <CardHeader className="flex flex-row items-center justify-between pb-3">
                  <div><CardTitle className="text-sm text-slate-900">Recent alerts</CardTitle><CardDescription className="mt-1">Incidents requiring attention</CardDescription></div>
                  <a href="#incidents" className="text-xs font-semibold text-emerald-700 hover:text-emerald-800">View all <ChevronRight className="inline h-3 w-3" /></a>
                </CardHeader>
                <CardContent className="space-y-2">
                  {incidentSummary.slice(0, 4).map((incident) => (
                    <button key={incident.id} type="button" onClick={() => setSelectedIncidentId(incident.id)} className="overview-alert w-full text-left">
                      <span className={`overview-alert-icon ${incident.severity === "high" ? "alert-high" : "alert-medium"}`}><AlertTriangle className="h-4 w-4" /></span>
                      <span className="min-w-0 flex-1"><strong>{incident.title}</strong><small>{incident.source} · {formatDisplayTime(incident.created_at)}</small></span>
                      <span className={`overview-severity ${incident.severity === "high" ? "severity-high" : "severity-medium"}`}>{incident.severity}</span>
                    </button>
                  ))}
                  {incidentSummary.length === 0 ? <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">No incidents to review.</p> : null}
                </CardContent>
              </Card>
            </section>

            <section id="analytics" className="grid gap-4 xl:grid-cols-[1.45fr_0.85fr]">
              <Card className="overview-card">
                <CardHeader className="flex flex-row items-start justify-between pb-1">
                  <div><CardTitle className="text-sm text-slate-900">Crowd density</CardTitle><CardDescription className="mt-1">Illustrative profile · normalized density</CardDescription></div>
                  <span className={`overview-density-pill ${crowdMetrics.potential_anomaly ? "is-warning" : ""}`}>{crowdMetrics.density.toFixed(2)} {crowdMetrics.potential_anomaly ? "Review" : "Current"}</span>
                </CardHeader>
                <CardContent className="h-56 pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={occupancyTrend}>
                      <defs><linearGradient id="overviewDensityFill" x1="0" x2="0" y1="0" y2="1"><stop offset="5%" stopColor="#22a447" stopOpacity={0.28} /><stop offset="95%" stopColor="#22a447" stopOpacity={0.02} /></linearGradient></defs>
                      <CartesianGrid stroke="#e8edf2" vertical={false} />
                      <XAxis dataKey="time" stroke="#94a3b8" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} />
                      <YAxis stroke="#94a3b8" tickLine={false} axisLine={false} domain={[0, 1]} tick={{ fontSize: 10 }} width={28} />
                      <Tooltip contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, fontSize: 12 }} />
                      <Area type="monotone" dataKey="density" stroke="#249b43" fill="url(#overviewDensityFill)" strokeWidth={2.5} dot={{ r: 2, fill: "#249b43" }} activeDot={{ r: 4 }} animationDuration={1100} />
                    </AreaChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card className="overview-card">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-slate-900">Detection summary</CardTitle>
                  <CardDescription className="mt-1">Current session · observed signals</CardDescription>
                </CardHeader>
                <CardContent className="flex h-56 flex-col justify-center gap-4">
                  <div className="flex items-center gap-5">
                    <div className="overview-donut"><div><strong>{crowdMetrics.current_visible_people}</strong><small>people</small></div></div>
                    <div className="min-w-0 flex-1 space-y-3">
                      {[
                        { label: "Tracked people", value: crowdMetrics.current_visible_people, color: "bg-emerald-500" },
                        { label: "Fire / smoke", value: threatStatus.fire_smoke.configured ? "Model ready" : "Not configured", color: "bg-orange-400" },
                        { label: "Weapon", value: threatStatus.weapon.configured ? "Model ready" : "Not configured", color: "bg-violet-500" },
                      ].map((item) => (
                        <div key={item.label} className="flex items-center gap-2 text-xs">
                          <span className={`h-2 w-2 shrink-0 rounded-full ${item.color}`} />
                          <span className="flex-1 text-slate-600">{item.label}</span>
                          <strong className="text-slate-800">{item.value}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                  <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
                    Counts are model-backed only when a validated detector is configured. This view does not represent live camera monitoring.
                  </p>
                </CardContent>
              </Card>
            </section>

            <section className="grid gap-4 xl:grid-cols-[1.1fr_1.1fr_0.9fr]">
              <Card id="incidents" className="overview-card">
                <CardHeader className="flex flex-row items-center justify-between pb-3">
                  <div><CardTitle className="text-sm text-slate-900">Incident queue</CardTitle><CardDescription className="mt-1">Evidence-backed items for review</CardDescription></div>
                  <span className="overview-count-badge">{overview.open_incidents} open</span>
                </CardHeader>
                <CardContent className="space-y-2">
                  {incidentSummary.slice(0, 5).map((incident) => (
                    <button key={incident.id} type="button" onClick={() => setSelectedIncidentId(incident.id)} className={`overview-incident-row w-full text-left${selectedIncident?.id === incident.id ? " is-selected" : ""}`}>
                      <span className={`overview-alert-icon ${incident.severity === "high" ? "alert-high" : "alert-medium"}`}><Siren className="h-4 w-4" /></span>
                      <span className="min-w-0 flex-1"><strong>{incident.title}</strong><small>{formatDisplayTime(incident.created_at)} · {incident.source}</small></span>
                      <span className={`overview-severity ${incident.severity === "high" ? "severity-high" : "severity-medium"}`}>{incident.status.replaceAll("_", " ")}</span>
                    </button>
                  ))}
                  {incidentSummary.length === 0 ? <p className="py-6 text-center text-xs text-slate-500">Incident queue is clear.</p> : null}
                </CardContent>
              </Card>

              <Card className="overview-card">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm text-slate-900">Incident detail</CardTitle>
                  <CardDescription className="mt-1">Select an alert to review its status</CardDescription>
                </CardHeader>
                <CardContent>
                  {selectedIncident ? (
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div><p className="font-semibold text-slate-900">{selectedIncident.title}</p><p className="mt-1 text-xs text-slate-500">{selectedIncident.source} · {formatDisplayTime(selectedIncident.created_at)}</p></div>
                        <span className={`overview-severity ${selectedIncident.severity === "high" ? "severity-high" : "severity-medium"}`}>{selectedIncident.severity}</span>
                      </div>
                      <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">Recommended review</p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">Verify the source evidence and confirm response actions with the operations team before escalation.</p>
                        <p className="mt-2 text-[11px] text-slate-500">Current status: <strong className="text-slate-700">{selectedIncident.status.replaceAll("_", " ")}</strong></p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" onClick={() => advanceIncidentStatus(selectedIncident.id, "under_review")} className="bg-emerald-600 text-white hover:bg-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> Mark in review</Button>
                        <Button size="sm" variant="outline" onClick={() => advanceIncidentStatus(selectedIncident.id, "resolved")} className="border-slate-200 bg-white text-slate-700">Resolve</Button>
                      </div>
                    </div>
                  ) : <p className="py-8 text-center text-xs text-slate-500">Select an incident to see details.</p>}
                </CardContent>
              </Card>

              <Card id="agents" className="overview-card">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm text-slate-900">AI agents & workflow</CardTitle>
                  <CardDescription className="mt-1">Review pipeline readiness</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {[
                    { label: "Video intake", detail: "Upload and queue", ready: true, icon: Video },
                    { label: "Crowd analytics", detail: crowdMetrics.processing_mode === "synthetic" ? "Demo observations" : "Model-backed", ready: crowdMetrics.processing_mode !== "synthetic", icon: Users },
                    { label: "Risk review", detail: workflowState.status.replaceAll("_", " "), ready: workflowState.status !== "idle", icon: AlertTriangle },
                    { label: "Knowledge retrieval", detail: knowledgeStatus?.ready ? "Indexed sources available" : "No indexed sources", ready: Boolean(knowledgeStatus?.ready), icon: BookOpen },
                  ].map(({ label, detail, ready, icon: Icon }, index, items) => (
                    <div key={label} className="relative flex items-center gap-3 rounded-xl border border-slate-100 bg-white p-2.5">
                      <span className={`overview-flow-icon ${ready ? "is-ready" : "is-pending"}`}><Icon className="h-4 w-4" /></span>
                      <span className="min-w-0 flex-1"><strong className="block text-xs text-slate-800">{label}</strong><small className="block truncate text-[10px] text-slate-500">{detail}</small></span>
                      <span className={`h-2 w-2 rounded-full ${ready ? "bg-emerald-500" : "bg-slate-300"}`} title={ready ? "Ready" : "Setup required"} />
                      {index < items.length - 1 ? <span className="overview-flow-connector" aria-hidden="true" /> : null}
                    </div>
                  ))}
                  <a href="#workspace" className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-emerald-700">Open full workflow <ChevronRight className="h-3 w-3" /></a>
                </CardContent>
              </Card>
            </section>
          </div>

          <details id="workspace" className="overview-workspace" open>
            <summary><span><Activity className="h-4 w-4" /> Detailed operations workspace</span><span className="overview-workspace-hint">Upload tools, system health, dispatch, reports and workflow boards</span></summary>

        <section className="mb-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Active cameras", value: overview.active_cameras, hint: "Operational", icon: Camera, tone: "cyan" },
            { label: "Visible people", value: crowdMetrics.current_visible_people, hint: "Current session", icon: Users, tone: "violet" },
            { label: "Avg. occupancy", value: `${crowdMetrics.density.toFixed(2)}`, hint: "Density index", icon: Activity, tone: "amber" },
            { label: "Open incidents", value: overview.open_incidents, hint: "Requires review", icon: AlertTriangle, tone: "rose" },
          ].map(({ label, value, hint, icon: Icon, tone }) => (
            <Card key={label} className="border-slate-800 bg-slate-950/80">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                <CardTitle className="text-sm font-medium text-slate-300">{label}</CardTitle>
                <div className={`rounded-lg p-2 ${tone === "cyan" ? "bg-cyan-500/10 text-cyan-300" : tone === "violet" ? "bg-violet-500/10 text-violet-300" : tone === "amber" ? "bg-amber-500/10 text-amber-300" : "bg-rose-500/10 text-rose-300"}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="mb-2 text-3xl font-semibold">{value}</div>
                <p className="text-sm text-slate-400">{hint}</p>
              </CardContent>
            </Card>
          ))}
        </section>

        <section className="mb-8 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Video intake</CardTitle>
              <CardDescription>Upload a crowd video for background processing</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-900/70 p-6 text-center text-slate-300 hover:border-cyan-400/60">
                <input type="file" accept="video/mp4,video/quicktime,video/x-msvideo,video/x-matroska,video/webm" className="hidden" onChange={handleVideoUpload} />
                <span className="mb-2 text-lg font-medium">{uploading ? "Uploading..." : "Select a video file"}</span>
                <span className="text-sm text-slate-400">Supported: MP4, MOV, AVI, MKV, WEBM</span>
              </label>
              {uploadMessage ? (
                <div className="rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-slate-200">
                  {uploadMessage}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Safety knowledge base</CardTitle>
              <CardDescription>Search local policy and guidance references</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <input
                  value={knowledgeQuery}
                  onChange={(event) => setKnowledgeQuery(event.target.value)}
                  placeholder="Search safety guidance..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none ring-0 placeholder:text-slate-500 focus:border-cyan-400"
                />
                <Button type="button" onClick={() => handleKnowledgeSearch(knowledgeQuery)} disabled={knowledgeLoading} className="shrink-0">
                  {knowledgeLoading ? "Searching..." : "Search"}
                </Button>
              </div>
              <div className="flex items-center justify-between text-xs uppercase tracking-[0.2em] text-slate-400">
                <span>Indexed docs</span>
                <span>{knowledgeStatus ? `${knowledgeStatus.document_count}` : "0"}</span>
              </div>
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-slate-700 bg-slate-900/70 p-3 text-sm text-slate-300 hover:border-cyan-400/60">
                <span>Upload policy document</span>
                <input type="file" accept=".txt,.md,.pdf,.docx" className="hidden" onChange={handleKnowledgeUpload} />
              </label>
              {knowledgeUploadMessage ? (
                <div className="rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-xs text-slate-200">
                  {knowledgeUploadMessage}
                </div>
              ) : null}
              <div className="space-y-3">
                {knowledgeResults.length > 0 ? (
                  knowledgeResults.map((result) => (
                    <div key={result.chunk_id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                      <div className="mb-1 flex items-center justify-between gap-3 text-xs text-slate-400">
                        <span>{result.document_name}</span>
                        <span>{result.score.toFixed(3)}</span>
                      </div>
                      <p className="text-sm text-slate-100">{result.excerpt}</p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-sm text-slate-400">
                    No matches yet. Try a crowd safety or escalation query.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Processing status</CardTitle>
              <CardDescription>Model readiness and queue health</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-slate-300">
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                <div className="mb-2 flex justify-between">
                  <span>YOLO detector</span>
                  <span className="text-cyan-300">{crowdMetrics.processing_mode === "synthetic" ? "Demo mode" : "Configured"}</span>
                </div>
                <p className="text-slate-400">{crowdMetrics.processing_mode === "synthetic" ? "Synthetic observations are being used until a trained YOLO model is added." : "Trained detector configured and ready for video inference."}</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                <div className="mb-2 flex justify-between">
                  <span>Fire / smoke</span>
                  <span className={threatStatus.fire_smoke.configured ? "text-amber-300" : "text-slate-400"}>{threatStatus.fire_smoke.status}</span>
                </div>
                <p className="text-slate-400">{threatStatus.fire_smoke.configured ? "Detection model configured; confidence threshold enforced." : "No compatible fire/smoke weights configured yet."}</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                <div className="mb-2 flex justify-between">
                  <span>Weapon detector</span>
                  <span className={threatStatus.weapon.configured ? "text-rose-300" : "text-slate-400"}>{threatStatus.weapon.status}</span>
                </div>
                <p className="text-slate-400">{threatStatus.weapon.configured ? "Specialized threat detector enabled and validated." : "Disabled until a compatible model and validation workflow are configured."}</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                <div className="mb-2 flex justify-between">
                  <span>Camera health</span>
                  <span className="text-amber-300">{cameraHealth[0]?.status || "Healthy"}</span>
                </div>
                <p className="text-slate-400">{cameraHealth[0]?.notes || "Stream is within the expected arrival-time margin."}</p>
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Crowd density trend</CardTitle>
                <CardDescription>Current occupancy vs. hourly signal</CardDescription>
              </div>
              <div className={`inline-flex items-center gap-2 rounded-full px-2 py-1 text-xs font-medium ${crowdMetrics.potential_anomaly ? "bg-rose-500/10 text-rose-300" : "bg-emerald-500/10 text-emerald-300"}`}>
                <ArrowUpRight className="h-3.5 w-3.5" />
                {crowdMetrics.potential_anomaly ? "Potential anomaly" : "Stable flow"}
              </div>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={occupancyTrend}>
                  <defs>
                    <linearGradient id="densityFill" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.8} />
                      <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#1e293b" vertical={false} />
                  <XAxis dataKey="time" stroke="#94a3b8" tickLine={false} axisLine={false} />
                  <YAxis stroke="#94a3b8" tickLine={false} axisLine={false} domain={[0, 1]} />
                  <Tooltip
                    contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }}
                    labelStyle={{ color: "#e2e8f0" }}
                  />
                  <Area type="monotone" dataKey="density" stroke="#22d3ee" fill="url(#densityFill)" strokeWidth={3} animationDuration={1200} />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Zone load</CardTitle>
              <CardDescription>Relative crowd pressure by section</CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={zoneLoad}>
                  <CartesianGrid stroke="#1e293b" vertical={false} />
                  <XAxis dataKey="name" stroke="#94a3b8" tickLine={false} axisLine={false} />
                  <YAxis stroke="#94a3b8" tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }}
                    labelStyle={{ color: "#e2e8f0" }}
                  />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]} fill="#f59e0b" animationDuration={1000} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Incident queue</CardTitle>
              <CardDescription>Evidence-backed work items requiring review</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {incidentSummary.map((incident) => (
                <div key={incident.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-slate-50">{incident.title}</p>
                      <p className="mt-1 text-xs text-slate-400">{incident.source} • {formatDisplayTime(incident.created_at)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${incident.severity === "high" ? "bg-rose-500/10 text-rose-300" : "bg-amber-500/10 text-amber-300"}`}>
                        {incident.severity}
                      </span>
                      <span className="text-xs uppercase tracking-[0.2em] text-slate-400">{incident.status}</span>
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button type="button" onClick={() => advanceIncidentStatus(incident.id, "under_review")} className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.2em] text-slate-200 hover:border-cyan-400/60">
                      Review
                    </button>
                    <button type="button" onClick={() => advanceIncidentStatus(incident.id, "resolved")} className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.2em] text-slate-200 hover:border-emerald-400/60">
                      Resolve
                    </button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>System health</CardTitle>
              <CardDescription>Camera availability and processing status</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {overview.cameras.map((camera) => (
                <div key={camera.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="font-medium text-slate-50">{camera.name}</p>
                    <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${camera.status === "online" ? "bg-emerald-500/10 text-emerald-300" : "bg-amber-500/10 text-amber-300"}`}>
                      {camera.status}
                    </span>
                  </div>
                  <div className="mb-2 flex items-center justify-between text-sm text-slate-300">
                    <span>{camera.site}</span>
                    <span>{camera.occupancy} people</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                    <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400" style={{ width: `${camera.health_score}%` }} />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Dispatch coordination</CardTitle>
              <CardDescription>Recommended response actions for the current crowd-safety window</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 lg:grid-cols-3">
              {dispatchPlan.length > 0 ? (
                dispatchPlan.map((action) => (
                  <div key={action.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-100">{action.team}</p>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${action.priority === "high" ? "bg-rose-500/10 text-rose-300" : action.priority === "medium" ? "bg-amber-500/10 text-amber-300" : "bg-emerald-500/10 text-emerald-300"}`}>
                        {action.priority}
                      </span>
                    </div>
                    <p className="text-sm text-slate-200">{action.task}</p>
                    <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                      <span>{action.status}</span>
                      <span>{action.eta_minutes} min</span>
                    </div>
                    <p className="mt-3 text-xs text-slate-300">{action.summary}</p>
                    <div className="mt-3 text-[10px] uppercase tracking-[0.2em] text-cyan-300">{action.channel}</div>
                  </div>
                ))
              ) : (
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 text-sm text-slate-400">
                  Dispatch plan is currently waiting for the latest incident snapshot.
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        <section className="mb-8 grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Operations briefing</CardTitle>
              <CardDescription>{operationsBriefing.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-cyan-500/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-300">{operationsBriefing.status}</span>
                <span className="text-xs text-slate-400">Updated {formatDisplayTime(operationsBriefing.last_updated)}</span>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Risk posture</p>
                <h3 className="mt-2 text-xl font-semibold text-slate-50">{operationsBriefing.risk_level.toUpperCase()} risk</h3>
              </div>
              <p className="text-sm text-slate-300">{operationsBriefing.summary}</p>
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="text-slate-400">Priority owner</span>
                  <span className="text-slate-200">{operationsBriefing.owner}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-400">Confidence</span>
                  <span className="text-slate-200">{operationsBriefing.confidence.toFixed(2)}</span>
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Recommended actions</p>
                {operationsBriefing.recommendations.length > 0 ? (
                  operationsBriefing.recommendations.map((recommendation, index) => (
                    <div key={`${recommendation}-${index}`} className="rounded-lg border border-slate-800 bg-slate-900/80 p-3 text-sm text-slate-300">
                      {recommendation}
                    </div>
                  ))
                ) : (
                  <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-3 text-sm text-slate-400">No briefing actions queued yet.</div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Command board</CardTitle>
              <CardDescription>Key operational signals and current control status</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {commandBoard.metrics.map((metric) => (
                  <div key={metric.label} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{metric.label}</p>
                    <p className="mt-2 text-xl font-semibold text-slate-50">{metric.value}</p>
                    <p className={`mt-1 text-xs ${metric.tone === "amber" ? "text-amber-300" : metric.tone === "cyan" ? "text-cyan-300" : metric.tone === "emerald" ? "text-emerald-300" : "text-violet-300"}`}>
                      {metric.trend}
                    </p>
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                {commandBoard.statuses.map((item) => (
                  <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-slate-100">{item.title}</p>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${item.priority === "high" ? "bg-rose-500/10 text-rose-300" : item.priority === "medium" ? "bg-amber-500/10 text-amber-300" : "bg-emerald-500/10 text-emerald-300"}`}>
                        {item.priority}
                      </span>
                    </div>
                    <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                      <span>{item.owner}</span>
                      <span>{item.eta_minutes ? `${item.eta_minutes} min` : "On demand"}</span>
                    </div>
                    <p className="text-sm text-slate-300">{item.summary}</p>
                    <div className="mt-2 text-[10px] uppercase tracking-[0.2em] text-cyan-300">{item.status}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Escalation board</CardTitle>
              <CardDescription>{escalationBoard.title}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 lg:grid-cols-3">
              {escalationBoard.escalations.length > 0 ? (
                escalationBoard.escalations.map((item) => (
                  <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-100">{item.site}</p>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${item.severity === "high" ? "bg-rose-500/10 text-rose-300" : item.severity === "medium" ? "bg-amber-500/10 text-amber-300" : "bg-emerald-500/10 text-emerald-300"}`}>
                        {item.severity}
                      </span>
                    </div>
                    <p className="text-base font-medium text-slate-50">{item.action}</p>
                    <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                      <span>{item.owner}</span>
                      <span>{item.eta_minutes ? `${item.eta_minutes} min` : "On demand"}</span>
                    </div>
                    <div className="mt-3 space-y-2">
                      {item.evidence.map((evidenceLine, index) => (
                        <div key={`${item.id}-${index}`} className="rounded-lg border border-slate-800 bg-slate-950/80 p-2 text-xs text-slate-300">
                          {evidenceLine}
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 text-[10px] uppercase tracking-[0.2em] text-cyan-300">{item.status}</div>
                  </div>
                ))
              ) : (
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 text-sm text-slate-400">
                  Escalation board is waiting for the next operational review.
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Response audit</CardTitle>
              <CardDescription>{responseAuditBoard.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {responseAuditBoard.metrics.map((metric) => (
                  <div key={metric.label} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{metric.label}</p>
                    <p className="mt-2 text-xl font-semibold text-slate-50">{metric.value}</p>
                    <p className={`mt-1 text-xs ${metric.tone === "emerald" ? "text-emerald-300" : metric.tone === "cyan" ? "text-cyan-300" : metric.tone === "violet" ? "text-violet-300" : "text-amber-300"}`}>
                      {metric.delta}
                    </p>
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                {responseAuditBoard.items.map((item) => (
                  <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-slate-100">{item.site}</p>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{item.metric}</p>
                      </div>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${item.status === "compliant" ? "bg-emerald-500/10 text-emerald-300" : item.status === "monitoring" ? "bg-amber-500/10 text-amber-300" : "bg-rose-500/10 text-rose-300"}`}>
                        {item.status}
                      </span>
                    </div>
                    <p className="text-sm text-slate-300">{item.detail}</p>
                    <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                      <span>{item.owner}</span>
                      <span>Confidence {item.confidence.toFixed(2)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Site resilience</CardTitle>
              <CardDescription>{siteResilienceBoard.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {siteResilienceBoard.metrics.map((metric) => (
                  <div key={metric.label} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{metric.label}</p>
                    <p className="mt-2 text-xl font-semibold text-slate-50">{metric.value}</p>
                    <p className={`mt-1 text-xs ${metric.tone === "emerald" ? "text-emerald-300" : metric.tone === "cyan" ? "text-cyan-300" : metric.tone === "violet" ? "text-violet-300" : "text-amber-300"}`}>
                      {metric.delta}
                    </p>
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                {siteResilienceBoard.items.map((item) => (
                  <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-slate-100">{item.site}</p>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{item.risk_level} risk</p>
                      </div>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${item.status === "stable" ? "bg-emerald-500/10 text-emerald-300" : item.status === "ready" ? "bg-cyan-500/10 text-cyan-300" : item.status === "contingent" ? "bg-amber-500/10 text-amber-300" : "bg-rose-500/10 text-rose-300"}`}>
                        {item.status}
                      </span>
                    </div>
                    <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                      <span>{item.owner}</span>
                      <span>{item.coverage}% coverage</span>
                    </div>
                    <p className="text-sm text-slate-300">{item.detail}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Incident drilldown</CardTitle>
              <CardDescription>{incidentDrilldownBoard.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {incidentDrilldownBoard.metrics.map((metric) => (
                  <div key={metric.label} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{metric.label}</p>
                    <p className="mt-2 text-xl font-semibold text-slate-50">{metric.value}</p>
                    <p className={`mt-1 text-xs ${metric.tone === "emerald" ? "text-emerald-300" : metric.tone === "cyan" ? "text-cyan-300" : metric.tone === "violet" ? "text-violet-300" : "text-amber-300"}`}>
                      {metric.delta}
                    </p>
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                {incidentDrilldownBoard.entries.map((entry) => (
                  <div key={entry.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-slate-100">{entry.title}</p>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{entry.site}</p>
                      </div>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${entry.severity === "high" ? "bg-rose-500/10 text-rose-300" : entry.severity === "medium" ? "bg-amber-500/10 text-amber-300" : "bg-emerald-500/10 text-emerald-300"}`}>
                        {entry.severity}
                      </span>
                    </div>
                    <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                      <span>{entry.owner}</span>
                      <span>{entry.status}</span>
                    </div>
                    <div className="space-y-2">
                      {entry.evidence.map((evidenceLine, index) => (
                        <div key={`${entry.id}-${index}`} className="rounded-lg border border-slate-800 bg-slate-950/80 p-2 text-xs text-slate-300">
                          {evidenceLine}
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 text-[10px] uppercase tracking-[0.2em] text-cyan-300">Confidence {entry.confidence.toFixed(2)}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Response playbook</CardTitle>
              <CardDescription>{responsePlaybookBoard.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {responsePlaybookBoard.items.length > 0 ? (
                responsePlaybookBoard.items.map((item) => (
                  <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-slate-100">{item.title}</p>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{item.trigger}</p>
                      </div>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${item.priority === "high" ? "bg-rose-500/10 text-rose-300" : item.priority === "medium" ? "bg-amber-500/10 text-amber-300" : "bg-emerald-500/10 text-emerald-300"}`}>
                        {item.priority}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {item.steps.map((step) => (
                        <div key={step.id} className="rounded-lg border border-slate-800 bg-slate-950/80 p-3">
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <p className="text-sm font-medium text-slate-100">{step.name}</p>
                            <span className="rounded-full bg-cyan-500/10 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.2em] text-cyan-300">{step.status}</span>
                          </div>
                          <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-[0.2em] text-slate-400">
                            <span>{step.owner}</span>
                            <span>{step.duration_minutes} min</span>
                          </div>
                          <p className="text-sm text-slate-300">{step.summary}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 text-sm text-slate-400">
                  The response playbook is waiting for the next active incident pattern.
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Shift handoff</CardTitle>
              <CardDescription>{shiftHandoffBoard.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {shiftHandoffBoard.metrics.length > 0 ? (
                  shiftHandoffBoard.metrics.map((metric) => (
                    <div key={metric.label} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{metric.label}</p>
                      <p className="mt-2 text-xl font-semibold text-slate-50">{metric.value}</p>
                      <p className={`mt-1 text-xs ${metric.tone === "emerald" ? "text-emerald-300" : metric.tone === "cyan" ? "text-cyan-300" : metric.tone === "violet" ? "text-violet-300" : "text-amber-300"}`}>
                        {metric.delta}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-sm text-slate-400 sm:col-span-2 xl:col-span-4">
                    Shift handoff board is waiting for incoming shift updates.
                  </div>
                )}
              </div>
              <div className="space-y-3">
                {shiftHandoffBoard.items.length > 0 ? (
                  shiftHandoffBoard.items.map((item) => (
                    <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-slate-100">{item.mode}</p>
                          <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{item.from_shift} → {item.to_shift}</p>
                        </div>
                        <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${item.status === "ready" ? "bg-emerald-500/10 text-emerald-300" : item.status === "pending" ? "bg-amber-500/10 text-amber-300" : "bg-cyan-500/10 text-cyan-300"}`}>
                          {item.status}
                        </span>
                      </div>
                      <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                        <span>{item.owner}</span>
                        <span>{item.handoff_window}</span>
                      </div>
                      <p className="text-sm text-slate-300">{item.summary}</p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 text-sm text-slate-400">
                    No shift handoff notes are queued for the next operational transition.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Resource allocation</CardTitle>
              <CardDescription>{resourceAllocationBoard.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {resourceAllocationBoard.metrics.length > 0 ? (
                  resourceAllocationBoard.metrics.map((metric) => (
                    <div key={metric.label} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{metric.label}</p>
                      <p className="mt-2 text-xl font-semibold text-slate-50">{metric.value}</p>
                      <p className={`mt-1 text-xs ${metric.tone === "emerald" ? "text-emerald-300" : metric.tone === "cyan" ? "text-cyan-300" : metric.tone === "violet" ? "text-violet-300" : "text-amber-300"}`}>
                        {metric.delta}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-sm text-slate-400 sm:col-span-2 xl:col-span-4">
                    Resource allocation data is waiting for the next staffing review.
                  </div>
                )}
              </div>
              <div className="grid gap-3 lg:grid-cols-3">
                {resourceAllocationBoard.items.length > 0 ? (
                  resourceAllocationBoard.items.map((item) => (
                    <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-slate-100">{item.unit}</p>
                        <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${item.status === "ready" ? "bg-emerald-500/10 text-emerald-300" : item.status === "balanced" ? "bg-cyan-500/10 text-cyan-300" : "bg-amber-500/10 text-amber-300"}`}>
                          {item.status}
                        </span>
                      </div>
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-400">{item.site}</p>
                      <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                        <span>{item.owner}</span>
                        <span>{item.assigned_count} assigned</span>
                      </div>
                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800">
                        <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400" style={{ width: `${item.coverage}%` }} />
                      </div>
                      <p className="mt-3 text-sm text-slate-300">{item.summary}</p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 text-sm text-slate-400 lg:col-span-3">
                    No resource allocation summary is available yet.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Compliance</CardTitle>
              <CardDescription>{complianceBoard.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {complianceBoard.metrics.map((metric) => (
                  <div key={metric.label} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{metric.label}</p>
                    <p className="mt-2 text-xl font-semibold text-slate-50">{metric.value}</p>
                    <p className={`mt-1 text-xs ${metric.tone === "emerald" ? "text-emerald-300" : metric.tone === "cyan" ? "text-cyan-300" : metric.tone === "violet" ? "text-violet-300" : "text-amber-300"}`}>
                      {metric.delta}
                    </p>
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                {complianceBoard.items.map((item) => (
                  <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-slate-100">{item.area}</p>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{item.policy}</p>
                      </div>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${item.status === "pass" ? "bg-emerald-500/10 text-emerald-300" : item.status === "monitor" ? "bg-amber-500/10 text-amber-300" : "bg-cyan-500/10 text-cyan-300"}`}>
                        {item.status}
                      </span>
                    </div>
                    <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                      <span>{item.owner}</span>
                      <span>Confidence {item.confidence.toFixed(2)}</span>
                    </div>
                    <p className="text-sm text-slate-300">{item.detail}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Executive summary</CardTitle>
              <CardDescription>{executiveSummaryBoard.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {executiveSummaryBoard.metrics.map((metric) => (
                  <div key={metric.label} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{metric.label}</p>
                    <p className="mt-2 text-xl font-semibold text-slate-50">{metric.value}</p>
                    <p className={`mt-1 text-xs ${metric.tone === "emerald" ? "text-emerald-300" : metric.tone === "cyan" ? "text-cyan-300" : metric.tone === "violet" ? "text-violet-300" : "text-amber-300"}`}>
                      {metric.delta}
                    </p>
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                {executiveSummaryBoard.alerts.map((alert) => (
                  <div key={alert.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-slate-100">{alert.title}</p>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${alert.severity === "medium" ? "bg-amber-500/10 text-amber-300" : alert.severity === "low" ? "bg-emerald-500/10 text-emerald-300" : "bg-cyan-500/10 text-cyan-300"}`}>
                        {alert.severity}
                      </span>
                    </div>
                    <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                      <span>{alert.owner}</span>
                    </div>
                    <p className="text-sm text-slate-300">{alert.detail}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Operational readiness</CardTitle>
              <CardDescription>{operationalReadinessBoard.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {operationalReadinessBoard.metrics.length > 0 ? (
                  operationalReadinessBoard.metrics.map((metric) => (
                    <div key={metric.label} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{metric.label}</p>
                      <p className="mt-2 text-xl font-semibold text-slate-50">{metric.value}</p>
                      <p className={`mt-1 text-xs ${metric.tone === "emerald" ? "text-emerald-300" : metric.tone === "cyan" ? "text-cyan-300" : metric.tone === "violet" ? "text-violet-300" : "text-amber-300"}`}>
                        {metric.delta}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-sm text-slate-400 sm:col-span-2 xl:col-span-4">
                    Operational readiness data is waiting for the next shift checkpoint.
                  </div>
                )}
              </div>
              <div className="grid gap-3 lg:grid-cols-3">
                {operationalReadinessBoard.items.length > 0 ? (
                  operationalReadinessBoard.items.map((item) => (
                    <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-slate-100">{item.area}</p>
                        <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${item.status === "ready" ? "bg-emerald-500/10 text-emerald-300" : item.status === "stable" ? "bg-cyan-500/10 text-cyan-300" : "bg-amber-500/10 text-amber-300"}`}>
                          {item.status}
                        </span>
                      </div>
                      <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                        <span>{item.owner}</span>
                        <span>{item.readiness}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                        <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400" style={{ width: `${item.coverage}%` }} />
                      </div>
                      <p className="mt-3 text-sm text-slate-300">{item.summary}</p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 text-sm text-slate-400 lg:col-span-3">
                    No readiness check is queued for the next operational window.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>After-action review</CardTitle>
              <CardDescription>{afterActionReviewBoard.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {afterActionReviewBoard.metrics.length > 0 ? (
                  afterActionReviewBoard.metrics.map((metric) => (
                    <div key={metric.label} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{metric.label}</p>
                      <p className="mt-2 text-xl font-semibold text-slate-50">{metric.value}</p>
                      <p className={`mt-1 text-xs ${metric.tone === "emerald" ? "text-emerald-300" : metric.tone === "cyan" ? "text-cyan-300" : metric.tone === "violet" ? "text-violet-300" : "text-amber-300"}`}>
                        {metric.delta}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-sm text-slate-400 sm:col-span-2 xl:col-span-4">
                    After-action review data is waiting for the next post-incident assessment.
                  </div>
                )}
              </div>
              <div className="space-y-3">
                {afterActionReviewBoard.items.length > 0 ? (
                  afterActionReviewBoard.items.map((item) => (
                    <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-slate-100">{item.phase}</p>
                          <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{item.owner}</p>
                        </div>
                        <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${item.status === "complete" ? "bg-emerald-500/10 text-emerald-300" : item.status === "monitoring" ? "bg-amber-500/10 text-amber-300" : "bg-cyan-500/10 text-cyan-300"}`}>
                          {item.status}
                        </span>
                      </div>
                      <div className="mb-3 h-2 overflow-hidden rounded-full bg-slate-800">
                        <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400" style={{ width: `${item.completion}%` }} />
                      </div>
                      <p className="text-sm text-slate-300">{item.summary}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {item.lessons.map((lesson) => (
                          <span key={`${item.id}-${lesson}`} className="rounded-full border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] uppercase tracking-[0.12em] text-slate-300">
                            {lesson}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 text-sm text-slate-400">
                    No after-action review items are available yet.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Emergency drill board</CardTitle>
              <CardDescription>{emergencyDrillBoard.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {emergencyDrillBoard.metrics.length > 0 ? (
                  emergencyDrillBoard.metrics.map((metric) => (
                    <div key={metric.label} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{metric.label}</p>
                      <p className="mt-2 text-xl font-semibold text-slate-50">{metric.value}</p>
                      <p className={`mt-1 text-xs ${metric.tone === "emerald" ? "text-emerald-300" : metric.tone === "cyan" ? "text-cyan-300" : metric.tone === "violet" ? "text-violet-300" : "text-amber-300"}`}>
                        {metric.delta}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-sm text-slate-400 sm:col-span-2 xl:col-span-4">
                    Emergency drill data is waiting for the next preparedness exercise.
                  </div>
                )}
              </div>
              <div className="space-y-3">
                {emergencyDrillBoard.items.length > 0 ? (
                  emergencyDrillBoard.items.map((item) => (
                    <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-slate-100">{item.scenario}</p>
                          <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{item.area} • {item.owner}</p>
                        </div>
                        <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${item.status === "complete" ? "bg-emerald-500/10 text-emerald-300" : item.status === "ready" ? "bg-cyan-500/10 text-cyan-300" : "bg-amber-500/10 text-amber-300"}`}>
                          {item.status}
                        </span>
                      </div>
                      <div className="mb-3 h-2 overflow-hidden rounded-full bg-slate-800">
                        <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400" style={{ width: `${item.completion}%` }} />
                      </div>
                      <p className="text-sm text-slate-300">{item.summary}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {item.objectives.map((objective) => (
                          <span key={`${item.id}-${objective}`} className="rounded-full border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] uppercase tracking-[0.12em] text-slate-300">
                            {objective}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 text-sm text-slate-400">
                    No emergency drill items are available yet.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Communications board</CardTitle>
              <CardDescription>{communicationsBoard.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {communicationsBoard.metrics.length > 0 ? (
                  communicationsBoard.metrics.map((metric) => (
                    <div key={metric.label} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{metric.label}</p>
                      <p className="mt-2 text-xl font-semibold text-slate-50">{metric.value}</p>
                      <p className={`mt-1 text-xs ${metric.tone === "emerald" ? "text-emerald-300" : metric.tone === "cyan" ? "text-cyan-300" : metric.tone === "violet" ? "text-violet-300" : "text-amber-300"}`}>
                        {metric.delta}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-sm text-slate-400 sm:col-span-2 xl:col-span-4">
                    Communications readiness data is waiting for the next operational update.
                  </div>
                )}
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                {communicationsBoard.items.length > 0 ? (
                  communicationsBoard.items.map((item) => (
                    <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-slate-100">{item.channel}</p>
                          <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{item.audience}</p>
                        </div>
                        <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${item.status === "ready" ? "bg-emerald-500/10 text-emerald-300" : item.status === "queued" ? "bg-amber-500/10 text-amber-300" : item.status === "monitoring" ? "bg-cyan-500/10 text-cyan-300" : "bg-violet-500/10 text-violet-300"}`}>
                          {item.status}
                        </span>
                      </div>
                      <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                        <span>{item.owner}</span>
                        <span>{item.readiness}</span>
                      </div>
                      <div className="mb-3 text-[10px] uppercase tracking-[0.2em] text-slate-400">Priority: {item.priority}</div>
                      <p className="text-sm text-slate-300">{item.summary}</p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 text-sm text-slate-400 lg:col-span-2">
                    No communications data is available yet.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Business continuity</CardTitle>
              <CardDescription>{businessContinuityBoard.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {businessContinuityBoard.metrics.length > 0 ? (
                  businessContinuityBoard.metrics.map((metric) => (
                    <div key={metric.label} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{metric.label}</p>
                      <p className="mt-2 text-xl font-semibold text-slate-50">{metric.value}</p>
                      <p className={`mt-1 text-xs ${metric.tone === "emerald" ? "text-emerald-300" : metric.tone === "cyan" ? "text-cyan-300" : metric.tone === "violet" ? "text-violet-300" : "text-amber-300"}`}>
                        {metric.delta}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-sm text-slate-400 sm:col-span-2 xl:col-span-4">
                    Business continuity data is waiting for the next operational review.
                  </div>
                )}
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                {businessContinuityBoard.items.length > 0 ? (
                  businessContinuityBoard.items.map((item) => (
                    <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-slate-100">{item.service}</p>
                          <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{item.site}</p>
                        </div>
                        <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${item.status === "ready" ? "bg-emerald-500/10 text-emerald-300" : item.status === "monitoring" ? "bg-cyan-500/10 text-cyan-300" : item.status === "standby" ? "bg-amber-500/10 text-amber-300" : "bg-violet-500/10 text-violet-300"}`}>
                          {item.status}
                        </span>
                      </div>
                      <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                        <span>{item.owner}</span>
                        <span>Coverage {item.coverage}%</span>
                      </div>
                      <div className="mb-3 h-2 overflow-hidden rounded-full bg-slate-800">
                        <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400" style={{ width: `${item.coverage}%` }} />
                      </div>
                      <div className="mb-2 text-[10px] uppercase tracking-[0.2em] text-slate-400">Priority: {item.priority}</div>
                      <p className="text-sm text-slate-300">{item.summary}</p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 text-sm text-slate-400 lg:col-span-2">
                    No business continuity data is available yet.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Project completion</CardTitle>
              <CardDescription>{projectCompletionBoard.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {projectCompletionBoard.metrics.length > 0 ? (
                  projectCompletionBoard.metrics.map((metric) => (
                    <div key={metric.label} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{metric.label}</p>
                      <p className="mt-2 text-xl font-semibold text-slate-50">{metric.value}</p>
                      <p className={`mt-1 text-xs ${metric.tone === "emerald" ? "text-emerald-300" : metric.tone === "cyan" ? "text-cyan-300" : metric.tone === "violet" ? "text-violet-300" : "text-amber-300"}`}>
                        {metric.delta}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-sm text-slate-400 sm:col-span-2 xl:col-span-4">
                    Project completion data is still being prepared.
                  </div>
                )}
              </div>
              <div className="space-y-3">
                {projectCompletionBoard.items.length > 0 ? (
                  projectCompletionBoard.items.map((item) => (
                    <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-slate-100">{item.area}</p>
                          <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{item.owner}</p>
                        </div>
                        <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${item.status === "complete" ? "bg-emerald-500/10 text-emerald-300" : item.status === "monitoring" ? "bg-cyan-500/10 text-cyan-300" : "bg-amber-500/10 text-amber-300"}`}>
                          {item.status}
                        </span>
                      </div>
                      <div className="mb-3 h-2 overflow-hidden rounded-full bg-slate-800">
                        <div className="h-full rounded-full bg-gradient-to-r from-violet-400 to-cyan-400" style={{ width: `${item.completion}%` }} />
                      </div>
                      <p className="text-sm text-slate-300">{item.summary}</p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 text-sm text-slate-400">
                    No project completion data is available yet.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Operations timeline</CardTitle>
              <CardDescription>Recent events across detection, documentation, and dispatch stages</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {operationsTimeline.length > 0 ? (
                operationsTimeline.map((event) => (
                  <div key={event.id} className="flex gap-3 rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                    <div className={`mt-0.5 h-2.5 w-2.5 rounded-full ${event.severity === "high" ? "bg-rose-400" : event.severity === "medium" ? "bg-amber-400" : "bg-cyan-400"}`} />
                    <div className="flex-1">
                      <div className="mb-1 flex items-center justify-between gap-3">
                        <p className="text-sm font-medium text-slate-100">{event.title}</p>
                        <span className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{event.category}</span>
                      </div>
                      <p className="text-xs text-slate-400">{formatDisplayTime(event.timestamp)} • {event.actor}</p>
                      <p className="mt-2 text-sm text-slate-300">{event.detail}</p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-sm text-slate-400">
                  The operations timeline is waiting for fresh event data.
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Incident workflow</CardTitle>
              <CardDescription>LangGraph-style orchestration summary for the current review context</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-cyan-400">{workflowState.route}</p>
                  <h3 className="mt-2 text-xl font-semibold text-slate-50">{workflowState.risk_level.toUpperCase()} risk</h3>
                </div>
                <div className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-sm text-slate-200">
                  Confidence {workflowState.confidence.toFixed(2)}
                </div>
              </div>
              <p className="text-sm text-slate-300">{workflowState.summary}</p>
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                <p className="mb-2 text-xs uppercase tracking-[0.2em] text-slate-400">Recommendation</p>
                <p className="text-sm text-slate-200">{workflowState.recommendation}</p>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {workflowState.evidence.map((item, index) => (
                  <div key={`${item}-${index}`} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-sm text-slate-300">
                    {item}
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Execution steps</p>
                {workflowState.steps.length > 0 ? (
                  workflowState.steps.map((step) => (
                    <div key={step.name} className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-sm">
                      <div>
                        <p className="font-medium text-slate-100">{step.name}</p>
                        <p className="mt-1 text-slate-400">{step.summary}</p>
                      </div>
                      <span className="rounded-full bg-cyan-500/10 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.2em] text-cyan-300">
                        {step.status}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-sm text-slate-400">
                    Workflow is waiting to evaluate the latest incident snapshot.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </section>

        <div className="mt-8 flex items-center justify-between border-t border-slate-800 pt-6 text-sm text-slate-400">
          <span>{loading ? "Refreshing live data..." : "Data synced from API"}</span>
          <Button variant="ghost" className="text-slate-300">
            Review workflow
          </Button>
        </div>
          </details>
      </div>
      </div>
    </main>
  );
}
