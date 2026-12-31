import type { ChangeEvent, Dispatch, SetStateAction } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Camera,
  Users,
} from "lucide-react";
import {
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
import { VideoJobsPanel, type VideoJobSummary } from "@/components/dashboard/video-jobs-panel";
import { OperationalBoardPanels } from "@/components/dashboard/operational-board-panels";
import type { OperationalBoardPanelsProps } from "@/components/dashboard/operational-board-types";
import type { CrowdMetrics, IncidentSummary, OverviewData, ThreatStatus, WorkflowState } from "@/components/dashboard/dashboard-overview-panel";

type CameraHealth = Array<{ camera_id: number; camera_name: string; status: string; frame_delay_ms: number; notes?: string }>;
type KnowledgeStatus = { ready: boolean; document_count: number; chunk_count: number } | null;
type KnowledgeResult = { chunk_id: string; document_name: string; excerpt: string; score: number };
type DispatchAction = { id: string; team: string; task: string; priority: string; eta_minutes: number; status: string; channel: string; summary: string };
type TimelineEvent = { id: string; timestamp: string; category: string; title: string; detail: string; severity: string; actor: string };
type OperationsBriefing = {
  title: string;
  status: string;
  summary: string;
  risk_level: string;
  confidence: number;
  priority: string;
  owner: string;
  last_updated: string;
  recommendations: string[];
  checklist: string[];
};
type CommandBoard = {
  metrics: Array<{ label: string; value: string; trend: string; tone: string }>;
  statuses: Array<{ id: string; title: string; status: string; owner: string; eta_minutes?: number | null; summary: string; priority: string }>;
};
type DetailedWorkspaceProps = OperationalBoardPanelsProps & {
  overview: OverviewData;
  crowdMetrics: CrowdMetrics;
  cameraHealth: CameraHealth;
  threatStatus: ThreatStatus;
  uploading: boolean;
  uploadMessage: string | null;
  handleVideoUpload: (event: ChangeEvent<HTMLInputElement>) => void;
  knowledgeQuery: string;
  setKnowledgeQuery: (value: string) => void;
  handleKnowledgeSearch: (query: string) => Promise<void>;
  knowledgeLoading: boolean;
  knowledgeStatus: KnowledgeStatus;
  handleKnowledgeUpload: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
  knowledgeUploadMessage: string | null;
  knowledgeResults: KnowledgeResult[];
  videoJobs: VideoJobSummary[];
  refreshVideoJobs: () => Promise<void>;
  setApiError: Dispatch<SetStateAction<string | null>>;
  incidentSummary: IncidentSummary[];
  advanceIncidentStatus: (incidentId: number, nextStatus: string) => Promise<void>;
  dispatchPlan: DispatchAction[];
  operationsBriefing: OperationsBriefing;
  commandBoard: CommandBoard;
  operationsTimeline: TimelineEvent[];
  workflowState: WorkflowState;
  loading: boolean;
  formatDisplayTime: (value: string | null | undefined) => string;
};

export function DetailedWorkspace({
  overview,
  crowdMetrics,
  cameraHealth,
  threatStatus,
  uploading,
  uploadMessage,
  handleVideoUpload,
  knowledgeQuery,
  setKnowledgeQuery,
  handleKnowledgeSearch,
  knowledgeLoading,
  knowledgeStatus,
  handleKnowledgeUpload,
  knowledgeUploadMessage,
  knowledgeResults,
  videoJobs,
  refreshVideoJobs,
  setApiError,
  incidentSummary,
  advanceIncidentStatus,
  dispatchPlan,
  operationsBriefing,
  commandBoard,
  operationsTimeline,
  workflowState,
  loading,
  formatDisplayTime,
  escalationBoard,
  responseAuditBoard,
  siteResilienceBoard,
  incidentDrilldownBoard,
  responsePlaybookBoard,
  shiftHandoffBoard,
  resourceAllocationBoard,
  complianceBoard,
  executiveSummaryBoard,
  operationalReadinessBoard,
  afterActionReviewBoard,
  emergencyDrillBoard,
  communicationsBoard,
  businessContinuityBoard,
  projectCompletionBoard,
}: DetailedWorkspaceProps) {
  const crowdDataAvailable = crowdMetrics.processing_mode !== "unavailable";
  const zoneLoad = Object.entries(crowdMetrics.zone_counts).map(([name, value]) => ({
    name: name.charAt(0).toUpperCase() + name.slice(1),
    value: crowdDataAvailable ? value : 0,
  }));

  return (
          <details id="workspace" className="overview-workspace" open>
            <summary><span><Activity className="h-4 w-4" /> Detailed operations workspace</span><span className="overview-workspace-hint">Upload tools, system health, dispatch, reports and workflow boards</span></summary>

        <section className="mb-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Active cameras", value: overview.active_cameras, hint: "Operational", icon: Camera, tone: "cyan" },
            { label: "Visible people", value: crowdDataAvailable ? crowdMetrics.current_visible_people : "—", hint: "Latest completed analysis", icon: Users, tone: "violet" },
            { label: "Avg. occupancy", value: crowdDataAvailable ? crowdMetrics.density.toFixed(2) : "—", hint: "No time series available", icon: Activity, tone: "amber" },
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
                  <span className="text-cyan-300">{crowdMetrics.processing_mode === "synthetic" ? "Synthetic demo" : crowdMetrics.processing_mode === "unavailable" ? "No results" : "Model-backed"}</span>
                </div>
                <p className="text-slate-400">{crowdMetrics.processing_mode === "synthetic" ? "Synthetic development observations; these are not model predictions." : crowdMetrics.processing_mode === "unavailable" ? "Upload a video and process it with a configured detector to see measured results." : "Most recently completed video analysis."}</p>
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
                  <span className="text-amber-300">{cameraHealth[0]?.status || "Unknown"}</span>
                </div>
                <p className="text-slate-400">{cameraHealth[0]?.notes || "No live camera health telemetry has been recorded."}</p>
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="mb-8">
          <VideoJobsPanel
            jobs={videoJobs}
            onRefresh={() => {
              void refreshVideoJobs().catch((error: unknown) => {
                setApiError(error instanceof Error ? error.message : "Unable to refresh video jobs");
              });
            }}
          />
        </section>

        <section className="mb-8 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Crowd density trend</CardTitle>
                <CardDescription>Latest analysis; historical time series is not stored</CardDescription>
              </div>
              <div className={`inline-flex items-center gap-2 rounded-full px-2 py-1 text-xs font-medium ${crowdMetrics.potential_anomaly ? "bg-rose-500/10 text-rose-300" : "bg-emerald-500/10 text-emerald-300"}`}>
                <ArrowUpRight className="h-3.5 w-3.5" />
                {!crowdDataAvailable ? "No measurements" : crowdMetrics.potential_anomaly ? "Potential anomaly" : "Latest analysis"}
              </div>
            </CardHeader>
            <CardContent className="h-72">
              <p className="flex h-full items-center justify-center text-sm text-slate-500">No historical density measurements have been recorded.</p>
            </CardContent>
          </Card>

          <Card className="border-slate-800 bg-slate-950/80">
            <CardHeader>
              <CardTitle>Zone load</CardTitle>
              <CardDescription>Zone counts from the latest completed video analysis</CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              {crowdDataAvailable ? (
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
              ) : (
                <p className="flex h-full items-center justify-center text-sm text-slate-500">No zone measurements have been recorded.</p>
              )}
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
                    <span>{camera.occupancy === null ? "Occupancy unknown" : `${camera.occupancy} people`}</span>
                  </div>
                  {camera.health_score === null ? <p className="text-xs text-slate-500">Health not reported</p> : <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                    <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400" style={{ width: `${camera.health_score}%` }} />
                  </div>}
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
                  <span className="text-slate-200">{operationsBriefing.risk_level === "unknown" ? "—" : operationsBriefing.confidence.toFixed(2)}</span>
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

        <OperationalBoardPanels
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
        />        <section className="mb-8">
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
                  Confidence {workflowState.status === "unavailable" || workflowState.confidence === 0 ? "—" : workflowState.confidence.toFixed(2)}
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
  );
}
