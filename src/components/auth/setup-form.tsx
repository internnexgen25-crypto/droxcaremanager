"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { updateCompanySettingsAction } from "@/app/actions/auth";
import { COMMON_TIMEZONES, companySetupSchema } from "@/lib/validation/auth";
import type { SystemSettings } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { FormAlert } from "@/components/auth/form-alert";

const SELECT_CLASS =
  "flex h-9 w-full rounded-lg border border-input bg-white px-3 py-1 text-sm text-foreground shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5800]/30 focus-visible:border-[#FF5800] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-card";

export function SetupForm({
  initialSettings,
}: {
  initialSettings: SystemSettings | null;
}) {
  const router = useRouter();
  const [companyName, setCompanyName] = React.useState(
    initialSettings?.company_name ?? "Droxcare Manager Portal Workspace"
  );
  const [defaultTimezone, setDefaultTimezone] = React.useState(
    initialSettings?.default_timezone ?? "Asia/Kolkata"
  );
  const [workHoursStart, setWorkHoursStart] = React.useState(
    initialSettings?.work_hours_start ?? "09:30"
  );
  const [workHoursEnd, setWorkHoursEnd] = React.useState(
    initialSettings?.work_hours_end ?? "18:30"
  );
  const [escalationHoursOverdue, setEscalationHoursOverdue] = React.useState(
    String(initialSettings?.escalation_hours_overdue ?? 24)
  );
  const [staleTaskHours, setStaleTaskHours] = React.useState(
    String(initialSettings?.stale_task_hours ?? 48)
  );
  const [emailNotificationsEnabled, setEmailNotificationsEnabled] = React.useState(
    initialSettings?.email_notifications_enabled ?? true
  );
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [formSuccess, setFormSuccess] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    setFieldErrors({});

    const parsed = companySetupSchema.safeParse({
      companyName,
      defaultTimezone,
      workHoursStart,
      workHoursEnd,
      escalationHoursOverdue,
      staleTaskHours,
      emailNotificationsEnabled,
    });

    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    setSubmitting(true);
    const result = await updateCompanySettingsAction(parsed.data);
    setSubmitting(false);

    if (!result.ok) {
      setFormError(result.message || "Unable to save workspace settings.");
      if (result.fieldErrors) {
        setFieldErrors(result.fieldErrors);
      }
      return;
    }

    setFormSuccess("Workspace settings saved. Redirecting to profile onboarding...");
    router.push("/onboarding");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {formError && <FormAlert variant="error">{formError}</FormAlert>}
      {formSuccess && <FormAlert variant="success">{formSuccess}</FormAlert>}

      <div className="space-y-1.5">
        <Label htmlFor="setup-company-name">Company / Workspace name</Label>
        <Input
          id="setup-company-name"
          value={companyName}
          onChange={(event) => setCompanyName(event.target.value)}
          disabled={submitting}
          aria-invalid={Boolean(fieldErrors.companyName)}
        />
        {fieldErrors.companyName && (
          <p className="text-xs text-rose-600 dark:text-rose-400">
            {fieldErrors.companyName[0]}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="setup-timezone">Default workspace timezone</Label>
        <select
          id="setup-timezone"
          value={defaultTimezone}
          onChange={(event) => setDefaultTimezone(event.target.value)}
          disabled={submitting}
          className={SELECT_CLASS}
        >
          {COMMON_TIMEZONES.map((tz) => (
            <option key={tz.value} value={tz.value}>
              {tz.label}
            </option>
          ))}
        </select>
        {fieldErrors.defaultTimezone && (
          <p className="text-xs text-rose-600 dark:text-rose-400">
            {fieldErrors.defaultTimezone[0]}
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="setup-work-start">Work hours start</Label>
          <Input
            id="setup-work-start"
            type="time"
            value={workHoursStart}
            onChange={(event) => setWorkHoursStart(event.target.value)}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.workHoursStart)}
          />
          {fieldErrors.workHoursStart && (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              {fieldErrors.workHoursStart[0]}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="setup-work-end">Work hours end</Label>
          <Input
            id="setup-work-end"
            type="time"
            value={workHoursEnd}
            onChange={(event) => setWorkHoursEnd(event.target.value)}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.workHoursEnd)}
          />
          {fieldErrors.workHoursEnd && (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              {fieldErrors.workHoursEnd[0]}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="setup-escalation">Overdue escalation (hours)</Label>
          <Input
            id="setup-escalation"
            type="number"
            min={1}
            max={720}
            value={escalationHoursOverdue}
            onChange={(event) => setEscalationHoursOverdue(event.target.value)}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.escalationHoursOverdue)}
          />
          {fieldErrors.escalationHoursOverdue && (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              {fieldErrors.escalationHoursOverdue[0]}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="setup-stale">Stale task threshold (hours)</Label>
          <Input
            id="setup-stale"
            type="number"
            min={1}
            max={720}
            value={staleTaskHours}
            onChange={(event) => setStaleTaskHours(event.target.value)}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.staleTaskHours)}
          />
          {fieldErrors.staleTaskHours && (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              {fieldErrors.staleTaskHours[0]}
            </p>
          )}
        </div>
      </div>

      <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border/80 bg-muted/30 px-3 py-2.5 text-xs text-foreground">
        <input
          type="checkbox"
          checked={emailNotificationsEnabled}
          onChange={(event) => setEmailNotificationsEnabled(event.target.checked)}
          disabled={submitting}
          className="h-4 w-4 rounded border-input accent-[#FF5800]"
        />
        <span>Enable workspace email notifications (requires Resend configuration)</span>
      </label>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <Link
          href="/dashboard"
          className="text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          Go to dashboard
        </Link>

        <Button type="submit" disabled={submitting}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {submitting ? "Saving..." : "Save & continue"}
          {!submitting && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
        </Button>
      </div>
    </form>
  );
}
