"use client";

import * as React from "react";
import Link from "next/link";
import {
  CalendarCheck2,
  CheckCircle2,
  ExternalLink,
  Eye,
  Paperclip,
  Trash2,
} from "lucide-react";
import { formatISTDate, isTaskOverdue } from "@/lib/timezone";
import { cn, PRIORITY_META, STATUS_META } from "@/lib/utils";
import type { TaskStatus } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { SelectField } from "@/components/ui/select-field";
import { PriorityBadge } from "@/components/shared/task-badges";
import { UserAvatar } from "@/components/shared/user-avatar";
import type { TaskRow } from "@/components/tasks/types";

interface TaskTableProps {
  tasks: TaskRow[];
  todayLoggedSet: Set<string>;
  pendingTaskId: string | null;
  canDelete: boolean;
  onStatusChange: (taskId: string, nextStatus: TaskStatus) => void;
  onOpenDailyProgress: (task: TaskRow) => void;
  onInspect: (task: TaskRow) => void;
  onRequestDelete: (task: TaskRow) => void;
}

export const TaskTable = React.memo(function TaskTable({
  tasks,
  todayLoggedSet,
  pendingTaskId,
  canDelete,
  onStatusChange,
  onOpenDailyProgress,
  onInspect,
  onRequestDelete,
}: TaskTableProps) {
  return (
    <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
      <div className="overflow-x-auto">
        <table className="enterprise-table w-full min-w-[980px] text-left text-xs">
          <thead>
            <tr>
              <th className="px-4 py-2.5">Task &amp; Summary</th>
              <th className="px-3 py-2.5">Assignee</th>
              <th className="px-3 py-2.5">Assigned By</th>
              <th className="px-3 py-2.5">Department</th>
              <th className="px-3 py-2.5">Priority</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5 w-32">Progress</th>
              <th className="px-3 py-2.5">Today&apos;s Log</th>
              <th className="px-3 py-2.5 text-right">Due / Dates (IST)</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => {
              const overdue = isTaskOverdue(task.deadline_at, task.status);
              const pMeta = PRIORITY_META[task.priority];
              const busy = pendingTaskId === task.id;
              const collabCount = (task.collaboratorIds ?? []).filter(
                (id) => id !== task.primary_assignee_id
              ).length;

              return (
                <tr key={task.id} className={pMeta.stripeClass}>
                  <td className="px-4 py-3 max-w-[290px]">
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
                      {task.category && (
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                          {task.category.name}
                        </span>
                      )}
                      {(task.attachments_count ?? 0) > 0 && (
                        <span
                          title={`${task.attachments_count} supporting document(s)`}
                          className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground"
                        >
                          <Paperclip className="h-2.5 w-2.5" />
                          {task.attachments_count}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspect(task)}
                      className="mt-0.5 block max-w-full truncate text-left text-[13px] font-medium text-foreground transition-colors hover:text-[#6965C9]"
                    >
                      {task.title}
                    </button>
                    {task.description && (
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                        {task.description}
                      </p>
                    )}
                  </td>

                  <td className="px-3 py-3">
                    {task.primary_assignee ? (
                      <div className="flex items-center gap-2">
                        <UserAvatar
                          name={task.primary_assignee.full_name}
                          avatarUrl={task.primary_assignee.avatar_url}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="max-w-[125px] truncate font-medium text-foreground">
                            {task.primary_assignee.full_name}
                          </p>
                          {collabCount > 0 && (
                            <p className="text-[10px] text-muted-foreground">
                              +{collabCount} collaborator{collabCount === 1 ? "" : "s"}
                            </p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">Unassigned</span>
                    )}
                  </td>

                  <td className="px-3 py-3">
                    <span className="block max-w-[110px] truncate text-muted-foreground">
                      {task.creator?.full_name ?? task.creatorName ?? "—"}
                    </span>
                  </td>

                  <td className="px-3 py-3">
                    <span className="block max-w-[110px] truncate text-muted-foreground">
                      {task.assigneeDepartmentName ?? "—"}
                    </span>
                  </td>

                  <td className="px-3 py-3">
                    <PriorityBadge priority={task.priority} />
                  </td>

                  <td className="px-3 py-3">
                    <SelectField
                      value={task.status}
                      disabled={busy}
                      aria-label={`Change status for ${task.task_code}`}
                      onChange={(e) =>
                        onStatusChange(task.id, e.target.value as TaskStatus)
                      }
                      className="h-7 w-[126px] text-xs"
                    >
                      {(Object.keys(STATUS_META) as TaskStatus[]).map((key) => (
                        <option key={key} value={key}>
                          {STATUS_META[key].label}
                        </option>
                      ))}
                    </SelectField>
                  </td>

                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <Progress value={task.progress_percent} className="h-1.5" />
                      <span className="w-7 text-right text-[11px] tabular-nums text-muted-foreground">
                        {task.progress_percent}%
                      </span>
                    </div>
                  </td>

                  <td className="px-3 py-3">
                    <div className="flex items-center gap-1.5">
                      {todayLoggedSet.has(task.id) ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Logged
                        </span>
                      ) : task.status !== "completed" && task.status !== "cancelled" ? (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => onOpenDailyProgress(task)}
                        >
                          <CalendarCheck2 className="h-3 w-3 text-[#F47B45]" />
                          Log Today
                        </Button>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                      {(task.daily_logs_count ?? 0) > 0 && (
                        <span className="text-[10px] text-muted-foreground tabular-nums">
                          ({task.daily_logs_count})
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">
                    <p
                      className={cn(
                        "font-medium",
                        overdue
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-foreground"
                      )}
                    >
                      {formatISTDate(task.deadline_at)}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      Cr {formatISTDate(task.created_at)} · Upd {formatISTDate(task.updated_at)}
                    </p>
                  </td>

                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Quick view ${task.task_code}`}
                        title="Quick preview"
                        onClick={() => onInspect(task)}
                        className="h-7 w-7"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        asChild
                        title="Open full workspace"
                        className="h-7 w-7"
                      >
                        <Link href={`/tasks/${task.id}`} aria-label={`Open ${task.task_code}`}>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                      {canDelete && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={busy}
                          aria-label={`Archive ${task.task_code}`}
                          title="Archive task"
                          onClick={() => onRequestDelete(task)}
                          className="h-7 w-7 text-muted-foreground hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
});
