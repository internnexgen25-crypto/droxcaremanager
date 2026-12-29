"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import { istDateAndTimeToUtcIso } from "@/lib/timezone";
import { notifyUserWithEmail } from "@/lib/notify";
import { recordAuditLog } from "@/lib/audit";
import { resolvePastedMeetingLink } from "@/lib/meetings";
import type { ActionResult } from "@/app/actions/auth";
import type { MeetingProvider, MeetingStatus } from "@/types/database";

export interface ConflictItem {
  userId: string;
  fullName: string;
  kind: "meeting" | "task";
  label: string;
  window: string;
}

const createMeetingSchema = z.object({
  title: z.string().trim().min(2, "Meeting title is required.").max(180),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  provider: z.enum(["gmeet", "zoom", "teams", "custom"]).default("gmeet"),
  manualUrl: z
    .string()
    .trim()
    .min(8, "Generate the meeting link from the website and paste it here."),
  date: z.string().min(1, "Select a date."),
  startTime: z.string().min(1, "Select start time."),
  endTime: z.string().min(1, "Select end time."),
  participantIds: z.array(z.string().uuid()).default([]),
  projectId: z.string().uuid().optional().or(z.literal("")),
});

export async function checkAvailabilityAction(params: {
  userIds: string[];
  date: string;
  startTime: string;
  endTime: string;
}): Promise<{ ok: boolean; conflicts: ConflictItem[]; message?: string }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, conflicts: [], message: "Supabase not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, conflicts: [], message: "Authentication required." };

  if (!params.date || !params.startTime || !params.endTime || params.userIds.length === 0) {
    return { ok: true, conflicts: [] };
  }

  const startIso = istDateAndTimeToUtcIso(params.date, params.startTime);
  const endIso = istDateAndTimeToUtcIso(params.date, params.endTime);

  if (new Date(endIso) <= new Date(startIso)) {
    return { ok: false, conflicts: [], message: "End time must be after start time." };
  }

  const [profilesRes, meetingsRes, participantsRes, tasksRes] = await Promise.all([
    supabase.from("profiles").select("id, full_name").in("id", params.userIds),
    supabase
      .from("meetings")
      .select("id, title, host_id, start_at, end_at, status")
      .is("deleted_at", null)
      .neq("status", "cancelled")
      .lt("start_at", endIso)
      .gt("end_at", startIso),
    supabase
      .from("meeting_participants")
      .select("meeting_id, user_id")
      .in("user_id", params.userIds),
    supabase
      .from("tasks")
      .select("id, task_code, title, primary_assignee_id, deadline_at, status")
      .is("deleted_at", null)
      .not("status", "in", "(completed,cancelled)")
      .in("primary_assignee_id", params.userIds)
      .gte("deadline_at", new Date(new Date(startIso).getTime() - 60 * 60 * 1000).toISOString())
      .lte("deadline_at", new Date(new Date(endIso).getTime() + 60 * 60 * 1000).toISOString()),
  ]);

  const nameMap = new Map<string, string>();
  for (const p of profilesRes.data ?? []) {
    nameMap.set(p.id, p.full_name);
  }

  const conflicts: ConflictItem[] = [];
  const targetSet = new Set(params.userIds);

  const meetingMap = new Map<string, { title: string; host_id: string; start_at: string; end_at: string }>();
  for (const m of meetingsRes.data ?? []) {
    meetingMap.set(m.id, m);
    if (targetSet.has(m.host_id)) {
      conflicts.push({
        userId: m.host_id,
        fullName: nameMap.get(m.host_id) ?? "Team member",
        kind: "meeting",
        label: m.title,
        window: `${new Date(m.start_at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })} – ${new Date(m.end_at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })} IST`,
      });
    }
  }
  for (const mp of participantsRes.data ?? []) {
    const meeting = meetingMap.get(mp.meeting_id);
    if (meeting && meeting.host_id !== mp.user_id) {
      conflicts.push({
        userId: mp.user_id,
        fullName: nameMap.get(mp.user_id) ?? "Team member",
        kind: "meeting",
        label: meeting.title,
        window: `${new Date(meeting.start_at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })} – ${new Date(meeting.end_at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })} IST`,
      });
    }
  }

  for (const t of tasksRes.data ?? []) {
    if (!t.primary_assignee_id || !t.deadline_at) continue;
    conflicts.push({
      userId: t.primary_assignee_id,
      fullName: nameMap.get(t.primary_assignee_id) ?? "Team member",
      kind: "task",
      label: `${t.task_code}: ${t.title}`,
      window: `Due ${new Date(t.deadline_at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })} IST`,
    });
  }

  return { ok: true, conflicts };
}

