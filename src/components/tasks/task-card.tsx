"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarCheck2, CheckCircle2, Eye, Paperclip, Trash2 } from "lucide-react";
import { formatISTDate, isTaskOverdue } from "@/lib/timezone";
import { cn, PRIORITY_META, STATUS_META } from "@/lib/utils";
import type { TaskStatus } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { SelectField } from "@/components/ui/select-field";
import { PriorityBadge } from "@/components/shared/task-badges";
import { UserAvatar } from "@/components/shared/user-avatar";
import type { TaskRow } from "@/components/tasks/types";

interface TaskCardProps {
  task: TaskRow;
  todayLogged: boolean;
  busy: boolean;
  canDelete: boolean;
  onStatusChange: (taskId: string, nextStatus: TaskStatus) => void;
  onOpenDailyProgress: (task: TaskRow) => void;
  onInspect: (task: TaskRow) => void;
  onRequestDelete: (task: TaskRow) => void;
}

export const TaskCard = React.memo(function TaskCard({
  task,
  todayLogged,
  busy,
  canDelete,
  onStatusChange,
  onOpenDailyProgress,
  onInspect,
  onRequestDelete,
}: TaskCardProps) {
  const overdue = isTaskOverdue(task.deadline_at, task.status);
  const pMeta = PRIORITY_META[task.priority];

  return (
    <article
      className={cn(
        "rounded-xl border border-border bg-card p-4 space-y-3",
        pMeta.stripeClass
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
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
            {(task.attachments_count ?? 0) > 0 && (
              <span className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground">
                <Paperclip className="h-2.5 w-2.5" />
                {task.attachments_count}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onInspect(task)}
            className="mt-1 block text-left text-sm font-semibold text-foreground hover:text-[#6965C9]"
          >
            {task.title}
          </button>
          {task.description && (
            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
              {task.description}
            </p>
          )}
        </div>
        <PriorityBadge priority={task.priority} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        {task.primary_assignee ? (
          <div className="flex items-center gap-1.5">
            <UserAvatar
              name={task.primary_assignee.full_name}
              avatarUrl={task.primary_assignee.avatar_url}
              size="xs"
            />
            <span className="font-medium text-foreground">
              {task.primary_assignee.full_name}
            </span>
            {task.assigneeDepartmentName && (
              <span className="text-muted-foreground">· {task.assigneeDepartmentName}</span>
            )}
          </div>
        ) : (
          <span className="text-muted-foreground">Unassigned</span>
        )}
        <span
          className={cn(
            "tabular-nums",
            overdue ? "font-semibold text-rose-600 dark:text-rose-400" : "text-muted-foreground"
          )}
        >
          Due: {formatISTDate(task.deadline_at)}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Progress value={task.progress_percent} className="h-1.5 flex-1" />
        <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
          {task.progress_percent}%
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
        <SelectField
          value={task.status}
          disabled={busy}
          aria-label={`Status for ${task.task_code}`}
          onChange={(e) => onStatusChange(task.id, e.target.value as TaskStatus)}
          className="h-8 w-[140px] text-xs"
        >
          {(Object.keys(STATUS_META) as TaskStatus[]).map((key) => (
            <option key={key} value={key}>
              {STATUS_META[key].label}
            </option>
          ))}
        </SelectField>

        <div className="flex items-center gap-1.5">
          {todayLogged ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Logged
            </span>
          ) : (
            task.status !== "completed" &&
            task.status !== "cancelled" && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => onOpenDailyProgress(task)}
              >
                <CalendarCheck2 className="h-3 w-3 text-[#F47B45]" />
                Log Today
              </Button>
            )
          )}
          <Button type="button" size="xs" variant="outline" onClick={() => onInspect(task)}>
            <Eye className="h-3 w-3" />
            Details
          </Button>
          {canDelete && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={busy}
              aria-label={`Archive ${task.task_code}`}
              onClick={() => onRequestDelete(task)}
              className="h-7 w-7 text-muted-foreground hover:text-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>
    </article>
  );
});
