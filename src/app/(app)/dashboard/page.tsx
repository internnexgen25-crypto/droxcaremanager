import Link from "next/link";
import { subDays } from "date-fns";
import {
  Activity,
  AlertTriangle,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  FolderKanban,
  ListChecks,
  Plus,
  Send,
  TrendingUp,
  Users,
  Video,
} from "lucide-react";
import { requireAuthContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { computeProjectPrediction, type ProjectPrediction } from "@/lib/project-intelligence";
import {
  formatIST,
  formatISTDate,
  isTaskDueTodayIST,
  isTaskOverdue,
  toISTIsoDate,
} from "@/lib/timezone";
import {
  cn,
  FOLLOW_UP_STATUS_META,
  isManagerRole,
  PRIORITY_META,
  ROLE_META,
  STATUS_META,
} from "@/lib/utils";
import type {
  FollowUp,
  Meeting,
  Profile,
  Project,
  ProjectDailyProgress,
  Task,
  TaskPriority,
  TaskStatus,
  Team,
} from "@/types/database";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageTransition } from "@/components/motion/motion-primitives";
import { DashboardHero } from "@/components/dashboard/dashboard-hero";
import type {
  ChartDatum,
  ProjectHealthDatum,
  TeamComparisonDatum,
  VelocityDatum,
} from "@/components/dashboard/dashboard-charts";
import { DashboardChartsLazy } from "@/components/dashboard/dashboard-charts-lazy";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { PriorityBadge, TaskStatusBadge } from "@/components/shared/task-badges";
import { UserAvatar } from "@/components/shared/user-avatar";

export const dynamic = "force-dynamic";

type DashboardTask = Pick<
  Task,
  | "id"
  | "task_code"
  | "title"
  | "project_id"
  | "created_by"
  | "primary_assignee_id"
  | "status"
  | "priority"
  | "deadline_at"
  | "progress_percent"
  | "estimated_hours"
  | "created_at"
  | "completed_at"
  | "updated_at"
>;

type DashboardProject = Pick<
  Project,
  | "id"
  | "code"
  | "name"
  | "status"
  | "color"
  | "start_date"
  | "due_date"
  | "actual_completed_at"
  | "completion_percent"
  | "team_id"
  | "priority"
>;

type DashboardFollowUp = Pick<
  FollowUp,
  "id" | "task_id" | "follow_up_at" | "instructions" | "status"
>;

type DashboardMeeting = Pick<
  Meeting,
  "id" | "title" | "provider" | "external_meeting_id" | "start_at" | "status" | "meeting_url"
>;

type DashboardProfileRow = Pick<
  Profile,
  | "id"
  | "full_name"
  | "avatar_url"
  | "role"
  | "designation"
  | "is_active"
  | "weekly_capacity_hours"
>;

type DashboardActivity = {
  id: string;
  project_id: string;
  actor_id: string | null;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
};

const STATUS_CHART_COLORS: Record<TaskStatus, string> = {
  not_started: "#94A3B8",
  pending: "#F59E0B",
  in_progress: "#3B82F6",
  on_hold: "#64748B",
  under_review: "#7C3AED",
  completed: "#10B981",
  cancelled: "#EF4444",
};

