"use client";

import type { FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type SignInCardProps = {
  username: string;
  password: string;
  error: string | null;
  pending: boolean;
  onUsernameChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function SignInCard({
  username,
  password,
  error,
  pending,
  onUsernameChange,
  onPasswordChange,
  onSubmit,
}: SignInCardProps) {
  return (
    <main className="signin-shell flex min-h-screen items-center justify-center bg-[#020817] px-4 text-slate-50">
      <Card className="w-full max-w-md border-slate-800 bg-slate-950/90">
        <CardHeader>
          <CardTitle className="text-2xl">CrowdGuard AI</CardTitle>
          <CardDescription>Sign in to access the safety operations dashboard.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={onSubmit}>
            <label className="block space-y-2 text-sm text-slate-300">
              Username
              <input
                autoComplete="username"
                required
                value={username}
                onChange={(event) => onUsernameChange(event.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 outline-none focus:border-cyan-400"
              />
            </label>
            <label className="block space-y-2 text-sm text-slate-300">
              Password
              <input
                autoComplete="current-password"
                required
                type="password"
                value={password}
                onChange={(event) => onPasswordChange(event.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 outline-none focus:border-cyan-400"
              />
            </label>
            {error ? <p role="alert" className="text-sm text-rose-300">{error}</p> : null}
            <Button className="w-full" type="submit" disabled={pending}>
              {pending ? "Signing in..." : "Sign in"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
