"use client";

import * as React from "react";
import { Calendar, Eye } from "lucide-react";
import { formatISTDate, isTaskOverdue } from "@/lib/timezone";
import { cn, KANBAN_COLUMNS, STATUS_META } from "@/lib/utils";
import type { TaskStatus } from "@/types/database";
import { Progress } from "@/components/ui/progress";
import { SelectField } from "@/components/ui/select-field";
import { PriorityBadge } from "@/components/shared/task-badges";
import { UserAvatar } from "@/components/shared/user-avatar";
import type { TaskRow } from "@/components/tasks/types";

interface TasksKanbanViewProps {
  tasks: TaskRow[];
  pendingTaskId: string | null;
  onStatusChange: (taskId: string, nextStatus: TaskStatus) => void;
  onInspect: (task: TaskRow) => void;
}

/**
 * Interactive Kanban board rendering the active filtered task list across
 * workflow status columns with drag-and-drop transitions and drawer preview.
 */
export function TasksKanbanView({
  tasks,
  pendingTaskId,
  onStatusChange,
  onInspect,
}: TasksKanbanViewProps) {
  const [draggedId, setDraggedId] = React.useState<string | null>(null);
  const [hoverStatus, setHoverStatus] = React.useState<TaskStatus | null>(null);

  return (
    <div className="grid gap-3.5 overflow-x-auto pb-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {KANBAN_COLUMNS.map((col) => {
        const colTasks = tasks.filter((t) => t.status === col.status);
        const isDropTarget = hoverStatus === col.status;

        return (
          <div
            key={col.status}
            onDragOver={(e) => {
              e.preventDefault();
              if (hoverStatus !== col.status) setHoverStatus(col.status);
            }}
            onDragLeave={() => setHoverStatus((prev) => (prev === col.status ? null : prev))}
            onDrop={(e) => {
              e.preventDefault();
              setHoverStatus(null);
              if (draggedId) {
                const task = tasks.find((t) => t.id === draggedId);
                if (task && task.status !== col.status) {
                  onStatusChange(draggedId, col.status);
                }
              }
              setDraggedId(null);
            }}
            className={cn(
              "flex min-h-[420px] flex-col rounded-xl border border-border bg-muted/35 p-2.5 transition-colors duration-150",
              isDropTarget && "border-[#6965C9] bg-[#6965C9]/5 ring-2 ring-[#6965C9]/20"
            )}
          >
            <div className="mb-2.5 flex items-center justify-between px-1.5 py-1">
              <div className="flex items-center gap-2">
                <span className={cn("h-2 w-2 rounded-full", col.accent)} />
                <h2 className="text-xs font-semibold text-foreground">{col.title}</h2>
              </div>
              <span className="rounded-md border border-border bg-card px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
                {colTasks.length}
              </span>
            </div>

            <div className="flex-1 space-y-2.5">
              {colTasks.length === 0 ? (
                <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-border/80 px-3 text-center text-[11px] text-muted-foreground">
                  Drop task here
                </div>
              ) : (
                colTasks.map((task) => {
                  const overdue = isTaskOverdue(task.deadline_at, task.status);
                  const busy = pendingTaskId === task.id;
                  return (
                    <div
                      key={task.id}
                      draggable={!busy}
                      onDragStart={() => setDraggedId(task.id)}
                      onDragEnd={() => {
                        setDraggedId(null);
                        setHoverStatus(null);
                      }}
                      className={cn(
                        "group rounded-xl border border-border bg-card p-3 shadow-[0_1px_2px_rgba(32,33,43,0.03)] transition-[border-color,box-shadow] duration-150 hover:border-[#6965C9]/45 hover:shadow-sm",
                        draggedId === task.id && "opacity-60"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {task.task_code}
                          </span>
                          {task.project && (
                            <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: task.project.color }}
                              />
                              {task.project.code}
                            </span>
                          )}
                        </div>
                        <PriorityBadge priority={task.priority} />
                      </div>

                      <button
                        type="button"
                        onClick={() => onInspect(task)}
                        className="mt-1.5 block w-full text-left text-xs font-semibold leading-snug text-foreground transition-colors group-hover:text-[#6965C9]"
                      >
                        {task.title}
                      </button>

                      {task.assigneeDepartmentName && (
                        <p className="mt-1 text-[10px] text-muted-foreground">
                          {task.assigneeDepartmentName}
                        </p>
                      )}

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        {task.primary_assignee ? (
                          <div className="flex min-w-0 items-center gap-1.5">
                            <UserAvatar
                              name={task.primary_assignee.full_name}
                              avatarUrl={task.primary_assignee.avatar_url}
                              size="xs"
                            />
                            <span className="truncate text-[11px] text-muted-foreground">
                              {task.primary_assignee.full_name}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">Unassigned</span>
                        )}

                        <span
                          className={cn(
                            "inline-flex shrink-0 items-center gap-1 text-[10px] tabular-nums",
                            overdue
                              ? "font-semibold text-rose-600 dark:text-rose-400"
                              : "text-muted-foreground"
                          )}
                        >
                          <Calendar className="h-3 w-3" aria-hidden="true" />
                          {formatISTDate(task.deadline_at)}
                        </span>
                      </div>

                      <div className="mt-2 flex items-center gap-2">
                        <Progress value={task.progress_percent} className="h-1 flex-1" />
                        <span className="text-[10px] tabular-nums text-muted-foreground">
                          {task.progress_percent}%
                        </span>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-1.5 border-t border-border/70 pt-2">
                        <SelectField
                          value={task.status}
                          disabled={busy}
                          aria-label={`Change status for ${task.task_code}`}
                          onChange={(e) =>
                            onStatusChange(task.id, e.target.value as TaskStatus)
                          }
                          className="h-7 flex-1 text-[11px]"
                        >
                          {(Object.keys(STATUS_META) as TaskStatus[]).map((key) => (
                            <option key={key} value={key}>
                              {STATUS_META[key].label}
                            </option>
                          ))}
                        </SelectField>
                        <button
                          type="button"
                          onClick={() => onInspect(task)}
                          aria-label={`Inspect ${task.task_code}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
