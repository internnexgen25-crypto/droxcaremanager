"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock,
  ListTodo,
  Plus,
  Search,
} from "lucide-react";
import type { WorkspaceSection } from "@/lib/navigation";
import { formatIST, formatISTDate, isTaskOverdue, toISTIsoDate } from "@/lib/timezone";
import { cn } from "@/lib/utils";
import type {
  Category,
  Department,
  NotificationItem,
  Project,
  TaskActivityLog,
} from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { ModuleIcon } from "@/components/layout/module-icon";
import { EmptyState } from "@/components/shared/page-header";
import { PriorityBadge, TaskStatusBadge } from "@/components/shared/task-badges";
import { UserAvatar } from "@/components/shared/user-avatar";
import {
  CreateTaskModal,
  type TaskMemberOption,
} from "@/components/tasks/create-task-modal";
import { TaskDetailDrawer } from "@/components/tasks/task-detail-drawer";
import type { TaskRow } from "@/components/tasks/types";

interface WorkspaceStats {
  totalTasks: number;
  assignedToMeCount: number;
  inProgressCount: number;
  underReviewCount: number;
  completedCount: number;
  completionRate: number;
  overdueCount: number;
  dueTodayCount: number;
}

interface WorkspaceHubProps {
  firstName: string;
  roleLabel: string;
  currentUserId: string;
  canCreateTasks: boolean;
  canAssignOthers: boolean;
  sections: WorkspaceSection[];
  stats: WorkspaceStats;
  recentTasks: TaskRow[];
  upcomingDeadlines: TaskRow[];
  recentActivity: TaskActivityLog[];
  notifications: NotificationItem[];
  projects: Pick<Project, "id" | "code" | "name" | "color">[];
  categories: Pick<Category, "id" | "name">[];
  departments: Pick<Department, "id" | "name">[];
  teamMembers: TaskMemberOption[];
}

function getISTGreeting(): string {
  try {
    const hourStr = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      hour12: false,
    }).format(new Date());
    const hour = Number(hourStr);
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  } catch {
    return "Welcome back";
  }
}

function getFormattedISTToday(): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date());
  } catch {
    return toISTIsoDate(new Date());
  }
}

function formatActivityText(entry: TaskActivityLog): string {
  const act = entry.action.replaceAll("_", " ");
  if (entry.field_name === "status" && entry.new_value) {
    return `moved status to ${entry.new_value.replaceAll("_", " ")}`;
  }
  if (entry.field_name && entry.new_value) {
    return `updated ${entry.field_name.replaceAll("_", " ")} to ${entry.new_value}`;
  }
  return act;
}