export async function createMeetingAction(
  input: z.infer<typeof createMeetingSchema>
): Promise<ActionResult & { meetingUrl?: string | null }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) return { ok: false, message: "Authentication required." };

  if (!canPerform(ctx.profile.role, "manage_meetings")) {
    return {
      ok: false,
      message: "Only Admin and Super Admin accounts can create and schedule meetings.",
    };
  }

  const parsed = createMeetingSchema.safeParse(input);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message || "Check meeting fields.";
    return { ok: false, message: firstMsg, fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const startAt = istDateAndTimeToUtcIso(parsed.data.date, parsed.data.startTime);
  const endAt = istDateAndTimeToUtcIso(parsed.data.date, parsed.data.endTime);

  if (new Date(endAt) <= new Date(startAt)) {
    return { ok: false, message: "End time must be after start time." };
  }

  const resolved = resolvePastedMeetingLink(
    parsed.data.provider as MeetingProvider,
    parsed.data.manualUrl
  );

  if (!resolved.url) {
    return { ok: false, message: "Paste a valid meeting URL copied from the provider website." };
  }

  try {
    new URL(resolved.url);
  } catch {
    return { ok: false, message: "Meeting link must be a valid URL (https://...)." };
  }

  const { data: created, error } = await supabase
    .from("meetings")
    .insert({
      title: parsed.data.title,
      description: parsed.data.description || null,
      provider: parsed.data.provider,
      meeting_url: resolved.url,
      external_meeting_id: resolved.externalId,
      start_at: startAt,
      end_at: endAt,
      status: "scheduled",
      host_id: ctx.userId,
      project_id: parsed.data.projectId || null,
    })
    .select("id")
    .single();

  if (error || !created) return { ok: false, message: error?.message || "Unable to schedule meeting." };

  const participants = new Set<string>(parsed.data.participantIds);
  participants.add(ctx.userId);
  await supabase.from("meeting_participants").insert(
    Array.from(participants).map((userId) => ({
      meeting_id: created.id,
      user_id: userId,
      rsvp_status: userId === ctx.userId ? "accepted" : "invited",
    }))
  );

  const invitedList = Array.from(participants).filter((uid) => uid !== ctx.userId);
  for (const recipientId of invitedList) {
    await notifyUserWithEmail(supabase, {
      recipientId,
      actorId: ctx.userId,
      type: "follow_up_due",
      prefKey: "follow_up_due",
      title: `Meeting invite: ${parsed.data.title}`,
      message: `${ctx.profile.full_name} invited you on ${parsed.data.date} (${parsed.data.startTime}–${parsed.data.endTime} IST).`,
      actionUrl: "/meetings",
      emailPayload: {
        subject: `Meeting Invite: ${parsed.data.title}`,
        eyebrow: `${parsed.data.provider.toUpperCase()} MEETING INVITE`,
        title: parsed.data.title,
        message: `${ctx.profile.full_name} scheduled a meeting with you. Click below to view details or join the call.`,
        meta: [
          {
            label: "Date & Time",
            value: `${parsed.data.date}, ${parsed.data.startTime}–${parsed.data.endTime} IST`,
          },
          { label: "Platform", value: parsed.data.provider.toUpperCase() },
          ...(resolved.externalId ? [{ label: "Meeting ID", value: resolved.externalId }] : []),
          { label: "Host", value: ctx.profile.full_name },
        ],
        ctaLabel: resolved.url ? "Join Meeting" : "View in Portal",
        actionPath: resolved.url || "/meetings",
      },
    });
  }

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "meeting",
    entityId: created.id,
    action: "meeting_scheduled",
    details: {
      title: parsed.data.title,
      provider: parsed.data.provider,
      meeting_id: resolved.externalId,
      date: parsed.data.date,
    },
  });

  revalidatePath("/meetings");
  revalidatePath("/calendar");
  revalidatePath("/dashboard");
  revalidatePath("/audit-logs");
  return {
    ok: true,
    meetingUrl: resolved.url,
    message: resolved.externalId
      ? `Meeting scheduled (ID: ${resolved.externalId}).`
      : `Meeting booked via ${parsed.data.provider.toUpperCase()}.`,
  };
}

