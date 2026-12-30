import { NextResponse, type NextRequest } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { sendNotificationEmail } from "@/lib/email";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (secret && authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json({
      ok: false,
      skipped: true,
      reason: "Supabase or service role key is not configured.",
    });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({
      ok: false,
      skipped: true,
      reason: "Admin client unavailable.",
    });
  }

  const nowIso = new Date().toISOString();

  const { data: reminders, error } = await admin
    .from("reminder_schedules")
    .select(
      "id, task_id, user_id, reminder_type, remind_at, channel, task:tasks(id, task_code, title, status, deadline_at), user:profiles(id, email, full_name)"
    )
    .eq("is_sent", false)
    .lte("remind_at", nowIso)
    .limit(50);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  let processed = 0;
  let emailed = 0;

  for (const row of reminders ?? []) {
    const task = Array.isArray(row.task) ? row.task[0] : row.task;
    const user = Array.isArray(row.user) ? row.user[0] : row.user;
    if (!task || task.status === "completed" || task.status === "cancelled") {
      await admin
        .from("reminder_schedules")
        .update({ is_sent: true, sent_at: nowIso })
        .eq("id", row.id);
      continue;
    }

    const title = `Deadline reminder: ${task.task_code}`;
    const message = `"${task.title}" has an upcoming or active deadline reminder (${row.reminder_type.replaceAll("_", " ")}).`;

    if (row.channel === "in_app" || row.channel === "both") {
      await admin.from("notifications").insert({
        recipient_id: row.user_id,
        task_id: row.task_id,
        type: "deadline_approaching",
        title,
        message,
        action_url: `/tasks/${row.task_id}`,
      });
    }

    if ((row.channel === "email" || row.channel === "both") && user?.email) {
      const emailResult = await sendNotificationEmail({
        to: user.email,
        subject: title,
        title,
        message,
        actionPath: `/tasks/${row.task_id}`,
      });
      if (emailResult.sent) emailed += 1;
    }

    await admin
      .from("reminder_schedules")
      .update({ is_sent: true, sent_at: nowIso })
      .eq("id", row.id);
    processed += 1;
  }

  // Flag overdue scheduled/due follow-ups as missed
  const { data: missedCountData } = await admin
    .from("follow_ups")
    .update({ status: "missed" })
    .in("status", ["scheduled", "due"])
    .lt("follow_up_at", nowIso)
    .select("id");

  // Dispatch due MChat scheduled messages
  let scheduledChatSent = 0;
  const { data: dueChats } = await admin
    .from("chat_scheduled_messages")
    .select("*")
    .eq("status", "pending")
    .lte("scheduled_for", nowIso)
    .limit(50);

  for (const sc of dueChats ?? []) {
    const { data: sentMsg } = await admin
      .from("chat_messages")
      .insert({
        conversation_id: sc.conversation_id,
        sender_id: sc.sender_id,
        body: sc.body,
        message_type: sc.message_type || "text",
        effect: sc.effect ?? null,
      })
      .select("id")
      .single();

    if (sentMsg) {
      await admin
        .from("chat_scheduled_messages")
        .update({ status: "sent", sent_message_id: sentMsg.id })
        .eq("id", sc.id);
      scheduledChatSent += 1;
    }
  }

  // Trigger due MChat message reminders
  let chatRemindersSent = 0;
  const { data: chatReminders } = await admin
    .from("chat_message_reminders")
    .select("*")
    .eq("is_sent", false)
    .lte("remind_at", nowIso)
    .limit(50);

  for (const cr of chatReminders ?? []) {
    await admin.from("notifications").insert({
      recipient_id: cr.user_id,
      type: "mention",
      title: "MChat Message Reminder",
      message: cr.note || "You set a reminder for a message in MChat.",
      action_url: `/chat?c=${cr.conversation_id}`,
    });
    await admin
      .from("chat_message_reminders")
      .update({ is_sent: true })
      .eq("id", cr.id);
    chatRemindersSent += 1;
  }

  return NextResponse.json({
    ok: true,
    processedReminders: processed,
    emailsSent: emailed,
    followUpsMarkedMissed: missedCountData?.length ?? 0,
    scheduledChatSent,
    chatRemindersSent,
    timestamp: nowIso,
  });
}
