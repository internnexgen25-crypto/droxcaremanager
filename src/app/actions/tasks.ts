"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import { computeReminderTimestamp } from "@/lib/timezone";
import { notifyUserWithEmail } from "@/lib/notify";
import { recordAuditLog } from "@/lib/audit";
import { PRIORITY_META, STATUS_META } from "@/lib/utils";
import {
  createExtensionRequestSchema,
  createReminderSchema,
  createTaskSchema,
  submitTaskDailyProgressSchema,
  updateTaskSchema,
  type CreateExtensionRequestInput,
  type CreateTaskInput,
  type SubmitTaskDailyProgressInput,
  type UpdateTaskInput,
} from "@/lib/validation/workspace";
import type { ActionResult } from "@/app/actions/auth";
import type { ReminderType, TaskStatus } from "@/types/database";

export async function createTaskAction(
  input: CreateTaskInput
): Promise<ActionResult & { taskId?: string }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) {
    return { ok: false, message: "Authentication required." };
  }

  const parsed = createTaskSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the task details.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const canAssignOthers = canPerform(ctx.profile.role, "assign_tasks");
  const requestedAssignee = parsed.data.primaryAssigneeId || null;

  if (requestedAssignee && requestedAssignee !== ctx.userId && !canAssignOthers) {
    return {
      ok: false,
      message: "Only Team Leads and above can assign tasks to other members.",
    };
  }

  const primaryAssigneeId = canAssignOthers
    ? requestedAssignee
    : requestedAssignee ?? ctx.userId;

  const baseDescription = parsed.data.description?.trim() || "";
  const extraNotes = parsed.data.additionalInstructions?.trim() || "";
  const combinedDescription = extraNotes
    ? baseDescription
      ? `${baseDescription}\n\nAdditional Instructions:\n${extraNotes}`
      : `Additional Instructions:\n${extraNotes}`
    : baseDescription || null;

  const { data: created, error } = await supabase
    .from("tasks")
    .insert({
      task_code: "",
      title: parsed.data.title,
      description: combinedDescription,
      project_id: parsed.data.projectId || null,
      category_id: parsed.data.categoryId || null,
      parent_task_id: parsed.data.parentTaskId || null,
      created_by: ctx.userId,
      primary_assignee_id: primaryAssigneeId,
      start_date: parsed.data.startDate || null,
      deadline_date: parsed.data.deadlineDate || null,
      deadline_time: parsed.data.deadlineTime || "18:00:00",
      priority: parsed.data.priority,
      status: parsed.data.status,
      estimated_hours: parsed.data.estimatedHours ?? null,
    })
    .select("id, task_code, title")
    .single();

  if (error || !created) {
    return { ok: false, message: error?.message || "Failed to create task." };
  }

  // Record collaborator assignments if permitted
  if (canAssignOthers) {
    const uniqueAssignees = new Set<string>(parsed.data.collaboratorIds ?? []);
    if (primaryAssigneeId) {
      uniqueAssignees.add(primaryAssigneeId);
    }
    if (uniqueAssignees.size > 0) {
      const rows = Array.from(uniqueAssignees).map((userId) => ({
        task_id: created.id,
        user_id: userId,
        role: userId === primaryAssigneeId ? "owner" : "collaborator",
        assigned_by: ctx.userId,
      }));
      await supabase.from("task_assignees").insert(rows);
    }
  }

  // Log immutable activity
  await supabase.from("task_activity_logs").insert({
    task_id: created.id,
    actor_id: ctx.userId,
    action: "created",
    field_name: "status",
    new_value: parsed.data.status,
    metadata: { title: created.title },
  });

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "task",
    entityId: created.id,
    action: "task_created",
    details: {
      task_code: created.task_code,
      title: created.title,
      priority: parsed.data.priority,
      status: parsed.data.status,
      project_id: parsed.data.projectId || null,
    },
  });

  // Notify assignee if different from actor (in-app + branded email respecting preferences)
  if (primaryAssigneeId && primaryAssigneeId !== ctx.userId) {
    const pMeta = PRIORITY_META[parsed.data.priority];
    await notifyUserWithEmail(supabase, {
      recipientId: primaryAssigneeId,
      actorId: ctx.userId,
      taskId: created.id,
      type: "task_assigned",
      prefKey: "task_assigned",
      title: `New task assigned: ${created.task_code}`,
      message: `${ctx.profile.full_name} assigned you "${created.title}".`,
      actionUrl: `/tasks/${created.id}`,
      emailPayload: {
        subject: `New Task Assigned: ${created.task_code} — ${created.title}`,
        eyebrow: "TASK ASSIGNMENT",
        title: created.title,
        message: `${ctx.profile.full_name} assigned you a new task in Droxcare Manager Portal.`,
        priorityBadge: {
          label: pMeta.label,
          color: pMeta.color,
          bg: pMeta.softBg,
        },
        meta: [
          { label: "Task Code", value: created.task_code },
          {
            label: "Deadline",
            value: parsed.data.deadlineDate ? `${parsed.data.deadlineDate} (IST)` : "Not set",
          },
          { label: "Assigned By", value: ctx.profile.full_name },
        ],
        ctaLabel: "Open Task",
        actionPath: `/tasks/${created.id}`,
      },
    });
  }

  revalidatePath("/dashboard");
  revalidatePath("/tasks");
  revalidatePath("/kanban");
  revalidatePath("/calendar");
  revalidatePath("/deadlines");
  return { ok: true, taskId: created.id, message: `Created ${created.task_code}.` };
}