export async function updateMeetingStatusAction(
  meetingId: string,
  status: MeetingStatus
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_meetings")) {
    return { ok: false, message: "Only Admins and Super Admins can update meetings." };
  }

  const { error } = await supabase.from("meetings").update({ status }).eq("id", meetingId);
  if (error) return { ok: false, message: error.message };

  revalidatePath("/meetings");
  revalidatePath("/calendar");
  revalidatePath("/dashboard");
  return { ok: true, message: "Meeting updated." };
}

export async function cancelMeetingAction(
  meetingId: string,
  reason?: string
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_meetings")) {
    return { ok: false, message: "Only Admins and Super Admins can cancel meetings." };
  }

  const { data: meetingRow } = await supabase
    .from("meetings")
    .select("id, title, start_at, provider")
    .eq("id", meetingId)
    .maybeSingle();

  const { error } = await supabase
    .from("meetings")
    .update({
      status: "cancelled",
      cancelled_at: new Date().toISOString(),
      cancelled_by: ctx.userId,
      cancellation_reason: reason?.trim() || "Cancelled by administrator",
    })
    .eq("id", meetingId);

  if (error) return { ok: false, message: error.message };

  if (meetingRow) {
    const { data: partRows } = await supabase
      .from("meeting_participants")
      .select("user_id")
      .eq("meeting_id", meetingId);

    for (const part of partRows ?? []) {
      if (part.user_id === ctx.userId) continue;
      await notifyUserWithEmail(supabase, {
        recipientId: part.user_id,
        actorId: ctx.userId,
        type: "status_changed",
        prefKey: "follow_up_due",
        title: `Meeting cancelled: ${meetingRow.title}`,
        message: `${ctx.profile.full_name} cancelled "${meetingRow.title}".${reason?.trim() ? ` Reason: ${reason.trim()}` : ""}`,
        actionUrl: "/meetings",
        emailPayload: {
          subject: `Meeting Cancelled: ${meetingRow.title}`,
          eyebrow: "MEETING CANCELLATION",
          title: `Cancelled: ${meetingRow.title}`,
          message: `${ctx.profile.full_name} cancelled this scheduled meeting.`,
          meta: [
            { label: "Platform", value: meetingRow.provider.toUpperCase() },
            { label: "Reason", value: reason?.trim() || "Cancelled by administrator" },
            { label: "Cancelled By", value: ctx.profile.full_name },
          ],
          ctaLabel: "Open Meetings Hub",
          actionPath: "/meetings",
        },
      });
    }
  }

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "meeting",
    entityId: meetingId,
    action: "meeting_cancelled",
    details: { reason: reason?.trim() || "Cancelled by administrator" },
  });

  revalidatePath("/meetings");
  revalidatePath("/calendar");
  revalidatePath("/dashboard");
  revalidatePath("/audit-logs");
  return { ok: true, message: "Meeting cancelled and moved to Cancelled History." };
}

export async function deleteMeetingAction(meetingId: string): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_meetings")) {
    return { ok: false, message: "Only Admins and Super Admins can delete meetings." };
  }

  const { data: existing, error: fetchErr } = await supabase
    .from("meetings")
    .select("id, status")
    .eq("id", meetingId)
    .is("deleted_at", null)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { ok: false, message: "Meeting not found." };
  }

  // Enforce: cancel first, delete only after cancellation
  if (existing.status !== "cancelled") {
    return {
      ok: false,
      message: "Cancel the meeting first before deleting it.",
    };
  }

  const { error } = await supabase
    .from("meetings")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", meetingId);

  if (error) return { ok: false, message: error.message };

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "meeting",
    entityId: meetingId,
    action: "meeting_deleted",
    details: { deleted_after_cancel: true },
  });

  revalidatePath("/meetings");
  revalidatePath("/calendar");
  revalidatePath("/dashboard");
  revalidatePath("/audit-logs");
  return { ok: true, message: "Cancelled meeting deleted." };
}
