"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import { istDateAndTimeToUtcIso } from "@/lib/timezone";
import { notifyUserWithEmail } from "@/lib/notify";
import { recordAuditLog } from "@/lib/audit";
import {
  createCommentSchema,
  createFollowUpSchema,
  createNoteSchema,
  type CreateCommentInput,
  type CreateFollowUpInput,
  type CreateNoteInput,
} from "@/lib/validation/workspace";
import type { ActionResult } from "@/app/actions/auth";
import type { FollowUpStatus } from "@/types/database";

export async function createFollowUpAction(
  input: CreateFollowUpInput
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "schedule_follow_ups")) {
    return { ok: false, message: "Only Team Leads and above can schedule follow-ups." };
  }

  const parsed = createFollowUpSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Check follow-up fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const followUpAt = istDateAndTimeToUtcIso(
    parsed.data.followUpDate,
    parsed.data.followUpTime || "11:00:00"
  );

  const { data: created, error } = await supabase
    .from("follow_ups")
    .insert({
      task_id: parsed.data.taskId,
      scheduled_by: ctx.userId,
      assigned_to: parsed.data.assignedTo || null,
      follow_up_at: followUpAt,
      instructions: parsed.data.instructions,
      status: "scheduled",
    })
    .select("id, task_id")
    .single();

  if (error || !created) {
    return { ok: false, message: error?.message || "Unable to schedule follow-up." };
  }

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "follow_up",
    entityId: created.id,
    action: "follow_up_scheduled",
    details: {
      task_id: created.task_id,
      assigned_to: parsed.data.assignedTo || null,
      follow_up_at: followUpAt,
    },
  });

  if (parsed.data.assignedTo && parsed.data.assignedTo !== ctx.userId) {
    await notifyUserWithEmail(supabase, {
      recipientId: parsed.data.assignedTo,
      actorId: ctx.userId,
      taskId: created.task_id,
      followUpId: created.id,
      type: "follow_up_due",
      prefKey: "follow_up_due",
      title: "New follow-up scheduled",
      message: `${ctx.profile.full_name}: ${parsed.data.instructions.slice(0, 120)}`,
      actionUrl: "/follow-ups",
      emailPayload: {
        subject: `Follow-up Check-in Scheduled (${parsed.data.followUpDate})`,
        eyebrow: "FOLLOW-UP SCHEDULED",
        title: "New Follow-up Check-in",
        message: `${ctx.profile.full_name} scheduled a follow-up check-in with you.`,
        meta: [
          {
            label: "Scheduled For",
            value: `${parsed.data.followUpDate}, ${parsed.data.followUpTime || "11:00"} IST`,
          },
          { label: "Instructions", value: parsed.data.instructions.slice(0, 180) },
          { label: "Scheduled By", value: ctx.profile.full_name },
        ],
        ctaLabel: "Open Follow-ups",
        actionPath: "/follow-ups",
      },
    });
  }

  revalidatePath("/follow-ups");
  revalidatePath("/workspace");
  revalidatePath("/calendar");
  return { ok: true, message: "Follow-up scheduled." };
}

export async function respondToFollowUpAction(
  followUpId: string,
  responseText: string,
  nextStatus?: FollowUpStatus
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) {
    return { ok: false, message: "Authentication required." };
  }

  const trimmed = responseText.trim();
  if (!trimmed) return { ok: false, message: "Response cannot be empty." };

  const { error: responseError } = await supabase.from("follow_up_responses").insert({
    follow_up_id: followUpId,
    author_id: ctx.userId,
    response_text: trimmed,
  });

  if (responseError) return { ok: false, message: responseError.message };

  const updatePayload: Record<string, unknown> = {
    employee_response: trimmed,
  };
  if (nextStatus === "completed") {
    updatePayload.status = "completed";
    updatePayload.completed_at = new Date().toISOString();
    updatePayload.completed_by = ctx.userId;
  } else if (nextStatus) {
    updatePayload.status = nextStatus;
  }

  await supabase.from("follow_ups").update(updatePayload).eq("id", followUpId);

  revalidatePath("/follow-ups");
  revalidatePath("/workspace");
  return { ok: true, message: "Response recorded." };
}

