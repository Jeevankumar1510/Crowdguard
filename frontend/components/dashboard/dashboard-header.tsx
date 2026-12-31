"use client";

import { Activity, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";

export function DashboardHeader({ onLogout }: { onLogout: () => void }) {
  return (
    <header className="mb-8 flex flex-col gap-4 border-b border-slate-800 pb-6 md:flex-row md:items-center md:justify-between">
      <div>
        <p className="text-xs uppercase tracking-[0.28em] text-cyan-400">CrowdGuard AI</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Security operations dashboard</h1>
      </div>
      <div className="flex items-center gap-3">
        <Button variant="secondary" className="gap-2">
          <ShieldCheck className="h-4 w-4" />
          Status: Data-limited
        </Button>
        <Button variant="outline" className="gap-2">
          <Activity className="h-4 w-4" />
          No live feeds
        </Button>
        <Button variant="outline" onClick={onLogout}>Sign out</Button>
      </div>
    </header>
  );
}