function formatActivityText(action: string, details: Record<string, unknown>): string {
  switch (action) {
    case "project_created":
      return `Created project "${String(details.name ?? "")}"`;
    case "status_changed":
      return `Status changed to ${String(details.status ?? "").replace("_", " ")}`;
    case "daily_progress_submitted":
      return `Logged ${details.progress_percent ?? 0}% daily progress`;
    case "milestone_updated":
      return `Milestone marked ${String(details.status ?? "")}`;
    case "auto_completed":
      return "Auto-completed (100% deliverables done)";
    default:
      return action.replaceAll("_", " ");
  }
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const ctx = await requireAuthContext();
  const params = await searchParams;
  const supabase = await createServerSupabaseClient();
  const now = new Date();
  const todayIST = toISTIsoDate(now);
  const managerView = isManagerRole(ctx.profile.role);

  let tasks: DashboardTask[] = [];
  let projects: DashboardProject[] = [];
  let followUps: DashboardFollowUp[] = [];
  let teams: Pick<Team, "id" | "name" | "color" | "is_active">[] = [];
  let meetings: DashboardMeeting[] = [];
  let todayProgress: (ProjectDailyProgress & { author_name?: string })[] = [];
  let activities: DashboardActivity[] = [];
  let profilesList: DashboardProfileRow[] = [];
  const profileMap = new Map<string, DashboardProfileRow>();
  const queryErrors: string[] = [];

  if (supabase) {
    const [
      tasksResult,
      projectsResult,
      followUpsResult,
      teamsResult,
      meetingsResult,
      progressResult,
      activitiesResult,
      profilesResult,
    ] = await Promise.all([
      supabase
        .from("tasks")
        .select(
          "id, task_code, title, project_id, created_by, primary_assignee_id, status, priority, deadline_at, progress_percent, estimated_hours, created_at, completed_at, updated_at"
        )
        .is("deleted_at", null)
        .order("deadline_at", { ascending: true, nullsFirst: false })
        .limit(500),
      supabase
        .from("projects")
        .select(
          "id, code, name, status, color, start_date, due_date, actual_completed_at, completion_percent, team_id, priority"
        )
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .limit(100),
      supabase
        .from("follow_ups")
        .select("id, task_id, follow_up_at, instructions, status")
        .in("status", ["scheduled", "due", "missed", "rescheduled"])
        .order("follow_up_at", { ascending: true })
        .limit(6),
      supabase.from("teams").select("id, name, color, is_active").order("name", { ascending: true }),
      supabase
        .from("meetings")
        .select("id, title, provider, external_meeting_id, start_at, status, meeting_url")
        .is("deleted_at", null)
        .order("start_at", { ascending: false })
        .limit(40),
      supabase
        .from("project_daily_progress")
        .select("*")
        .eq("progress_date", todayIST)
        .order("created_at", { ascending: false })
        .limit(8),
      supabase
        .from("project_activity_logs")
        .select("id, project_id, actor_id, action, details, created_at")
        .order("created_at", { ascending: false })
        .limit(6),
      supabase
        .from("profiles")
        .select("id, full_name, avatar_url, role, designation, is_active, weekly_capacity_hours")
        .is("deleted_at", null),
    ]);

    if (tasksResult.error) queryErrors.push("tasks");
    else if (tasksResult.data) tasks = tasksResult.data as DashboardTask[];

    if (projectsResult.error) queryErrors.push("projects");
    else if (projectsResult.data) projects = projectsResult.data as DashboardProject[];

    if (followUpsResult.error) queryErrors.push("follow-ups");
    else if (followUpsResult.data) followUps = followUpsResult.data as DashboardFollowUp[];

    if (teamsResult.data) teams = teamsResult.data as typeof teams;
    if (meetingsResult.data) meetings = meetingsResult.data as DashboardMeeting[];
    if (progressResult.data) todayProgress = progressResult.data as ProjectDailyProgress[];
    if (activitiesResult.data) activities = activitiesResult.data as DashboardActivity[];
    if (profilesResult.data) {
      profilesList = profilesResult.data as DashboardProfileRow[];
      for (const p of profilesList) {
        profileMap.set(p.id, p);
      }
    }
  }

  // Role-appropriate primary task scope: managers/admins see full org; employees focus on own tasks
  const scopedTasks = managerView
    ? tasks
    : tasks.filter(
        (t) => t.primary_assignee_id === ctx.userId || t.created_by === ctx.userId
      );

  const activeTaskSet = scopedTasks;
  const openTasks = activeTaskSet.filter(
    (task) => task.status !== "completed" && task.status !== "cancelled"
  );
  const pendingCount = activeTaskSet.filter(
    (t) => t.status === "pending" || t.status === "not_started"
  ).length;
  const inProgressCount = activeTaskSet.filter((t) => t.status === "in_progress").length;
  const reviewCount = activeTaskSet.filter((t) => t.status === "under_review").length;
  const completedCount = activeTaskSet.filter((t) => t.status === "completed").length;
  const completionRate =
    activeTaskSet.length > 0 ? Math.round((completedCount / activeTaskSet.length) * 100) : 0;

  const overdueTasks = openTasks.filter((task) =>
    isTaskOverdue(task.deadline_at, task.status, now)
  );
  const dueTodayTasks = openTasks.filter((task) =>
    isTaskDueTodayIST(task.deadline_at, task.status, now)
  );
  const assignedTodayCount = activeTaskSet.filter(
    (t) => toISTIsoDate(new Date(t.created_at)) === todayIST
  ).length;

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const projectPredictions = new Map<string, ProjectPrediction>();
  for (const p of projects) {
    const pTasks = tasks.filter((t) => t.project_id === p.id);
    projectPredictions.set(
      p.id,
      computeProjectPrediction({
        tasks: pTasks,
        startDate: p.start_date,
        dueDate: p.due_date,
        actualCompletedAt: p.actual_completed_at ?? null,
      })
    );
  }

  const totalProjects = projects.length;
  const atRiskProjects = projects.filter((p) => {
    if (p.status === "completed" || p.status === "cancelled" || p.status === "archived") {
      return false;
    }
    const pred = projectPredictions.get(p.id);
    return (
      p.status === "at_risk" ||
      pred?.scheduleHealth === "delayed" ||
      pred?.scheduleHealth === "at_risk"
    );
  });

  const activeMeetings = meetings.filter((m) => m.status !== "cancelled");
  const upcomingMeetings = activeMeetings.filter(
    (m) =>
      (m.status === "scheduled" || m.status === "live") &&
      new Date(m.start_at).getTime() >= now.getTime() - 3600_000
  );
  const recentMeetings = activeMeetings.slice(0, 4);

  const teamPerformance = teams.map((team) => {
    const teamProjects = projects.filter((p) => p.team_id === team.id);
    const activeCount = teamProjects.filter(
      (p) => p.status !== "completed" && p.status !== "cancelled"
    ).length;
    const doneCount = teamProjects.filter((p) => p.status === "completed").length;
    const avgPct =
      teamProjects.length > 0
        ? Math.round(
            teamProjects.reduce((acc, p) => {
              if (p.status === "completed") return acc + 100;
              return (
                acc +
                (projectPredictions.get(p.id)?.completionPercent ?? p.completion_percent ?? 0)
              );
            }, 0) / teamProjects.length
          )
        : 0;
    return { ...team, total: teamProjects.length, activeCount, doneCount, avgPct };
  });

  // Real Employee Workload breakdown from DB tasks + profiles
  const employeeWorkloads = profilesList
    .filter((p) => p.is_active)
    .map((member) => {
      const assigned = tasks.filter(
        (t) =>
          t.primary_assignee_id === member.id &&
          t.status !== "completed" &&
          t.status !== "cancelled"
      );
      const overdue = assigned.filter((t) =>
        isTaskOverdue(t.deadline_at, t.status, now)
      ).length;
      const done = tasks.filter(
        (t) => t.primary_assignee_id === member.id && t.status === "completed"
      ).length;
      const estHours = assigned.reduce((sum, t) => sum + Number(t.estimated_hours ?? 0), 0);
      const capacity = member.weekly_capacity_hours || 40;
      return {
        member,
        openCount: assigned.length,
        overdueCount: overdue,
        doneCount: done,
        estHours,
        capacity,
        utilizationPct: Math.min(100, Math.round((estHours / capacity) * 100)),
      };
    })
    .filter((w) => w.openCount > 0 || w.doneCount > 0)
    .sort((a, b) => b.openCount - a.openCount || b.overdueCount - a.overdueCount)
    .slice(0, 6);

  // Analytics datasets
  const statusMap = new Map<TaskStatus, number>();
  for (const t of activeTaskSet) {
    statusMap.set(t.status, (statusMap.get(t.status) ?? 0) + 1);
  }
  const statusData: ChartDatum[] = Array.from(statusMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([key, value]) => ({
      name: STATUS_META[key].label,
      value,
      color: STATUS_CHART_COLORS[key],
    }));

  const priorityOrder: TaskPriority[] = ["urgent", "high", "medium", "low"];
  const priorityData: ChartDatum[] = priorityOrder.map((key) => ({
    name: PRIORITY_META[key].label,
    value: activeTaskSet.filter((t) => t.priority === key).length,
    color: PRIORITY_META[key].color,
  }));

  function buildVelocity(daysBack: number): VelocityDatum[] {
    return Array.from({ length: daysBack }, (_, index) => {
      const dayDate = subDays(now, daysBack - 1 - index);
      const key = toISTIsoDate(dayDate);
      const created = activeTaskSet.filter((t) => toISTIsoDate(new Date(t.created_at)) === key).length;
      const completed = activeTaskSet.filter(
        (t) => t.completed_at && toISTIsoDate(new Date(t.completed_at)) === key
      ).length;
      return {
        day: daysBack <= 7 ? formatIST(dayDate, "EEE") : formatIST(dayDate, "dd MMM"),
        created,
        completed,
      };
    });
  }

  const velocityData7d = buildVelocity(7);
  const velocityData30d = buildVelocity(30);
  const createdSparkline = velocityData7d.map((d) => d.created);
  const completedSparkline = velocityData7d.map((d) => d.completed);

  const projectHealthData: ProjectHealthDatum[] = projects.slice(0, 6).map((p) => {
    const pTasks = tasks.filter((t) => t.project_id === p.id);
    const pred = projectPredictions.get(p.id);
    return {
      name: p.code,
      completed: pTasks.filter((t) => t.status === "completed").length,
      open: pTasks.filter((t) => t.status !== "completed" && t.status !== "cancelled").length,
      actualPercent: p.status === "completed" ? 100 : pred?.completionPercent ?? 0,
      plannedPercent: p.status === "completed" ? 100 : pred?.expectedProgressPercent ?? 0,
    };
  });

  const teamComparisonData: TeamComparisonDatum[] = teamPerformance.map((t) => ({
    name: t.name.length > 16 ? `${t.name.slice(0, 14)}…` : t.name,
    active: t.activeCount,
    completed: t.doneCount,
    avgRate: t.avgPct,
  }));

  const upcomingTasks = [...openTasks]
    .sort((a, b) => {
      const aOverdue = isTaskOverdue(a.deadline_at, a.status, now) ? 1 : 0;
      const bOverdue = isTaskOverdue(b.deadline_at, b.status, now) ? 1 : 0;
      if (aOverdue !== bOverdue) return bOverdue - aOverdue;
      const aTime = a.deadline_at ? new Date(a.deadline_at).getTime() : Infinity;
      const bTime = b.deadline_at ? new Date(b.deadline_at).getTime() : Infinity;
      if (aTime !== bTime) return aTime - bTime;
      return PRIORITY_META[b.priority].rank - PRIORITY_META[a.priority].rank;
    })
    .slice(0, 8);

  const recentAssignments = [...activeTaskSet]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5);

  const recentUpdates = [...activeTaskSet]
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .slice(0, 5);

  const roleMeta = ROLE_META[ctx.profile.role];
  const firstName = ctx.profile.full_name.split(" ")[0] || ctx.profile.full_name;
  const canCreateTasks = canPerform(ctx.profile.role, "create_tasks");
  const canCreateProjects = canPerform(ctx.profile.role, "manage_projects");

  return (
    <PageTransition className="space-y-5">
      {params.error === "unauthorized" && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <p>
            You were redirected because that module requires elevated permissions beyond{" "}
            <strong className="font-semibold">{roleMeta.label}</strong>.
          </p>
        </div>
      )}

      <DashboardHero
        firstName={firstName}
        roleLabel={roleMeta.label}
        roleBadgeClass={roleMeta.badgeClass}
        departmentName={ctx.profile.department?.name}
        dateLabel={formatIST(now, "EEEE, dd MMM yyyy")}
        scopeDescription={
          managerView
            ? "Organisation-wide task assignment & execution telemetry"
            : "Your assigned tasks, upcoming deadlines & execution pace"
        }
        completionRate={completionRate}
        totalTasks={activeTaskSet.length}
        openTasksCount={openTasks.length}
        dueTodayCount={dueTodayTasks.length}
        overdueCount={overdueTasks.length}
        assignedTodayCount={assignedTodayCount}
        canCreateTasks={canCreateTasks}
        canCreateProjects={canCreateProjects}
      />

      {queryErrors.length > 0 && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            Unable to load live data for: {queryErrors.join(", ")}. Please verify Supabase
            permissions and try again.
          </p>
        </div>
      )}

      {/* Primary Task Management KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label="Total Tasks"
          value={activeTaskSet.length}
          trend={`${assignedTodayCount} today`}
          sparkline={createdSparkline}
          hint={`${openTasks.length} currently active`}
          icon={<ClipboardList className="h-4 w-4" aria-hidden="true" />}
          tone="indigo"
          href="/tasks"
        />
        <KpiCard
          label="Pending"
          value={pendingCount}
          hint="Not started or queued"
          icon={<Clock className="h-4 w-4" aria-hidden="true" />}
          tone="orange"
          href="/tasks?status=pending"
        />
        <KpiCard
          label="In Progress"
          value={inProgressCount}
          hint="Active execution"
          icon={<Activity className="h-4 w-4" aria-hidden="true" />}
          tone="blue"
          href="/tasks?status=in_progress"
        />
        <KpiCard
          label="Awaiting Review"
          value={reviewCount}
          hint="Ready for sign-off"
          icon={<Eye className="h-4 w-4" aria-hidden="true" />}
          tone="purple"
          href="/tasks?status=under_review"
        />
        <KpiCard
          label="Completed"
          value={completedCount}
          trend={`${completionRate}%`}
          sparkline={completedSparkline}
          hint="Delivered milestones"
          icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
          tone="emerald"
          href="/tasks?status=completed"
        />
        <KpiCard
          label="Overdue"
          value={overdueTasks.length}
          trend={overdueTasks.length > 0 ? "Escalate" : "On time"}
          hint={`${dueTodayTasks.length} due today`}
          icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
          tone="rose"
          href="/deadlines"
        />
      </div>

      {/* Primary Task Execution Workspace: Upcoming Deadlines + Recent Activity */}
      <div className="grid gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-3">
            <div>
              <CardTitle>Upcoming Deadlines &amp; Priority Queue</CardTitle>
              <CardDescription>
                Open tasks ordered by overdue risk and nearest IST deadline.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/tasks?scope=assigned_by_me"
                className="hidden text-xs font-medium text-muted-foreground hover:text-foreground sm:inline"
              >
                Assigned by me
              </Link>
              <Link
                href="/tasks"
                className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                View all tasks
              </Link>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {upcomingTasks.length === 0 ? (
              <div className="flex flex-col items-center justify-center border-t border-border py-12 text-center px-4">
                <CheckCircle2 className="h-7 w-7 text-emerald-500" aria-hidden="true" />
                <p className="mt-2.5 text-sm font-medium text-foreground">
                  No open tasks in queue
                </p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  Create or assign a task to track progress and deadlines here.
                </p>
                {canCreateTasks && (
                  <Link
                    href="/tasks?new=1"
                    className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#FF5800] px-3.5 text-xs font-medium text-white hover:bg-[#E04D00]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Assign New Task
                  </Link>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto border-t border-border">
                <table className="enterprise-table w-full min-w-[600px] text-left text-xs">
                  <thead>
                    <tr>
                      <th className="px-4 py-2.5">Task</th>
                      <th className="px-3 py-2.5">Assignee</th>
                      <th className="px-3 py-2.5">Priority</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 w-24">Progress</th>
                      <th className="px-4 py-2.5 text-right">Deadline</th>
                    </tr>
                  </thead>
                  <tbody>
                    {upcomingTasks.map((task) => {
                      const overdue = isTaskOverdue(task.deadline_at, task.status, now);
                      const assignee = task.primary_assignee_id
                        ? profileMap.get(task.primary_assignee_id)
                        : null;
                      const proj = task.project_id ? projectMap.get(task.project_id) : null;

                      return (
                        <tr key={task.id}>
                          <td className="px-4 py-2.5">
                            <Link
                              href={`/tasks/${task.id}`}
                              className="group block focus-visible:outline-none"
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[10px] text-muted-foreground">
                                  {task.task_code}
                                </span>
                                {proj && (
                                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                    {proj.code}
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 line-clamp-1 font-medium text-foreground group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                                {task.title}
                              </p>
                            </Link>
                          </td>
                          <td className="px-3 py-2.5">
                            {assignee ? (
                              <div className="flex items-center gap-1.5">
                                <UserAvatar
                                  name={assignee.full_name}
                                  avatarUrl={assignee.avatar_url}
                                  size="xs"
                                />
                                <span className="max-w-[110px] truncate text-foreground">
                                  {assignee.full_name}
                                </span>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">Unassigned</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <PriorityBadge priority={task.priority} />
                          </td>
                          <td className="px-3 py-2.5">
                            <TaskStatusBadge status={task.status} overdue={overdue} />
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-1.5">
                              <Progress value={task.progress_percent} className="h-1.5" />
                              <span className="w-7 text-right tabular-nums text-[10px] text-muted-foreground">
                                {task.progress_percent}%
                              </span>
                            </div>
                          </td>
                          <td
                            className={cn(
                              "px-4 py-2.5 text-right tabular-nums whitespace-nowrap",
                              overdue
                                ? "font-semibold text-rose-600 dark:text-rose-400"
                                : "text-muted-foreground"
                            )}
                          >
                            {formatISTDate(task.deadline_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Column: Recent Assignments & Recent Updates */}
        <div className="space-y-4 xl:col-span-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
              <div>
                <CardTitle className="flex items-center gap-1.5">
                  <Send className="h-4 w-4 text-[#FF5800]" />
                  Recent Task Assignments
                </CardTitle>
                <CardDescription>Newly delegated tasks across teams.</CardDescription>
              </div>
              <Link
                href="/tasks?scope=assigned_by_me"
                className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Track delegated
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {recentAssignments.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                  No recent task assignments yet.
                </p>
              ) : (
                recentAssignments.map((task) => {
                  const assignee = task.primary_assignee_id
                    ? profileMap.get(task.primary_assignee_id)
                    : null;
                  const creator = profileMap.get(task.created_by);
                  return (
                    <Link
                      key={task.id}
                      href={`/tasks/${task.id}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 transition-colors hover:bg-muted/40"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {task.task_code}
                          </span>
                          <span className="text-[11px] text-muted-foreground">·</span>
                          <span className="truncate text-[11px] text-muted-foreground">
                            {assignee ? `To ${assignee.full_name}` : "Unassigned"}
                            {creator ? ` by ${creator.full_name.split(" ")[0]}` : ""}
                          </span>
                        </div>
                        <p className="truncate text-xs font-medium text-foreground">
                          {task.title}
                        </p>
                      </div>
                      <TaskStatusBadge status={task.status} />
                    </Link>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
              <div>
                <CardTitle className="flex items-center gap-1.5">
                  <ListChecks className="h-4 w-4 text-blue-500" />
                  Recent Task Updates
                </CardTitle>
                <CardDescription>Latest status and progress activity.</CardDescription>
              </div>
              <Link
                href="/comments"
                className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Updates feed
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {recentUpdates.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                  No recent task activity recorded.
                </p>
              ) : (
                recentUpdates.map((task) => (
                  <Link
                    key={task.id}
                    href={`/tasks/${task.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 transition-colors hover:bg-muted/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-foreground">
                        {task.task_code} — {task.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                        {task.progress_percent}% progress · Updated {formatIST(task.updated_at, "dd MMM, HH:mm")}
                      </p>
                    </div>
                    <PriorityBadge priority={task.priority} />
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Team Workload + Projects At Risk / Follow-ups & Meetings */}
      <div className="grid gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
            <div>
              <CardTitle className="flex items-center gap-1.5">
                <Users className="h-4 w-4 text-indigo-500" />
                Team Workload Overview
              </CardTitle>
              <CardDescription>
                Live open deliverables, overdue load, and allocated capacity per member.
              </CardDescription>
            </div>
            <Link
              href="/team"
              className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              View directory
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {employeeWorkloads.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                No active task workloads assigned to team members yet.
              </div>
            ) : (
              employeeWorkloads.map((row) => (
                <div
                  key={row.member.id}
                  className="rounded-lg border border-border p-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <UserAvatar
                        name={row.member.full_name}
                        avatarUrl={row.member.avatar_url}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {row.member.full_name}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {row.member.designation || ROLE_META[row.member.role].label}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-xs">
                      <Badge variant="indigo" className="tabular-nums">
                        {row.openCount} open
                      </Badge>
                      {row.overdueCount > 0 && (
                        <Badge variant="destructive" className="tabular-nums">
                          {row.overdueCount} overdue
                        </Badge>
                      )}
                      <span className="hidden text-[11px] text-muted-foreground sm:inline tabular-nums">
                        {row.doneCount} done
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <Progress value={row.utilizationPct} className="h-1.5" />
                    <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
                      {row.estHours}h / {row.capacity}h
                    </span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <div className="space-y-4 xl:col-span-6">
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Open Follow-ups */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2.5">
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <BellRing className="h-4 w-4 text-[#FF5800]" />
                  Follow-ups ({followUps.length})
                </CardTitle>
                <Link
                  href="/follow-ups"
                  className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Open
                </Link>
              </CardHeader>
              <CardContent className="space-y-2">
                {followUps.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border py-5 text-center text-xs text-muted-foreground">
                    No pending follow-ups.
                  </p>
                ) : (
                  followUps.slice(0, 3).map((followUp) => {
                    const meta = FOLLOW_UP_STATUS_META[followUp.status];
                    return (
                      <div
                        key={followUp.id}
                        className="rounded-lg border border-border p-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="line-clamp-2 text-xs font-medium text-foreground">
                            {followUp.instructions}
                          </p>
                          <span
                            className={cn(
                              "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium",
                              meta.badgeClass
                            )}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] text-muted-foreground">
                          {formatIST(followUp.follow_up_at)}
                        </p>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            {/* Upcoming / Recent Meetings */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2.5">
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <Video className="h-4 w-4 text-blue-500" />
                  Meetings ({upcomingMeetings.length})
                </CardTitle>
                <Link
                  href="/meetings"
                  className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Open
                </Link>
              </CardHeader>
              <CardContent className="space-y-2">
                {recentMeetings.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border py-5 text-center text-xs text-muted-foreground">
                    No active meetings scheduled.
                  </p>
                ) : (
                  recentMeetings.slice(0, 3).map((mtg) => (
                    <div
                      key={mtg.id}
                      className="flex items-start justify-between gap-2 rounded-lg border border-border p-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-foreground">
                          {mtg.title}
                        </p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                          {formatIST(mtg.start_at)}
                        </p>
                      </div>
                      <Badge variant="secondary" className="shrink-0 text-[10px] uppercase">
                        {mtg.provider}
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Projects Health & Daily Progress */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2.5">
              <div>
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <FolderKanban className="h-4 w-4 text-indigo-500" />
                  Project Watch &amp; Daily Updates ({totalProjects} projects)
                </CardTitle>
                <CardDescription>
                  At-risk schedules and today&apos;s project updates ({todayIST} IST).
                </CardDescription>
              </div>
              <Link
                href="/projects"
                className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                All projects
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {atRiskProjects.slice(0, 3).map((p) => {
                const pred = projectPredictions.get(p.id);
                return (
                  <Link
                    key={p.id}
                    href={`/projects/${p.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-amber-200/80 bg-amber-50/40 px-3 py-2 transition-colors hover:border-[#FF5800] dark:border-amber-900/40 dark:bg-amber-950/20"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {p.name}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {pred?.warningMessage || `Due: ${p.due_date || "Unset"}`}
                      </p>
                    </div>
                    <Badge variant={pred?.scheduleHealth === "delayed" ? "destructive" : "warning"}>
                      {pred?.healthLabel ?? "At Risk"}
                    </Badge>
                  </Link>
                );
              })}
              {todayProgress.slice(0, 2).map((dp) => {
                const proj = projectMap.get(dp.project_id);
                const author = profileMap.get(dp.author_id);
                return (
                  <Link
                    key={dp.id}
                    href={`/projects/${dp.project_id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 transition-colors hover:bg-muted/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-foreground">
                        {proj ? proj.name : "Project Update"} ·{" "}
                        <span className="font-normal text-muted-foreground">
                          {author?.full_name ?? "Member"}
                        </span>
                      </p>
                      <p className="line-clamp-1 text-[11px] text-muted-foreground">
                        {dp.work_completed}
                      </p>
                    </div>
                    <Badge variant="secondary" className="tabular-nums">
                      {dp.progress_percent}%
                    </Badge>
                  </Link>
                );
              })}
              {atRiskProjects.length === 0 && todayProgress.length === 0 && (
                <div className="flex items-center justify-between rounded-lg border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-emerald-500" />
                    All active projects are on schedule.
                  </span>
                  <span className="flex items-center gap-1 text-[11px]">
                    <CalendarClock className="h-3.5 w-3.5" />
                    {activities.length} recent logs
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Deferred Analytics Charts Suite (code-split via next/dynamic) */}
      <section className="deferred-section space-y-2" aria-label="Task analytics charts">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Completion &amp; Workload Analytics
          </h2>
          <Link
            href="/reports"
            className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Open BI Reports
          </Link>
        </div>
        <DashboardChartsLazy
          totalTasks={activeTaskSet.length}
          completionRate={completionRate}
          statusData={statusData}
          priorityData={priorityData}
          velocityData7d={velocityData7d}
          velocityData30d={velocityData30d}
          projectHealthData={projectHealthData}
          teamComparisonData={teamComparisonData}
        />
      </section>
    </PageTransition>
  );
}
