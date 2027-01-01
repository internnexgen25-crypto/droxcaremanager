"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  Calendar,
  Clock,
  ExternalLink,
  Loader2,
  MessageSquareText,
  Paperclip,
  Send,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { updateTaskAction } from "@/app/actions/tasks";
import { createCommentAction } from "@/app/actions/collaboration";
import { createClient } from "@/lib/supabase/client";
import { formatIST, formatISTDate, isTaskOverdue } from "@/lib/timezone";
import { cn, formatBytes, PRIORITY_META, STATUS_META } from "@/lib/utils";
import type {
  TaskActivityLog,
  TaskAttachment,
  TaskComment,
  TaskPriority,
  TaskStatus,
} from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { SelectField } from "@/components/ui/select-field";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { PriorityBadge, TaskStatusBadge } from "@/components/shared/task-badges";
import { UserAvatar } from "@/components/shared/user-avatar";
import type { TaskMemberOption } from "@/components/tasks/create-task-modal";
import type { TaskRow } from "@/components/tasks/types";

interface TaskDetailDrawerProps {
  task: TaskRow | null;
  onClose: () => void;
  onUpdated: () => void;
  onOpenDailyProgress?: (task: TaskRow) => void;
  teamMembers?: TaskMemberOption[];
  canAssignOthers?: boolean;
}

