"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import { notifyUserWithEmail } from "@/lib/notify";
import { recordAuditLog } from "@/lib/audit";
import {
  normalizeProjectMembers,
  projectFormSchema,
  type ProjectFormInput,
} from "@/lib/validation/project";
import type { ActionResult } from "@/app/actions/auth";
import type { ProjectStatus, TaskPriority } from "@/types/database";

export async function createProjectAction(
  input: ProjectFormInput
): Promise<ActionResult & { projectId?: string }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_projects")) {
    return { ok: false, message: "Only Admins and Super Admins can create projects." };
  }

  const parsed = projectFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Check project fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const effectiveOwnerId = parsed.data.ownerId || ctx.userId;
  const normalizedMembers = normalizeProjectMembers({
    members: parsed.data.members,
    memberIds: parsed.data.memberIds,
    ownerId: effectiveOwnerId,
  });

  const { data: created, error } = await supabase
    .from("projects")
    .insert({
      code: parsed.data.code.toUpperCase(),
      name: parsed.data.name,
      description: parsed.data.description || null,
      color: parsed.data.color,
      status: parsed.data.status,
      priority: parsed.data.priority,
      team_id: parsed.data.teamId || null,
      owner_id: effectiveOwnerId,
      department_id: parsed.data.departmentId || null,
      start_date: parsed.data.startDate || null,
      due_date: parsed.data.dueDate || null,
      actual_completed_at:
        parsed.data.status === "completed" ? new Date().toISOString() : null,
      completion_percent: parsed.data.status === "completed" ? 100 : 0,
    })
    .select("id")
    .single();

  if (error || !created) {
    return { ok: false, message: error?.message || "Unable to create project." };
  }

  if (normalizedMembers.length > 0) {
    const { error: memberError } = await supabase.from("project_members").upsert(
      normalizedMembers.map((m) => ({
        project_id: created.id,
        user_id: m.userId,
        role: m.role,
        added_by: ctx.userId,
      })),
      { onConflict: "project_id,user_id" }
    );
    if (memberError) {
      return {
        ok: false,
        message: memberError.message || "Project created, but assigning members failed.",
      };
    }
  }

  await supabase.from("project_activity_logs").insert({
    project_id: created.id,
    actor_id: ctx.userId,
    action: "project_created",
    details: {
      name: parsed.data.name,
      status: parsed.data.status,
      priority: parsed.data.priority,
      member_count: normalizedMembers.length,
    },
  });

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "project",
    entityId: created.id,
    action: "project_created",
    details: {
      code: parsed.data.code.toUpperCase(),
      name: parsed.data.name,
      status: parsed.data.status,
      member_count: normalizedMembers.length,
    },
  });

  if (effectiveOwnerId && effectiveOwnerId !== ctx.userId) {
    await notifyUserWithEmail(supabase, {
      recipientId: effectiveOwnerId,
      actorId: ctx.userId,
      type: "task_assigned",
      prefKey: "task_assigned",
      title: `Assigned as Project Manager: ${parsed.data.name}`,
      message: `${ctx.profile.full_name} assigned you to manage project ${parsed.data.code.toUpperCase()}.`,
      actionUrl: `/projects/${created.id}`,
      emailPayload: {
        subject: `New Project Ownership: ${parsed.data.code.toUpperCase()} — ${parsed.data.name}`,
        eyebrow: "PROJECT MANAGER ASSIGNMENT",
        title: parsed.data.name,
        message: `${ctx.profile.full_name} created a project and assigned you as Project Manager.`,
        meta: [
          { label: "Project Code", value: parsed.data.code.toUpperCase() },
          { label: "Target Date", value: parsed.data.dueDate || "Not set" },
          { label: "Assigned By", value: ctx.profile.full_name },
        ],
        ctaLabel: "Open Project Command Center",
        actionPath: `/projects/${created.id}`,
      },
    });
  }

  revalidatePath("/projects");
  revalidatePath(`/projects/${created.id}`);
  revalidatePath("/dashboard");
  revalidatePath("/team");
  revalidatePath("/audit-logs");
  return { ok: true, projectId: created.id, message: "Project created." };
}

