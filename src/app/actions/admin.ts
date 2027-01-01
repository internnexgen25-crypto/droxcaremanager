"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSessionContext } from "@/lib/auth/session";
import { canAssignRole, canPerform } from "@/lib/auth/permissions";
import { isFirebaseConfigured, isServiceRoleConfigured } from "@/lib/env";
import { getFirestoreDb } from "@/lib/firebase/admin";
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
    ctaLabel: "Open Workspace",
    actionPath: "/workspace",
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

const createEmployeeSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters.").max(120),
  email: z.string().trim().email("Enter a valid email address.").max(180),
  password: z.string().min(6, "Password must be at least 6 characters.").max(128),
  role: userRoleSchema.default("member"),
  designation: z.string().trim().max(120).optional().nullable(),
  departmentId: z.string().trim().optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  weeklyCapacityHours: z.coerce.number().int().min(1).max(168).default(40),
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;

export async function createEmployeeAccountAction(
  input: CreateEmployeeInput
): Promise<ActionResult & { userId?: string }> {
  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_users")) {
    return { ok: false, message: "Only Admins or Super Admins can create employee IDs." };
  }

  if (!isServiceRoleConfigured()) {
    return {
      ok: false,
      message: "SUPABASE_SERVICE_ROLE_KEY is required to create employee accounts.",
    };
  }

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) {
    return { ok: false, message: "Admin service unavailable." };
  }

  const parsed = createEmployeeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted employee fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const {
    fullName,
    email,
    password,
    role,
    designation,
    departmentId,
    phone,
    weeklyCapacityHours,
  } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  // Enforce privilege escalation limits
  if (ctx.profile.role !== "super_admin" && role === "super_admin") {
    return { ok: false, message: "Only Super Admins can create Super Admin accounts." };
  }

  const { data: existingProfile } = await adminClient
    .from("profiles")
    .select("id, deleted_at")
    .ilike("email", normalizedEmail)
    .maybeSingle();

  let userId: string | null = existingProfile?.id ?? null;

  if (userId && !existingProfile?.deleted_at) {
    return {
      ok: false,
      message: `An active employee with email "${normalizedEmail}" already exists.`,
    };
  }

  if (userId) {
    const { error: updateErr } = await adminClient.auth.admin.updateUserById(userId, {
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (updateErr) {
      return { ok: false, message: updateErr.message || "Unable to reactivate account." };
    }
  } else {
    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (createErr) {
      const { data: listData } = await adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      const existingAuth = listData?.users?.find(
        (u) => (u.email ?? "").toLowerCase() === normalizedEmail
      );
      if (!existingAuth) {
        return {
          ok: false,
          message: createErr.message || "Unable to create employee account.",
        };
      }
      userId = existingAuth.id;
      await adminClient.auth.admin.updateUserById(userId, {
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
    } else {
      userId = created.user.id;
    }
  }

  const { error: profileErr } = await adminClient.from("profiles").upsert(
    {
      id: userId,
      email: normalizedEmail,
      full_name: fullName,
      role,
      designation: designation || null,
      department_id: departmentId || null,
      phone: phone || null,
      weekly_capacity_hours: weeklyCapacityHours,
      is_active: true,
      deleted_at: null,
    },
    { onConflict: "id" }
  );

  if (profileErr) {
    return { ok: false, message: profileErr.message || "Account created, but profile save failed." };
  }

  await recordAuditLog(adminClient, {
    actorId: ctx.userId,
    entityType: "profile",
    entityId: userId,
    action: "employee_created",
    details: { email: normalizedEmail, full_name: fullName, role },
  });

  revalidatePath("/users");
  revalidatePath("/team");
  revalidatePath("/chat");
  revalidatePath("/tasks");
  revalidatePath("/audit-logs");
  return {
    ok: true,
    userId,
    message: `Employee ID created for ${fullName} (${normalizedEmail}).`,
  };
}

export async function resetEmployeeLocalPasswordAction(
  targetUserId: string,
  newPassword: string
): Promise<ActionResult> {
  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_users")) {
    return { ok: false, message: "Insufficient permissions." };
  }

  if (!newPassword || newPassword.length < 6) {
    return { ok: false, message: "Password must be at least 6 characters." };
  }

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) {
    return { ok: false, message: "Service role configuration required." };
  }

  const { data: target } = await adminClient
    .from("profiles")
    .select("id, role, full_name")
    .eq("id", targetUserId)
    .is("deleted_at", null)
    .maybeSingle();

  if (!target) return { ok: false, message: "Employee not found." };
  if (target.role === "super_admin" && ctx.profile.role !== "super_admin") {
    return { ok: false, message: "Only Super Admins can reset another Super Admin's password." };
  }

  const { error } = await adminClient.auth.admin.updateUserById(targetUserId, {
    password: newPassword,
    email_confirm: true,
  });

  if (error) return { ok: false, message: error.message || "Unable to update password." };

  await recordAuditLog(adminClient, {
    actorId: ctx.userId,
    entityType: "profile",
    entityId: targetUserId,
    action: "employee_password_reset",
    details: { target_name: target.full_name },
  });

  revalidatePath("/audit-logs");
  return { ok: true, message: `Password updated for ${target.full_name}.` };
}

export async function syncFirebaseEmployeesAction(): Promise<
  ActionResult & { syncedCount?: number }
> {
  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_users")) {
    return { ok: false, message: "Only Admins or Super Admins can sync Firebase employees." };
  }

  if (!isFirebaseConfigured()) {
    return {
      ok: false,
      message:
        "Firebase is not configured in environment variables (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).",
    };
  }

  const adminClient = createAdminSupabaseClient();
  const db = getFirestoreDb();
  if (!adminClient || !db) {
    return { ok: false, message: "Firebase or Supabase Admin client unavailable." };
  }

  const snapshot = await db.collection("users").limit(250).get();
  if (snapshot.empty) {
    return { ok: true, syncedCount: 0, message: "No user records found in Firestore." };
  }

  const { data: existingProfiles } = await adminClient
    .from("profiles")
    .select("id, email, role");

  const profileByEmail = new Map(
    (existingProfiles ?? []).map((p) => [String(p.email).toLowerCase(), p])
  );

  let authUsersCache: Map<string, string> | null = null;
  async function findAuthUserIdByEmail(email: string): Promise<string | null> {
    if (!authUsersCache) {
      const { data } = await adminClient!.auth.admin.listUsers({ page: 1, perPage: 1000 });
      authUsersCache = new Map(
        (data?.users ?? [])
          .filter((u) => Boolean(u.email))
          .map((u) => [u.email!.toLowerCase(), u.id])
      );
    }
    return authUsersCache.get(email) ?? null;
  }

  let syncedCount = 0;

  for (const doc of snapshot.docs) {
    const u = doc.data() as {
      email?: string;
      name?: string;
      fullName?: string;
      full_name?: string;
      role?: string;
      portalRole?: string;
      designation?: string;
      jobTitle?: string;
      position?: string;
      phone?: string;
      mobile?: string;
      isExEmployee?: boolean;
      offerSigned?: boolean;
      isActive?: boolean;
      disabled?: boolean;
      isSuperAdmin?: boolean;
    };

    if (u.isExEmployee === true || u.offerSigned === false || u.isActive === false || u.disabled === true) {
      continue;
    }

    const rawEmail = String(u.email ?? "").trim().toLowerCase();
    if (!rawEmail || !rawEmail.includes("@")) continue;

    const fullName = String(
      u.fullName ?? u.full_name ?? u.name ?? rawEmail.split("@")[0] ?? "Employee"
    ).trim();
    const rawRole = String(u.portalRole ?? u.role ?? "").trim().toLowerCase();

    const existing = profileByEmail.get(rawEmail);
    let mappedRole: UserRole = "member";
    if (u.isSuperAdmin === true || rawRole === "super_admin" || rawRole === "superadmin" || rawRole === "founder") {
      mappedRole = "super_admin";
    } else if (rawRole === "admin" || rawRole === "hr" || rawRole === "hr_admin" || rawRole === "manager") {
      mappedRole = existing?.role === "super_admin" ? "super_admin" : "admin";
    } else if (rawRole === "team_lead" || rawRole === "lead") {
      mappedRole = existing?.role === "super_admin" ? "super_admin" : "team_lead";
    }

    let userId = existing?.id ?? (await findAuthUserIdByEmail(rawEmail));

    if (!userId) {
      const { data: created } = await adminClient.auth.admin.createUser({
        email: rawEmail,
        email_confirm: true,
        user_metadata: { full_name: fullName, firestore_uid: doc.id },
      });
      userId = created.user?.id ?? null;
    }

    if (!userId) continue;

    const { error: upsertErr } = await adminClient.from("profiles").upsert(
      {
        id: userId,
        email: rawEmail,
        full_name: fullName,
        designation: u.designation ?? u.jobTitle ?? u.position ?? null,
        phone: u.phone ?? u.mobile ?? null,
        role: mappedRole,
        is_active: true,
        deleted_at: null,
      },
      { onConflict: "id" }
    );

    if (!upsertErr) syncedCount += 1;
  }

  await recordAuditLog(adminClient, {
    actorId: ctx.userId,
    entityType: "profile",
    entityId: "firebase-sync",
    action: "firebase_employees_synced",
    details: { synced_count: syncedCount },
  });

  revalidatePath("/users");
  revalidatePath("/team");
  revalidatePath("/chat");
  revalidatePath("/tasks");
  revalidatePath("/audit-logs");

  return {
    ok: true,
    syncedCount,
    message: `Synced ${syncedCount} active Firebase employee${syncedCount === 1 ? "" : "s"} into the Employee List.`,
  };
}
