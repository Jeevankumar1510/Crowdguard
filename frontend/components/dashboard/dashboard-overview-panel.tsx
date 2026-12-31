import type { ChangeEvent } from "react";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Bot,
  Camera,
  CheckCircle2,
  ChevronRight,
  Circle,
  Crosshair,
  Flame,
  Radio,
  Siren,
  Users,
  Video,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Button } from "@/components/ui/button";
import { OverviewMetrics } from "@/components/dashboard/overview-metrics";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export type OverviewData = {
  active_cameras: number;
  total_groups: number | null;
  average_density: number | null;
  queue_time_minutes: number | null;
  open_incidents: number;
  camera_health: number | null;
  cameras: Array<{ id: number; name: string; site: string; status: string; occupancy: number | null; health_score: number | null }>;
  incidents: Array<{ id: number; title: string; severity: string; status: string; source: string; created_at: string }>;
};
export type CrowdMetrics = {
  current_visible_people: number;
  unique_track_ids: number;
  estimated_real_world_occupancy: number;
  density: number;
  potential_anomaly: boolean;
  motion_vector: number;
  zone_counts: { north: number; main: number; south: number };
  processing_mode: string;
};
export type ThreatStatus = {
  fire_smoke: { status: string; configured: boolean };
  weapon: { status: string; configured: boolean };
};
export type WorkflowState = {
  workflow_id: string;
  status: string;
  route: string;
  risk_level: string;
  confidence: number;
  summary: string;
  recommendation: string;
  evidence: string[];
  steps: Array<{ name: string; status: string; summary: string }>;
};
export type IncidentSummary = OverviewData["incidents"][number] & { label: string };
type DashboardOverviewPanelProps = {
  overview: OverviewData;
  cameraHealth: Array<{ camera_id: number; camera_name: string; status: string; frame_delay_ms: number; notes?: string }>;
  uploading: boolean;
  uploadMessage: string | null;
  handleVideoUpload: (event: ChangeEvent<HTMLInputElement>) => void;
  crowdDataAvailable: boolean;
  crowdMetrics: CrowdMetrics;
  threatStatus: ThreatStatus;
  knowledgeStatus: { ready: boolean; document_count: number; chunk_count: number } | null;
  workflowState: WorkflowState;
  incidentSummary: IncidentSummary[];
  selectedIncident: OverviewData["incidents"][number] | undefined;
  setSelectedIncidentId: (id: number) => void;
  advanceIncidentStatus: (incidentId: number, nextStatus: string) => Promise<void>;
  formatDisplayTime: (value: string | null | undefined) => string;
};

const occupancyTrend: Array<{ time: string; density: number }> = [];

export function DashboardOverviewPanel({
  overview,
  cameraHealth,
  uploading,
  uploadMessage,
  handleVideoUpload,
  crowdDataAvailable,
  crowdMetrics,
  threatStatus,
  knowledgeStatus,
  workflowState,
  incidentSummary,
  selectedIncident,
  setSelectedIncidentId,
  advanceIncidentStatus,
  formatDisplayTime,
}: DashboardOverviewPanelProps) {
  return (
          <div id="overview" className="space-y-5 pt-5">
            <OverviewMetrics
              items={[
                { label: "Active cameras", value: overview.active_cameras, meta: overview.camera_health === null ? "Health not reported" : `${overview.camera_health}% average health`, icon: Camera, tone: "green" },
                { label: "People visible", value: crowdDataAvailable ? crowdMetrics.current_visible_people.toLocaleString() : "—", meta: crowdDataAvailable ? `${crowdMetrics.unique_track_ids} tracked IDs` : "No video analysis yet", icon: Users, tone: "blue" },
                { label: "Crowd density", value: crowdDataAvailable ? crowdMetrics.density.toFixed(2) : "—", meta: !crowdDataAvailable ? "No video analysis yet" : crowdMetrics.potential_anomaly ? "Review recommended" : "Video estimate", icon: Activity, tone: crowdMetrics.potential_anomaly ? "amber" : "green" },
                { label: "Fire / smoke", value: threatStatus.fire_smoke.configured ? "Ready" : "Not configured", meta: threatStatus.fire_smoke.status.replaceAll("_", " "), icon: Flame, tone: threatStatus.fire_smoke.configured ? "green" : "slate" },
                { label: "Weapon detector", value: threatStatus.weapon.configured ? "Ready" : "Not configured", meta: threatStatus.weapon.status.replaceAll("_", " "), icon: Crosshair, tone: threatStatus.weapon.configured ? "green" : "slate" },
              ]}
            />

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
                        <span className="min-w-0 flex-1 truncate"><strong>{camera.name}</strong><small>{camera.site} · {camera.occupancy === null ? "Occupancy unknown" : `${camera.occupancy} people`}</small></span>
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
                    { label: "Person detector", detail: crowdDataAvailable ? crowdMetrics.processing_mode : "No analysis available", ready: crowdDataAvailable, icon: Users },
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
                  <div><CardTitle className="text-sm text-slate-900">Crowd density</CardTitle><CardDescription className="mt-1">Most recently completed video analysis</CardDescription></div>
                  <span className={`overview-density-pill ${crowdMetrics.potential_anomaly ? "is-warning" : ""}`}>{crowdDataAvailable ? crowdMetrics.density.toFixed(2) : "No data"} {crowdDataAvailable ? (crowdMetrics.potential_anomaly ? "Review" : "Current") : ""}</span>
                </CardHeader>
                <CardContent className="h-56 pt-2">
                  {occupancyTrend.length === 0 ? <p className="flex h-full items-center justify-center text-sm text-slate-500">No historical density measurements have been recorded.</p> : <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={occupancyTrend}>
                      <defs><linearGradient id="overviewDensityFill" x1="0" x2="0" y1="0" y2="1"><stop offset="5%" stopColor="#22a447" stopOpacity={0.28} /><stop offset="95%" stopColor="#22a447" stopOpacity={0.02} /></linearGradient></defs>
                      <CartesianGrid stroke="#e8edf2" vertical={false} />
                      <XAxis dataKey="time" stroke="#94a3b8" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} />
                      <YAxis stroke="#94a3b8" tickLine={false} axisLine={false} domain={[0, 1]} tick={{ fontSize: 10 }} width={28} />
                      <Tooltip contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, fontSize: 12 }} />
                      <Area type="monotone" dataKey="density" stroke="#249b43" fill="url(#overviewDensityFill)" strokeWidth={2.5} dot={{ r: 2, fill: "#249b43" }} activeDot={{ r: 4 }} animationDuration={1100} />
                    </AreaChart>
                  </ResponsiveContainer>}
                </CardContent>
              </Card>

              <Card className="overview-card">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-slate-900">Detection summary</CardTitle>
                  <CardDescription className="mt-1">Current session · observed signals</CardDescription>
                </CardHeader>
                <CardContent className="flex h-56 flex-col justify-center gap-4">
                  <div className="flex items-center gap-5">
                    <div className="overview-donut"><div><strong>{crowdDataAvailable ? crowdMetrics.current_visible_people : "—"}</strong><small>people</small></div></div>
                    <div className="min-w-0 flex-1 space-y-3">
                      {[
                        { label: "Tracked people", value: crowdDataAvailable ? crowdMetrics.current_visible_people : "No analysis", color: "bg-emerald-500" },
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
                    { label: "Crowd analytics", detail: crowdDataAvailable ? crowdMetrics.processing_mode : "No video analysis", ready: crowdDataAvailable, icon: Users },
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
  );
}