export async function updateProjectAction(
  projectId: string,
  input: ProjectFormInput
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_projects")) {
    return { ok: false, message: "Only Admins and Super Admins can edit projects." };
  }

  const parsed = projectFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Check project fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const effectiveOwnerId = parsed.data.ownerId || ctx.userId;
  const normalizedMembers = normalizeProjectMembers({
    members: parsed.data.members,
    memberIds: parsed.data.memberIds,
    ownerId: effectiveOwnerId,
  });

  const updatePayload: Record<string, unknown> = {
    code: parsed.data.code.toUpperCase(),
    name: parsed.data.name,
    description: parsed.data.description || null,
    color: parsed.data.color,
    status: parsed.data.status,
    priority: parsed.data.priority,
    team_id: parsed.data.teamId || null,
    owner_id: effectiveOwnerId,
    department_id: parsed.data.departmentId || null,
    start_date: parsed.data.startDate || null,
    due_date: parsed.data.dueDate || null,
    archived_at: parsed.data.status === "archived" ? new Date().toISOString() : null,
  };

  if (parsed.data.status === "completed") {
    updatePayload.actual_completed_at = new Date().toISOString();
    updatePayload.completion_percent = 100;
  }

  const { error } = await supabase
    .from("projects")
    .update(updatePayload)
    .eq("id", projectId)
    .is("deleted_at", null);

  if (error) {
    return { ok: false, message: error.message || "Unable to update project." };
  }

  const { data: existingMemberRows } = await supabase
    .from("project_members")
    .select("user_id")
    .eq("project_id", projectId);

  const nextMemberIds = new Set(normalizedMembers.map((m) => m.userId));
  const removedUserIds = (existingMemberRows ?? [])
    .map((r) => r.user_id)
    .filter((uid) => !nextMemberIds.has(uid));

  if (removedUserIds.length > 0) {
    await supabase
      .from("project_members")
      .delete()
      .eq("project_id", projectId)
      .in("user_id", removedUserIds);
  }

  if (normalizedMembers.length > 0) {
    const { error: memberError } = await supabase.from("project_members").upsert(
      normalizedMembers.map((m) => ({
        project_id: projectId,
        user_id: m.userId,
        role: m.role,
        added_by: ctx.userId,
      })),
      { onConflict: "project_id,user_id" }
    );
    if (memberError) {
      return { ok: false, message: memberError.message || "Failed to update project members." };
    }
  }

  await supabase.from("project_activity_logs").insert({
    project_id: projectId,
    actor_id: ctx.userId,
    action: "project_updated",
    details: {
      code: parsed.data.code.toUpperCase(),
      name: parsed.data.name,
      status: parsed.data.status,
      member_count: normalizedMembers.length,
    },
  });

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "project",
    entityId: projectId,
    action: "project_updated",
    details: {
      code: parsed.data.code.toUpperCase(),
      name: parsed.data.name,
      status: parsed.data.status,
      member_count: normalizedMembers.length,
    },
  });

  revalidatePath("/projects");
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/projects/${projectId}/edit`);
  revalidatePath("/dashboard");
  revalidatePath("/team");
  revalidatePath("/audit-logs");
  return { ok: true, message: "Project updated." };
}

export async function updateProjectStatusAction(
  projectId: string,
  status: ProjectStatus
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_projects")) {
    return { ok: false, message: "Insufficient permissions to update project status." };
  }

  const payload: Record<string, unknown> = {
    status,
    archived_at: status === "archived" ? new Date().toISOString() : null,
  };
  if (status === "completed") {
    payload.actual_completed_at = new Date().toISOString();
    payload.completion_percent = 100;
  }

  const { error } = await supabase.from("projects").update(payload).eq("id", projectId);
  if (error) return { ok: false, message: error.message };

  await supabase.from("project_activity_logs").insert({
    project_id: projectId,
    actor_id: ctx.userId,
    action: "status_changed",
    details: { status },
  });

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "project",
    entityId: projectId,
    action: "project_status_changed",
    details: { status },
  });

  revalidatePath("/projects");
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/dashboard");
  revalidatePath("/team");
  revalidatePath("/audit-logs");
  return { ok: true, message: "Project status updated." };
}

export async function updateProjectPriorityAction(
  projectId: string,
  priority: TaskPriority
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };
  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_projects")) {
    return { ok: false, message: "Insufficient permissions." };
  }
  const { error } = await supabase.from("projects").update({ priority }).eq("id", projectId);
  if (error) return { ok: false, message: error.message };
  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "project",
    entityId: projectId,
    action: "project_priority_changed",
    details: { priority },
  });
  revalidatePath("/projects");
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/audit-logs");
  return { ok: true };
}

const dailyProgressSchema = z.object({
  projectId: z.string().uuid(),
  progressDate: z.string().min(1),
  workCompleted: z.string().trim().min(3, "Describe the work completed today.").max(3000),
  tasksCompletedCount: z.coerce.number().int().min(0).max(500),
  tasksInProgressCount: z.coerce.number().int().min(0).max(500),
  tasksPendingCount: z.coerce.number().int().min(0).max(500),
  blockers: z.string().trim().max(1500).optional().or(z.literal("")),
  nextDayPlan: z.string().trim().max(1500).optional().or(z.literal("")),
  timeSpentHours: z.coerce.number().min(0).max(24),
  progressPercent: z.coerce.number().int().min(0).max(100),
});

export async function submitDailyProgressAction(
  input: z.infer<typeof dailyProgressSchema>
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) return { ok: false, message: "Authentication required." };

  const parsed = dailyProgressSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Check daily progress fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  // Append-only: never overwrite previous daily progress history
  const { error } = await supabase.from("project_daily_progress").insert({
    project_id: parsed.data.projectId,
    author_id: ctx.userId,
    progress_date: parsed.data.progressDate,
    work_completed: parsed.data.workCompleted,
    tasks_completed_count: parsed.data.tasksCompletedCount,
    tasks_in_progress_count: parsed.data.tasksInProgressCount,
    tasks_pending_count: parsed.data.tasksPendingCount,
    blockers: parsed.data.blockers || null,
    next_day_plan: parsed.data.nextDayPlan || null,
    time_spent_hours: parsed.data.timeSpentHours,
    progress_percent: parsed.data.progressPercent,
  });

  if (error) return { ok: false, message: error.message };

  await supabase.from("project_activity_logs").insert({
    project_id: parsed.data.projectId,
    actor_id: ctx.userId,
    action: "daily_progress_submitted",
    details: { date: parsed.data.progressDate, progress_percent: parsed.data.progressPercent },
  });

  if (parsed.data.blockers && parsed.data.blockers.trim().length > 0) {
    const { data: proj } = await supabase
      .from("projects")
      .select("id, code, name, owner_id")
      .eq("id", parsed.data.projectId)
      .maybeSingle();

    if (proj?.owner_id && proj.owner_id !== ctx.userId) {
      await notifyUserWithEmail(supabase, {
        recipientId: proj.owner_id,
        actorId: ctx.userId,
        type: "status_changed",
        prefKey: "status_changed",
        title: `Blocker reported on ${proj.code}`,
        message: `${ctx.profile.full_name} reported a blocker on ${proj.name}: ${parsed.data.blockers.slice(0, 120)}`,
        actionUrl: `/projects/${proj.id}`,
        emailPayload: {
          subject: `Blocker Alert: ${proj.code} — ${proj.name}`,
          eyebrow: "PROJECT BLOCKER REPORTED",
          title: `Blocker on ${proj.name}`,
          message: `${ctx.profile.full_name} submitted a daily progress report flagging an active blocker.`,
          meta: [
            { label: "Project", value: `${proj.code} — ${proj.name}` },
            { label: "Progress %", value: `${parsed.data.progressPercent}%` },
            { label: "Blocker", value: parsed.data.blockers },
          ],
          ctaLabel: "Review Daily Progress",
          actionPath: `/projects/${proj.id}`,
        },
      });
    }
  }

  revalidatePath(`/projects/${parsed.data.projectId}`);
  revalidatePath("/projects");
  revalidatePath("/dashboard");
  return { ok: true, message: "Daily progress recorded in project history." };
}

export async function createMilestoneAction(input: {
  projectId: string;
  title: string;
  description?: string;
  phase: "planning" | "milestone" | "delivery" | "meeting";
  dueDate: string;
  status: "upcoming" | "ongoing" | "completed" | "delayed";
}): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_projects")) {
    return { ok: false, message: "Only Admins and Super Admins can add milestones." };
  }

  const { error } = await supabase.from("project_milestones").insert({
    project_id: input.projectId,
    title: input.title.trim(),
    description: input.description?.trim() || null,
    phase: input.phase,
    due_date: input.dueDate,
    status: input.status,
    completed_at: input.status === "completed" ? new Date().toISOString() : null,
    created_by: ctx.userId,
  });

  if (error) return { ok: false, message: error.message };

  revalidatePath(`/projects/${input.projectId}`);
  return { ok: true, message: "Milestone added to timeline." };
}

export async function updateMilestoneStatusAction(
  milestoneId: string,
  projectId: string,
  status: "upcoming" | "ongoing" | "completed" | "delayed"
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_projects")) {
    return { ok: false, message: "Only Admins and Super Admins can update milestones." };
  }

  const { error } = await supabase
    .from("project_milestones")
    .update({
      status,
      completed_at: status === "completed" ? new Date().toISOString() : null,
    })
    .eq("id", milestoneId);

  if (error) return { ok: false, message: error.message };

  await supabase.from("project_activity_logs").insert({
    project_id: projectId,
    actor_id: ctx.userId,
    action: "milestone_updated",
    details: { milestone_id: milestoneId, status },
  });

  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/dashboard");
  return { ok: true, message: "Milestone status updated." };
}