export async function updateTaskAction(input: UpdateTaskInput): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) {
    return { ok: false, message: "Authentication required." };
  }

  const parsed = updateTaskSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Invalid task update.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { data: existing } = await supabase
    .from("tasks")
    .select("id, task_code, title, status, priority, primary_assignee_id, created_by")
    .eq("id", parsed.data.id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!existing) {
    return { ok: false, message: "Task not found or access denied." };
  }

  const updates: Record<string, unknown> = {};
  if (parsed.data.title !== undefined) updates.title = parsed.data.title;
  if (parsed.data.description !== undefined) updates.description = parsed.data.description;
  if (parsed.data.projectId !== undefined) updates.project_id = parsed.data.projectId || null;
  if (parsed.data.primaryAssigneeId !== undefined) {
    if (!canPerform(ctx.profile.role, "assign_tasks")) {
      return { ok: false, message: "Insufficient permissions to reassign tasks." };
    }
    updates.primary_assignee_id = parsed.data.primaryAssigneeId || null;
  }
  if (parsed.data.deadlineDate !== undefined) {
    updates.deadline_date = parsed.data.deadlineDate || null;
  }
  if (parsed.data.deadlineTime !== undefined) {
    updates.deadline_time = parsed.data.deadlineTime || "18:00:00";
  }
  if (parsed.data.priority !== undefined) updates.priority = parsed.data.priority;
  if (parsed.data.status !== undefined) updates.status = parsed.data.status;
  if (parsed.data.progressPercent !== undefined) {
    updates.progress_percent = parsed.data.progressPercent;
  }
  if (parsed.data.actualHours !== undefined) updates.actual_hours = parsed.data.actualHours;
  if (parsed.data.position !== undefined) updates.position = parsed.data.position;

  const { error } = await supabase
    .from("tasks")
    .update(updates)
    .eq("id", parsed.data.id);

  if (error) {
    return { ok: false, message: error.message || "Failed to update task." };
  }

  if (parsed.data.status && parsed.data.status !== existing.status) {
    await supabase.from("task_activity_logs").insert({
      task_id: existing.id,
      actor_id: ctx.userId,
      action: "status_changed",
      field_name: "status",
      old_value: existing.status,
      new_value: parsed.data.status,
    });

    const isDone = parsed.data.status === "completed";
    const statusRecipient =
      isDone && existing.created_by && existing.created_by !== ctx.userId
        ? existing.created_by
        : existing.primary_assignee_id && existing.primary_assignee_id !== ctx.userId
          ? existing.primary_assignee_id
          : null;

    if (statusRecipient) {
      const nextStatusLabel = STATUS_META[parsed.data.status].label;
      await notifyUserWithEmail(supabase, {
        recipientId: statusRecipient,
        actorId: ctx.userId,
        taskId: existing.id,
        type: isDone ? "task_completed" : "status_changed",
        prefKey: isDone ? "task_completed" : "status_changed",
        title: `${existing.task_code} marked ${nextStatusLabel}`,
        message: `${ctx.profile.full_name} updated "${existing.title}" to ${nextStatusLabel}.`,
        actionUrl: `/tasks/${existing.id}`,
        emailPayload: {
          subject: `${existing.task_code} — Status Updated to ${nextStatusLabel}`,
          eyebrow: isDone ? "DELIVERABLE COMPLETED" : "TASK STATUS UPDATE",
          title: existing.title,
          message: `${ctx.profile.full_name} updated the status of "${existing.title}".`,
          meta: [
            { label: "Task Code", value: existing.task_code },
            { label: "Previous Status", value: STATUS_META[existing.status as TaskStatus]?.label ?? existing.status },
            { label: "New Status", value: nextStatusLabel },
            { label: "Updated By", value: ctx.profile.full_name },
          ],
          ctaLabel: "View Task Details",
          actionPath: `/tasks/${existing.id}`,
        },
      });
    }
  }

  if (
    parsed.data.primaryAssigneeId !== undefined &&
    parsed.data.primaryAssigneeId &&
    parsed.data.primaryAssigneeId !== existing.primary_assignee_id &&
    parsed.data.primaryAssigneeId !== ctx.userId
  ) {
    await notifyUserWithEmail(supabase, {
      recipientId: parsed.data.primaryAssigneeId,
      actorId: ctx.userId,
      taskId: existing.id,
      type: "task_reassigned",
      prefKey: "task_reassigned",
      title: `Task reassigned: ${existing.task_code}`,
      message: `${ctx.profile.full_name} reassigned "${existing.title}" to you.`,
      actionUrl: `/tasks/${existing.id}`,
      emailPayload: {
        subject: `Task Reassigned: ${existing.task_code} — ${existing.title}`,
        eyebrow: "TASK REASSIGNMENT",
        title: existing.title,
        message: `${ctx.profile.full_name} transferred ownership of this deliverable to you.`,
        meta: [
          { label: "Task Code", value: existing.task_code },
          { label: "Reassigned By", value: ctx.profile.full_name },
        ],
        ctaLabel: "Open Task",
        actionPath: `/tasks/${existing.id}`,
      },
    });
  }

  revalidatePath("/dashboard");
  revalidatePath("/tasks");
  revalidatePath(`/tasks/${existing.id}`);
  revalidatePath("/kanban");
  revalidatePath("/calendar");
  revalidatePath("/deadlines");
  revalidatePath("/reports");
  revalidatePath("/audit-logs");

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "task",
    entityId: existing.id,
    action: parsed.data.status && parsed.data.status !== existing.status
      ? "task_status_changed"
      : "task_updated",
    details: {
      task_code: existing.task_code,
      title: existing.title,
      updates,
    },
  });

  return { ok: true, message: "Task updated." };
}

