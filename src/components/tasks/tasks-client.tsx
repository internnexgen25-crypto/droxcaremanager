"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarCheck2,
  CheckCircle2,
  CheckSquare,
  Loader2,
  Plus,
  Search,
  Send,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  createTaskAction,
  deleteTaskAction,
  submitTaskDailyProgressAction,
  updateTaskStatusAction,
} from "@/app/actions/tasks";
import { formatISTDate, isTaskOverdue, toISTIsoDate } from "@/lib/timezone";
import {
  cn,
  getInitials,
  PRIORITY_META,
  STATUS_META,
} from "@/lib/utils";
import type {
  Category,
  Profile,
  Project,
  Task,
  TaskPriority,
  TaskStatus,
} from "@/types/database";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { SelectField } from "@/components/ui/select-field";
import { EmptyState, PageHeader } from "@/components/shared/page-header";

export interface TaskRow extends Omit<Task, "project" | "primary_assignee"> {
  project?: Pick<Project, "id" | "code" | "name" | "color"> | null;
  primary_assignee?: Pick<Profile, "id" | "full_name" | "email"> | null;
  daily_logs_count?: number;
  last_progress_date?: string | null;
}

interface TasksClientProps {
  tasks: TaskRow[];
  projects: Pick<Project, "id" | "code" | "name" | "color">[];
  categories: Pick<Category, "id" | "name">[];
  teamMembers: Pick<Profile, "id" | "full_name" | "email">[];
  currentUserId: string;
  todayIST?: string;
  todayLoggedTaskIds?: string[];
  canAssignOthers: boolean;
  canDelete: boolean;
  initialQuery?: string;
}

