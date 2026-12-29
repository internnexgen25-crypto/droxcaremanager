"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  MessageSquare,
  Plus,
  Send,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  createReminderAction,
  requestDeadlineExtensionAction,
  saveTaskInternalNoteAction,
  submitTaskDailyProgressAction,
  updateTaskAction,
} from "@/app/actions/tasks";
import { createCommentAction } from "@/app/actions/collaboration";
import { formatIST, formatISTDate, isTaskOverdue, toISTIsoDate } from "@/lib/timezone";
import { cn, getInitials, PRIORITY_META, STATUS_META } from "@/lib/utils";
import type {
  Profile,
  Project,
  ReminderType,
  Task,
  TaskActivityLog,
  TaskComment,
  TaskDailyProgress,
  TaskPriority,
  TaskStatus,
} from "@/types/database";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { SelectField } from "@/components/ui/select-field";

interface TaskDetailClientProps {
  task: Task;
  projects: Pick<Project, "id" | "code" | "name">[];
  teamMembers: Pick<Profile, "id" | "full_name">[];
  comments: (TaskComment & { author?: Pick<Profile, "id" | "full_name"> | null })[];
  activityLogs: (TaskActivityLog & { actor?: Pick<Profile, "id" | "full_name"> | null })[];
  dailyProgress: TaskDailyProgress[];
  internalNote: string;
  canAssignOthers: boolean;
  canViewInternalNotes: boolean;
}

