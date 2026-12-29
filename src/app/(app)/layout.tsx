import * as React from "react";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { NotificationItem } from "@/types/database";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await requireAuthContext();
  const supabase = await createServerSupabaseClient();

  let notifications: NotificationItem[] = [];
  let unreadCount = 0;

  if (supabase) {
    const [latestResult, countResult] = await Promise.all([
      supabase
        .from("notifications")
        .select("*")
        .eq("recipient_id", ctx.userId)
        .order("created_at", { ascending: false })
        .limit(6),
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("recipient_id", ctx.userId)
        .eq("is_read", false),
    ]);

    if (!latestResult.error && latestResult.data) {
      notifications = latestResult.data as NotificationItem[];
    }
    if (!countResult.error && typeof countResult.count === "number") {
      unreadCount = countResult.count;
    }
  }

  return (
    <AppShell
      profile={ctx.profile}
      email={ctx.email}
      initialNotifications={notifications}
      initialUnreadCount={unreadCount}
    >
      {children}
    </AppShell>
  );
}