export function TasksClient({
  tasks,
  projects,
  categories,
  teamMembers,
  currentUserId,
  todayIST,
  todayLoggedTaskIds = [],
  canAssignOthers,
  canDelete,
  initialQuery = "",
}: TasksClientProps) {
  const router = useRouter();
  const activeTodayIST = todayIST || toISTIsoDate(new Date());
  const todayLoggedSet = React.useMemo(() => new Set(todayLoggedTaskIds), [todayLoggedTaskIds]);

  const [query, setQuery] = React.useState(initialQuery);
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [priorityFilter, setPriorityFilter] = React.useState<string>("all");
  const [projectFilter, setProjectFilter] = React.useState<string>("all");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [pendingTaskId, setPendingTaskId] = React.useState<string | null>(null);

  // Quick Everyday Progress modal state
  const [dpModalTask, setDpModalTask] = React.useState<TaskRow | null>(null);
  const [dpDate, setDpDate] = React.useState(activeTodayIST);
  const [dpPercent, setDpPercent] = React.useState(0);
  const [dpHours, setDpHours] = React.useState("1");
  const [dpWorkDone, setDpWorkDone] = React.useState("");
  const [dpBlockers, setDpBlockers] = React.useState("");
  const [dpNextStep, setDpNextStep] = React.useState("");
  const [submittingDp, setSubmittingDp] = React.useState(false);

  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [projectId, setProjectId] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [primaryAssigneeId, setPrimaryAssigneeId] = React.useState(
    canAssignOthers ? "" : currentUserId
  );
  const [deadlineDate, setDeadlineDate] = React.useState("");
  const [deadlineTime, setDeadlineTime] = React.useState("18:00");
  const [priority, setPriority] = React.useState<TaskPriority>("medium");
  const [status, setStatus] = React.useState<TaskStatus>("pending");
  const [estimatedHours, setEstimatedHours] = React.useState("");

  const filteredTasks = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter((task) => {
      if (statusFilter !== "all" && task.status !== statusFilter) return false;
      if (priorityFilter !== "all" && task.priority !== priorityFilter) return false;
      if (projectFilter !== "all" && task.project_id !== projectFilter) return false;
      if (!q) return true;
      return (
        task.title.toLowerCase().includes(q) ||
        task.task_code.toLowerCase().includes(q) ||
        (task.primary_assignee?.full_name.toLowerCase().includes(q) ?? false) ||
        (task.project?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [tasks, query, statusFilter, priorityFilter, projectFilter]);

  function resetForm() {
    setTitle("");
    setDescription("");
    setProjectId("");
    setCategoryId("");
    setPrimaryAssigneeId(canAssignOthers ? "" : currentUserId);
    setDeadlineDate("");
    setDeadlineTime("18:00");
    setPriority("medium");
    setStatus("pending");
    setEstimatedHours("");
  }

  async function handleCreateTask(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    const result = await createTaskAction({
      title,
      description,
      projectId,
      categoryId,
      primaryAssigneeId,
      deadlineDate,
      deadlineTime,
      priority,
      status,
      estimatedHours: estimatedHours ? Number(estimatedHours) : null,
    });
    setSubmitting(false);

    if (!result.ok) {
      toast.error(result.message || "Failed to create task.");
      return;
    }

    toast.success(result.message || "Task created.");
    resetForm();
    setDialogOpen(false);
    router.refresh();
  }

  async function handleStatusChange(taskId: string, nextStatus: TaskStatus) {
    setPendingTaskId(taskId);
    const result = await updateTaskStatusAction(taskId, nextStatus);
    setPendingTaskId(null);
    if (!result.ok) {
      toast.error(result.message || "Failed to update status.");
      return;
    }
    toast.success("Status updated.");
    router.refresh();
  }

  async function handleDelete(taskId: string) {
    setPendingTaskId(taskId);
    const result = await deleteTaskAction(taskId);
    setPendingTaskId(null);
    if (!result.ok) {
      toast.error(result.message || "Failed to archive task.");
      return;
    }
    toast.success("Task archived.");
    router.refresh();
  }

  function openDailyProgressModal(task: TaskRow) {
    setDpModalTask(task);
    setDpDate(activeTodayIST);
    setDpPercent(task.progress_percent);
    setDpHours("1");
    setDpWorkDone("");
    setDpBlockers("");
    setDpNextStep("");
  }

  async function handleQuickDailyProgressSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!dpModalTask || !dpWorkDone.trim()) return;
    setSubmittingDp(true);
    const result = await submitTaskDailyProgressAction({
      taskId: dpModalTask.id,
      progressDate: dpDate,
      workDone: dpWorkDone,
      progressPercent: dpPercent,
      hoursSpent: dpHours ? Number(dpHours) : 0,
      blockers: dpBlockers,
      nextStep: dpNextStep,
    });
    setSubmittingDp(false);
    if (!result.ok) {
      toast.error(result.message || "Unable to log daily progress.");
      return;
    }
    toast.success(result.message || "Everyday progress saved.");
    setDpModalTask(null);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tasks"
        description="Structured task registry with multi-assignee delegation, priorities, and IST deadlines."
        actions={
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Task
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle>Create Task</DialogTitle>
                <DialogDescription>
                  Task codes (TASK-YYYY-XXXX) and IST deadline timestamps are assigned
                  automatically by the database trigger.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateTask} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="task-title">Title</Label>
                  <Input
                    id="task-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Prepare Q1 investor update"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="task-desc">Description</Label>
                  <Textarea
                    id="task-desc"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Key deliverables, context, and acceptance criteria..."
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="task-project">Project</Label>
                    <SelectField
                      id="task-project"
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
                  <div className="space-y-1.5">
                    <Label htmlFor="task-category">Category</Label>
                    <SelectField
                      id="task-category"
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                    >
                      <option value="">Uncategorized</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="task-priority">Priority</Label>
                    <SelectField
                      id="task-priority"
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    >
                      {(Object.keys(PRIORITY_META) as TaskPriority[]).map((key) => (
                        <option key={key} value={key}>
                          {PRIORITY_META[key].label}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="task-status">Status</Label>
                    <SelectField
                      id="task-status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    >
                      {(Object.keys(STATUS_META) as TaskStatus[]).map((key) => (
                        <option key={key} value={key}>
                          {STATUS_META[key].label}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="task-assignee">Primary owner</Label>
                    <SelectField
                      id="task-assignee"
                      value={primaryAssigneeId}
                      disabled={!canAssignOthers}
                      onChange={(e) => setPrimaryAssigneeId(e.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {teamMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="task-hours">Est. hours</Label>
                    <Input
                      id="task-hours"
                      type="number"
                      min={0}
                      step={0.5}
                      value={estimatedHours}
                      onChange={(e) => setEstimatedHours(e.target.value)}
                      placeholder="e.g., 4"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="task-deadline-date">Deadline date</Label>
                    <Input
                      id="task-deadline-date"
                      type="date"
                      value={deadlineDate}
                      onChange={(e) => setDeadlineDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="task-deadline-time">Deadline time (IST)</Label>
                    <Input
                      id="task-deadline-time"
                      type="time"
                      value={deadlineTime}
                      onChange={(e) => setDeadlineTime(e.target.value)}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={submitting}>
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Create Task
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />

      {/* Filter toolbar */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search code, title, owner..."
              className="pl-9"
            />
          </div>
          <SelectField
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="all">All statuses</option>
            {(Object.keys(STATUS_META) as TaskStatus[]).map((key) => (
              <option key={key} value={key}>
                {STATUS_META[key].label}
              </option>
            ))}
          </SelectField>
          <SelectField
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter by priority"
          >
            <option value="all">All priorities</option>
            {(Object.keys(PRIORITY_META) as TaskPriority[]).map((key) => (
              <option key={key} value={key}>
                {PRIORITY_META[key].label}
              </option>
            ))}
          </SelectField>
          <SelectField
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            aria-label="Filter by project"
          >
            <option value="all">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </SelectField>
        </CardContent>
      </Card>

      {filteredTasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="h-5 w-5" />}
          title="No tasks match your view"
          description="Create a new task or adjust your filters to see tasks persisted in Supabase."
          action={
            <Button onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              Create first task
            </Button>
          }
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th className="px-5 py-3">Task</th>
                    <th className="px-3 py-3">Owner</th>
                    <th className="px-3 py-3">Priority</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3 w-36">Progress</th>
                    <th className="px-3 py-3">Today&apos;s Log</th>
                    <th className="px-3 py-3 text-right">Deadline (IST)</th>
                    {canDelete && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {filteredTasks.map((task) => {
                    const overdue = isTaskOverdue(task.deadline_at, task.status);
                    const pMeta = PRIORITY_META[task.priority];
                    const busy = pendingTaskId === task.id;
                    return (
                      <tr
                        key={task.id}
                        className={cn(
                          "transition-colors hover:bg-accent/40 dark:hover:bg-slate-800/40",
                          pMeta.stripeClass
                        )}
                      >
                        <td className="px-5 py-3.5">
                          <Link
                            href={`/tasks/${task.id}`}
                            className="group block focus-visible:outline-none"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {task.task_code}
                              </span>
                              {task.project && (
                                <span
                                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium bg-muted text-muted-foreground"
                                >
                                  <span
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{ backgroundColor: task.project.color }}
                                  />
                                  {task.project.code}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 font-medium text-foreground group-hover:text-blue-600 dark:group-hover:text-sky-400">
                              {task.title}
                            </p>
                          </Link>
                        </td>
                        <td className="px-3 py-3.5">
                          {task.primary_assignee ? (
                            <div className="flex items-center gap-2">
                              <Avatar className="h-6 w-6">
                                <AvatarFallback className="text-[10px]">
                                  {getInitials(task.primary_assignee.full_name)}
                                </AvatarFallback>
                              </Avatar>
                              <span className="truncate max-w-[130px] text-xs text-foreground">
                                {task.primary_assignee.full_name}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Unassigned
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3.5">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
                              pMeta.badgeClass
                            )}
                          >
                            <span className={cn("h-1.5 w-1.5 rounded-full", pMeta.dotClass)} />
                            {pMeta.label}
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <SelectField
                            value={task.status}
                            disabled={busy}
                            onChange={(e) =>
                              void handleStatusChange(task.id, e.target.value as TaskStatus)
                            }
                            className="h-8 w-[138px] text-xs"
                          >
                            {(Object.keys(STATUS_META) as TaskStatus[]).map((key) => (
                              <option key={key} value={key}>
                                {STATUS_META[key].label}
                              </option>
                            ))}
                          </SelectField>
                        </td>
                        <td className="px-3 py-3.5">
                          <div className="flex items-center gap-2">
                            <Progress value={task.progress_percent} className="h-1.5" />
                            <span className="w-8 text-right text-[11px] tabular-nums text-muted-foreground">
                              {task.progress_percent}%
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3.5">
                          <div className="flex items-center gap-1.5">
                            {todayLoggedSet.has(task.id) ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                                <CheckCircle2 className="h-3 w-3" />
                                Today
                              </span>
                            ) : task.status !== "completed" && task.status !== "cancelled" ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => openDailyProgressModal(task)}
                              >
                                <CalendarCheck2 className="h-3 w-3 text-[#FF5800]" />
                                Log Today
                              </Button>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                            {(task.daily_logs_count ?? 0) > 0 && (
                              <span className="text-[10px] text-muted-foreground tabular-nums">
                                ({task.daily_logs_count})
                              </span>
                            )}
                          </div>
                        </td>
                        <td
                          className={cn(
                            "px-3 py-3.5 text-right text-xs tabular-nums whitespace-nowrap",
                            overdue
                              ? "font-semibold text-rose-600 dark:text-rose-400"
                              : "text-muted-foreground"
                          )}
                        >
                          {formatISTDate(task.deadline_at)}
                        </td>
                        {canDelete && (
                          <td className="px-4 py-3.5 text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disableMotion
                              disabled={busy}
                              aria-label={`Archive ${task.task_code}`}
                              onClick={() => void handleDelete(task.id)}
                              className="h-8 w-8 text-muted-foreground hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Quick Everyday Progress Dialog */}
      <Dialog open={Boolean(dpModalTask)} onOpenChange={(open) => !open && setDpModalTask(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarCheck2 className="h-4 w-4 text-[#FF5800]" />
              Log Everyday Task Progress
            </DialogTitle>
            <DialogDescription>
              {dpModalTask ? `${dpModalTask.task_code} — ${dpModalTask.title}` : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleQuickDailyProgressSubmit} className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="qdp-date">Date (IST)</Label>
                <Input
                  id="qdp-date"
                  type="date"
                  value={dpDate}
                  onChange={(e) => setDpDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="qdp-pct">Progress ({dpPercent}%)</Label>
                <input
                  id="qdp-pct"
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
                <Label htmlFor="qdp-hrs">Hours Spent</Label>
                <Input
                  id="qdp-hrs"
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
              <Label htmlFor="qdp-work">Work Completed Today</Label>
              <Textarea
                id="qdp-work"
                rows={3}
                value={dpWorkDone}
                onChange={(e) => setDpWorkDone(e.target.value)}
                placeholder="What progress was made on this task today?"
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="qdp-blockers">Blockers (optional)</Label>
                <Input
                  id="qdp-blockers"
                  value={dpBlockers}
                  onChange={(e) => setDpBlockers(e.target.value)}
                  placeholder="Dependencies or risks..."
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="qdp-next">Next Step (optional)</Label>
                <Input
                  id="qdp-next"
                  value={dpNextStep}
                  onChange={(e) => setDpNextStep(e.target.value)}
                  placeholder="Tomorrow's priority..."
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDpModalTask(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submittingDp}>
                {submittingDp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Save Daily Progress
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
