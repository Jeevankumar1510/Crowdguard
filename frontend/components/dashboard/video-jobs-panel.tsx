"use client";

import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export type VideoJobSummary = {
  id: string;
  filename: string;
  status: string;
  progress: number;
  message: string;
  error: string | null;
};

export function VideoJobsPanel({
  jobs,
  onRefresh,
}: {
  jobs: VideoJobSummary[];
  onRefresh: () => void;
}) {
  return (
    <Card className="border-slate-800 bg-slate-950/80">
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Video processing jobs</CardTitle>
          <CardDescription>Persisted queue and worker status</CardDescription>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onRefresh} aria-label="Refresh video jobs">
          <RefreshCw className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {jobs.length ? jobs.slice(0, 5).map((job) => (
          <div key={job.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
            <div className="flex items-center justify-between gap-3">
              <p className="truncate text-sm font-medium text-slate-100">{job.filename}</p>
              <span className="shrink-0 text-xs uppercase text-cyan-300">{job.status}</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
              <div className="h-full rounded-full bg-cyan-400" style={{ width: `${job.progress}%` }} />
            </div>
            <p className="mt-2 text-xs text-slate-400">{job.message}</p>
            {job.error ? <p role="alert" className="mt-1 text-xs text-rose-300">{job.error}</p> : null}
          </div>
        )) : (
          <p className="text-sm text-slate-400">No video jobs have been submitted.</p>
        )}
      </CardContent>
    </Card>
  );
}
