import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  getEmailProvider,
  getSupabaseProjectRef,
  isResendConfigured,
  isServiceRoleConfigured,
  isSmtpConfigured,
  isSupabaseConfigured,
} from "@/lib/env";
import { isSuperAdminRole } from "@/lib/utils";
import type { NotificationPrefsInput } from "@/lib/validation/workspace";
import type { Department, SystemSettings } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { SettingsClient } from "@/components/settings/settings-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requireAuthContext();
  const supabase = await createServerSupabaseClient();
  const superAdmin = isSuperAdminRole(ctx.profile.role);

  let departments: Pick<Department, "id" | "name">[] = [];
  let systemSettings: SystemSettings | null = null;
  let initialPrefs: NotificationPrefsInput = {
    in_app_enabled: ctx.profile.notification_preferences?.in_app ?? true,
    email_enabled: ctx.profile.notification_preferences?.email ?? true,
    task_assigned: ctx.profile.notification_preferences?.task_assigned ?? true,
    task_reassigned: ctx.profile.notification_preferences?.task_reassigned ?? true,
    deadline_approaching: ctx.profile.notification_preferences?.deadline_approaching ?? true,
    task_overdue: ctx.profile.notification_preferences?.task_overdue ?? true,
    follow_up_due: ctx.profile.notification_preferences?.follow_up_due ?? true,
    follow_up_missed: ctx.profile.notification_preferences?.follow_up_missed ?? true,
    status_changed: ctx.profile.notification_preferences?.status_changed ?? true,
    new_comment: ctx.profile.notification_preferences?.new_comment ?? true,
    mention: ctx.profile.notification_preferences?.mention ?? true,
    task_completed: ctx.profile.notification_preferences?.task_completed ?? true,
    extension_requested: ctx.profile.notification_preferences?.extension_requested ?? true,
  };

  if (supabase) {
    const [deptRes, prefsRes, settingsRes] = await Promise.all([
      supabase
        .from("departments")
        .select("id, name")
        .is("deleted_at", null)
        .order("name", { ascending: true }),
      supabase
        .from("notification_preferences")
        .select("*")
        .eq("user_id", ctx.userId)
        .maybeSingle(),
      superAdmin
        ? supabase.from("system_settings").select("*").eq("id", 1).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    if (deptRes.data) departments = deptRes.data as Pick<Department, "id" | "name">[];
    if (prefsRes.data) {
      initialPrefs = {
        in_app_enabled: prefsRes.data.in_app_enabled,
        email_enabled: prefsRes.data.email_enabled,
        task_assigned: prefsRes.data.task_assigned,
        task_reassigned: prefsRes.data.task_reassigned,
        deadline_approaching: prefsRes.data.deadline_approaching,
        task_overdue: prefsRes.data.task_overdue,
        follow_up_due: prefsRes.data.follow_up_due,
        follow_up_missed: prefsRes.data.follow_up_missed,
        status_changed: prefsRes.data.status_changed,
        new_comment: prefsRes.data.new_comment,
        mention: prefsRes.data.mention,
        task_completed: prefsRes.data.task_completed,
        extension_requested: prefsRes.data.extension_requested,
      };
    }
    if (settingsRes.data) systemSettings = settingsRes.data as SystemSettings;
  }

  return (
    <PageTransition>
      <SettingsClient
        profile={ctx.profile}
        departments={departments}
        initialPrefs={initialPrefs}
        systemSettings={systemSettings}
        isSuperAdmin={superAdmin}
        userEmail={ctx.email}
        integrationStatus={{
          supabaseConfigured: isSupabaseConfigured(),
          serviceRoleConfigured: isServiceRoleConfigured(),
          supabaseProjectRef: getSupabaseProjectRef(),
          smtpConfigured: isSmtpConfigured(),
          resendConfigured: isResendConfigured(),
          emailProvider: getEmailProvider(),
        }}
      />
    </PageTransition>
  );
}