export async function updateFollowUpStatusAction(
  followUpId: string,
  status: FollowUpStatus
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) {
    return { ok: false, message: "Authentication required." };
  }

  const payload: Record<string, unknown> = { status };
  if (status === "completed") {
    payload.completed_at = new Date().toISOString();
    payload.completed_by = ctx.userId;
  }

  const { error } = await supabase.from("follow_ups").update(payload).eq("id", followUpId);
  if (error) return { ok: false, message: error.message };

  revalidatePath("/follow-ups");
  revalidatePath("/workspace");
  return { ok: true, message: "Follow-up updated." };
}

export async function createNoteAction(input: CreateNoteInput): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) {
    return { ok: false, message: "Authentication required." };
  }

  const parsed = createNoteSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Check note details.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { error } = await supabase.from("notes").insert({
    title: parsed.data.title,
    content: parsed.data.content,
    created_by: ctx.userId,
    category: parsed.data.category,
    tags: parsed.data.tags ?? [],
    visibility: parsed.data.visibility,
    project_id: parsed.data.projectId || null,
    task_id: parsed.data.taskId || null,
    is_pinned: parsed.data.isPinned,
  });

  if (error) return { ok: false, message: error.message };

  revalidatePath("/notes");
  return { ok: true, message: "Note saved." };
}

export async function toggleNotePinAction(
  noteId: string,
  nextPinned: boolean
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) {
    return { ok: false, message: "Authentication required." };
  }

  const { error } = await supabase
    .from("notes")
    .update({ is_pinned: nextPinned })
    .eq("id", noteId);

  if (error) return { ok: false, message: error.message };

  revalidatePath("/notes");
  return { ok: true, message: nextPinned ? "Note pinned." : "Note unpinned." };
}

export async function createCommentAction(
  input: CreateCommentInput
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) {
    return { ok: false, message: "Authentication required." };
  }

  const parsed = createCommentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Check comment input.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { error } = await supabase.from("task_comments").insert({
    task_id: parsed.data.taskId,
    author_id: ctx.userId,
    content: parsed.data.content,
    comment_type: parsed.data.commentType,
  });

  if (error) return { ok: false, message: error.message };

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "comment",
    entityId: parsed.data.taskId,
    action: "comment_posted",
    details: {
      comment_type: parsed.data.commentType,
      preview: parsed.data.content.slice(0, 120),
    },
  });

  const { data: task } = await supabase
    .from("tasks")
    .select("id, task_code, primary_assignee_id, created_by")
    .eq("id", parsed.data.taskId)
    .maybeSingle();

  if (task) {
    const recipients = new Set<string>();
    if (task.primary_assignee_id && task.primary_assignee_id !== ctx.userId) {
      recipients.add(task.primary_assignee_id);
    }
    if (task.created_by && task.created_by !== ctx.userId) {
      recipients.add(task.created_by);
    }
    for (const recipientId of recipients) {
      await notifyUserWithEmail(supabase, {
        recipientId,
        actorId: ctx.userId,
        taskId: task.id,
        type: "new_comment",
        prefKey: "new_comment",
        title: `New comment on ${task.task_code}`,
        message: `${ctx.profile.full_name}: ${parsed.data.content.slice(0, 120)}`,
        actionUrl: `/tasks/${task.id}`,
        emailPayload: {
          subject: `New Comment on ${task.task_code}`,
          eyebrow: "TASK DISCUSSION UPDATE",
          title: `Comment on ${task.task_code}`,
          message: `${ctx.profile.full_name} commented: "${parsed.data.content.slice(0, 260)}"`,
          meta: [
            { label: "Task Code", value: task.task_code },
            { label: "Author", value: ctx.profile.full_name },
          ],
          ctaLabel: "Reply in Portal",
          actionPath: `/tasks/${task.id}`,
        },
      });
    }
  }

  revalidatePath("/comments");
  revalidatePath(`/tasks/${parsed.data.taskId}`);
  return { ok: true, message: "Comment posted." };
}

export async function markNotificationReadAction(
  notificationId: string
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("recipient_id", ctx.userId);

  if (error) return { ok: false, message: error.message };

  revalidatePath("/notifications");
  revalidatePath("/workspace");
  return { ok: true };
}

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq("recipient_id", ctx.userId)
    .eq("is_read", false);

  if (error) return { ok: false, message: error.message };

  revalidatePath("/notifications");
  revalidatePath("/workspace");
  return { ok: true, message: "All notifications marked as read." };
}