export function WorkspaceHub({
  firstName,
  roleLabel,
  currentUserId,
  canCreateTasks,
  canAssignOthers,
  sections,
  stats,
  recentTasks,
  upcomingDeadlines,
  recentActivity,
  notifications,
  projects,
  categories,
  departments,
  teamMembers,
}: WorkspaceHubProps) {
  const router = useRouter();
  const [searchText, setSearchText] = React.useState("");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [inspectTask, setInspectTask] = React.useState<TaskRow | null>(null);
  const [greeting, setGreeting] = React.useState("Welcome back");
  const [todayLabel, setTodayLabel] = React.useState("");

  React.useEffect(() => {
    setGreeting(getISTGreeting());
    setTodayLabel(getFormattedISTToday());
  }, []);

  React.useEffect(() => {
    function handleQuickCreate() {
      if (canCreateTasks) {
        setCreateOpen(true);
      }
    }
    window.addEventListener("droxcare:open-create-task", handleQuickCreate);
    return () =>
      window.removeEventListener("droxcare:open-create-task", handleQuickCreate);
  }, [canCreateTasks]);

  const visibleRecentTasks = React.useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return recentTasks;
    return recentTasks.filter((t) =>
      [t.task_code, t.title, t.assigneeName ?? "", t.projectCode ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [recentTasks, searchText]);

  const todayIso = toISTIsoDate(new Date());

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = searchText.trim();
    router.push(trimmed ? `/tasks?q=${encodeURIComponent(trimmed)}` : "/tasks");
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Workspace Productivity Top Header */}
      <div className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#F47B45]">
              Workspace
            </span>
            {todayLabel && (
              <>
                <span className="text-muted-foreground/40">·</span>
                <span className="text-xs font-medium text-muted-foreground">
                  {todayLabel} (IST)
                </span>
              </>
            )}
            <span className="text-muted-foreground/40">·</span>
            <Badge variant="secondary" className="text-[10px]">
              {roleLabel}
            </Badge>
          </div>

          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {greeting}, {firstName}
          </h1>
          <p className="text-xs text-muted-foreground sm:text-[13px]">
            Stay ahead of team deliverables, active assignments, and upcoming IST deadlines.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <form onSubmit={handleSearchSubmit} className="relative sm:w-60">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Filter or search all tasks..."
              aria-label="Filter recent tasks"
              className="h-9 pl-8 text-xs"
            />
          </form>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/tasks">All Tasks</Link>
            </Button>
            {canCreateTasks && (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create Task
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Four Clean KPI Statistics Cards (Real Data) */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Tasks"
          value={stats.totalTasks}
          hint={`${stats.assignedToMeCount} assigned to you`}
          icon={<ListTodo className="h-4 w-4" aria-hidden="true" />}
          tone="indigo"
          href="/tasks"
        />
        <KpiCard
          label="In Progress"
          value={stats.inProgressCount}
          hint={`${stats.underReviewCount} awaiting review`}
          icon={<Clock className="h-4 w-4" aria-hidden="true" />}
          tone="orange"
          href="/tasks?status=in_progress"
        />
        <KpiCard
          label="Completed"
          value={stats.completedCount}
          trend={stats.totalTasks > 0 ? `${stats.completionRate}%` : undefined}
          hint="Verified closed deliverables"
          icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
          tone="emerald"
          href="/tasks?status=completed"
        />
        <KpiCard
          label="Overdue"
          value={stats.overdueCount}
          hint={`${stats.dueTodayCount} due today (IST)`}
          icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
          tone={stats.overdueCount > 0 ? "rose" : "default"}
          href="/tasks?date=overdue"
        />
      </div>

      {/* Main Two-Column Productivity Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Column: Recent Tasks + Portal Sections */}
        <div className="space-y-5 lg:col-span-7">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border pb-3.5">
              <div>
                <CardTitle className="text-sm font-semibold">Recent Tasks</CardTitle>
                <CardDescription>
                  Click any task to inspect details, update progress, or post an update.
                </CardDescription>
              </div>
              <Button variant="ghost" size="xs" asChild>
                <Link href="/tasks" className="text-xs font-medium text-[#6965C9]">
                  View all <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </CardHeader>

            <CardContent className="p-0">
              {visibleRecentTasks.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<ListTodo className="h-5 w-5" />}
                    title="No matching recent tasks"
                    description={
                      searchText.trim()
                        ? "Clear your search filter or press Enter to search the full task queue."
                        : "Create your first task to start tracking progress across your team."
                    }
                    action={
                      canCreateTasks && !searchText.trim() ? (
                        <Button size="sm" onClick={() => setCreateOpen(true)}>
                          <Plus className="h-3.5 w-3.5" />
                          Create Task
                        </Button>
                      ) : undefined
                    }
                  />
                </div>
              ) : (
                <div className="divide-y divide-border/80">
                  {visibleRecentTasks.map((task) => {
                    const overdue = isTaskOverdue(task.deadline_at, task.status);
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => setInspectTask(task)}
                        className="group flex w-full flex-col gap-2.5 px-4 py-3 text-left transition-colors duration-150 hover:bg-muted/45 focus-visible:bg-muted/50 focus-visible:outline-none sm:flex-row sm:items-center sm:justify-between sm:px-5"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[10px] font-medium text-muted-foreground">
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
                          <p className="truncate text-[13px] font-medium text-foreground transition-colors group-hover:text-[#6965C9]">
                            {task.title}
                          </p>
                          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                            {task.primary_assignee ? (
                              <span className="inline-flex items-center gap-1.5">
                                <UserAvatar
                                  name={task.primary_assignee.full_name}
                                  avatarUrl={task.primary_assignee.avatar_url}
                                  size="xs"
                                />
                                <span className="truncate font-medium text-foreground/85">
                                  {task.primary_assignee.full_name}
                                </span>
                              </span>
                            ) : (
                              <span>Unassigned</span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
                          <PriorityBadge priority={task.priority} />
                          <TaskStatusBadge status={task.status} overdue={overdue} />
                          <span
                            className={cn(
                              "min-w-[82px] text-right text-[11px] tabular-nums",
                              overdue
                                ? "font-semibold text-rose-600 dark:text-rose-400"
                                : "text-muted-foreground"
                            )}
                          >
                            {formatISTDate(task.deadline_at)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Compact 4-Section Portal Hub */}
          <div className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Quick Navigation Hub
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {sections.map((section) => (
                <Card key={section.id} className="transition-colors hover:border-[#6965C9]/40">
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-start gap-3">
                      <span
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border",
                          section.accent === "orange"
                            ? "border-[#F47B45]/30 bg-[#FFF3ED] text-[#F47B45] dark:bg-[#F47B45]/15 dark:text-[#FAB798]"
                            : "border-border bg-muted/60 text-foreground"
                        )}
                      >
                        <ModuleIcon name={section.icon} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold tracking-tight text-foreground">
                          {section.title}
                        </p>
                        <p className="line-clamp-1 text-[11px] text-muted-foreground">
                          {section.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {section.items.map((item) => (
                        <Link
                          key={item.id}
                          href={item.href}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-[#6965C9]/40 hover:bg-muted/60"
                        >
                          <ModuleIcon name={item.icon} className="h-3 w-3 text-muted-foreground" />
                          <span>{item.label}</span>
                        </Link>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Upcoming Deadlines + Recent Activity + Notifications */}
        <div className="space-y-5 lg:col-span-5">
          {/* Upcoming Deadlines */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border pb-3.5">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-[#F47B45]" aria-hidden="true" />
                <CardTitle className="text-sm font-semibold">Upcoming Deadlines</CardTitle>
              </div>
              <Link
                href="/calendar"
                className="text-xs font-medium text-[#6965C9] hover:underline"
              >
                Calendar
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              {upcomingDeadlines.length === 0 ? (
                <p className="px-5 py-6 text-center text-xs text-muted-foreground">
                  No open task deadlines pending.
                </p>
              ) : (
                <ul className="divide-y divide-border/80">
                  {upcomingDeadlines.map((task) => {
                    const overdue = isTaskOverdue(task.deadline_at, task.status);
                    const isDueToday =
                      !overdue &&
                      Boolean(task.deadline_at) &&
                      toISTIsoDate(new Date(task.deadline_at as string)) === todayIso;

                    return (
                      <li key={task.id}>
                        <button
                          type="button"
                          onClick={() => setInspectTask(task)}
                          className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/45 sm:px-5"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-foreground">
                              <span className="mr-1.5 font-mono text-[10px] text-muted-foreground">
                                {task.task_code}
                              </span>
                              {task.title}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                              {task.primary_assignee?.full_name ?? "Unassigned"}
                            </p>
                          </div>
                          <span
                            className={cn(
                              "shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold tabular-nums",
                              overdue
                                ? "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                                : isDueToday
                                  ? "bg-[#FFF3ED] text-[#C85420] dark:bg-[#F47B45]/20 dark:text-[#FAB798]"
                                  : "bg-muted text-muted-foreground"
                            )}
                          >
                            {overdue ? "Overdue · " : isDueToday ? "Today · " : ""}
                            {formatISTDate(task.deadline_at)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Recent Activity */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border pb-3.5">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#6965C9]" aria-hidden="true" />
                <CardTitle className="text-sm font-semibold">Recent Activity</CardTitle>
              </div>
              <span className="text-[11px] text-muted-foreground">Latest task events</span>
            </CardHeader>
            <CardContent className="p-4 sm:p-5">
              {recentActivity.length === 0 ? (
                <p className="py-3 text-center text-xs text-muted-foreground">
                  No recent task activity recorded yet.
                </p>
              ) : (
                <ol className="relative space-y-3.5 border-l border-border pl-4">
                  {recentActivity.map((item) => (
                    <li key={item.id} className="relative space-y-0.5">
                      <span
                        aria-hidden="true"
                        className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-card bg-[#6965C9]"
                      />
                      <p className="text-xs leading-snug text-foreground">
                        <strong className="font-medium">
                          {item.actor?.full_name ?? "Team member"}
                        </strong>{" "}
                        {formatActivityText(item)}
                        {item.task && (
                          <>
                            {" "}
                            <Link
                              href={`/tasks/${item.task.id}`}
                              className="font-mono text-[11px] font-medium text-[#6965C9] hover:underline"
                            >
                              {item.task.task_code}
                            </Link>
                          </>
                        )}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {formatIST(item.created_at)} IST
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>

          {/* Important Notifications */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border pb-3.5">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#F47B45]" aria-hidden="true" />
                <CardTitle className="text-sm font-semibold">Notifications</CardTitle>
              </div>
              <Link
                href="/notifications"
                className="text-xs font-medium text-[#6965C9] hover:underline"
              >
                Open inbox
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              {notifications.length === 0 ? (
                <p className="px-5 py-6 text-center text-xs text-muted-foreground">
                  No notifications in your inbox yet.
                </p>
              ) : (
                <ul className="divide-y divide-border/80">
                  {notifications.map((n) => (
                    <li
                      key={n.id}
                      className={cn(
                        "px-4 py-3 sm:px-5",
                        !n.is_read && "bg-[#FFF3ED]/50 dark:bg-[#F47B45]/10"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            {!n.is_read && (
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#F47B45]" />
                            )}
                            <p className="truncate text-xs font-semibold text-foreground">
                              {n.title}
                            </p>
                          </div>
                          <p className="line-clamp-2 text-[11px] text-muted-foreground">
                            {n.message}
                          </p>
                        </div>
                        {n.action_url && (
                          <Link
                            href={n.action_url}
                            className="shrink-0 text-[11px] font-medium text-[#6965C9] hover:underline"
                          >
                            View
                          </Link>
                        )}
                      </div>
                      <p className="mt-1 text-[10px] text-muted-foreground/80">
                        {formatIST(n.created_at)} IST
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Quick Assign Task Modal directly from Workspace */}
      <CreateTaskModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        projects={projects}
        categories={categories}
        departments={departments}
        teamMembers={teamMembers}
        currentUserId={currentUserId}
        canAssignOthers={canAssignOthers}
        onCreated={() => router.refresh()}
      />

      {/* Right-Side Task Details Drawer from Workspace */}
      <TaskDetailDrawer
        task={inspectTask}
        onClose={() => setInspectTask(null)}
        onUpdated={() => router.refresh()}
        teamMembers={teamMembers}
        canAssignOthers={canAssignOthers}
      />
    </div>
  );
}
