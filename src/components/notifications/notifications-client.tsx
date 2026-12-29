"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Check, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/actions/collaboration";
import { formatIST } from "@/lib/timezone";
import { cn } from "@/lib/utils";
import type { NotificationItem } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/shared/page-header";

export function NotificationsClient({
  notifications,
}: {
  notifications: NotificationItem[];
}) {
  const router = useRouter();
  const [filter, setFilter] = React.useState<"all" | "unread">("all");
  const [busy, setBusy] = React.useState(false);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const visible =
    filter === "unread" ? notifications.filter((n) => !n.is_read) : notifications;

  async function handleReadOne(id: string) {
    const result = await markNotificationReadAction(id);
    if (!result.ok) {
      toast.error(result.message || "Unable to update notification.");
      return;
    }
    router.refresh();
  }

  async function handleReadAll() {
    setBusy(true);
    const result = await markAllNotificationsReadAction();
    setBusy(false);
    if (!result.ok) {
      toast.error(result.message || "Unable to mark all read.");
      return;
    }
    toast.success("All notifications marked as read.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Real-time inbox for task assignments, deadlines, follow-ups, and comments."
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={filter === "all" ? "default" : "outline"}
              size="sm"
              disableMotion
              onClick={() => setFilter("all")}
            >
              All ({notifications.length})
            </Button>
            <Button
              type="button"
              variant={filter === "unread" ? "default" : "outline"}
              size="sm"
              disableMotion
              onClick={() => setFilter("unread")}
            >
              Unread ({unreadCount})
            </Button>
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void handleReadAll()}
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </Button>
            )}
          </div>
        }
      />

      {visible.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-5 w-5" />}
          title={filter === "unread" ? "All caught up" : "No notifications yet"}
          description="Assignments, overdue alerts, mentions, and follow-up reminders appear here."
        />
      ) : (
        <Card>
          <CardContent className="divide-y divide-border/70 p-0">
            {visible.map((item) => (
              <div
                key={item.id}
                className={cn(
                  "flex flex-col gap-3 px-5 py-4 transition-colors sm:flex-row sm:items-start sm:justify-between",
                  !item.is_read && "bg-[#FFF2EA]/60 dark:bg-[#FF5800]/15"
                )}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {!item.is_read && (
                      <span className="h-2 w-2 rounded-full bg-[#FF5800]" />
                    )}
                    <p className="text-sm font-semibold text-foreground">{item.title}</p>
                    <Badge variant="secondary" className="capitalize">
                      {item.type.replaceAll("_", " ")}
                    </Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {item.message}
                  </p>
                  <p className="text-[11px] text-muted-foreground/80">
                    {formatIST(item.created_at)} (IST)
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {item.action_url && (
                    <Button asChild size="sm" variant="outline">
                      <Link href={item.action_url}>Open</Link>
                    </Button>
                  )}
                  {!item.is_read && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleReadOne(item.id)}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Mark read
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
