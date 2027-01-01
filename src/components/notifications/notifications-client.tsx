"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  AtSign,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  ListTodo,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/actions/collaboration";
import { formatIST } from "@/lib/timezone";
import { cn } from "@/lib/utils";
import type { NotificationItem, NotificationType } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/shared/page-header";

type NotificationCategory =
  | "all"
  | "unread"
  | "assignments"
  | "updates"
  | "deadlines"
  | "mentions"
  | "completed";

function matchesCategory(
  item: NotificationItem,
  category: NotificationCategory
): boolean {
  if (category === "all") return true;
  if (category === "unread") return !item.is_read;

  const t: NotificationType = item.type;
  switch (category) {
    case "assignments":
      return t === "task_assigned" || t === "task_reassigned";
    case "updates":
      return (
        t === "status_changed" ||
        t === "follow_up_due" ||
        t === "follow_up_missed" ||
        t === "extension_requested" ||
        t === "extension_reviewed" ||
        t === "task_approved"
      );
    case "deadlines":
      return t === "deadline_approaching" || t === "task_overdue";
    case "mentions":
      return t === "mention" || t === "new_comment";
    case "completed":
      return t === "task_completed";
  }
}

function getCategoryIcon(type: NotificationType): React.ReactNode {
  switch (type) {
    case "task_assigned":
    case "task_reassigned":
      return <ListTodo className="h-3.5 w-3.5 text-[#6965C9]" />;
    case "deadline_approaching":
    case "task_overdue":
      return <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />;
    case "mention":
    case "new_comment":
      return <AtSign className="h-3.5 w-3.5 text-[#F47B45]" />;
    case "task_completed":
      return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />;
    default:
      return <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />;
  }
}

export function NotificationsClient({
  notifications,
}: {
  notifications: NotificationItem[];
}) {
  const router = useRouter();
  const [category, setCategory] = React.useState<NotificationCategory>("all");
  const [busy, setBusy] = React.useState(false);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const visible = React.useMemo(
    () => notifications.filter((n) => matchesCategory(n, category)),
    [notifications, category]
  );

  const tabs: { id: NotificationCategory; label: string; count: number }[] = React.useMemo(
    () => [
      { id: "all", label: "All", count: notifications.length },
      { id: "unread", label: "Unread", count: unreadCount },
      {
        id: "assignments",
        label: "Task Assignments",
        count: notifications.filter((n) => matchesCategory(n, "assignments")).length,
      },
      {
        id: "updates",
        label: "Task Updates",
        count: notifications.filter((n) => matchesCategory(n, "updates")).length,
      },
      {
        id: "deadlines",
        label: "Deadline Reminders",
        count: notifications.filter((n) => matchesCategory(n, "deadlines")).length,
      },
      {
        id: "mentions",
        label: "Mentions & Comments",
        count: notifications.filter((n) => matchesCategory(n, "mentions")).length,
      },
      {
        id: "completed",
        label: "Completed",
        count: notifications.filter((n) => matchesCategory(n, "completed")).length,
      },
    ],
    [notifications, unreadCount]
  );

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
    <div className="space-y-5">
      <PageHeader
        title="Notifications & Activity"
        description="Real-time timeline of task assignments, updates, deadline reminders, mentions, and completions."
        actions={
          unreadCount > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => void handleReadAll()}
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read ({unreadCount})
            </Button>
          ) : undefined
        }
      />

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {tabs.map((tab) => {
          const active = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "border-[#6965C9] bg-[#F1F0FB] text-[#5551B3] dark:bg-[#6965C9]/20 dark:text-[#CFCDF5]"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              <span>{tab.label}</span>
              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-5 w-5" />}
          title={category === "unread" ? "All caught up" : "No matching notifications"}
          description="Assignments, overdue alerts, mentions, and completed updates appear here automatically."
        />
      ) : (
        <Card>
          <CardContent className="p-5">
            <ol className="relative space-y-4 border-l border-border pl-5">
              {visible.map((item) => (
                <li
                  key={item.id}
                  className={cn(
                    "relative rounded-xl border p-4 transition-colors",
                    !item.is_read
                      ? "border-[#F47B45]/35 bg-[#FFF3ED]/45 dark:bg-[#F47B45]/10"
                      : "border-border bg-background/60"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute -left-[27px] top-5 flex h-3 w-3 items-center justify-center rounded-full border-2 border-card",
                      !item.is_read ? "bg-[#F47B45]" : "bg-muted-foreground/40"
                    )}
                  />

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {getCategoryIcon(item.type)}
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
                          aria-label={`Mark "${item.title}" read`}
                        >
                          <Check className="h-3.5 w-3.5 text-[#F47B45]" />
                          Mark read
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
