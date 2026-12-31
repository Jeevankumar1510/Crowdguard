"use client";

import type { LucideIcon } from "lucide-react";

type OverviewMetric = {
  label: string;
  value: number | string;
  meta: string;
  icon: LucideIcon;
  tone: string;
};

export function OverviewMetrics({ items }: { items: OverviewMetric[] }) {
  return (
    <section aria-label="Key safety metrics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {items.map(({ label, value, meta, icon: Icon, tone }) => (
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
  );
}