export function TaskDetailDrawer({
  task,
  onClose,
  onUpdated,
  onOpenDailyProgress,
  teamMembers = [],
  canAssignOthers = false,
}: TaskDetailDrawerProps) {
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [assigneeId, setAssigneeId] = React.useState("");
  const [deadlineDate, setDeadlineDate] = React.useState("");
  const [status, setStatus] = React.useState<TaskStatus>("pending");
  const [priority, setPriority] = React.useState<TaskPriority>("medium");
  const [progress, setProgress] = React.useState(0);
  const [saving, setSaving] = React.useState(false);

  const [comment, setComment] = React.useState("");
  const [postingComment, setPostingComment] = React.useState(false);

  const [loadingExtras, setLoadingExtras] = React.useState(false);
  const [activityLogs, setActivityLogs] = React.useState<TaskActivityLog[]>([]);
  const [comments, setComments] = React.useState<TaskComment[]>([]);
  const [attachments, setAttachments] = React.useState<TaskAttachment[]>([]);

  const loadDrawerDetails = React.useCallback(async (taskId: string) => {
    const supabase = createClient();
    if (!supabase) return;
    setLoadingExtras(true);
    const [actRes, comRes, attRes] = await Promise.all([
      supabase
        .from("task_activity_logs")
        .select("*, actor:profiles!task_activity_logs_actor_id_fkey(id, full_name)")
        .eq("task_id", taskId)
        .order("created_at", { ascending: false })
        .limit(12),
      supabase
        .from("task_comments")
        .select("*, author:profiles!task_comments_author_id_fkey(id, full_name)")
        .eq("task_id", taskId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("task_attachments")
        .select("*")
        .eq("task_id", taskId)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);
    setActivityLogs((actRes.data ?? []) as unknown as TaskActivityLog[]);
    setComments((comRes.data ?? []) as unknown as TaskComment[]);
    setAttachments((attRes.data ?? []) as unknown as TaskAttachment[]);
    setLoadingExtras(false);
  }, []);

  React.useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description ?? "");
      setAssigneeId(task.primary_assignee_id ?? "");
      setDeadlineDate(task.deadline_date ?? "");
      setStatus(task.status);
      setPriority(task.priority);
      setProgress(task.progress_percent);
      setComment("");
      void loadDrawerDetails(task.id);
    }
  }, [task, loadDrawerDetails]);

  if (!task) return null;
  const overdue = isTaskOverdue(
    deadlineDate ? `${deadlineDate}T${task.deadline_time || "18:00:00"}+05:30` : task.deadline_at,
    status
  );

  async function handleSaveUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!task) return;
    if (title.trim().length < 2) {
      toast.error("Task title must be at least 2 characters.");
      return;
    }

    setSaving(true);
    const res = await updateTaskAction({
      id: task.id,
      title: title.trim(),
      description: description.trim() || null,
      primaryAssigneeId: canAssignOthers ? assigneeId || null : undefined,
      deadlineDate: deadlineDate || null,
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
    void loadDrawerDetails(task.id);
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
    void loadDrawerDetails(task.id);
    onUpdated();
  }

  return (
    <Dialog open={Boolean(task)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="left-auto right-0 top-0 h-dvh w-full max-w-xl translate-x-0 translate-y-0 rounded-none border-l border-border p-0 data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right sm:rounded-l-[14px]">
        <div className="flex h-full flex-col overflow-hidden">
          <DialogHeader className="border-b border-border px-5 py-4 pr-12">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="font-mono text-[11px]">
                {task.task_code}
              </Badge>
              {task.project && (
                <Badge variant="secondary" className="gap-1.5">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: task.project.color }}
                  />
                  {task.project.code}
                </Badge>
              )}
              <PriorityBadge priority={priority} />
              <TaskStatusBadge status={status} overdue={overdue} />
            </div>
            <DialogTitle className="mt-2 text-base font-semibold leading-snug">
              {title || task.title}
            </DialogTitle>
            <DialogDescription>
              Created {formatIST(task.created_at)} · Updated {formatIST(task.updated_at)}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
            {/* Ownership & Metadata Summary */}
            <div className="grid gap-3 rounded-xl border border-border bg-muted/30 p-3.5 text-xs sm:grid-cols-2">
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground">Assigned To</p>
                {task.primary_assignee ? (
                  <div className="flex items-center gap-2">
                    <UserAvatar
                      name={task.primary_assignee.full_name}
                      avatarUrl={task.primary_assignee.avatar_url}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {task.primary_assignee.full_name}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {task.assigneeDepartmentName || task.primary_assignee.designation || "Employee"}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-muted-foreground">Unassigned</p>
                )}
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground">Assigned By &amp; Due</p>
                <div className="flex items-center gap-1.5 text-foreground">
                  <User className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="truncate font-medium">
                    {task.creator?.full_name ?? task.creatorName ?? "System"}
                  </span>
                </div>
                <p
                  className={cn(
                    "flex items-center gap-1.5 text-[11px]",
                    overdue
                      ? "font-semibold text-rose-600 dark:text-rose-400"
                      : "text-muted-foreground"
                  )}
                >
                  <Calendar className="h-3 w-3" />
                  Deadline: {formatISTDate(task.deadline_at)}
                </p>
              </div>
            </div>

            {/* Editable Task Properties */}
            <form
              onSubmit={handleSaveUpdate}
              className="space-y-3 rounded-xl border border-border bg-card p-4"
            >
              <p className="text-xs font-semibold text-foreground">Edit Task Details</p>

              <div className="space-y-1">
                <Label htmlFor="drawer-title">Title</Label>
                <Input
                  id="drawer-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="h-8 text-xs"
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="drawer-desc">Description</Label>
                <Textarea
                  id="drawer-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Task instructions and context..."
                  className="text-xs"
                />
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="drawer-status">Status</Label>
                  <SelectField
                    id="drawer-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    className="h-8 text-xs"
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
                    className="h-8 text-xs"
                  >
                    {(Object.keys(PRIORITY_META) as TaskPriority[]).map((k) => (
                      <option key={k} value={k}>
                        {PRIORITY_META[k].label}
                      </option>
                    ))}
                  </SelectField>
                </div>

                {canAssignOthers && teamMembers.length > 0 && (
                  <div className="space-y-1">
                    <Label htmlFor="drawer-assignee">Assigned Employee</Label>
                    <SelectField
                      id="drawer-assignee"
                      value={assigneeId}
                      onChange={(e) => setAssigneeId(e.target.value)}
                      className="h-8 text-xs"
                    >
                      <option value="">Unassigned</option>
                      {teamMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                )}

                <div className="space-y-1">
                  <Label htmlFor="drawer-deadline">Deadline Date (IST)</Label>
                  <Input
                    id="drawer-deadline"
                    type="date"
                    value={deadlineDate}
                    onChange={(e) => setDeadlineDate(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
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
                  className="w-full accent-[#F47B45]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {onOpenDailyProgress ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      onClose();
                      onOpenDailyProgress(task);
                    }}
                  >
                    <Clock className="h-3.5 w-3.5 text-[#F47B45]" />
                    Log Today&apos;s Work
                  </Button>
                ) : (
                  <span />
                )}
                <Button type="submit" size="sm" disabled={saving}>
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Changes
                </Button>
              </div>
            </form>

            {/* Attachments & Activity & Comments */}
            <div className="space-y-4">
              {loadingExtras ? (
                <div className="space-y-2">
                  <LoadingSkeleton className="h-4 w-32" />
                  <LoadingSkeleton className="h-14 w-full" />
                  <LoadingSkeleton className="h-14 w-full" />
                </div>
              ) : (
                <>
                  {attachments.length > 0 && (
                    <div className="space-y-2">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <Paperclip className="h-3.5 w-3.5 text-muted-foreground" />
                        Attachments ({attachments.length})
                      </p>
                      <ul className="space-y-1.5">
                        {attachments.map((att) => (
                          <li
                            key={att.id}
                            className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs"
                          >
                            <span className="truncate font-medium text-foreground">
                              {att.file_name}
                            </span>
                            <span className="shrink-0 text-[10px] text-muted-foreground">
                              {formatBytes(att.file_size)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Quick Comment Form + Comments List */}
                  <div className="space-y-2.5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <MessageSquareText className="h-3.5 w-3.5 text-[#6965C9]" />
                      Comments ({comments.length})
                    </p>
                    <form onSubmit={handleQuickComment} className="space-y-2">
                      <Textarea
                        id="drawer-comment"
                        rows={2}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Write a quick comment or status note..."
                        className="text-xs"
                      />
                      <div className="flex justify-end">
                        <Button
                          type="submit"
                          size="xs"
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

                    {comments.length > 0 && (
                      <div className="space-y-2">
                        {comments.map((c) => (
                          <div
                            key={c.id}
                            className="rounded-lg border border-border bg-muted/25 px-3 py-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-foreground">
                                {c.author?.full_name ?? "Team Member"}
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                {formatIST(c.created_at)}
                              </span>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                              {c.content}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Activity History Timeline */}
                  <div className="space-y-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Activity className="h-3.5 w-3.5 text-[#F47B45]" />
                      Activity History
                    </p>
                    {activityLogs.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground">
                        No recent history recorded.
                      </p>
                    ) : (
                      <ol className="space-y-2 border-l border-border pl-3.5 text-[11px]">
                        {activityLogs.map((log) => (
                          <li key={log.id} className="space-y-0.5">
                            <p className="text-foreground">
                              <strong className="font-medium">
                                {log.actor?.full_name ?? "System"}
                              </strong>{" "}
                              {log.action.replaceAll("_", " ")}
                              {log.new_value ? `: ${log.new_value.replaceAll("_", " ")}` : ""}
                            </p>
                            <p className="text-[10px] text-muted-foreground">
                              {formatIST(log.created_at)} IST
                            </p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-border bg-muted/30 px-5 py-3">
            <span className="text-[11px] text-muted-foreground">
              Open dedicated page for extensions &amp; uploads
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
