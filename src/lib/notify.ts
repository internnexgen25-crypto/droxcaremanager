import type { createServerSupabaseClient } from "@/lib/supabase/server";
import { sendNotificationEmail, type EmailDispatchPayload } from "@/lib/email";
import type { NotificationType } from "@/types/database";

type SupabaseServerClient = NonNullable<
  Awaited<ReturnType<typeof createServerSupabaseClient>>
>;

export type NotificationPrefEventKey =
  | "task_assigned"
  | "task_reassigned"
  | "deadline_approaching"
  | "task_overdue"
  | "follow_up_due"
  | "follow_up_missed"
  | "status_changed"
  | "new_comment"
  | "mention"
  | "task_completed"
  | "extension_requested";

/**
 * Inserts an in-app notification row AND sends a Droxcare-branded HTML email when:
 * 1. Global system_settings.email_notifications_enabled is true
 * 2. Recipient has email_enabled !== false AND the specific event preference !== false
 */
export async function notifyUserWithEmail(
  supabase: SupabaseServerClient,
  params: {
    recipientId: string;
    actorId: string | null;
    type: NotificationType;
    prefKey?: NotificationPrefEventKey;
    title: string;
    message: string;
    actionUrl?: string | null;
    taskId?: string | null;
    followUpId?: string | null;
    emailPayload: Omit<EmailDispatchPayload, "to">;
  }
): Promise<void> {
  try {
    const { data: notifRow } = await supabase
      .from("notifications")
      .insert({
        recipient_id: params.recipientId,
        actor_id: params.actorId,
        task_id: params.taskId ?? null,
        follow_up_id: params.followUpId ?? null,
        type: params.type,
        title: params.title,
        message: params.message,
        action_url: params.actionUrl ?? null,
        email_sent: false,
      })
      .select("id")
      .single();

    const [settingsRes, profileRes, prefsRes] = await Promise.all([
      supabase
        .from("system_settings")
        .select("email_notifications_enabled")
        .eq("id", 1)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("email, is_active, notification_preferences")
        .eq("id", params.recipientId)
        .maybeSingle(),
      supabase
        .from("notification_preferences")
        .select("*")
        .eq("user_id", params.recipientId)
        .maybeSingle(),
    ]);

    if (settingsRes.data && settingsRes.data.email_notifications_enabled === false) {
      return;
    }

    const recipientEmail = profileRes.data?.email;
    if (!recipientEmail || profileRes.data?.is_active === false) {
      return;
    }

    const userPrefsTable = prefsRes.data as Record<string, unknown> | null;
    const profilePrefs = (profileRes.data?.notification_preferences ?? {}) as Record<
      string,
      boolean
    >;

    const emailEnabled =
      userPrefsTable?.email_enabled !== undefined
        ? Boolean(userPrefsTable.email_enabled)
        : profilePrefs.email !== false;

    if (!emailEnabled) return;

    if (params.prefKey) {
      const eventAllowed =
        userPrefsTable?.[params.prefKey] !== undefined
          ? Boolean(userPrefsTable[params.prefKey])
          : profilePrefs[params.prefKey] !== false;
      if (!eventAllowed) return;
    }

    const res = await sendNotificationEmail({
      ...params.emailPayload,
      to: recipientEmail,
      actionPath: params.emailPayload.actionPath ?? params.actionUrl,
    });

    if (res.sent && notifRow?.id) {
      await supabase
        .from("notifications")
        .update({ email_sent: true })
        .eq("id", notifRow.id);
    }
  } catch {
    // Notification delivery must never crash primary server actions
  }
}
