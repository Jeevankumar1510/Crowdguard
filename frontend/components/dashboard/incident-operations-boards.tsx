import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { OperationalBoardPanelsProps } from "./operational-board-types";

type Props = Pick<OperationalBoardPanelsProps, "escalationBoard" | "responseAuditBoard" | "siteResilienceBoard" | "incidentDrilldownBoard">;

export function IncidentOperationsBoards({
  escalationBoard,
  responseAuditBoard,
  siteResilienceBoard,
  incidentDrilldownBoard,
}: Props) {
  return (
    <>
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
                      <span>Confidence {item.confidence === null ? "—" : item.confidence.toFixed(2)}</span>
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
                      <span>{item.coverage === null ? "Coverage not measured" : `${item.coverage}% coverage`}</span>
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
                    <div className="mt-3 text-[10px] uppercase tracking-[0.2em] text-cyan-300">Confidence {entry.confidence === null ? "—" : entry.confidence.toFixed(2)}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>
    </>
  );
}