export async function updateTaskStatusAction(
  taskId: string,
  status: TaskStatus,
  position?: number
): Promise<ActionResult> {
  return updateTaskAction({ id: taskId, status, position });
}

export async function deleteTaskAction(taskId: string): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "delete_tasks")) {
    return { ok: false, message: "Only Managers and above can delete tasks." };
  }

  const { error } = await supabase
    .from("tasks")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", taskId);

  if (error) {
    return { ok: false, message: error.message || "Unable to archive task." };
  }

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "task",
    entityId: taskId,
    action: "task_deleted",
  });

  revalidatePath("/dashboard");
  revalidatePath("/tasks");
  revalidatePath("/kanban");
  revalidatePath("/deadlines");
  revalidatePath("/audit-logs");
  return { ok: true, message: "Task archived." };
}

export async function saveTaskInternalNoteAction(
  taskId: string,
  content: string
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "view_internal_notes")) {
    return { ok: false, message: "Insufficient permissions for internal notes." };
  }

  const { error } = await supabase.from("task_internal_notes").upsert(
    {
      task_id: taskId,
      content: content.trim(),
      updated_by: ctx.userId,
    },
    { onConflict: "task_id" }
  );

  if (error) return { ok: false, message: error.message };

  revalidatePath(`/tasks/${taskId}`);
  return { ok: true, message: "Internal note saved." };
}

