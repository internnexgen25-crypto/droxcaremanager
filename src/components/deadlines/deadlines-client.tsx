"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarClock, CheckCircle2, ClockAlert, XCircle } from "lucide-react";
import { toast } from "sonner";
import { reviewExtensionRequestAction } from "@/app/actions/tasks";
import { formatIST, formatISTDate } from "@/lib/timezone";
import { cn } from "@/lib/utils";
import type { DeadlineExtensionRequest, Profile, Task } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, PageHeader } from "@/components/shared/page-header";
import { PriorityBadge, TaskStatusBadge } from "@/components/shared/task-badges";

export interface ExtensionRow extends Omit<DeadlineExtensionRequest, "requester"> {
  task?: Pick<Task, "id" | "task_code" | "title"> | null;
  requester?: Pick<Profile, "id" | "full_name"> | null;
}

export function DeadlinesClient({
  overdueTasks,
  approachingTasks,
  extensionRequests,
  canApprove,
  embedded = false,
}: {
  overdueTasks: Pick<Task, "id" | "task_code" | "title" | "priority" | "status" | "deadline_at">[];
  approachingTasks: Pick<Task, "id" | "task_code" | "title" | "priority" | "status" | "deadline_at">[];
  extensionRequests: ExtensionRow[];
  canApprove: boolean;
  embedded?: boolean;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);

  async function handleReview(id: string, decision: "approved" | "rejected") {
    setBusyId(id);
    const result = await reviewExtensionRequestAction(id, decision);
    setBusyId(null);
    if (!result.ok) {
      toast.error(result.message || "Unable to review extension.");
      return;
    }
    toast.success(`Extension ${decision}.`);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {!embedded && (
        <PageHeader
          title="Deadlines & Escalations"
          description="Track overdue tasks, approaching 48-hour IST deadlines, and deadline extension approvals."
          actions={
            <Button variant="outline" size="sm" asChild>
              <Link href="/tasks">Open All Tasks</Link>
            </Button>
          }
        />
      )}

      <Tabs defaultValue="overdue" className="space-y-4">
        <TabsList>
          <TabsTrigger value="overdue">
            Overdue ({overdueTasks.length})
          </TabsTrigger>
          <TabsTrigger value="approaching">
            Due within 48h ({approachingTasks.length})
          </TabsTrigger>
          <TabsTrigger value="extensions">
            Extensions ({extensionRequests.filter((r) => r.status === "pending").length} pending)
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overdue">
          {overdueTasks.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5 text-emerald-600" />}
              title="Zero overdue tasks"
              description="All active tasks with deadlines are currently within schedule."
            />
          ) : (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="h-4 w-4" />
                  Overdue Queue
                </CardTitle>
                <CardDescription>Tasks past their IST deadline awaiting completion.</CardDescription>
              </CardHeader>
              <CardContent className="divide-y divide-border p-0 border-t border-border">
                {overdueTasks.map((task) => (
                  <Link
                    key={task.id}
                    href={`/tasks/${task.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {task.task_code}
                      </span>
                      <p className="text-sm font-medium text-foreground">{task.title}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <PriorityBadge priority={task.priority} />
                      <TaskStatusBadge status={task.status} overdue />
                      <span className="text-xs font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                        {formatISTDate(task.deadline_at)}
                      </span>
                    </div>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="approaching">
          {approachingTasks.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="h-5 w-5" />}
              title="No deadlines in the next 48 hours"
              description="Upcoming near-term deadlines will be highlighted here automatically."
            />
          ) : (
            <Card>
              <CardContent className="divide-y divide-border p-0">
                {approachingTasks.map((task) => (
                  <Link
                    key={task.id}
                    href={`/tasks/${task.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {task.task_code}
                      </span>
                      <p className="text-sm font-medium text-foreground">{task.title}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <PriorityBadge priority={task.priority} />
                      <TaskStatusBadge status={task.status} />
                      <span className="text-xs font-medium tabular-nums text-amber-600 dark:text-amber-400">
                        {formatIST(task.deadline_at)}
                      </span>
                    </div>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="extensions">
          {extensionRequests.length === 0 ? (
            <EmptyState
              icon={<ClockAlert className="h-5 w-5" />}
              title="No extension requests"
              description="When assignees request deadline changes on a task, they appear here for review."
            />
          ) : (
            <div className="space-y-3">
              {extensionRequests.map((req) => (
                <Card key={req.id}>
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {req.task && (
                          <Link
                            href={`/tasks/${req.task.id}`}
                            className="font-mono text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            {req.task.task_code} · {req.task.title}
                          </Link>
                        )}
                        <Badge
                          variant={
                            req.status === "approved"
                              ? "success"
                              : req.status === "rejected"
                                ? "destructive"
                                : "warning"
                          }
                          className="capitalize"
                        >
                          {req.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-foreground">{req.reason}</p>
                      <p className="text-[11px] text-muted-foreground">
                        Requested by {req.requester?.full_name || "Member"} · New target:{" "}
                        <strong>{req.requested_deadline_date}</strong> (IST)
                      </p>
                    </div>
                    {canApprove && req.status === "pending" && (
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          disabled={busyId === req.id}
                          onClick={() => void handleReview(req.id, "approved")}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === req.id}
                          onClick={() => void handleReview(req.id, "rejected")}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