export function TaskDetailClient({
  task,
  projects,
  teamMembers,
  comments,
  activityLogs,
  dailyProgress,
  internalNote: initialInternalNote,
  canAssignOthers,
  canViewInternalNotes,
}: TaskDetailClientProps) {
  const router = useRouter();
  const [status, setStatus] = React.useState<TaskStatus>(task.status);
  const [priority, setPriority] = React.useState<TaskPriority>(task.priority);
  const [progress, setProgress] = React.useState(task.progress_percent);
  const [assigneeId, setAssigneeId] = React.useState(task.primary_assignee_id || "");
  const [projectId, setProjectId] = React.useState(task.project_id || "");
  const [deadlineDate, setDeadlineDate] = React.useState(task.deadline_date || "");
  const [actualHours, setActualHours] = React.useState(
    task.actual_hours != null ? String(task.actual_hours) : ""
  );
  const [savingTask, setSavingTask] = React.useState(false);

  const [commentText, setCommentText] = React.useState("");
  const [postingComment, setPostingComment] = React.useState(false);

  const [internalNote, setInternalNote] = React.useState(initialInternalNote);
  const [savingNote, setSavingNote] = React.useState(false);

  const [extDate, setExtDate] = React.useState("");
  const [extReason, setExtReason] = React.useState("");
  const [requestingExt, setRequestingExt] = React.useState(false);

  const [reminderType, setReminderType] = React.useState<ReminderType>("1_day_before");
  const [addingReminder, setAddingReminder] = React.useState(false);

  const todayIST = toISTIsoDate(new Date());
  const todayLogged = dailyProgress.some((d) => d.progress_date === todayIST);
  const [showDpForm, setShowDpForm] = React.useState(!todayLogged && task.status !== "completed");
  const [dpDate, setDpDate] = React.useState(todayIST);
  const [dpPercent, setDpPercent] = React.useState(task.progress_percent);
  const [dpHours, setDpHours] = React.useState("1.5");
  const [dpWorkDone, setDpWorkDone] = React.useState("");
  const [dpBlockers, setDpBlockers] = React.useState("");
  const [dpNextStep, setDpNextStep] = React.useState("");
  const [submittingDp, setSubmittingDp] = React.useState(false);

  const totalLoggedHours = React.useMemo(
    () => Number(dailyProgress.reduce((s, d) => s + Number(d.hours_spent || 0), 0).toFixed(1)),
    [dailyProgress]
  );

  const progressTrendData = React.useMemo(() => {
    const byDate = new Map<string, number>();
    const asc = [...dailyProgress].sort((a, b) =>
      a.progress_date === b.progress_date
        ? a.created_at.localeCompare(b.created_at)
        : a.progress_date.localeCompare(b.progress_date)
    );
    for (const entry of asc) {
      byDate.set(entry.progress_date, entry.progress_percent);
    }
    return Array.from(byDate.entries()).map(([date, pct]) => ({
      date: date.slice(5),
      progress: pct,
    }));
  }, [dailyProgress]);

  const overdue = isTaskOverdue(task.deadline_at, task.status);
  const priorityMeta = PRIORITY_META[task.priority];

  async function handleSaveMeta(event: React.FormEvent) {
    event.preventDefault();
    setSavingTask(true);
    const result = await updateTaskAction({
      id: task.id,
      status,
      priority,
      progressPercent: progress,
      primaryAssigneeId: canAssignOthers ? assigneeId : undefined,
      projectId,
      deadlineDate,
      actualHours: actualHours ? Number(actualHours) : null,
    });
    setSavingTask(false);
    if (!result.ok) {
      toast.error(result.message || "Unable to save task updates.");
      return;
    }
    toast.success("Task updated.");
    router.refresh();
  }

  async function handlePostComment(event: React.FormEvent) {
    event.preventDefault();
    if (!commentText.trim()) return;
    setPostingComment(true);
    const result = await createCommentAction({
      taskId: task.id,
      content: commentText,
      commentType: "comment",
    });
    setPostingComment(false);
    if (!result.ok) {
      toast.error(result.message || "Unable to post comment.");
      return;
    }
    setCommentText("");
    toast.success("Comment posted.");
    router.refresh();
  }

  async function handleSaveInternalNote() {
    setSavingNote(true);
    const result = await saveTaskInternalNoteAction(task.id, internalNote);
    setSavingNote(false);
    if (!result.ok) {
      toast.error(result.message || "Unable to save note.");
      return;
    }
    toast.success("Internal note saved.");
    router.refresh();
  }

  async function handleExtensionRequest(event: React.FormEvent) {
    event.preventDefault();
    setRequestingExt(true);
    const result = await requestDeadlineExtensionAction({
      taskId: task.id,
      requestedDeadlineDate: extDate,
      requestedDeadlineTime: "18:00",
      reason: extReason,
    });
    setRequestingExt(false);
    if (!result.ok) {
      toast.error(result.message || "Unable to request extension.");
      return;
    }
    setExtDate("");
    setExtReason("");
    toast.success("Extension request submitted.");
    router.refresh();
  }

  async function handleAddReminder() {
    setAddingReminder(true);
    const result = await createReminderAction({
      taskId: task.id,
      reminderType,
      channel: "both",
    });
    setAddingReminder(false);
    if (!result.ok) {
      toast.error(result.message || "Unable to schedule reminder.");
      return;
    }
    toast.success("Reminder scheduled.");
    router.refresh();
  }

  async function handleSubmitDailyProgress(event: React.FormEvent) {
    event.preventDefault();
    if (!dpWorkDone.trim()) return;
    setSubmittingDp(true);
    const result = await submitTaskDailyProgressAction({
      taskId: task.id,
      progressDate: dpDate,
      workDone: dpWorkDone,
      progressPercent: dpPercent,
      hoursSpent: dpHours ? Number(dpHours) : 0,
      blockers: dpBlockers,
      nextStep: dpNextStep,
    });
    setSubmittingDp(false);
    if (!result.ok) {
      toast.error(result.message || "Unable to log everyday progress.");
      return;
    }
    setProgress(dpPercent);
    if (dpPercent === 100) setStatus("completed");
    else if (dpPercent > 0 && (status === "pending" || status === "not_started")) {
      setStatus("in_progress");
    }
    setDpWorkDone("");
    setDpBlockers("");
    setDpNextStep("");
    setShowDpForm(false);
    toast.success(result.message || "Everyday progress saved.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/tasks"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to tasks
        </Link>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="font-mono">
            {task.task_code}
          </Badge>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
              priorityMeta.badgeClass
            )}
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", priorityMeta.dotClass)} />
            {priorityMeta.label}
          </span>
          {overdue && <Badge variant="destructive">Overdue</Badge>}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">{task.title}</CardTitle>
              <CardDescription>
                Created {formatIST(task.created_at)} (IST) · Deadline:{" "}
                <span className={cn(overdue && "font-semibold text-rose-600")}>
                  {formatISTDate(task.deadline_at)}
                </span>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                {task.description || "No description provided for this task."}
              </p>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Completion Progress</span>
                  <span className="font-medium tabular-nums text-foreground">
                    {progress}%
                  </span>
                </div>
                <Progress value={progress} />
              </div>
            </CardContent>
          </Card>

          {/* Everyday Task Progress */}
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CalendarCheck2 className="h-4 w-4 text-[#FF5800]" />
                  Everyday Progress ({dailyProgress.length})
                </CardTitle>
                <CardDescription>
                  Append-only daily work log syncing completion percentage and working hours.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {todayLogged ? (
                  <Badge className="gap-1 bg-emerald-100 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    Logged Today (IST)
                  </Badge>
                ) : (
                  task.status !== "completed" &&
                  task.status !== "cancelled" && (
                    <Badge variant="outline" className="border-amber-300 text-amber-700 dark:border-amber-700 dark:text-amber-300">
                      Pending Today&apos;s Update
                    </Badge>
                  )
                )}
                {totalLoggedHours > 0 && (
                  <Badge variant="secondary" className="tabular-nums">
                    {totalLoggedHours}h logged
                  </Badge>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant={showDpForm ? "outline" : "default"}
                  onClick={() => setShowDpForm((v) => !v)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {showDpForm ? "Hide Form" : "Log Today"}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              {showDpForm && (
                <form
                  onSubmit={handleSubmitDailyProgress}
                  className="space-y-3 rounded-xl border border-border/80 bg-muted/30 p-4"
                >
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label htmlFor="dp-date">Date (IST)</Label>
                      <Input
                        id="dp-date"
                        type="date"
                        value={dpDate}
                        onChange={(e) => setDpDate(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="dp-pct">Updated Progress ({dpPercent}%)</Label>
                      <input
                        id="dp-pct"
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={dpPercent}
                        onChange={(e) => setDpPercent(Number(e.target.value))}
                        className="mt-2 w-full accent-[#FF5800]"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="dp-hrs">Hours Spent</Label>
                      <Input
                        id="dp-hrs"
                        type="number"
                        min={0}
                        max={24}
                        step={0.25}
                        value={dpHours}
                        onChange={(e) => setDpHours(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="dp-work">Work Completed Today</Label>
                    <Textarea
                      id="dp-work"
                      rows={2}
                      value={dpWorkDone}
                      onChange={(e) => setDpWorkDone(e.target.value)}
                      placeholder="Summarize what you completed or moved forward today..."
                      required
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="dp-blockers">Blockers / Issues (optional)</Label>
                      <Input
                        id="dp-blockers"
                        value={dpBlockers}
                        onChange={(e) => setDpBlockers(e.target.value)}
                        placeholder="Any dependencies or risks..."
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="dp-next">Next Day Plan (optional)</Label>
                      <Input
                        id="dp-next"
                        value={dpNextStep}
                        onChange={(e) => setDpNextStep(e.target.value)}
                        placeholder="Next concrete step tomorrow..."
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-muted-foreground">
                      Setting 100% automatically marks this task Completed.
                    </span>
                    <Button type="submit" size="sm" disabled={submittingDp}>
                      {submittingDp ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      Save Everyday Log
                    </Button>
                  </div>
                </form>
              )}

              {progressTrendData.length >= 2 && (
                <div className="rounded-xl border border-border/70 bg-card/60 p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                    <TrendingUp className="h-3.5 w-3.5 text-[#FF5800]" />
                    Daily Progress Trajectory
                  </div>
                  <div className="h-36 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={progressTrendData}>
                        <defs>
                          <linearGradient id="taskDpGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#FF5800" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#FF5800" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" width={38} />
                        <Tooltip
                          contentStyle={{
                            borderRadius: "10px",
                            border: "1px solid hsl(var(--border))",
                            background: "hsl(var(--card))",
                            fontSize: "12px",
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="progress"
                          stroke="#FF5800"
                          strokeWidth={2}
                          fill="url(#taskDpGrad)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {dailyProgress.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No everyday progress records yet. Log your first daily update above to track day-by-day momentum.
                </p>
              ) : (
                <div className="space-y-3">
                  {dailyProgress.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-xl border border-border/70 bg-muted/20 p-3.5 text-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="font-mono text-[11px]">
                            {entry.progress_date}
                          </Badge>
                          <span className="text-xs font-medium text-foreground">
                            {entry.author?.full_name ?? "Team Member"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          {Number(entry.hours_spent) > 0 && (
                            <span className="rounded bg-muted px-2 py-0.5 tabular-nums text-muted-foreground">
                              {entry.hours_spent}h
                            </span>
                          )}
                          <span className="rounded-full bg-[#FFF2EA] px-2 py-0.5 font-semibold tabular-nums text-[#C94500] dark:bg-[#FF5800]/20 dark:text-[#FFAC80]">
                            {entry.progress_percent}%
                          </span>
                        </div>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-foreground/90">{entry.work_done}</p>
                      {entry.blockers && (
                        <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1.5 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>
                            <strong>Blocker:</strong> {entry.blockers}
                          </span>
                        </div>
                      )}
                      {entry.next_step && (
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          <strong className="text-foreground/80">Next Plan:</strong> {entry.next_step}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Comments */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-[#FF5800]" />
                Discussion ({comments.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handlePostComment} className="space-y-2.5">
                <Textarea
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Share a progress update, question, or feedback..."
                />
                <div className="flex justify-end">
                  <Button type="submit" size="sm" disabled={postingComment}>
                    {postingComment ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Post comment
                  </Button>
                </div>
              </form>

              {comments.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No comments yet. Start the discussion above.
                </p>
              ) : (
                <ul className="space-y-3 border-t border-border pt-4">
                  {comments.map((comment) => (
                    <li
                      key={comment.id}
                      className="flex items-start gap-3 rounded-lg border border-border/70 p-3"
                    >
                      <Avatar className="h-7 w-7">
                        <AvatarFallback className="text-[10px]">
                          {getInitials(comment.author?.full_name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            {comment.author?.full_name || "Team Member"}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {formatIST(comment.created_at)}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-foreground">
                          {comment.content}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Activity Log */}
          <Card>
            <CardHeader>
              <CardTitle>Activity History</CardTitle>
              <CardDescription>Immutable audit trail for this task.</CardDescription>
            </CardHeader>
            <CardContent>
              {activityLogs.length === 0 ? (
                <p className="text-xs text-muted-foreground">No activity recorded yet.</p>
              ) : (
                <ul className="space-y-2.5 text-xs">
                  {activityLogs.map((log) => (
                    <li
                      key={log.id}
                      className="flex items-start justify-between gap-3 border-b border-border/60 pb-2 last:border-0"
                    >
                      <div>
                        <span className="font-medium text-foreground">
                          {log.actor?.full_name || "System"}
                        </span>{" "}
                        <span className="text-muted-foreground">
                          {log.action.replaceAll("_", " ")}
                          {log.old_value && log.new_value
                            ? `: ${log.old_value} → ${log.new_value}`
                            : log.new_value
                              ? `: ${log.new_value}`
                              : ""}
                        </span>
                      </div>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {formatIST(log.created_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column Controls */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Task Controls</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveMeta} className="space-y-3.5">
                <div className="space-y-1">
                  <Label htmlFor="det-status">Status</Label>
                  <SelectField
                    id="det-status"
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
                  <Label htmlFor="det-priority">Priority</Label>
                  <SelectField
                    id="det-priority"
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
                <div className="space-y-1">
                  <Label htmlFor="det-progress">Progress ({progress}%)</Label>
                  <input
                    id="det-progress"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={progress}
                    onChange={(e) => setProgress(Number(e.target.value))}
                    className="w-full accent-[#FF5800]"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="det-project">Project</Label>
                  <SelectField
                    id="det-project"
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                  >
                    <option value="">No project</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} — {p.name}
                      </option>
                    ))}
                  </SelectField>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="det-owner">Primary owner</Label>
                  <SelectField
                    id="det-owner"
                    value={assigneeId}
                    disabled={!canAssignOthers}
                    onChange={(e) => setAssigneeId(e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {teamMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name}
                      </option>
                    ))}
                  </SelectField>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="det-deadline">Deadline</Label>
                    <Input
                      id="det-deadline"
                      type="date"
                      value={deadlineDate}
                      onChange={(e) => setDeadlineDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="det-actual">Actual hrs</Label>
                    <Input
                      id="det-actual"
                      type="number"
                      min={0}
                      step={0.5}
                      value={actualHours}
                      onChange={(e) => setActualHours(e.target.value)}
                    />
                  </div>
                </div>
                <Button type="submit" className="w-full" disabled={savingTask}>
                  {savingTask && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Changes
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Reminder */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <BellRing className="h-4 w-4 text-amber-600" />
                Deadline Reminder
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <SelectField
                value={reminderType}
                onChange={(e) => setReminderType(e.target.value as ReminderType)}
              >
                <option value="on_deadline">On deadline (09:00 IST)</option>
                <option value="1_day_before">1 day before</option>
                <option value="2_days_before">2 days before</option>
                <option value="3_days_before">3 days before</option>
              </SelectField>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={addingReminder || !task.deadline_date}
                onClick={handleAddReminder}
              >
                {addingReminder && <Loader2 className="h-4 w-4 animate-spin" />}
                Schedule Reminder
              </Button>
            </CardContent>
          </Card>

          {/* Extension Request */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Clock className="h-4 w-4 text-[#FF5800]" />
                Request Extension
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleExtensionRequest} className="space-y-3">
                <Input
                  type="date"
                  value={extDate}
                  onChange={(e) => setExtDate(e.target.value)}
                  required
                />
                <Textarea
                  value={extReason}
                  onChange={(e) => setExtReason(e.target.value)}
                  placeholder="Reason for deadline extension..."
                  required
                />
                <Button type="submit" variant="outline" className="w-full" disabled={requestingExt}>
                  {requestingExt && <Loader2 className="h-4 w-4 animate-spin" />}
                  Submit Request
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Internal Note (Team Lead+ only) */}
          {canViewInternalNotes && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Lock className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                  Internal Manager Note
                </CardTitle>
                <CardDescription>Hidden from standard team members via RLS.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea
                  value={internalNote}
                  onChange={(e) => setInternalNote(e.target.value)}
                  placeholder="Private leadership notes..."
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  disabled={savingNote}
                  onClick={handleSaveInternalNote}
                >
                  {savingNote && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Internal Note
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