export async function requestDeadlineExtensionAction(
  input: CreateExtensionRequestInput
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) {
    return { ok: false, message: "Authentication required." };
  }

  const parsed = createExtensionRequestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Check extension request fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { data: task } = await supabase
    .from("tasks")
    .select("id, task_code, title, deadline_at, created_by")
    .eq("id", parsed.data.taskId)
    .is("deleted_at", null)
    .maybeSingle();

  if (!task) return { ok: false, message: "Task not found." };

  const { error } = await supabase.from("deadline_extension_requests").insert({
    task_id: task.id,
    requested_by: ctx.userId,
    current_deadline_at: task.deadline_at,
    requested_deadline_date: parsed.data.requestedDeadlineDate,
    requested_deadline_time: parsed.data.requestedDeadlineTime || "18:00:00",
    reason: parsed.data.reason,
    status: "pending",
  });

  if (error) return { ok: false, message: error.message };

  if (task.created_by && task.created_by !== ctx.userId) {
    await notifyUserWithEmail(supabase, {
      recipientId: task.created_by,
      actorId: ctx.userId,
      taskId: task.id,
      type: "extension_requested",
      prefKey: "extension_requested",
      title: `Extension requested: ${task.task_code}`,
      message: `${ctx.profile.full_name} requested a new deadline (${parsed.data.requestedDeadlineDate}).`,
      actionUrl: "/deadlines",
      emailPayload: {
        subject: `Deadline Extension Request: ${task.task_code}`,
        eyebrow: "EXTENSION APPROVAL NEEDED",
        title: task.title,
        message: `${ctx.profile.full_name} requested to move the deadline for this deliverable.`,
        meta: [
          { label: "Task Code", value: task.task_code },
          { label: "Requested Date", value: `${parsed.data.requestedDeadlineDate} (IST)` },
          { label: "Reason", value: parsed.data.reason },
        ],
        ctaLabel: "Review Extension Request",
        actionPath: "/deadlines",
      },
    });
  }

  revalidatePath("/deadlines");
  revalidatePath(`/tasks/${task.id}`);
  return { ok: true, message: "Extension request submitted." };
}

export async function reviewExtensionRequestAction(
  requestId: string,
  decision: "approved" | "rejected",
  reviewNote?: string
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "approve_extensions")) {
    return { ok: false, message: "Only Managers and above can review extensions." };
  }

  const { data: reqRow } = await supabase
    .from("deadline_extension_requests")
    .select(
      "id, task_id, requested_by, requested_deadline_date, requested_deadline_time"
    )
    .eq("id", requestId)
    .maybeSingle();

  if (!reqRow) return { ok: false, message: "Extension request not found." };

  const { error } = await supabase
    .from("deadline_extension_requests")
    .update({
      status: decision,
      reviewed_by: ctx.userId,
      reviewed_at: new Date().toISOString(),
      review_note: reviewNote?.trim() || null,
    })
    .eq("id", requestId);

  if (error) return { ok: false, message: error.message };

  if (decision === "approved") {
    await supabase
      .from("tasks")
      .update({
        deadline_date: reqRow.requested_deadline_date,
        deadline_time: reqRow.requested_deadline_time || "18:00:00",
      })
      .eq("id", reqRow.task_id);
  }

  await notifyUserWithEmail(supabase, {
    recipientId: reqRow.requested_by,
    actorId: ctx.userId,
    taskId: reqRow.task_id,
    type: "extension_reviewed",
    prefKey: "extension_requested",
    title: `Deadline extension ${decision}`,
    message:
      decision === "approved"
        ? `Your deadline extension to ${reqRow.requested_deadline_date} was approved.`
        : `Your deadline extension request was rejected.${reviewNote ? ` Note: ${reviewNote}` : ""}`,
    actionUrl: `/tasks/${reqRow.task_id}`,
    emailPayload: {
      subject: `Deadline Extension ${decision === "approved" ? "Approved" : "Declined"}`,
      eyebrow: "EXTENSION REVIEW DECISION",
      title: `Deadline Extension ${decision === "approved" ? "Approved" : "Rejected"}`,
      message:
        decision === "approved"
          ? `${ctx.profile.full_name} approved your requested deadline (${reqRow.requested_deadline_date} IST).`
          : `${ctx.profile.full_name} reviewed your extension request and declined it.${reviewNote ? ` Reason: ${reviewNote}` : ""}`,
      meta: [
        { label: "Decision", value: decision.toUpperCase() },
        { label: "Requested Date", value: `${reqRow.requested_deadline_date} (IST)` },
        { label: "Reviewed By", value: ctx.profile.full_name },
      ],
      ctaLabel: "Open Task",
      actionPath: `/tasks/${reqRow.task_id}`,
    },
  });

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "task",
    entityId: reqRow.task_id,
    action: `extension_${decision}`,
    details: {
      request_id: requestId,
      requested_deadline_date: reqRow.requested_deadline_date,
      review_note: reviewNote?.trim() || null,
    },
  });

  revalidatePath("/deadlines");
  revalidatePath(`/tasks/${reqRow.task_id}`);
  revalidatePath("/calendar");
  revalidatePath("/dashboard");
  revalidatePath("/audit-logs");
  return { ok: true, message: `Extension ${decision}.` };
}

