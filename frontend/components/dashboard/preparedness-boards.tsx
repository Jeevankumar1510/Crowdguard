import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { OperationalBoardPanelsProps } from "./operational-board-types";

type Props = Pick<OperationalBoardPanelsProps, "operationalReadinessBoard" | "afterActionReviewBoard" | "emergencyDrillBoard" | "communicationsBoard" | "businessContinuityBoard" | "projectCompletionBoard">;

export function PreparednessBoards({
  operationalReadinessBoard,
  afterActionReviewBoard,
  emergencyDrillBoard,
  communicationsBoard,
  businessContinuityBoard,
  projectCompletionBoard,
}: Props) {
  return (
    <>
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
                      {item.coverage === null ? <p className="text-xs text-slate-500">Coverage not measured</p> : <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                        <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400" style={{ width: `${item.coverage}%` }} />
                      </div>}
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
    </>
  );
}
