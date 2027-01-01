"use client";

import * as React from "react";
import Link from "next/link";
import { Calendar, Clock, ExternalLink, Loader2, Send, User } from "lucide-react";
import { toast } from "sonner";
import { updateTaskAction } from "@/app/actions/tasks";
import { createCommentAction } from "@/app/actions/collaboration";
import { formatIST, formatISTDate, isTaskOverdue } from "@/lib/timezone";
import { cn, PRIORITY_META, STATUS_META } from "@/lib/utils";
import type { TaskPriority, TaskStatus } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { SelectField } from "@/components/ui/select-field";
import { PriorityBadge, TaskStatusBadge } from "@/components/shared/task-badges";
import { UserAvatar } from "@/components/shared/user-avatar";
import type { TaskRow } from "@/components/tasks/types";

interface TaskDetailDrawerProps {
  task: TaskRow | null;
  onClose: () => void;
  onUpdated: () => void;
  onOpenDailyProgress: (task: TaskRow) => void;
}

export function TaskDetailDrawer({
  task,
  onClose,
  onUpdated,
  onOpenDailyProgress,
}: TaskDetailDrawerProps) {
  const [status, setStatus] = React.useState<TaskStatus>("pending");
  const [priority, setPriority] = React.useState<TaskPriority>("medium");
  const [progress, setProgress] = React.useState(0);
  const [saving, setSaving] = React.useState(false);
  const [comment, setComment] = React.useState("");
  const [postingComment, setPostingComment] = React.useState(false);

  React.useEffect(() => {
    if (task) {
      setStatus(task.status);
      setPriority(task.priority);
      setProgress(task.progress_percent);
      setComment("");
    }
  }, [task]);

  if (!task) return null;
  const overdue = isTaskOverdue(task.deadline_at, status);

  async function handleSaveQuickUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!task) return;
    setSaving(true);
    const res = await updateTaskAction({
      id: task.id,
      status,
      priority,
      progressPercent: progress,
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.message || "Unable to update task.");
      return;
    }
    toast.success("Task updated.");
    onUpdated();
  }

  async function handleQuickComment(e: React.FormEvent) {
    e.preventDefault();
    if (!task || !comment.trim()) return;
    setPostingComment(true);
    const res = await createCommentAction({
      taskId: task.id,
      content: comment.trim(),
      commentType: "comment",
    });
    setPostingComment(false);
    if (!res.ok) {
      toast.error(res.message || "Unable to post comment.");
      return;
    }
    setComment("");
    toast.success("Comment posted.");
    onUpdated();
  }

  return (
    <Dialog open={Boolean(task)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="left-auto right-0 top-0 h-dvh w-full max-w-xl translate-x-0 translate-y-0 rounded-none border-l border-border p-0 sm:rounded-l-xl">
        <div className="flex h-full flex-col overflow-hidden">
          <DialogHeader className="border-b border-border px-5 py-4 pr-12">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="font-mono text-[11px]">
                {task.task_code}
              </Badge>
              <PriorityBadge priority={priority} />
              <TaskStatusBadge status={status} overdue={overdue} />
            </div>
            <DialogTitle className="mt-2 text-base font-semibold leading-snug">
              {task.title}
            </DialogTitle>
            <DialogDescription>
              Created {formatIST(task.created_at)} · Last updated {formatIST(task.updated_at)}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
            {/* Ownership & Metadata */}
            <div className="grid gap-3 rounded-xl border border-border bg-muted/25 p-3.5 text-xs sm:grid-cols-2">
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground">Assigned To</p>
                {task.primary_assignee ? (
                  <div className="flex items-center gap-2">
                    <UserAvatar
                      name={task.primary_assignee.full_name}
                      avatarUrl={task.primary_assignee.avatar_url}
                      size="sm"
                    />
                    <div>
                      <p className="font-medium text-foreground">
                        {task.primary_assignee.full_name}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {task.assigneeDepartmentName || task.primary_assignee.designation || "Member"}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-muted-foreground">Unassigned</p>
                )}
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground">Assigned By</p>
                <div className="flex items-center gap-1.5 text-foreground">
                  <User className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="font-medium">
                    {task.creator?.full_name ?? task.creatorName ?? "System"}
                  </span>
                </div>
                <p
                  className={cn(
                    "flex items-center gap-1.5 text-[11px]",
                    overdue ? "font-semibold text-rose-600 dark:text-rose-400" : "text-muted-foreground"
                  )}
                >
                  <Calendar className="h-3 w-3" />
                  Deadline: {formatISTDate(task.deadline_at)}
                </p>
              </div>
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-foreground">Description &amp; Brief</p>
              <div className="rounded-lg border border-border bg-background p-3 text-xs leading-relaxed text-foreground whitespace-pre-wrap">
                {task.description || "No description provided."}
              </div>
            </div>

            {/* Quick Update Form */}
            <form
              onSubmit={handleSaveQuickUpdate}
              className="space-y-3 rounded-xl border border-border bg-card p-3.5"
            >
              <p className="text-xs font-semibold text-foreground">Quick Status &amp; Progress</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="drawer-status">Status</Label>
                  <SelectField
                    id="drawer-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  >
                    {(Object.keys(STATUS_META) as TaskStatus[]).map((k) => (
                      <option key={k} value={k}>
                        {STATUS_META[k].label}
                      </option>
                    ))}
                  </SelectField>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="drawer-priority">Priority</Label>
                  <SelectField
                    id="drawer-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  >
                    {(Object.keys(PRIORITY_META) as TaskPriority[]).map((k) => (
                      <option key={k} value={k}>
                        {PRIORITY_META[k].label}
                      </option>
                    ))}
                  </SelectField>
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <Label htmlFor="drawer-progress">Completion Progress</Label>
                  <span className="font-semibold tabular-nums">{progress}%</span>
                </div>
                <Progress value={progress} className="h-1.5" />
                <input
                  id="drawer-progress"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={progress}
                  onChange={(e) => setProgress(Number(e.target.value))}
                  className="w-full accent-[#FF5800]"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onClose();
                    onOpenDailyProgress(task);
                  }}
                >
                  <Clock className="h-3.5 w-3.5 text-[#FF5800]" />
                  Log Today&apos;s Work
                </Button>
                <Button type="submit" size="sm" disabled={saving}>
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Changes
                </Button>
              </div>
            </form>

            {/* Quick Comment */}
            <form onSubmit={handleQuickComment} className="space-y-2">
              <Label htmlFor="drawer-comment">Add Progress Update / Comment</Label>
              <Textarea
                id="drawer-comment"
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Write a quick comment or update..."
              />
              <div className="flex justify-end">
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  disabled={postingComment || !comment.trim()}
                >
                  {postingComment ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Post Comment
                </Button>
              </div>
            </form>
          </div>

          <div className="flex items-center justify-between border-t border-border bg-muted/30 px-5 py-3">
            <span className="text-[11px] text-muted-foreground">
              Need attachments, extensions, or full activity history?
            </span>
            <Button size="sm" variant="indigo" asChild>
              <Link href={`/tasks/${task.id}`} onClick={onClose}>
                Full Task Workspace
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
