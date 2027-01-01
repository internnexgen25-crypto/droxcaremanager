"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { updateTaskStatusAction } from "@/app/actions/tasks";
import { formatISTDate, isTaskOverdue } from "@/lib/timezone";
import { cn, KANBAN_COLUMNS, PRIORITY_META } from "@/lib/utils";
import type { Profile, Project, Task, TaskPriority, TaskStatus } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { SelectField } from "@/components/ui/select-field";
import { PageHeader } from "@/components/shared/page-header";
import { PriorityBadge } from "@/components/shared/task-badges";
import { UserAvatar } from "@/components/shared/user-avatar";

export interface KanbanTask extends Omit<Task, "project" | "primary_assignee"> {
  project?: Pick<Project, "id" | "code" | "name" | "color"> | null;
  primary_assignee?: Pick<Profile, "id" | "full_name" | "avatar_url"> | null;
}

export function KanbanClient({
  initialTasks,
  canCreateTasks = true,
}: {
  initialTasks: KanbanTask[];
  canCreateTasks?: boolean;
}) {
  const router = useRouter();
  const [tasks, setTasks] = React.useState(initialTasks);
  const [draggedId, setDraggedId] = React.useState<string | null>(null);
  const [hoverStatus, setHoverStatus] = React.useState<TaskStatus | null>(null);
  const [query, setQuery] = React.useState("");
  const [priorityFilter, setPriorityFilter] = React.useState<string>("all");

  React.useEffect(() => {
    setTasks(initialTasks);
  }, [initialTasks]);

  const filteredTasks = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter((t) => {
      if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.task_code.toLowerCase().includes(q) ||
        (t.primary_assignee?.full_name.toLowerCase().includes(q) ?? false) ||
        (t.project?.code.toLowerCase().includes(q) ?? false)
      );
    });
  }, [tasks, query, priorityFilter]);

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
    <div className="space-y-4">
      <PageHeader
        title="Kanban Board"
        description="Track active task stages and transition work cleanly across workflow columns."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/tasks">Table View</Link>
            </Button>
            {canCreateTasks && (
              <Button size="sm" asChild>
                <Link href="/tasks?new=1">
                  <Plus className="h-3.5 w-3.5" />
                  Create Task
                </Link>
              </Button>
            )}
          </div>
        }
      />

      {/* Board Filter Strip */}
      <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter board cards..."
            aria-label="Filter Kanban cards"
            className="h-8 pl-8 text-xs"
          />
        </div>
        <div className="flex items-center gap-2">
          <SelectField
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter board by priority"
            className="h-8 w-36 text-xs"
          >
            <option value="all">All Priorities</option>
            {(Object.keys(PRIORITY_META) as TaskPriority[]).map((p) => (
              <option key={p} value={p}>
                {PRIORITY_META[p].label}
              </option>
            ))}
          </SelectField>
          <span className="text-xs text-muted-foreground tabular-nums">
            {filteredTasks.length} cards
          </span>
        </div>
      </div>

      <div className="grid gap-3.5 overflow-x-auto pb-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {KANBAN_COLUMNS.map((col) => {
          const columnTasks = filteredTasks.filter((t) =>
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
                "flex min-h-[420px] flex-col rounded-xl border bg-muted/30 p-2.5 transition-colors",
                isOver ? "border-[#FF5800] bg-[#FFF2EA]/50 dark:bg-[#FF5800]/10" : "border-border"
              )}
            >
              <div className="mb-2.5 flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className={cn("h-2 w-2 rounded-full", col.accent)} />
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-foreground">
                    {col.title}
                  </h2>
                </div>
                <span className="rounded-md border border-border bg-card px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                  {columnTasks.length}
                </span>
              </div>

              <div className="flex-1 space-y-2">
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
                          "cursor-grab rounded-lg border border-border bg-card p-3 transition-colors duration-150 hover:border-indigo-500/45 active:cursor-grabbing",
                          pMeta.stripeClass
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {task.task_code}
                            </span>
                            {task.project && (
                              <span className="rounded bg-muted px-1 py-0.5 text-[10px] text-muted-foreground">
                                {task.project.code}
                              </span>
                            )}
                          </div>
                          <PriorityBadge priority={task.priority} />
                        </div>

                        <Link
                          href={`/tasks/${task.id}`}
                          className="mt-1.5 block text-xs font-medium leading-snug text-foreground hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                          {task.title}
                        </Link>

                        <div className="mt-2.5 flex items-center gap-2">
                          <Progress value={task.progress_percent} className="h-1 flex-1" />
                          <span className="text-[10px] tabular-nums text-muted-foreground">
                            {task.progress_percent}%
                          </span>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 text-[11px] tabular-nums",
                              overdue
                                ? "font-medium text-rose-600 dark:text-rose-400"
                                : "text-muted-foreground"
                            )}
                          >
                            <Calendar className="h-3 w-3" />
                            {formatISTDate(task.deadline_at)}
                          </span>
                          {task.primary_assignee && (
                            <UserAvatar
                              name={task.primary_assignee.full_name}
                              avatarUrl={task.primary_assignee.avatar_url}
                              size="xs"
                            />
                          )}
                        </div>

                        {/* Mobile / Keyboard accessible quick stage move */}
                        <div className="mt-2 border-t border-border/60 pt-2 lg:hidden">
                          <SelectField
                            value={task.status === "not_started" ? "pending" : task.status}
                            aria-label={`Move ${task.task_code} to column`}
                            onChange={(e) => void moveTask(task.id, e.target.value as TaskStatus)}
                            className="h-7 text-[11px]"
                          >
                            {KANBAN_COLUMNS.map((c) => (
                              <option key={c.status} value={c.status}>
                                Stage: {c.title}
                              </option>
                            ))}
                          </SelectField>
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