export async function createReminderAction(input: {
  taskId: string;
  reminderType: ReminderType;
  channel: "in_app" | "email" | "both";
  customDateTimeIso?: string;
}): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) {
    return { ok: false, message: "Authentication required." };
  }

  const parsed = createReminderSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid reminder configuration." };
  }

  const { data: task } = await supabase
    .from("tasks")
    .select("id, deadline_date, deadline_time")
    .eq("id", parsed.data.taskId)
    .is("deleted_at", null)
    .maybeSingle();

  if (!task || !task.deadline_date) {
    return { ok: false, message: "Set a task deadline before adding a reminder." };
  }

  const remindAt = computeReminderTimestamp(
    task.deadline_date,
    task.deadline_time,
    parsed.data.reminderType,
    parsed.data.customDateTimeIso
  );

  if (!remindAt) {
    return { ok: false, message: "Provide a valid custom reminder date & time." };
  }

  const { error } = await supabase.from("reminder_schedules").insert({
    task_id: task.id,
    user_id: ctx.userId,
    reminder_type: parsed.data.reminderType,
    remind_at: remindAt,
    channel: parsed.data.channel,
  });

  if (error) return { ok: false, message: error.message };

  revalidatePath("/deadlines");
  revalidatePath(`/tasks/${task.id}`);
  return { ok: true, message: "Reminder scheduled." };
}

