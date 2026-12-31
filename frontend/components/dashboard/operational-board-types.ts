export type Metric = { label: string; value: string; delta: string; tone: string };
export type EscalationBoard = {
  title: string;
  escalations: Array<{ id: string; site: string; owner: string; action: string; severity: string; status: string; eta_minutes?: number | null; evidence: string[] }>;
};
export type ResponseAuditBoard = {
  title: string;
  metrics: Metric[];
  items: Array<{ id: string; site: string; metric: string; status: string; owner: string; detail: string; confidence: number | null }>;
};
export type SiteResilienceBoard = {
  title: string;
  metrics: Metric[];
  items: Array<{ id: string; site: string; risk_level: string; status: string; owner: string; coverage: number | null; detail: string }>;
};
export type IncidentDrilldownBoard = {
  title: string;
  metrics: Metric[];
  entries: Array<{ id: string; title: string; site: string; severity: string; status: string; owner: string; evidence: string[]; confidence: number | null }>;
};
export type ResponsePlaybookBoard = {
  title: string;
  items: Array<{ id: string; title: string; trigger: string; priority: string; steps: Array<{ id: string; name: string; owner: string; duration_minutes: number; status: string; summary: string }> }>;
};
export type ShiftHandoffBoard = {
  title: string;
  metrics: Metric[];
  items: Array<{ id: string; from_shift: string; to_shift: string; owner: string; mode: string; status: string; summary: string; handoff_window: string }>;
};
export type ResourceAllocationBoard = {
  title: string;
  metrics: Metric[];
  items: Array<{ id: string; site: string; unit: string; owner: string; assigned_count: number; coverage: number | null; status: string; summary: string }>;
};
export type ComplianceBoard = {
  title: string;
  metrics: Metric[];
  items: Array<{ id: string; area: string; policy: string; owner: string; status: string; confidence: number; detail: string }>;
};
export type ExecutiveSummaryBoard = {
  title: string;
  metrics: Metric[];
  alerts: Array<{ id: string; title: string; severity: string; owner: string; detail: string }>;
};
export type OperationalReadinessBoard = {
  title: string;
  metrics: Metric[];
  items: Array<{ id: string; area: string; owner: string; readiness: string; coverage: number | null; status: string; summary: string }>;
};
export type AfterActionReviewBoard = {
  title: string;
  metrics: Metric[];
  items: Array<{ id: string; phase: string; owner: string; status: string; completion: number; summary: string; lessons: string[] }>;
};
export type EmergencyDrillBoard = {
  title: string;
  metrics: Metric[];
  items: Array<{ id: string; scenario: string; owner: string; area: string; status: string; completion: number; summary: string; objectives: string[] }>;
};
export type CommunicationsBoard = {
  title: string;
  metrics: Metric[];
  items: Array<{ id: string; channel: string; audience: string; owner: string; status: string; readiness: string; priority: string; summary: string }>;
};
export type BusinessContinuityBoard = {
  title: string;
  metrics: Metric[];
  items: Array<{ id: string; site: string; service: string; owner: string; status: string; coverage: number; priority: string; summary: string }>;
};
export type ProjectCompletionBoard = {
  title: string;
  metrics: Metric[];
  items: Array<{ id: string; area: string; owner: string; status: string; completion: number; summary: string }>;
};

export type OperationalBoardPanelsProps = {
  escalationBoard: EscalationBoard;
  responseAuditBoard: ResponseAuditBoard;
  siteResilienceBoard: SiteResilienceBoard;
  incidentDrilldownBoard: IncidentDrilldownBoard;
  responsePlaybookBoard: ResponsePlaybookBoard;
  shiftHandoffBoard: ShiftHandoffBoard;
  resourceAllocationBoard: ResourceAllocationBoard;
  complianceBoard: ComplianceBoard;
  executiveSummaryBoard: ExecutiveSummaryBoard;
  operationalReadinessBoard: OperationalReadinessBoard;
  afterActionReviewBoard: AfterActionReviewBoard;
  emergencyDrillBoard: EmergencyDrillBoard;
  communicationsBoard: CommunicationsBoard;
  businessContinuityBoard: BusinessContinuityBoard;
  projectCompletionBoard: ProjectCompletionBoard;
};
