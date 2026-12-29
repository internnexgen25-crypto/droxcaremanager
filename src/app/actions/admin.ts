"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { canAssignRole, canPerform } from "@/lib/auth/permissions";
import {
  createDepartmentSchema,
  notificationPrefsSchema,
  userRoleSchema,
  type NotificationPrefsInput,
} from "@/lib/validation/workspace";
import { sendNotificationEmail } from "@/lib/email";
import { recordAuditLog } from "@/lib/audit";
import type { ActionResult } from "@/app/actions/auth";
import type { UserRole } from "@/types/database";

export async function sendTestEmailAction(recipientEmail: string): Promise<ActionResult> {
  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_operational_settings")) {
    return { ok: false, message: "Only Admins or Super Admins can send test emails." };
  }

  const trimmed = recipientEmail.trim();
  if (!trimmed || !trimmed.includes("@")) {
    return { ok: false, message: "Enter a valid recipient email address." };
  }

  const result = await sendNotificationEmail({
    to: trimmed,
    subject: "Droxcare Manager Portal — Test Notification",
    eyebrow: "SMTP / EMAIL VERIFICATION",
    title: "Your branded email delivery is working!",
    message:
      "This test notification confirms that Droxcare Manager Portal can deliver executive task alerts, deadline reminders, and follow-up updates cleanly.",
    priorityBadge: {
      label: "High",
      color: "#FF5800",
      bg: "#FFF2EA",
    },
    meta: [
      { label: "Workspace", value: "Droxcare Manager Portal" },
      { label: "Triggered By", value: `${ctx.profile.full_name} (${ctx.email})` },
      { label: "Timezone", value: "Asia/Kolkata (IST)" },
    ],
    ctaLabel: "Open Dashboard",
    actionPath: "/dashboard",
  });

  if (!result.sent) {
    return {
      ok: false,
      message:
        result.error ||
        "Email provider is not configured. Add SMTP_USER & SMTP_PASS (Gmail App Password) or RESEND_API_KEY in .env.local.",
    };
  }

  const supabase = await createServerSupabaseClient();
  if (supabase) {
    await recordAuditLog(supabase, {
      actorId: ctx.userId,
      entityType: "email",
      entityId: trimmed,
      action: "test_email_sent",
      details: { provider: result.provider, recipient: trimmed },
    });
    revalidatePath("/audit-logs");
  }

  return {
    ok: true,
    message: `Test email sent via ${result.provider.toUpperCase()} to ${trimmed}.`,
  };
}

export async function updateUserRoleAction(
  targetUserId: string,
  nextRole: UserRole
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_users")) {
    return { ok: false, message: "Insufficient permissions." };
  }

  const parsedRole = userRoleSchema.safeParse(nextRole);
  if (!parsedRole.success) return { ok: false, message: "Invalid role." };

  const { data: target } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", targetUserId)
    .is("deleted_at", null)
    .maybeSingle();

  if (!target) return { ok: false, message: "User profile not found." };

  const check = canAssignRole(
    ctx.profile.role,
    ctx.userId,
    target.id,
    target.role as UserRole,
    parsedRole.data
  );
  if (!check.allowed) {
    return { ok: false, message: check.reason || "Role change denied." };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ role: parsedRole.data })
    .eq("id", targetUserId);

  if (error) return { ok: false, message: error.message };

  await supabase.from("audit_logs").insert({
    actor_id: ctx.userId,
    entity_type: "profile",
    entity_id: targetUserId,
    action: "role_updated",
    details: { old_role: target.role, new_role: parsedRole.data },
  });

  revalidatePath("/users");
  revalidatePath("/team");
  return { ok: true, message: "User role updated." };
}

export async function toggleUserActiveAction(
  targetUserId: string,
  isActive: boolean
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_users")) {
    return { ok: false, message: "Insufficient permissions." };
  }

  if (targetUserId === ctx.userId) {
    return { ok: false, message: "You cannot deactivate your own account." };
  }

  const { data: target } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", targetUserId)
    .is("deleted_at", null)
    .maybeSingle();

  if (!target) return { ok: false, message: "User not found." };

  if (target.role === "super_admin" && ctx.profile.role !== "super_admin") {
    return { ok: false, message: "Only Super Admins can modify a Super Admin account." };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ is_active: isActive })
    .eq("id", targetUserId);

  if (error) return { ok: false, message: error.message };

  await supabase.from("audit_logs").insert({
    actor_id: ctx.userId,
    entity_type: "profile",
    entity_id: targetUserId,
    action: isActive ? "account_activated" : "account_deactivated",
    details: {},
  });

  revalidatePath("/users");
  revalidatePath("/team");
  return { ok: true, message: isActive ? "Account activated." : "Account deactivated." };
}

export async function updateUserDepartmentAction(
  targetUserId: string,
  departmentId: string | null
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_departments")) {
    return { ok: false, message: "Insufficient permissions." };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ department_id: departmentId || null })
    .eq("id", targetUserId);

  if (error) return { ok: false, message: error.message };

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "profile",
    entityId: targetUserId,
    action: "department_updated",
    details: { department_id: departmentId || null },
  });

  revalidatePath("/users");
  revalidatePath("/team");
  revalidatePath("/audit-logs");
  return { ok: true, message: "Department updated." };
}

export async function createDepartmentAction(
  name: string,
  description?: string
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_departments")) {
    return { ok: false, message: "Insufficient permissions." };
  }

  const parsed = createDepartmentSchema.safeParse({ name, description });
  if (!parsed.success) {
    return {
      ok: false,
      message: "Check department name.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { data: createdDept, error } = await supabase
    .from("departments")
    .insert({
      name: parsed.data.name,
      description: parsed.data.description || null,
    })
    .select("id")
    .single();

  if (error) return { ok: false, message: error.message };

  if (createdDept) {
    await recordAuditLog(supabase, {
      actorId: ctx.userId,
      entityType: "department",
      entityId: createdDept.id,
      action: "department_created",
      details: { name: parsed.data.name },
    });
  }

  revalidatePath("/users");
  revalidatePath("/team");
  revalidatePath("/onboarding");
  revalidatePath("/audit-logs");
  return { ok: true, message: "Department created." };
}

export async function saveNotificationPreferencesAction(
  input: NotificationPrefsInput
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) {
    return { ok: false, message: "Authentication required." };
  }

  const parsed = notificationPrefsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid notification preferences." };
  }

  const { error } = await supabase.from("notification_preferences").upsert(
    {
      user_id: ctx.userId,
      ...parsed.data,
    },
    { onConflict: "user_id" }
  );

  if (error) return { ok: false, message: error.message };

  // Keep profiles.notification_preferences synchronized
  await supabase
    .from("profiles")
    .update({
      notification_preferences: {
        in_app: parsed.data.in_app_enabled,
        email: parsed.data.email_enabled,
        task_assigned: parsed.data.task_assigned,
        task_reassigned: parsed.data.task_reassigned,
        deadline_approaching: parsed.data.deadline_approaching,
        task_overdue: parsed.data.task_overdue,
        follow_up_due: parsed.data.follow_up_due,
        follow_up_missed: parsed.data.follow_up_missed,
        status_changed: parsed.data.status_changed,
        new_comment: parsed.data.new_comment,
        mention: parsed.data.mention,
        task_completed: parsed.data.task_completed,
        extension_requested: parsed.data.extension_requested,
      },
    })
    .eq("id", ctx.userId);

  revalidatePath("/settings");
  return { ok: true, message: "Notification preferences saved." };
}
