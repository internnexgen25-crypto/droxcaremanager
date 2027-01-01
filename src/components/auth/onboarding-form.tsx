"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { updateOnboardingProfileAction } from "@/app/actions/auth";
import {
  COMMON_TIMEZONES,
  onboardingProfileSchema,
} from "@/lib/validation/auth";
import { cn, ROLE_META } from "@/lib/utils";
import type { Department, Profile } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { FormAlert } from "@/components/auth/form-alert";

interface OnboardingFormProps {
  profile: Profile;
  departments: Pick<Department, "id" | "name">[];
}

const SELECT_CLASS =
  "flex h-9 w-full rounded-lg border border-input bg-white px-3 py-1 text-sm text-foreground shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5800]/30 focus-visible:border-[#FF5800] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-card";

export function OnboardingForm({ profile, departments }: OnboardingFormProps) {
  const router = useRouter();
  const [fullName, setFullName] = React.useState(profile.full_name || "");
  const [designation, setDesignation] = React.useState(profile.designation || "");
  const [departmentId, setDepartmentId] = React.useState(profile.department_id || "");
  const [phone, setPhone] = React.useState(profile.phone || "");
  const [timezone, setTimezone] = React.useState(profile.timezone || "Asia/Kolkata");
  const [weeklyCapacityHours, setWeeklyCapacityHours] = React.useState(
    String(profile.weekly_capacity_hours ?? 40)
  );
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [formSuccess, setFormSuccess] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});

  const roleMeta = ROLE_META[profile.role];

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    setFieldErrors({});

    const parsed = onboardingProfileSchema.safeParse({
      fullName,
      designation,
      departmentId,
      phone,
      timezone,
      weeklyCapacityHours,
    });

    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    setSubmitting(true);
    const result = await updateOnboardingProfileAction(parsed.data);
    setSubmitting(false);

    if (!result.ok) {
      setFormError(result.message || "Unable to save your profile.");
      if (result.fieldErrors) {
        setFieldErrors(result.fieldErrors);
      }
      return;
    }

    setFormSuccess(result.message || "Profile saved.");
    router.push("/workspace");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {formError && <FormAlert variant="error">{formError}</FormAlert>}
      {formSuccess && <FormAlert variant="success">{formSuccess}</FormAlert>}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-4 py-3">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Assigned role</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {roleMeta.description}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
            roleMeta.badgeClass
          )}
        >
          {roleMeta.label}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="onb-full-name">Full name</Label>
          <Input
            id="onb-full-name"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.fullName)}
          />
          {fieldErrors.fullName && (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              {fieldErrors.fullName[0]}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="onb-designation">Designation / Title</Label>
          <Input
            id="onb-designation"
            value={designation}
            onChange={(event) => setDesignation(event.target.value)}
            placeholder="e.g., Operations Lead"
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.designation)}
          />
          {fieldErrors.designation && (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              {fieldErrors.designation[0]}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="onb-department">Department</Label>
          <select
            id="onb-department"
            value={departmentId}
            onChange={(event) => setDepartmentId(event.target.value)}
            disabled={submitting}
            className={SELECT_CLASS}
          >
            <option value="">Select department (optional)</option>
            {departments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.name}
              </option>
            ))}
          </select>
          {fieldErrors.departmentId && (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              {fieldErrors.departmentId[0]}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="onb-phone">Phone (optional)</Label>
          <Input
            id="onb-phone"
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="+91 98765 43210"
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.phone)}
          />
          {fieldErrors.phone && (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              {fieldErrors.phone[0]}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="onb-timezone">Timezone</Label>
          <select
            id="onb-timezone"
            value={timezone}
            onChange={(event) => setTimezone(event.target.value)}
            disabled={submitting}
            className={SELECT_CLASS}
          >
            {COMMON_TIMEZONES.map((tz) => (
              <option key={tz.value} value={tz.value}>
                {tz.label}
              </option>
            ))}
          </select>
          {fieldErrors.timezone && (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              {fieldErrors.timezone[0]}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="onb-capacity">Weekly capacity (hours)</Label>
          <Input
            id="onb-capacity"
            type="number"
            min={1}
            max={168}
            step={0.5}
            value={weeklyCapacityHours}
            onChange={(event) => setWeeklyCapacityHours(event.target.value)}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.weeklyCapacityHours)}
          />
          {fieldErrors.weeklyCapacityHours && (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              {fieldErrors.weeklyCapacityHours[0]}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <Link
          href="/workspace"
          className="text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          Skip for now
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
