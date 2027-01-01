"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { recordAuditLog } from "@/lib/audit";
import { isSuperAdminRole } from "@/lib/utils";
import {
  companySetupSchema,
  onboardingProfileSchema,
  type CompanySetupInput,
  type OnboardingProfileInput,
} from "@/lib/validation/auth";

export interface ActionResult {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string[]>;
}

export async function signOutAction(): Promise<void> {
  const supabase = await createServerSupabaseClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
  redirect("/login");
}

export async function updateOnboardingProfileAction(
  input: OnboardingProfileInput
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      ok: false,
      message: "Supabase is not configured. Add environment variables in .env.local first.",
    };
  }

  const ctx = await getSessionContext();
  if (!ctx) {
    return { ok: false, message: "Your session has expired. Please sign in again." };
  }

  if (!ctx.profile.is_active) {
    return { ok: false, message: "Your account is currently disabled." };
  }

  const parsed = onboardingProfileSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please review the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { fullName, designation, departmentId, phone, timezone, weeklyCapacityHours } =
    parsed.data;

  // Never allow client-supplied role or account status changes.
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      designation: designation || null,
      department_id: departmentId || null,
      phone: phone || null,
      timezone,
      weekly_capacity_hours: weeklyCapacityHours,
    })
    .eq("id", ctx.userId);

  if (error) {
    return {
      ok: false,
      message: error.message || "Unable to save your profile right now.",
    };
  }

  revalidatePath("/workspace");
  revalidatePath("/onboarding");
  return { ok: true, message: "Profile updated successfully." };
}

const profileSettingsSchema = onboardingProfileSchema.extend({
  avatarUrl: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .nullable()
    .or(z.literal("")),
});

export async function updateProfileSettingsAction(
  input: z.infer<typeof profileSettingsSchema>
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      ok: false,
      message: "Supabase is not configured. Add environment variables in .env.local first.",
    };
  }

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) {
    return { ok: false, message: "Authentication required." };
  }

  const parsed = profileSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please review the highlighted profile fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const {
    fullName,
    designation,
    departmentId,
    phone,
    timezone,
    weeklyCapacityHours,
    avatarUrl,
  } = parsed.data;

  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      designation: designation || null,
      department_id: departmentId || null,
      phone: phone || null,
      timezone,
      weekly_capacity_hours: weeklyCapacityHours,
      avatar_url: avatarUrl || null,
    })
    .eq("id", ctx.userId);

  if (error) {
    return { ok: false, message: error.message || "Unable to save profile settings." };
  }

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "profile",
    entityId: ctx.userId,
    action: "profile_updated",
    details: { full_name: fullName, designation: designation || null, timezone },
  });

  revalidatePath("/settings");
  revalidatePath("/my-workspace");
  revalidatePath("/workspace");
  revalidatePath("/team");
  revalidatePath("/users");
  revalidatePath("/tasks");
  revalidatePath("/audit-logs");
  return { ok: true, message: "Profile settings saved." };
}

export async function updateCompanySettingsAction(
  input: CompanySetupInput
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      ok: false,
      message: "Supabase is not configured. Add environment variables in .env.local first.",
    };
  }

  const ctx = await getSessionContext();
  if (!ctx) {
    return { ok: false, message: "Please sign in as a Super Admin to configure the workspace." };
  }

  if (!ctx.profile.is_active || !isSuperAdminRole(ctx.profile.role)) {
    return {
      ok: false,
      message: "Only a Super Admin can update company-wide workspace settings.",
    };
  }

  const parsed = companySetupSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please review the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const {
    companyName,
    defaultTimezone,
    workHoursStart,
    workHoursEnd,
    escalationHoursOverdue,
    staleTaskHours,
    emailNotificationsEnabled,
  } = parsed.data;

  const { error } = await supabase
    .from("system_settings")
    .update({
      company_name: companyName,
      default_timezone: defaultTimezone,
      work_hours_start: workHoursStart,
      work_hours_end: workHoursEnd,
      escalation_hours_overdue: escalationHoursOverdue,
      stale_task_hours: staleTaskHours,
      email_notifications_enabled: emailNotificationsEnabled,
      updated_by: ctx.userId,
    })
    .eq("id", 1);

  if (error) {
    return {
      ok: false,
      message: error.message || "Unable to save workspace settings.",
    };
  }

  revalidatePath("/setup");
  revalidatePath("/workspace");
  return { ok: true, message: "Workspace settings saved." };
}