export async function submitTaskDailyProgressAction(
  input: SubmitTaskDailyProgressInput
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) {
    return { ok: false, message: "Authentication required." };
  }

  const parsed = submitTaskDailyProgressSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check daily progress fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { data: task } = await supabase
    .from("tasks")
    .select("id, task_code, title, project_id, progress_percent, created_by, primary_assignee_id")
    .eq("id", parsed.data.taskId)
    .is("deleted_at", null)
    .maybeSingle();

  if (!task) {
    return { ok: false, message: "Task not found or access denied." };
  }

  const { data: inserted, error } = await supabase
    .from("task_daily_progress")
    .insert({
      task_id: task.id,
      author_id: ctx.userId,
      progress_date: parsed.data.progressDate,
      work_done: parsed.data.workDone,
      progress_percent: parsed.data.progressPercent,
      hours_spent: parsed.data.hoursSpent,
      blockers: parsed.data.blockers || null,
      next_step: parsed.data.nextStep || null,
    })
    .select("id")
    .single();

  if (error || !inserted) {
    return { ok: false, message: error?.message || "Failed to log daily task progress." };
  }

  await supabase.from("task_activity_logs").insert({
    task_id: task.id,
    actor_id: ctx.userId,
    action: "daily_progress_logged",
    field_name: "progress_percent",
    old_value: String(task.progress_percent),
    new_value: String(parsed.data.progressPercent),
    metadata: {
      progress_date: parsed.data.progressDate,
      hours_spent: parsed.data.hoursSpent,
      has_blocker: Boolean(parsed.data.blockers),
    },
  });

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "task",
    entityId: task.id,
    action: "task_daily_progress_logged",
    details: {
      task_code: task.task_code,
      title: task.title,
      progress_date: parsed.data.progressDate,
      progress_percent: parsed.data.progressPercent,
      hours_spent: parsed.data.hoursSpent,
      blockers: parsed.data.blockers || null,
    },
  });

  // Notify task creator / primary owner if a blocker was flagged or task reached 100%
  const notifyTarget =
    task.created_by && task.created_by !== ctx.userId
      ? task.created_by
      : task.primary_assignee_id && task.primary_assignee_id !== ctx.userId
        ? task.primary_assignee_id
        : null;

  if (notifyTarget && (parsed.data.blockers || parsed.data.progressPercent === 100)) {
    const isBlocker = Boolean(parsed.data.blockers);
    await notifyUserWithEmail(supabase, {
      recipientId: notifyTarget,
      actorId: ctx.userId,
      taskId: task.id,
      type: parsed.data.progressPercent === 100 ? "task_completed" : "status_changed",
      prefKey: parsed.data.progressPercent === 100 ? "task_completed" : "status_changed",
      title: isBlocker
        ? `Blocker reported on ${task.task_code}`
        : `${task.task_code} reached 100% completion`,
      message: isBlocker
        ? `${ctx.profile.full_name} flagged a blocker (${parsed.data.progressDate}): ${parsed.data.blockers}`
        : `${ctx.profile.full_name} logged 100% daily progress on "${task.title}".`,
      actionUrl: `/tasks/${task.id}`,
      emailPayload: {
        subject: isBlocker
          ? `Blocker Reported: ${task.task_code} — ${task.title}`
          : `Task Completed (100%): ${task.task_code}`,
        eyebrow: isBlocker ? "EVERYDAY PROGRESS BLOCKER" : "DELIVERABLE COMPLETED",
        title: task.title,
        message: isBlocker
          ? `${ctx.profile.full_name} reported a blocker in today's progress update.`
          : `${ctx.profile.full_name} completed this task in today's progress log.`,
        meta: [
          { label: "Task Code", value: task.task_code },
          { label: "Date", value: parsed.data.progressDate },
          { label: "Progress", value: `${parsed.data.progressPercent}%` },
          ...(isBlocker
            ? [{ label: "Blocker", value: String(parsed.data.blockers) }]
            : [{ label: "Work Done", value: parsed.data.workDone.slice(0, 180) }]),
        ],
        ctaLabel: "Inspect Task Progress",
        actionPath: `/tasks/${task.id}`,
      },
    });
  }

  revalidatePath("/dashboard");
  revalidatePath("/tasks");
  revalidatePath(`/tasks/${task.id}`);
  if (task.project_id) revalidatePath(`/projects/${task.project_id}`);
  revalidatePath("/projects");
  revalidatePath("/reports");
  revalidatePath("/audit-logs");

  return {
    ok: true,
    message:
      parsed.data.progressPercent === 100
        ? `Logged 100% progress and marked ${task.task_code} Completed.`
        : `Everyday progress saved (${parsed.data.progressPercent}%).`,
  };
}

export async function recordTaskAttachmentAction(input: {
  taskId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  mimeType?: string | null;
}): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) {
    return { ok: false, message: "Authentication required." };
  }

  if (!input.filePath.startsWith(`${input.taskId}/`)) {
    return { ok: false, message: "Invalid task attachment path." };
  }

  if (input.fileSize < 0 || input.fileSize > 26_214_400) {
    return { ok: false, message: "File exceeds the 25 MB upload limit." };
  }

  const { error } = await supabase.from("task_attachments").insert({
    task_id: input.taskId,
    uploaded_by: ctx.userId,
    file_name: input.fileName.trim().slice(0, 240),
    file_path: input.filePath,
    file_size: input.fileSize,
    mime_type: input.mimeType || null,
    storage_bucket: "task-attachments",
  });

  if (error) {
    return { ok: false, message: error.message || "Failed to save attachment metadata." };
  }

  await supabase.from("task_activity_logs").insert({
    task_id: input.taskId,
    actor_id: ctx.userId,
    action: "attachment_uploaded",
    field_name: "attachment",
    new_value: input.fileName.trim().slice(0, 120),
  });

  revalidatePath(`/tasks/${input.taskId}`);
  revalidatePath("/tasks");
  return { ok: true, message: "Attachment saved." };
}

export async function deleteTaskAttachmentAction(
  attachmentId: string,
  taskId: string,
  filePath: string
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) {
    return { ok: false, message: "Authentication required." };
  }

  await supabase.storage.from("task-attachments").remove([filePath]);
  const { error } = await supabase
    .from("task_attachments")
    .delete()
    .eq("id", attachmentId)
    .eq("task_id", taskId);

  if (error) {
    return { ok: false, message: error.message || "Unable to remove attachment." };
  }

  revalidatePath(`/tasks/${taskId}`);
  revalidatePath("/tasks");
  return { ok: true, message: "Attachment removed." };
}
