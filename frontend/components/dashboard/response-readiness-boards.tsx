import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { OperationalBoardPanelsProps } from "./operational-board-types";

type Props = Pick<OperationalBoardPanelsProps, "responsePlaybookBoard" | "shiftHandoffBoard" | "resourceAllocationBoard" | "complianceBoard" | "executiveSummaryBoard">;

export function ResponseReadinessBoards({
  responsePlaybookBoard,
  shiftHandoffBoard,
  resourceAllocationBoard,
  complianceBoard,
  executiveSummaryBoard,
}: Props) {
  return (
    <>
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
                      {item.coverage === null ? <p className="mt-3 text-xs text-slate-500">Coverage not measured</p> : <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800">
                        <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400" style={{ width: `${item.coverage}%` }} />
                      </div>}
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
    </>
  );
}
