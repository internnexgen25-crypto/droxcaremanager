"use client";

import * as React from "react";
import {
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  Mail,
  Send,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { sendTestEmailAction } from "@/app/actions/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

export interface IntegrationStatus {
  supabaseConfigured: boolean;
  serviceRoleConfigured: boolean;
  supabaseProjectRef: string | null;
  smtpConfigured: boolean;
  resendConfigured: boolean;
  emailProvider: "smtp" | "resend" | "disabled";
}

export function IntegrationsPanel({
  status,
  defaultEmail,
}: {
  status: IntegrationStatus;
  defaultEmail: string;
}) {
  const [recipient, setRecipient] = React.useState(defaultEmail);
  const [sending, setSending] = React.useState(false);

  const apiKeysUrl = status.supabaseProjectRef
    ? `https://supabase.com/dashboard/project/${status.supabaseProjectRef}/settings/api`
    : "https://supabase.com/dashboard";

  async function handleTestEmail(event: React.FormEvent) {
    event.preventDefault();
    setSending(true);
    const result = await sendTestEmailAction(recipient);
    setSending(false);
    if (!result.ok) {
      toast.error(result.message || "Test email failed.");
      return;
    }
    toast.success(result.message || "Test email sent!");
  }

  return (
    <div className="space-y-6">
      {/* Live Status Row */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Supabase DB</p>
              <p className="mt-0.5 text-sm font-semibold">
                {status.supabaseConfigured ? "Connected" : "Missing"}
              </p>
            </div>
            <Badge variant={status.supabaseConfigured ? "success" : "destructive"}>
              {status.supabaseConfigured ? "Active" : "Setup"}
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Service Role Key</p>
              <p className="mt-0.5 text-sm font-semibold">
                {status.serviceRoleConfigured ? "Configured" : "Not set"}
              </p>
            </div>
            <Badge variant={status.serviceRoleConfigured ? "success" : "warning"}>
              {status.serviceRoleConfigured ? "Active" : "Optional"}
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Email Service</p>
              <p className="mt-0.5 text-sm font-semibold uppercase">
                {status.emailProvider}
              </p>
            </div>
            <Badge variant={status.emailProvider !== "disabled" ? "success" : "warning"}>
              {status.emailProvider !== "disabled" ? "Ready" : "Pending"}
            </Badge>
          </CardContent>
        </Card>
      </div>

      {/* Where to get Supabase Service Role Key */}
      <Card className="overflow-hidden border-[#FF5800]/30">
        <CardHeader className="bg-[#FFF2EA]/60 dark:bg-[#FF5800]/10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#FF5800]" />
                Where to get your Supabase Service Role Key
              </CardTitle>
              <CardDescription>
                Server-only secret required for automated cron reminders (`/api/cron/reminders`) and admin provisioning.
              </CardDescription>
            </div>
            <Button asChild size="sm">
              <a href={apiKeysUrl} target="_blank" rel="noreferrer">
                Open Supabase API Keys
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 pt-5 text-xs">
          <ol className="space-y-2.5 text-foreground">
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF5800] text-[10px] font-bold text-white">
                1
              </span>
              <span>
                Open{" "}
                <a
                  href={apiKeysUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[#FF5800] underline underline-offset-2"
                >
                  Supabase Dashboard → Project Settings → API
                </a>
                {status.supabaseProjectRef && (
                  <>
                    {" "}for project <code className="rounded bg-muted px-1 py-0.5 font-mono">{status.supabaseProjectRef}</code>
                  </>
                )}
                .
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF5800] text-[10px] font-bold text-white">
                2
              </span>
              <span>
                Scroll to <strong>Project API keys</strong> → click <strong>Reveal</strong> next to{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono">service_role</code> (secret) and copy it.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF5800] text-[10px] font-bold text-white">
                3
              </span>
              <span>
                Paste it into <code className="rounded bg-muted px-1 py-0.5 font-mono">SUPABASE_SERVICE_ROLE_KEY=...</code> inside{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono">.env.local</code> and restart the server.
              </span>
            </li>
          </ol>

          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              <strong>Security rule:</strong> Never prefix this key with{" "}
              <code className="font-mono">NEXT_PUBLIC_</code> and never commit{" "}
              <code className="font-mono">.env.local</code> to Git.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Gmail / SMTP App Password Email Service */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#FF5800]" />
                Gmail / SMTP App Password Email Service
              </CardTitle>
              <CardDescription>
                Deliver Droxcare-branded HTML alerts using your Google Workspace or Gmail 16-character App Password (with Resend API fallback).
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <a
                href="https://myaccount.google.com/apppasswords"
                target="_blank"
                rel="noreferrer"
              >
                Google App Passwords
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <pre className="overflow-x-auto rounded-lg border border-border bg-[#121214] p-4 font-mono text-xs leading-relaxed text-[#FFAC80]">
{`SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=info.droxcare@gmail.com
SMTP_PASS=xxxx xxxx xxxx xxxx
EMAIL_FROM=Droxcare Manager Portal <info.droxcare@gmail.com>`}
          </pre>

          <form onSubmit={handleTestEmail} className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-4 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="test-email-to">Send branded test email to</Label>
              <Input
                id="test-email-to"
                type="email"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="you@company.com"
                required
              />
            </div>
            <Button type="submit" disabled={sending}>
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Send Test Email
            </Button>
          </form>

          {status.smtpConfigured && (
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              SMTP App Password credentials detected and active.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Live Droxcare Branded Email Preview */}
      <Card>
        <CardHeader>
          <CardTitle>Branded Email Preview</CardTitle>
          <CardDescription>
            Every automated alert, meeting invite, deadline reminder, and follow-up uses this executive Droxcare HTML template.
          </CardDescription>
        </CardHeader>
        <CardContent className="bg-muted/35 p-6">
          <div className="mx-auto max-w-lg overflow-hidden rounded-2xl border border-border bg-white shadow-elevated">
            <div className="h-1.5 bg-gradient-to-r from-[#FF5800] via-[#FF8A47] to-[#FFAC80]" />
            <div
              className="flex items-center justify-between px-6 py-5 text-white"
              style={{
                background:
                  "linear-gradient(135deg, #1B1319 0%, #261A22 65%, #341E19 100%)",
              }}
            >
              <div className="flex items-center gap-3">
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-base font-black text-white shadow-sm"
                  style={{
                    background: "linear-gradient(135deg, #FF5800 0%, #FF8A47 100%)",
                  }}
                >
                  D
                </span>
                <div>
                  <p className="text-base font-extrabold leading-none tracking-tight">
                    Droxcare
                  </p>
                  <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.16em] text-[#FFAC80]">
                    Manager Portal
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-[#FFAC80]/30 bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-zinc-200">
                29 Dec 2026, 12:00 PM IST
              </span>
            </div>

            <div className="space-y-4 p-6 text-[#121214]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[#FFAC80] bg-[#FFF2EA] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#C94500]">
                  Deadline Reminder
                </span>
                <span className="rounded-full border border-[#FF5800]/30 bg-[#FFF2EA] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#FF5800]">
                  HIGH
                </span>
              </div>

              <div>
                <p className="text-lg font-extrabold tracking-tight text-[#121214]">
                  Finalize Q1 board metrics deck
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                  Your priority deliverable is approaching its IST deadline. Review daily progress and confirm deliverables.
                </p>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-[#F8F9FA] text-[11px]">
                <div className="border-b border-slate-200 bg-[#F1F3F5] px-3.5 py-1.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-zinc-600">
                  Summary Details
                </div>
                <div className="flex justify-between px-3.5 py-2">
                  <span className="font-semibold text-zinc-500">Task Code</span>
                  <span className="font-mono font-bold text-[#121214]">TASK-2026-0001</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 px-3.5 py-2">
                  <span className="font-semibold text-zinc-500">Priority</span>
                  <span className="font-bold text-[#FF5800]">High</span>
                </div>
              </div>

              <span className="inline-block rounded-xl bg-[#FF5800] px-5 py-2.5 text-xs font-bold text-white shadow-sm">
                Open in Droxcare Manager Portal →
              </span>

              <div className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-3 py-2 text-[10px] text-zinc-500">
                <strong className="text-zinc-700">Direct portal link:</strong>
                <div className="truncate font-mono text-[#FF5800]">
                  http://localhost:3005/workspace
                </div>
              </div>
            </div>

            <div className="border-t border-zinc-800 bg-[#121214] px-6 py-3.5 text-[10px] text-zinc-400">
              <div className="flex items-center justify-between">
                <span>
                  <strong className="text-white">Droxcare</strong>{" "}
                  <span className="text-[#FF5800]">•</span> Manager Portal
                </span>
                <span>Asia/Kolkata (IST) · Automated alert</span>
              </div>
              <p className="mt-1.5 text-[9px] text-zinc-500">
                Sent securely from your Droxcare executive workspace.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
