import Link from "next/link";
import { subDays } from "date-fns";
import {
  Activity,
  AlertTriangle,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FolderKanban,
  Gauge,
  ShieldAlert,
  TrendingUp,
  Users,
  Video,
} from "lucide-react";
import { requireAuthContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { APP_MODULES } from "@/lib/navigation";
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
  hasMinRole,
  PRIORITY_META,
  ROLE_META,
  STATUS_META,
} from "@/lib/utils";
import type {
  FollowUp,
  Meeting,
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
import {
  PageTransition,
  ScrollRevealSection,
  StaggerContainer,
  StaggerItem,
} from "@/components/motion/motion-primitives";
import { DashboardHero } from "@/components/dashboard/dashboard-hero";
import {
  DashboardCharts,
  type ChartDatum,
  type ProjectHealthDatum,
  type TeamComparisonDatum,
  type VelocityDatum,
} from "@/components/dashboard/dashboard-charts";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { ModuleIcon } from "@/components/layout/module-icon";

export const dynamic = "force-dynamic";

type DashboardTask = Pick<
  Task,
  | "id"
  | "task_code"
  | "title"
  | "project_id"
  | "status"
  | "priority"
  | "deadline_at"
  | "progress_percent"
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

  let tasks: DashboardTask[] = [];
  let projects: DashboardProject[] = [];
  let followUps: DashboardFollowUp[] = [];
  let teams: Pick<Team, "id" | "name" | "color" | "is_active">[] = [];
  let meetings: DashboardMeeting[] = [];
  let todayProgress: (ProjectDailyProgress & { author_name?: string })[] = [];
  let activities: DashboardActivity[] = [];
  const profileMap = new Map<string, string>();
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
          "id, task_code, title, project_id, status, priority, deadline_at, progress_percent, created_at, completed_at, updated_at"
        )
        .is("deleted_at", null)
        .order("deadline_at", { ascending: true, nullsFirst: false })
        .limit(400),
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
        .limit(50),
      supabase
        .from("project_daily_progress")
        .select("*")
        .eq("progress_date", todayIST)
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("project_activity_logs")
        .select("id, project_id, actor_id, action, details, created_at")
        .order("created_at", { ascending: false })
        .limit(8),
      supabase.from("profiles").select("id, full_name").is("deleted_at", null),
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
    for (const p of (profilesResult.data ?? []) as { id: string; full_name: string }[]) {
      profileMap.set(p.id, p.full_name);
    }
  }

  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const openTasks = tasks.filter(
    (task) => task.status !== "completed" && task.status !== "cancelled"
  );
  const completedCount = tasks.filter((task) => task.status === "completed").length;
  const completionRate =
    tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;
  const overdueTasks = openTasks.filter((task) =>
    isTaskOverdue(task.deadline_at, task.status, now)
  );
  const dueTodayTasks = openTasks.filter((task) =>
    isTaskDueTodayIST(task.deadline_at, task.status, now)
  );

  // Project Intelligence calculations across every live project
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
  const completedProjects = projects.filter((p) => p.status === "completed").length;
  const activeProjectsCount = projects.filter(
    (p) => p.status !== "completed" && p.status !== "cancelled" && p.status !== "archived"
  ).length;
  const atRiskProjects = projects.filter((p) => {
    if (p.status === "completed" || p.status === "cancelled") return false;
    const pred = projectPredictions.get(p.id);
    return (
      p.status === "at_risk" ||
      pred?.scheduleHealth === "delayed" ||
      pred?.scheduleHealth === "at_risk"
    );
  });
  const overallProjectCompletion =
    projects.length > 0
      ? Math.round(
          projects.reduce((acc, p) => {
            if (p.status === "completed") return acc + 100;
            return acc + (projectPredictions.get(p.id)?.completionPercent ?? p.completion_percent ?? 0);
          }, 0) / projects.length
        )
      : 0;

  const activeTeamsCount = teams.filter((t) => t.is_active).length;
  const activeMeetings = meetings.filter((m) => m.status !== "cancelled");
  const upcomingMeetings = activeMeetings.filter(
    (m) =>
      (m.status === "scheduled" || m.status === "live") &&
      new Date(m.start_at).getTime() >= now.getTime() - 3600_000
  );
  const recentMeetings = activeMeetings.slice(0, 5);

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
              return acc + (projectPredictions.get(p.id)?.completionPercent ?? p.completion_percent ?? 0);
            }, 0) / teamProjects.length
          )
        : 0;
    return { ...team, total: teamProjects.length, activeCount, doneCount, avgPct };
  });

  // Chart data: Status distribution
  const statusMap = new Map<TaskStatus, number>();
  for (const t of tasks) {
    statusMap.set(t.status, (statusMap.get(t.status) ?? 0) + 1);
  }
  const statusData: ChartDatum[] = Array.from(statusMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([key, value]) => ({
      name: STATUS_META[key].label,
      value,
      color: STATUS_CHART_COLORS[key],
    }));

  // Chart data: Priority breakdown
  const priorityOrder: TaskPriority[] = ["urgent", "high", "medium", "low"];
  const priorityData: ChartDatum[] = priorityOrder.map((key) => ({
    name: PRIORITY_META[key].label,
    value: tasks.filter((t) => t.priority === key).length,
    color: PRIORITY_META[key].color,
  }));

  function buildVelocity(daysBack: number): VelocityDatum[] {
    return Array.from({ length: daysBack }, (_, index) => {
      const dayDate = subDays(now, daysBack - 1 - index);
      const key = toISTIsoDate(dayDate);
      const created = tasks.filter((t) => toISTIsoDate(new Date(t.created_at)) === key).length;
      const completed = tasks.filter(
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

  // Chart data: Planned vs Actual Project Progress
  const projectHealthData: ProjectHealthDatum[] = projects.slice(0, 6).map((p) => {
    const pTasks = tasks.filter((t) => t.project_id === p.id);
    const pred = projectPredictions.get(p.id);
    const completed = pTasks.filter((t) => t.status === "completed").length;
    const open = pTasks.filter(
      (t) => t.status !== "completed" && t.status !== "cancelled"
    ).length;
    return {
      name: p.code,
      completed,
      open,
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
      const rankDiff =
        PRIORITY_META[b.priority].rank - PRIORITY_META[a.priority].rank;
      if (rankDiff !== 0) return rankDiff;
      const aTime = a.deadline_at ? new Date(a.deadline_at).getTime() : Infinity;
      const bTime = b.deadline_at ? new Date(b.deadline_at).getTime() : Infinity;
      return aTime - bTime;
    })
    .slice(0, 6);

  const permittedModules = APP_MODULES.filter(
    (item) =>
      item.id !== "dashboard" &&
      (!item.minRole || hasMinRole(ctx.profile.role, item.minRole))
  );

  const roleMeta = ROLE_META[ctx.profile.role];
  const firstName =
    ctx.profile.full_name.trim().split(/\s+/)[0] || ctx.profile.full_name;

  return (
    <PageTransition className="space-y-6">
      {params.error === "forbidden" && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            You do not have permission to access that section with your current role (
            <span className="font-semibold">{roleMeta.label}</span>).
          </p>
        </div>
      )}

      {/* Executive Futuristic Hero Command Center */}
      <DashboardHero
        firstName={firstName}
        roleLabel={roleMeta.label}
        roleBadgeClass={roleMeta.badgeClass}
        departmentName={ctx.profile.department?.name}
        dateLabel={formatIST(now, "EEEE, dd MMM yyyy")}
        completionRate={overallProjectCompletion}
        totalTasks={tasks.length}
        canCreateProjects={canPerform(ctx.profile.role, "manage_projects")}
      />

      {queryErrors.length > 0 && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            Unable to load live data for: {queryErrors.join(", ")}. Please verify
            Supabase permissions and try again.
          </p>
        </div>
      )}

      {/* Primary Gradient KPI Grid with Mini Sparklines */}
      <StaggerContainer className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem>
          <KpiCard
            label="Total Projects"
            value={totalProjects}
            trend={`${activeProjectsCount} active`}
            sparkline={[Math.max(1, totalProjects - 2), Math.max(1, totalProjects - 1), totalProjects, totalProjects]}
            hint={`${completedProjects} completed · ${overallProjectCompletion}% avg`}
            icon={<FolderKanban className="h-5 w-5" aria-hidden="true" />}
            tone="indigo"
            href="/projects"
          />
        </StaggerItem>
        <StaggerItem>
          <KpiCard
            label="Projects At Risk"
            value={atRiskProjects.length}
            trend={atRiskProjects.length > 0 ? "Action needed" : "Healthy"}
            sparkline={[atRiskProjects.length, atRiskProjects.length + 1, atRiskProjects.length]}
            hint={`${overdueTasks.length} overdue tasks across workspace`}
            icon={<AlertTriangle className="h-5 w-5" aria-hidden="true" />}
            tone="rose"
            href="/projects"
          />
        </StaggerItem>
        <StaggerItem>
          <KpiCard
            label="Tasks Completed"
            value={completedCount}
            trend={`${completionRate}%`}
            sparkline={completedSparkline}
            hint={`${openTasks.length} open · ${dueTodayTasks.length} due today`}
            icon={<ClipboardList className="h-5 w-5" aria-hidden="true" />}
            tone="amber"
            href="/tasks"
          />
        </StaggerItem>
        <StaggerItem>
          <KpiCard
            label="Total Meetings"
            value={activeMeetings.length}
            trend={`${upcomingMeetings.length} upcoming`}
            sparkline={createdSparkline}
            hint={`${activeTeamsCount} active teams collaborating`}
            icon={<Video className="h-5 w-5" aria-hidden="true" />}
            tone="emerald"
            href="/meetings"
          />
        </StaggerItem>
      </StaggerContainer>

      {/* Secondary Executive Telemetry Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/projects"
          className="flex items-center justify-between rounded-2xl border border-border/80 bg-card/85 px-4 py-3.5 backdrop-blur-sm surface-elevated transition-all hover:-translate-y-0.5 hover:border-blue-500/45"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Overall Completion
            </p>
            <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-foreground">
              {overallProjectCompletion}%
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-sky-400">
            <Gauge className="h-5 w-5" />
          </span>
        </Link>

        <Link
          href="/projects"
          className="flex items-center justify-between rounded-2xl border border-border/80 bg-card/85 px-4 py-3.5 backdrop-blur-sm surface-elevated transition-all hover:-translate-y-0.5 hover:border-emerald-500/45"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Completed Projects
            </p>
            <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
              {completedProjects}
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
          </span>
        </Link>

        <Link
          href="/team"
          className="flex items-center justify-between rounded-2xl border border-border/80 bg-card/85 px-4 py-3.5 backdrop-blur-sm surface-elevated transition-all hover:-translate-y-0.5 hover:border-violet-500/45"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Total Teams
            </p>
            <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-foreground">
              {activeTeamsCount}
              <span className="ml-1 text-xs font-medium text-muted-foreground">
                / {teams.length}
              </span>
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-400">
            <Users className="h-5 w-5" />
          </span>
        </Link>

        <Link
          href="/projects"
          className="flex items-center justify-between rounded-2xl border border-border/80 bg-card/85 px-4 py-3.5 backdrop-blur-sm surface-elevated transition-all hover:-translate-y-0.5 hover:border-cyan-500/45"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Today&apos;s Daily Updates
            </p>
            <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-foreground">
              {todayProgress.length}
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
            <TrendingUp className="h-5 w-5" />
          </span>
        </Link>
      </div>

      {/* Priority Color Key */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/80 bg-card/80 px-4 py-2.5 text-xs backdrop-blur-sm">
        <span className="mr-1 font-bold uppercase tracking-wider text-muted-foreground">
          Priority Signal:
        </span>
        {priorityOrder.map((key) => {
          const meta = PRIORITY_META[key];
          const count = openTasks.filter((t) => t.priority === key).length;
          return (
            <span
              key={key}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px]",
                meta.badgeClass
              )}
            >
              <span className={cn("h-2 w-2 rounded-full", meta.dotClass)} />
              <span>{meta.label}</span>
              <span className="opacity-75 tabular-nums">({count})</span>
            </span>
          );
        })}
      </div>

      {/* Interactive Animated Charts Suite */}
      <DashboardCharts
        totalTasks={tasks.length}
        completionRate={completionRate}
        statusData={statusData}
        priorityData={priorityData}
        velocityData7d={velocityData7d}
        velocityData30d={velocityData30d}
        projectHealthData={projectHealthData}
        teamComparisonData={teamComparisonData}
      />

      {/* Project Intelligence Row: Projects at Risk + Today's Team Progress */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className={atRiskProjects.length > 0 ? "border-amber-300/70 dark:border-amber-800/60" : undefined}>
          <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                Projects At Risk &amp; Delayed
              </CardTitle>
              <CardDescription>
                Real-time schedule health computed from task completion pace vs. deadline.
              </CardDescription>
            </div>
            <Link
              href="/projects"
              className="text-xs font-semibold text-blue-600 hover:underline dark:text-sky-400"
            >
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {atRiskProjects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-emerald-300/70 bg-emerald-50/40 py-8 text-center dark:border-emerald-900/50 dark:bg-emerald-950/20">
                <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-500" />
                <p className="mt-2 text-xs font-semibold text-foreground">
                  All active projects are on track
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  No delayed deadlines or lagging pace detected.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {atRiskProjects.slice(0, 5).map((p) => {
                  const pred = projectPredictions.get(p.id);
                  return (
                    <Link
                      key={p.id}
                      href={`/projects/${p.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-amber-50/40 p-3 transition-all hover:-translate-y-0.5 hover:border-[#FF5800]/60 dark:border-amber-900/40 dark:bg-amber-950/20"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: p.color || "#FF5800" }}
                          />
                          <p className="truncate text-sm font-semibold text-foreground">
                            {p.name}
                          </p>
                        </div>
                        <p className="line-clamp-1 text-xs text-muted-foreground">
                          {pred?.warningMessage || `Target deadline: ${p.due_date || "Unset"}`}
                        </p>
                      </div>
                      <Badge
                        className={cn(
                          "shrink-0 text-white",
                          pred?.scheduleHealth === "delayed"
                            ? "bg-rose-600 hover:bg-rose-600"
                            : "bg-amber-600 hover:bg-amber-600"
                        )}
                      >
                        {pred?.healthLabel ?? "At Risk"}
                      </Badge>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-cyan-500" />
                Today&apos;s Team Progress
              </CardTitle>
              <CardDescription>
                Daily progress reports submitted for {todayIST} (IST).
              </CardDescription>
            </div>
            <Link
              href="/projects"
              className="text-xs font-semibold text-blue-600 hover:underline dark:text-sky-400"
            >
              Submit update
            </Link>
          </CardHeader>
          <CardContent>
            {todayProgress.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-muted/20 py-8 text-center">
                <CalendarClock className="mx-auto h-6 w-6 text-muted-foreground/60" />
                <p className="mt-2 text-xs font-semibold text-foreground">
                  No daily progress logged today yet
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Open any project to record today&apos;s immutable work log.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {todayProgress.slice(0, 4).map((dp) => {
                  const proj = projectMap.get(dp.project_id);
                  const authorName = profileMap.get(dp.author_id) ?? "Team Member";
                  return (
                    <Link
                      key={dp.id}
                      href={`/projects/${dp.project_id}`}
                      className="block rounded-xl border border-border/80 p-3 transition-all hover:-translate-y-0.5 hover:border-blue-500/45"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {proj ? proj.name : "Project Update"}{" "}
                          <span className="font-normal text-muted-foreground">· {authorName}</span>
                        </p>
                        <Badge variant="secondary" className="tabular-nums">
                          {dp.progress_percent}%
                        </Badge>
                      </div>
                      <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                        {dp.work_completed}
                      </p>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Main Content Split */}
      <div className="grid gap-6 xl:grid-cols-3">
        {/* Priority & Upcoming Tasks */}
        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
            <div>
              <CardTitle>Priority &amp; Upcoming Tasks</CardTitle>
              <CardDescription>
                Open items color-coded by priority and sorted by nearest IST deadline.
              </CardDescription>
            </div>
            <Link
              href="/tasks"
              className="text-xs font-semibold text-blue-600 hover:underline dark:text-sky-400"
            >
              All tasks
            </Link>
          </CardHeader>
          <CardContent>
            {upcomingTasks.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 py-12 text-center">
                <CheckCircle2
                  className="h-8 w-8 text-emerald-500/80"
                  aria-hidden="true"
                />
                <p className="mt-2.5 text-sm font-semibold text-foreground">
                  Clean slate — no open tasks yet
                </p>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  Create your first task to activate live KPIs, priority bands, and charts.
                </p>
                <Link
                  href="/tasks"
                  className="mt-4 inline-flex h-8 items-center justify-center rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
                >
                  Create first task
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[580px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                      <th className="pb-2.5 pl-3 pr-4">Task</th>
                      <th className="pb-2.5 pr-4">Priority</th>
                      <th className="pb-2.5 pr-4">Status</th>
                      <th className="w-28 pb-2.5 pr-4">Progress</th>
                      <th className="pb-2.5 text-right">Deadline (IST)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {upcomingTasks.map((task) => {
                      const overdue = isTaskOverdue(task.deadline_at, task.status, now);
                      const priorityMeta = PRIORITY_META[task.priority];
                      const statusMeta = STATUS_META[task.status];

                      return (
                        <tr
                          key={task.id}
                          className={cn(
                            "transition-colors hover:bg-accent/35",
                            priorityMeta.stripeClass
                          )}
                        >
                          <td className="py-3 pl-3 pr-4">
                            <Link
                              href={`/tasks/${task.id}`}
                              className="group block focus-visible:outline-none"
                            >
                              <p className="font-mono text-[11px] text-muted-foreground">
                                {task.task_code}
                              </p>
                              <p className="mt-0.5 line-clamp-1 font-medium text-foreground group-hover:text-blue-600 dark:group-hover:text-sky-400">
                                {task.title}
                              </p>
                            </Link>
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px]",
                                priorityMeta.badgeClass
                              )}
                            >
                              <span
                                className={cn(
                                  "h-1.5 w-1.5 rounded-full",
                                  priorityMeta.dotClass
                                )}
                              />
                              {priorityMeta.label}
                            </span>
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={cn(
                                "inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium",
                                statusMeta.badgeClass
                              )}
                            >
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-2">
                              <Progress value={task.progress_percent} className="h-1.5" />
                              <span className="w-7 text-right text-[10px] font-medium tabular-nums text-muted-foreground">
                                {task.progress_percent}%
                              </span>
                            </div>
                          </td>
                          <td
                            className={cn(
                              "whitespace-nowrap py-3 text-right text-xs tabular-nums",
                              overdue
                                ? "font-semibold text-red-600 dark:text-red-400"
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

        {/* Right rail: Recent Meetings & Follow-ups */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
              <div>
                <CardTitle>Recent Meeting Updates</CardTitle>
                <CardDescription>Active Google Meet, Zoom &amp; Teams calls.</CardDescription>
              </div>
              <Link
                href="/meetings"
                className="text-xs font-semibold text-blue-600 hover:underline dark:text-sky-400"
              >
                All meetings
              </Link>
            </CardHeader>
            <CardContent>
              {recentMeetings.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border bg-muted/20 py-8 text-center">
                  <Video className="mx-auto h-6 w-6 text-muted-foreground/60" />
                  <p className="mt-2 text-xs font-medium text-foreground">No active meetings</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Schedule a meeting to display live join links here.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {recentMeetings.map((mtg) => (
                    <li
                      key={mtg.id}
                      className="rounded-xl border border-border/80 px-3 py-2.5 transition-colors hover:border-blue-500/45"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {mtg.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {formatIST(mtg.start_at)}
                            {mtg.external_meeting_id ? ` · ${mtg.external_meeting_id}` : ""}
                          </p>
                        </div>
                        <Badge variant="secondary" className="shrink-0 text-[10px] uppercase">
                          {mtg.provider}
                        </Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
              <div>
                <CardTitle>Open Follow-ups</CardTitle>
                <CardDescription>Upcoming and missed check-ins.</CardDescription>
              </div>
              <Link
                href="/follow-ups"
                className="text-xs font-semibold text-blue-600 hover:underline dark:text-sky-400"
              >
                View all
              </Link>
            </CardHeader>
            <CardContent>
              {followUps.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border bg-muted/20 py-8 text-center">
                  <BellRing
                    className="mx-auto h-6 w-6 text-muted-foreground/60"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-xs font-medium text-foreground">
                    No open follow-ups
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Scheduled check-ins will appear here.
                  </p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {followUps.map((followUp) => {
                    const meta = FOLLOW_UP_STATUS_META[followUp.status];
                    return (
                      <li
                        key={followUp.id}
                        className="rounded-xl border border-border/80 p-3 transition-colors hover:border-blue-500/45"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="line-clamp-2 text-xs font-medium text-foreground">
                            {followUp.instructions}
                          </p>
                          <span
                            className={cn(
                              "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
                              meta.badgeClass
                            )}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] text-muted-foreground">
                          {formatIST(followUp.follow_up_at)}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Team Performance Overview + Recent Project Activities */}
      <ScrollRevealSection>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
            <div>
              <CardTitle>Team Performance Overview</CardTitle>
              <CardDescription>
                Active &amp; completed projects and average completion rate per team.
              </CardDescription>
            </div>
            <Link
              href="/team"
              className="text-xs font-semibold text-blue-600 hover:underline dark:text-sky-400"
            >
              Manage teams
            </Link>
          </CardHeader>
          <CardContent>
            {teamPerformance.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-muted/20 py-8 text-center text-xs text-muted-foreground">
                No teams configured yet.
              </div>
            ) : (
              <div className="space-y-3">
                {teamPerformance.map((team) => (
                  <Link
                    key={team.id}
                    href={`/team/${team.id}`}
                    className="block rounded-xl border border-border/80 p-3 transition-all hover:-translate-y-0.5 hover:border-blue-500/45"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: team.color || "#2563EB" }}
                        />
                        <p className="text-sm font-semibold text-foreground">{team.name}</p>
                      </div>
                      <span className="text-xs font-bold tabular-nums text-foreground">
                        {team.avgPct}%
                      </span>
                    </div>
                    <Progress value={team.avgPct} className="mt-2 h-1.5" />
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      {team.activeCount} active · {team.doneCount} completed · {team.total} total project
                      {team.total === 1 ? "" : "s"}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
            <div>
              <CardTitle>Recent Project Activities</CardTitle>
              <CardDescription>
                Live audit trail across projects, milestones, and daily updates.
              </CardDescription>
            </div>
            <Link
              href="/projects"
              className="text-xs font-semibold text-blue-600 hover:underline dark:text-sky-400"
            >
              Projects
            </Link>
          </CardHeader>
          <CardContent>
            {activities.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-muted/20 py-8 text-center text-xs text-muted-foreground">
                No project activities logged yet.
              </div>
            ) : (
              <ul className="space-y-2.5">
                {activities.map((act) => {
                  const proj = projectMap.get(act.project_id);
                  const actor = act.actor_id ? profileMap.get(act.actor_id) ?? "System" : "System";
                  return (
                    <li
                      key={act.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-border/80 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-blue-600 dark:text-sky-400">
                          <Activity className="h-3 w-3" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {formatActivityText(act.action, act.details ?? {})}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {proj ? proj.name : "Project"} · {actor}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                        {formatIST(act.created_at, "dd MMM, HH:mm")}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
      </ScrollRevealSection>

      {/* Role-aware Workspace Modules */}
      <ScrollRevealSection delay={0.05}>
      <Card>
        <CardHeader>
          <CardTitle>Workspace Modules</CardTitle>
          <CardDescription>
            Modules available for your{" "}
            <span className="font-medium text-foreground">{roleMeta.label}</span> role.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {permittedModules.map((module) => (
              <Link
                key={module.id}
                href={module.href}
                className="group flex items-start gap-3 rounded-2xl border border-border/80 bg-card p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/50 hover:bg-accent/35 hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 transition-colors group-hover:bg-blue-600 group-hover:text-white dark:bg-blue-500/20 dark:text-sky-400">
                  <ModuleIcon name={module.icon} className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {module.label}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                    {module.description}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>
      </ScrollRevealSection>
    </PageTransition>
  );
}
