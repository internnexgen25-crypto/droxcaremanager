import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { NotificationItem } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { NotificationsClient } from "@/components/notifications/notifications-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const ctx = await requireAuthContext();
  const supabase = await createServerSupabaseClient();

  let notifications: NotificationItem[] = [];
  if (supabase) {
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("recipient_id", ctx.userId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (data) notifications = data as NotificationItem[];
  }

  return (
    <PageTransition>
      <NotificationsClient notifications={notifications} />
    </PageTransition>
  );
}
