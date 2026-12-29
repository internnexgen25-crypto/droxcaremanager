"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, Plus } from "lucide-react";
import { toast } from "sonner";
import { updateTaskStatusAction } from "@/app/actions/tasks";
import { formatISTDate, isTaskOverdue } from "@/lib/timezone";
import { cn, getInitials, KANBAN_COLUMNS, PRIORITY_META } from "@/lib/utils";
import type { Profile, Project, Task, TaskStatus } from "@/types/database";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";

export interface KanbanTask extends Omit<Task, "project" | "primary_assignee"> {
  project?: Pick<Project, "id" | "code" | "color"> | null;
  primary_assignee?: Pick<Profile, "id" | "full_name"> | null;
}

export function KanbanClient({ initialTasks }: { initialTasks: KanbanTask[] }) {
  const router = useRouter();
  const [tasks, setTasks] = React.useState(initialTasks);
  const [draggedId, setDraggedId] = React.useState<string | null>(null);
  const [hoverStatus, setHoverStatus] = React.useState<TaskStatus | null>(null);

  React.useEffect(() => {
    setTasks(initialTasks);
  }, [initialTasks]);

  async function moveTask(taskId: string, nextStatus: TaskStatus) {
    const previous = tasks;
    const target = tasks.find((t) => t.id === taskId);
    if (!target || target.status === nextStatus) return;

    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: nextStatus,
              progress_percent: nextStatus === "completed" ? 100 : t.progress_percent,
            }
          : t
      )
    );

    const result = await updateTaskStatusAction(taskId, nextStatus);
    if (!result.ok) {
      setTasks(previous);
      toast.error(result.message || "Failed to move task.");
      return;
    }
    toast.success(`Moved ${target.task_code} to ${nextStatus.replaceAll("_", " ")}.`);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kanban Board"
        description="Drag tasks across workflow columns to update status directly in Supabase."
        actions={
          <Button asChild>
            <Link href="/tasks">
              <Plus className="h-4 w-4" />
              Manage Tasks
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 overflow-x-auto pb-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {KANBAN_COLUMNS.map((col) => {
          const columnTasks = tasks.filter((t) =>
            col.status === "pending"
              ? t.status === "pending" || t.status === "not_started"
              : t.status === col.status
          );
          const isOver = hoverStatus === col.status;

          return (
            <section
              key={col.status}
              onDragOver={(event) => {
                event.preventDefault();
                setHoverStatus(col.status);
              }}
              onDragLeave={() => setHoverStatus(null)}
              onDrop={(event) => {
                event.preventDefault();
                setHoverStatus(null);
                const id = event.dataTransfer.getData("text/plain") || draggedId;
                setDraggedId(null);
                if (id) void moveTask(id, col.status);
              }}
              className={cn(
                "flex min-h-[420px] flex-col rounded-xl border bg-muted/35 p-3 transition-colors",
                isOver ? "border-[#FF5800] bg-[#FFF2EA]/60 dark:bg-[#FF5800]/15" : "border-border"
              )}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className={cn("h-2 w-2 rounded-full", col.accent)} />
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-foreground">
                    {col.title}
                  </h2>
                </div>
                <span className="rounded-full bg-card px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground border border-border">
                  {columnTasks.length}
                </span>
              </div>

              <div className="flex-1 space-y-2.5">
                {columnTasks.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border/80 px-3 py-8 text-center text-[11px] text-muted-foreground">
                    Drop tasks here
                  </div>
                ) : (
                  columnTasks.map((task) => {
                    const pMeta = PRIORITY_META[task.priority];
                    const overdue = isTaskOverdue(task.deadline_at, task.status);
                    return (
                      <div
                        key={task.id}
                        draggable
                        onDragStart={(event) => {
                          setDraggedId(task.id);
                          event.dataTransfer.setData("text/plain", task.id);
                        }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setHoverStatus(null);
                        }}
                        className={cn(
                          "cursor-grab rounded-lg border border-border bg-card p-3 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-[#FF5800]/55 hover:shadow-card active:cursor-grabbing dark:hover:border-[#FFAC80]/45",
                          pMeta.stripeClass
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {task.task_code}
                          </span>
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                              pMeta.badgeClass
                            )}
                          >
                            {pMeta.label}
                          </span>
                        </div>
                        <Link
                          href={`/tasks/${task.id}`}
                          className="mt-1.5 block text-xs font-semibold leading-snug text-foreground hover:text-[#FF5800] dark:hover:text-[#FFAC80]"
                        >
                          {task.title}
                        </Link>
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 text-[11px]",
                              overdue
                                ? "font-semibold text-rose-600 dark:text-rose-400"
                                : "text-muted-foreground"
                            )}
                          >
                            <Calendar className="h-3 w-3" />
                            {formatISTDate(task.deadline_at)}
                          </span>
                          {task.primary_assignee && (
                            <Avatar className="h-6 w-6" title={task.primary_assignee.full_name}>
                              <AvatarFallback className="text-[10px]">
                                {getInitials(task.primary_assignee.full_name)}
                              </AvatarFallback>
                            </Avatar>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
