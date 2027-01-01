import { subDays } from "date-fns";
import { computeProjectPrediction, type ScheduleHealth } from "@/lib/project-intelligence";
import { formatIST, isTaskOverdue, toISTIsoDate } from "@/lib/timezone";
import { PRIORITY_META } from "@/lib/utils";
import type {
  MeetingProvider,
  MeetingStatus,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
} from "@/types/database";

export interface ReportFilterState {
  range: "7d" | "30d" | "90d" | "all" | "custom";
  customStart: string;
  customEnd: string;
  teamId: string;
  employeeId?: string;
  projectId: string;
  status: string;
  priority: string;
}

export interface BiEmployeeInput {
  id: string;
  full_name: string;
  email: string;
  role: string;
  jobTitle: string | null;
  departmentName: string | null;
  weeklyCapacityHours: number;
  isActive: boolean;
}

export interface BiProjectInput {
  id: string;
  code: string;
  name: string;
  status: ProjectStatus;
  priority: TaskPriority;
  color: string;
  team_id: string | null;
  teamName: string | null;
  owner_id: string | null;
  ownerName: string | null;
  start_date: string | null;
  due_date: string | null;
  actual_completed_at: string | null;
  completion_percent: number;
  created_at: string;
}

export interface BiTeamInput {
  id: string;
  name: string;
  color: string;
  is_active: boolean;
  leader_id: string | null;
  leaderName: string | null;
  memberIds: string[];
  totalWeeklyCapacity: number;
}

export interface BiTaskInput {
  id: string;
  task_code: string;
  title: string;
  project_id: string | null;
  projectCode: string | null;
  projectName: string | null;
  teamId: string | null;
  teamName: string | null;
  primary_assignee_id: string | null;
  assigneeIds?: string[];
  assigneeName: string;
  status: TaskStatus;
  priority: TaskPriority;
  progress_percent: number;
  estimated_hours: number | null;
  deadline_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface BiDailyProgressInput {
  id: string;
  source?: "project" | "task";
  project_id: string;
  projectCode: string;
  projectName: string;
  teamId: string | null;
  author_id: string;
  authorName: string;
  progress_date: string;
  work_completed: string;
  tasks_completed_count: number;
  tasks_in_progress_count: number;
  tasks_pending_count: number;
  blockers: string | null;
  next_day_plan: string | null;
  time_spent_hours: number;
  progress_percent: number;
  created_at: string;
}

export interface BiMilestoneInput {
  id: string;
  project_id: string;
  projectName: string;
  teamId: string | null;
  title: string;
  phase: "planning" | "milestone" | "delivery" | "meeting";
  due_date: string;
  completed_at: string | null;
  status: "upcoming" | "ongoing" | "completed" | "delayed";
}

export interface BiMeetingInput {
  id: string;
  title: string;
  provider: MeetingProvider;
  meeting_url: string | null;
  external_meeting_id: string | null;
  start_at: string;
  end_at: string;
  status: MeetingStatus;
  host_id: string;
  hostName: string;
  project_id: string | null;
  projectName: string | null;
  teamId: string | null;
  teamName: string | null;
  participantIds?: string[];
  participantCount: number;
  durationMinutes: number;
}

export interface ComputedEmployeeMetric extends BiEmployeeInput {
  teamNames: string[];
  tasksAssigned: number;
  tasksCompleted: number;
  tasksInProgress: number;
  tasksPending: number;
  tasksOverdue: number;
  completionRate: number;
  dailyLogsCount: number;
  loggedHours: number;
  assignedWorkloadHours: number;
  workloadUtilization: number;
  meetingsParticipated: number;
  avgTaskCompletionHours: number | null;
}

export interface ComputedProjectMetric extends BiProjectInput {
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  pendingTasks: number;
  overdueTasks: number;
  actualPercent: number;
  expectedPercent: number;
  predictedDate: string | null;
  daysElapsed: number;
  daysRemaining: number | null;
  varianceDays: number | null;
  avgDailyRate: number;
  estimatedDaysToFinish: number | null;
  scheduleHealth: ScheduleHealth;
  healthBucket: "healthy" | "at_risk" | "delayed" | "blocked" | "completed";
  healthLabel: string;
  hasBlocker: boolean;
  predictionConfidence: "high" | "moderate" | "insufficient";
  predictionNote: string;
}

export interface ComputedTeamMetric extends BiTeamInput {
  memberCount: number;
  totalProjects: number;
  completedProjects: number;
  activeProjects: number;
  tasksAssigned: number;
  tasksCompleted: number;
  completionRate: number;
  avgTaskCompletionHours: number | null;
  dailyUpdatesCount: number;
  loggedHours: number;
  assignedWorkloadHours: number;
  workloadUtilization: number;
  contributionPercent: number;
}

export interface AutomatedInsight {
  id: string;
  title: string;
  explanation: string;
  metric: string;
  affectedLabel: string;
  severity: "critical" | "warning" | "positive" | "info";
  recommendation: string;
  href: string;
}

export function resolveDateWindow(
  range: ReportFilterState["range"],
  customStart: string,
  customEnd: string,
  now: Date
): { startIso: string | null; endIso: string | null; prevStartIso: string | null; prevEndIso: string | null; label: string } {
  const todayIso = toISTIsoDate(now);
  if (range === "all") {
    return {
      startIso: null,
      endIso: null,
      prevStartIso: null,
      prevEndIso: null,
      label: "All Recorded History",
    };
  }
  if (range === "custom") {
    const startIso = customStart || null;
    const endIso = customEnd || todayIso;
    let prevStartIso: string | null = null;
    let prevEndIso: string | null = null;
    if (startIso && endIso) {
      const spanDays = Math.max(
        1,
        Math.round(
          (new Date(`${endIso}T00:00:00+05:30`).getTime() -
            new Date(`${startIso}T00:00:00+05:30`).getTime()) /
            86_400_000
        ) + 1
      );
      const prevEnd = new Date(new Date(`${startIso}T00:00:00+05:30`).getTime() - 86_400_000);
      const prevStart = subDays(prevEnd, spanDays - 1);
      prevStartIso = toISTIsoDate(prevStart);
      prevEndIso = toISTIsoDate(prevEnd);
    }
    return {
      startIso,
      endIso,
      prevStartIso,
      prevEndIso,
      label: startIso ? `${startIso} to ${endIso}` : `Up to ${endIso}`,
    };
  }

  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  const startDate = subDays(now, days - 1);
  const prevEnd = subDays(startDate, 1);
  const prevStart = subDays(prevEnd, days - 1);
  return {
    startIso: toISTIsoDate(startDate),
    endIso: todayIso,
    prevStartIso: toISTIsoDate(prevStart),
    prevEndIso: toISTIsoDate(prevEnd),
    label: `Last ${days} Days (${toISTIsoDate(startDate)} – ${todayIso})`,
  };
}

function inIsoWindow(isoDateStr: string | null | undefined, start: string | null, end: string | null): boolean {
  if (!start && !end) return true;
  if (!isoDateStr) return false;
  const d = isoDateStr.slice(0, 10);
  if (start && d < start) return false;
  if (end && d > end) return false;
  return true;
}

function inTimestampWindow(ts: string | null | undefined, start: string | null, end: string | null): boolean {
  if (!start && !end) return true;
  if (!ts) return false;
  const d = toISTIsoDate(new Date(ts));
  if (start && d < start) return false;
  if (end && d > end) return false;
  return true;
}

export function computeBiReportData(params: {
  projects: BiProjectInput[];
  teams: BiTeamInput[];
  employees?: BiEmployeeInput[];
  tasks: BiTaskInput[];
  dailyProgress: BiDailyProgressInput[];
  milestones: BiMilestoneInput[];
  meetings: BiMeetingInput[];
  filters: ReportFilterState;
}) {
  const now = new Date();
  const todayIST = toISTIsoDate(now);
  const win = resolveDateWindow(
    params.filters.range,
    params.filters.customStart,
    params.filters.customEnd,
    now
  );
  const activeEmployeeId = params.filters.employeeId && params.filters.employeeId !== "all"
    ? params.filters.employeeId
    : null;

  // Filter projects by structural selectors (team, project, status, priority)
  const filteredProjects = params.projects.filter((p) => {
    if (params.filters.teamId !== "all" && p.team_id !== params.filters.teamId) return false;
    if (params.filters.projectId !== "all" && p.id !== params.filters.projectId) return false;
    if (params.filters.status !== "all" && p.status !== params.filters.status) return false;
    if (params.filters.priority !== "all" && p.priority !== params.filters.priority) return false;
    return true;
  });
  const allowedProjIds = new Set(filteredProjects.map((p) => p.id));

  // Filter tasks by structural + date window
  const scopedTasksBase = params.tasks.filter((t) => {
    if (params.filters.teamId !== "all" && t.teamId !== params.filters.teamId) return false;
    if (params.filters.projectId !== "all" && t.project_id !== params.filters.projectId) return false;
    if (params.filters.priority !== "all" && t.priority !== params.filters.priority) return false;
    if (params.filters.status !== "all" && t.project_id && !allowedProjIds.has(t.project_id)) {
      return false;
    }
    if (
      activeEmployeeId &&
      t.primary_assignee_id !== activeEmployeeId &&
      !(t.assigneeIds?.includes(activeEmployeeId) ?? false)
    ) {
      return false;
    }
    return true;
  });

  const filteredTasks = scopedTasksBase.filter((t) =>
    inTimestampWindow(t.created_at, win.startIso, win.endIso) ||
    (t.completed_at && inTimestampWindow(t.completed_at, win.startIso, win.endIso)) ||
    (t.deadline_at && inTimestampWindow(t.deadline_at, win.startIso, win.endIso))
  );

  const filteredProgress = params.dailyProgress.filter((dp) => {
    if (params.filters.teamId !== "all" && dp.teamId !== params.filters.teamId) return false;
    if (params.filters.projectId !== "all" && dp.project_id !== params.filters.projectId) return false;
    if (params.filters.status !== "all" && !allowedProjIds.has(dp.project_id)) return false;
    if (activeEmployeeId && dp.author_id !== activeEmployeeId) return false;
    return inIsoWindow(dp.progress_date, win.startIso, win.endIso);
  });

  const filteredMilestones = params.milestones.filter((m) => {
    if (params.filters.teamId !== "all" && m.teamId !== params.filters.teamId) return false;
    if (params.filters.projectId !== "all" && m.project_id !== params.filters.projectId) return false;
    if (params.filters.status !== "all" && !allowedProjIds.has(m.project_id)) return false;
    return true;
  });

  const filteredMeetings = params.meetings.filter((mt) => {
    if (params.filters.teamId !== "all" && mt.teamId !== params.filters.teamId) return false;
    if (params.filters.projectId !== "all" && mt.project_id !== params.filters.projectId) return false;
    if (
      activeEmployeeId &&
      mt.host_id !== activeEmployeeId &&
      !(mt.participantIds?.includes(activeEmployeeId) ?? false)
    ) {
      return false;
    }
    return inTimestampWindow(mt.start_at, win.startIso, win.endIso);
  });

  const filteredTeams = params.teams.filter(
    (tm) => params.filters.teamId === "all" || tm.id === params.filters.teamId
  );

  // Per-project metrics (computed strictly from scopedTasksBase so project % stays faithful)
  const blockerProjSet = new Set(
    params.dailyProgress
      .filter((dp) => Boolean(dp.blockers && dp.blockers.trim().length > 0))
      .map((dp) => dp.project_id)
  );

  const projectMetrics: ComputedProjectMetric[] = filteredProjects.map((p) => {
    const pTasksAll = params.tasks.filter((t) => t.project_id === p.id);
    const pProgress = params.dailyProgress.filter(
      (dp) => dp.project_id === p.id && dp.source !== "task"
    );
    let velocityHint: number | undefined;
    const byDateAsc = new Map<string, number>();
    for (const dp of [...pProgress].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
      byDateAsc.set(dp.progress_date, dp.tasks_completed_count);
    }
    const vals = Array.from(byDateAsc.values());
    if (vals.length >= 2) {
      velocityHint = Math.max(0, vals[vals.length - 1] - vals[0]) / (vals.length - 1);
    }

    const pred = computeProjectPrediction({
      tasks: pTasksAll,
      startDate: p.start_date,
      dueDate: p.due_date,
      actualCompletedAt: p.actual_completed_at,
      dailyProgressVelocity: velocityHint,
    });

    const overdueCount = pTasksAll.filter(
      (t) => t.status !== "completed" && t.status !== "cancelled" && isTaskOverdue(t.deadline_at, t.status, now)
    ).length;

    const actualPct =
      p.status === "completed"
        ? 100
        : pred.totalTasks > 0
          ? pred.completionPercent
          : Number(p.completion_percent ?? 0);

    const hasBlocker = blockerProjSet.has(p.id) && p.status !== "completed";

    let healthBucket: ComputedProjectMetric["healthBucket"] = "healthy";
    if (p.status === "completed") healthBucket = "completed";
    else if (pred.scheduleHealth === "delayed" || (p.due_date && p.due_date < todayIST && p.status !== "cancelled"))
      healthBucket = "delayed";
    else if (hasBlocker || p.status === "on_hold") healthBucket = "blocked";
    else if (p.status === "at_risk" || pred.scheduleHealth === "at_risk") healthBucket = "at_risk";

    let predictionConfidence: ComputedProjectMetric["predictionConfidence"] = "insufficient";
    let predictionNote = "Insufficient historical completions to compute velocity.";
    if (p.status === "completed") {
      predictionConfidence = "high";
      predictionNote = "Project completed and verified.";
    } else if (pred.completedTasks >= 3 && pred.avgDailyCompletionRate > 0) {
      predictionConfidence = "high";
      predictionNote = `Based on ${pred.completedTasks} completed tasks at ${pred.avgDailyCompletionRate}/day.`;
    } else if (pred.completedTasks >= 1 && pred.avgDailyCompletionRate > 0) {
      predictionConfidence = "moderate";
      predictionNote = `Low sample (${pred.completedTasks} done at ${pred.avgDailyCompletionRate}/day); forecast may shift.`;
    }

    return {
      ...p,
      totalTasks: pred.totalTasks,
      completedTasks: pred.completedTasks,
      inProgressTasks: pred.inProgressTasks,
      pendingTasks: pred.pendingTasks,
      overdueTasks: overdueCount,
      actualPercent: actualPct,
      expectedPercent: pred.expectedProgressPercent,
      predictedDate: pred.predictedCompletionDate,
      daysElapsed: pred.daysElapsed,
      daysRemaining: pred.daysRemaining,
      varianceDays: pred.varianceDays,
      avgDailyRate: pred.avgDailyCompletionRate,
      estimatedDaysToFinish: pred.estimatedDaysToFinish,
      scheduleHealth: pred.scheduleHealth,
      healthBucket,
      healthLabel: pred.healthLabel,
      hasBlocker,
      predictionConfidence,
      predictionNote,
    };
  });

  // Main KPI calculations
  const totalProjects = projectMetrics.length;
  const completedProjects = projectMetrics.filter((p) => p.status === "completed").length;
  const cancelledProjects = projectMetrics.filter((p) => p.status === "cancelled").length;
  const activeProjects = projectMetrics.filter(
    (p) => p.status !== "completed" && p.status !== "cancelled"
  ).length;
  const atRiskProjects = projectMetrics.filter(
    (p) => p.healthBucket === "at_risk" || p.status === "at_risk"
  ).length;
  const delayedProjects = projectMetrics.filter((p) => p.healthBucket === "delayed").length;

  const nonCancelledTasks = filteredTasks.filter((t) => t.status !== "cancelled");
  const completedTasks = nonCancelledTasks.filter((t) => t.status === "completed").length;
  const overallCompletionRate =
    totalProjects > 0
      ? Math.round(
          projectMetrics
            .filter((p) => p.status !== "cancelled")
            .reduce((sum, p) => sum + p.actualPercent, 0) /
            Math.max(1, totalProjects - cancelledProjects)
        )
      : nonCancelledTasks.length > 0
        ? Math.round((completedTasks / nonCancelledTasks.length) * 100)
        : 0;

  // Average project completion time (only genuinely completed projects with valid start & actual_completed_at)
  const completedDurationsDays = projectMetrics
    .filter((p) => p.status === "completed" && p.start_date && p.actual_completed_at)
    .map((p) => {
      const s = new Date(`${p.start_date}T00:00:00+05:30`).getTime();
      const e = new Date(p.actual_completed_at!).getTime();
      return Math.max(1, Math.round((e - s) / 86_400_000));
    });
  const avgProjectCompletionDays =
    completedDurationsDays.length > 0
      ? Number(
          (
            completedDurationsDays.reduce((a, b) => a + b, 0) /
            completedDurationsDays.length
          ).toFixed(1)
        )
      : null;

  // Period-over-period comparisons (completed tasks & progress submissions in current vs previous window)
  const prevTasksCompleted =
    win.prevStartIso && win.prevEndIso
      ? scopedTasksBase.filter(
          (t) =>
            t.status === "completed" &&
            t.completed_at &&
            inTimestampWindow(t.completed_at, win.prevStartIso, win.prevEndIso)
        ).length
      : 0;
  const currTasksCompletedWindow =
    win.startIso || win.endIso
      ? scopedTasksBase.filter(
          (t) =>
            t.status === "completed" &&
            t.completed_at &&
            inTimestampWindow(t.completed_at, win.startIso, win.endIso)
        ).length
      : completedTasks;

  const taskGrowthPct =
    prevTasksCompleted > 0
      ? Math.round(((currTasksCompletedWindow - prevTasksCompleted) / prevTasksCompleted) * 100)
      : null;

  // 7-day sparklines for KPIs
  const last7Days = Array.from({ length: 7 }, (_, i) => toISTIsoDate(subDays(now, 6 - i)));
  const taskDoneSparkline = last7Days.map(
    (d) =>
      scopedTasksBase.filter(
        (t) => t.completed_at && toISTIsoDate(new Date(t.completed_at)) === d
      ).length
  );
  const progressSparkline = last7Days.map(
    (d) => filteredProgress.filter((dp) => dp.progress_date === d).length
  );

  // Project status distribution across all 7 statuses
  const ALL_PROJ_STATUSES: ProjectStatus[] = [
    "not_started",
    "planning",
    "in_progress",
    "on_hold",
    "at_risk",
    "completed",
    "cancelled",
  ];
  const projectStatusColors: Record<ProjectStatus, string> = {
    not_started: "#94A3B8",
    planning: "#6366F1",
    in_progress: "#2563EB",
    active: "#2563EB",
    on_hold: "#F59E0B",
    at_risk: "#FF5800",
    completed: "#10B981",
    cancelled: "#EF4444",
    archived: "#64748B",
  };
  const projectStatusLabels: Record<ProjectStatus, string> = {
    not_started: "Not Started",
    planning: "Planning",
    in_progress: "In Progress",
    active: "Active",
    on_hold: "On Hold",
    at_risk: "At Risk",
    completed: "Completed",
    cancelled: "Cancelled",
    archived: "Archived",
  };

  const projectStatusDist = ALL_PROJ_STATUSES.map((st) => ({
    key: st,
    name: projectStatusLabels[st],
    value: projectMetrics.filter((p) =>
      st === "in_progress" ? p.status === "in_progress" || p.status === "active" : p.status === st
    ).length,
    color: projectStatusColors[st],
  }));

  const projectHealthDist = [
    { key: "healthy", name: "Healthy", value: projectMetrics.filter((p) => p.healthBucket === "healthy").length, color: "#2563EB" },
    { key: "at_risk", name: "At Risk", value: projectMetrics.filter((p) => p.healthBucket === "at_risk").length, color: "#F59E0B" },
    { key: "delayed", name: "Delayed", value: projectMetrics.filter((p) => p.healthBucket === "delayed").length, color: "#EF4444" },
    { key: "blocked", name: "Blocked", value: projectMetrics.filter((p) => p.healthBucket === "blocked").length, color: "#7C3AED" },
    { key: "completed", name: "Completed", value: projectMetrics.filter((p) => p.healthBucket === "completed").length, color: "#10B981" },
  ];

  // Team Performance Metrics
  const totalSystemDoneTasks = Math.max(1, completedTasks);
  const teamMetrics: ComputedTeamMetric[] = filteredTeams.map((tm) => {
    const tProjs = projectMetrics.filter((p) => p.team_id === tm.id);
    const tTasks = filteredTasks.filter((t) => t.teamId === tm.id && t.status !== "cancelled");
    const tDone = tTasks.filter((t) => t.status === "completed");
    const tOpen = tTasks.filter((t) => t.status !== "completed");
    const tLogs = filteredProgress.filter((dp) => dp.teamId === tm.id);

    const completionRate =
      tTasks.length > 0 ? Math.round((tDone.length / tTasks.length) * 100) : 0;

    const doneHours = tDone
      .filter((t) => t.completed_at)
      .map((t) =>
        Math.max(
          0.5,
          (new Date(t.completed_at!).getTime() - new Date(t.created_at).getTime()) / 3_600_000
        )
      );
    const avgTaskCompletionHours =
      doneHours.length > 0
        ? Number((doneHours.reduce((a, b) => a + b, 0) / doneHours.length).toFixed(1))
        : null;

    const loggedHours = Number(
      tLogs.reduce((sum, l) => sum + Number(l.time_spent_hours || 0), 0).toFixed(1)
    );
    const assignedWorkloadHours = Number(
      tOpen.reduce((sum, t) => sum + Number(t.estimated_hours ?? 0), 0).toFixed(1)
    );
    const cap = Math.max(1, tm.totalWeeklyCapacity);
    const workloadUtilization = Math.round((assignedWorkloadHours / cap) * 100);
    const contributionPercent = Math.round((tDone.length / totalSystemDoneTasks) * 100);

    return {
      ...tm,
      memberCount: tm.memberIds.length,
      totalProjects: tProjs.length,
      completedProjects: tProjs.filter((p) => p.status === "completed").length,
      activeProjects: tProjs.filter((p) => p.status !== "completed" && p.status !== "cancelled").length,
      tasksAssigned: tTasks.length,
      tasksCompleted: tDone.length,
      completionRate,
      avgTaskCompletionHours,
      dailyUpdatesCount: tLogs.length,
      loggedHours,
      assignedWorkloadHours,
      workloadUtilization,
      contributionPercent,
    };
  });

  // Employee Performance Metrics (for ALL scoped employees)
  const teamMemberLookup = new Map<string, string[]>();
  for (const tm of params.teams) {
    const memberSet = new Set(tm.memberIds);
    if (tm.leader_id) memberSet.add(tm.leader_id);
    for (const uid of memberSet) {
      const list = teamMemberLookup.get(uid) ?? [];
      list.push(tm.name);
      teamMemberLookup.set(uid, list);
    }
  }

  const scopedEmployeeIdsForTeam =
    params.filters.teamId === "all"
      ? null
      : new Set(
          params.teams
            .filter((tm) => tm.id === params.filters.teamId)
            .flatMap((tm) => [...tm.memberIds, ...(tm.leader_id ? [tm.leader_id] : [])])
        );

  const employeeMetrics: ComputedEmployeeMetric[] = (params.employees ?? [])
    .filter((emp) => {
      if (activeEmployeeId && emp.id !== activeEmployeeId) return false;
      if (scopedEmployeeIdsForTeam && !scopedEmployeeIdsForTeam.has(emp.id)) return false;
      return true;
    })
    .map((emp) => {
      const eTasks = filteredTasks.filter(
        (t) =>
          t.status !== "cancelled" &&
          (t.primary_assignee_id === emp.id || (t.assigneeIds?.includes(emp.id) ?? false))
      );
      const eDone = eTasks.filter((t) => t.status === "completed");
      const eInProg = eTasks.filter(
        (t) => t.status === "in_progress" || t.status === "under_review"
      );
      const ePending = eTasks.filter(
        (t) => t.status === "pending" || t.status === "not_started" || t.status === "on_hold"
      );
      const eOverdue = eTasks.filter(
        (t) => t.status !== "completed" && isTaskOverdue(t.deadline_at, t.status, now)
      );
      const eLogs = filteredProgress.filter((dp) => dp.author_id === emp.id);
      const loggedHours = Number(
        eLogs.reduce((s, l) => s + Number(l.time_spent_hours || 0), 0).toFixed(1)
      );
      const eOpen = eTasks.filter((t) => t.status !== "completed");
      const assignedWorkloadHours = Number(
        eOpen.reduce((s, t) => s + Number(t.estimated_hours ?? 0), 0).toFixed(1)
      );
      const cap = Math.max(1, emp.weeklyCapacityHours || 40);
      const workloadUtilization = Math.round((assignedWorkloadHours / cap) * 100);
      const eDoneHours = eDone
        .filter((t) => t.completed_at)
        .map((t) =>
          Math.max(
            0.5,
            (new Date(t.completed_at!).getTime() - new Date(t.created_at).getTime()) / 3_600_000
          )
        );
      const avgTaskCompletionHours =
        eDoneHours.length > 0
          ? Number((eDoneHours.reduce((a, b) => a + b, 0) / eDoneHours.length).toFixed(1))
          : null;
      const meetingsParticipated = filteredMeetings.filter(
        (mt) => mt.host_id === emp.id || (mt.participantIds?.includes(emp.id) ?? false)
      ).length;

      return {
        ...emp,
        teamNames: teamMemberLookup.get(emp.id) ?? [],
        tasksAssigned: eTasks.length,
        tasksCompleted: eDone.length,
        tasksInProgress: eInProg.length,
        tasksPending: ePending.length,
        tasksOverdue: eOverdue.length,
        completionRate: eTasks.length > 0 ? Math.round((eDone.length / eTasks.length) * 100) : 0,
        dailyLogsCount: eLogs.length,
        loggedHours,
        assignedWorkloadHours,
        workloadUtilization,
        meetingsParticipated,
        avgTaskCompletionHours,
      };
    });

  // Daily Productivity Time Series (14 days or window days, strictly real records)
  const trendDaysCount = params.filters.range === "7d" ? 7 : 14;
  const dailyTrendSeries = Array.from({ length: trendDaysCount }, (_, i) => {
    const dObj = subDays(now, trendDaysCount - 1 - i);
    const iso = toISTIsoDate(dObj);
    const created = scopedTasksBase.filter((t) => toISTIsoDate(new Date(t.created_at)) === iso).length;
    const completed = scopedTasksBase.filter(
      (t) => t.completed_at && toISTIsoDate(new Date(t.completed_at)) === iso
    ).length;
    const reports = filteredProgress.filter((dp) => dp.progress_date === iso);
    const hours = Number(reports.reduce((s, r) => s + Number(r.time_spent_hours || 0), 0).toFixed(1));
    const avgProgress =
      reports.length > 0
        ? Math.round(reports.reduce((s, r) => s + r.progress_percent, 0) / reports.length)
        : null;
    return {
      iso,
      day: formatIST(dObj, "dd MMM"),
      created,
      completed,
      updates: reports.length,
      hours,
      avgProgress,
    };
  });

  // Rule-Based Automated Insights (strictly grounded in real filtered data)
  const insights: AutomatedInsight[] = [];

  for (const pm of projectMetrics) {
    if (pm.healthBucket === "delayed") {
      insights.push({
        id: `delay-${pm.id}`,
        title: `${pm.code}: Behind Original Deadline`,
        explanation: `${pm.name} passed its ${pm.due_date} target with ${pm.totalTasks - pm.completedTasks} incomplete deliverables.`,
        metric: `${pm.actualPercent}% complete`,
        affectedLabel: pm.teamName || pm.name,
        severity: "critical",
        recommendation: "Review blockers and rebalance open deliverables in Project Command.",
        href: `/projects/${pm.id}`,
      });
    } else if (pm.healthBucket === "at_risk" || pm.hasBlocker) {
      insights.push({
        id: `risk-${pm.id}`,
        title: `${pm.code}: At Risk / Blocker Reported`,
        explanation: pm.hasBlocker
          ? `${pm.name} has an unresolved blocker in recent daily progress logs.`
          : `${pm.name} is trailing expected schedule (${pm.actualPercent}% vs ${pm.expectedPercent}% expected).`,
        metric: pm.predictedDate ? `Forecast ${pm.predictedDate}` : `${pm.actualPercent}% done`,
        affectedLabel: pm.teamName || pm.name,
        severity: "warning",
        recommendation: "Inspect daily blockers and accelerate pending deliverables.",
        href: `/projects/${pm.id}`,
      });
    } else if (pm.scheduleHealth === "ahead" && pm.status !== "completed") {
      insights.push({
        id: `ahead-${pm.id}`,
        title: `${pm.code}: Ahead of Schedule`,
        explanation: `Current task completion pace projects delivery ${Math.abs(pm.varianceDays ?? 0)} days earlier than ${pm.due_date}.`,
        metric: `${pm.avgDailyRate} tasks/day`,
        affectedLabel: pm.teamName || pm.name,
        severity: "positive",
        recommendation: "Maintain cadence and prepare milestone sign-off early.",
        href: `/projects/${pm.id}`,
      });
    }
  }

  for (const tm of teamMetrics) {
    if (tm.workloadUtilization > 90) {
      insights.push({
        id: `load-${tm.id}`,
        title: `${tm.name}: High Workload Utilization`,
        explanation: `Open estimated hours (${tm.assignedWorkloadHours}h) are at ${tm.workloadUtilization}% of weekly team capacity (${tm.totalWeeklyCapacity}h).`,
        metric: `${tm.workloadUtilization}% capacity`,
        affectedLabel: tm.name,
        severity: "warning",
        recommendation: "Redistribute tasks or review sprint deadlines.",
        href: `/team/${tm.id}`,
      });
    }
  }

  const overdueTasksAll = nonCancelledTasks.filter((t) =>
    t.status !== "completed" && isTaskOverdue(t.deadline_at, t.status, now)
  );
  if (overdueTasksAll.length > 0) {
    insights.push({
      id: "org-overdue-tasks",
      title: `${overdueTasksAll.length} Overdue Deliverables Require Attention`,
      explanation: `Across the active filter scope, ${overdueTasksAll.length} open task(s) are past their IST deadlines.`,
      metric: `${overdueTasksAll.length} overdue`,
      affectedLabel: "Task Registry",
      severity: overdueTasksAll.length >= 3 ? "critical" : "warning",
      recommendation: "Triage overdue deadlines or approve extension requests.",
      href: "/calendar?view=deadlines",
    });
  }

  if (taskGrowthPct !== null && taskGrowthPct > 0) {
    insights.push({
      id: "period-growth",
      title: "Completion Throughput Increased vs. Previous Period",
      explanation: `${currTasksCompletedWindow} task(s) completed in the current window compared to ${prevTasksCompleted} in the prior period.`,
      metric: `+${taskGrowthPct}% velocity`,
      affectedLabel: "Workspace",
      severity: "positive",
      recommendation: "Keep daily progress check-ins consistent across active teams.",
      href: "/projects",
    });
  }

  // Meetings stats
  const totalMeetings = filteredMeetings.length;
  const upcomingMeetings = filteredMeetings.filter(
    (m) => m.status !== "cancelled" && m.status !== "completed" && new Date(m.start_at).getTime() >= now.getTime() - 3600_000
  ).length;
  const completedMeetings = filteredMeetings.filter((m) => m.status === "completed").length;
  const cancelledMeetings = filteredMeetings.filter((m) => m.status === "cancelled").length;
  const avgMeetingDurationMin =
    totalMeetings > 0
      ? Math.round(
          filteredMeetings.reduce((s, m) => s + m.durationMinutes, 0) / totalMeetings
        )
      : null;

  // Task priority & status distributions
  const taskPriorityDist = (["urgent", "high", "medium", "low"] as TaskPriority[]).map((p) => ({
    key: p,
    name: PRIORITY_META[p].label,
    value: filteredTasks.filter((t) => t.priority === p).length,
    color: PRIORITY_META[p].color,
  }));

  const blockedTasksCount = filteredTasks.filter((t) => t.status === "on_hold").length;
  const pendingTasksCount = filteredTasks.filter(
    (t) => t.status === "pending" || t.status === "not_started"
  ).length;
  const inProgressTasksCount = filteredTasks.filter(
    (t) => t.status === "in_progress" || t.status === "under_review"
  ).length;

  const doneTaskHoursList = filteredTasks
    .filter((t) => t.status === "completed" && t.completed_at)
    .map((t) =>
      Math.max(
        0.5,
        (new Date(t.completed_at!).getTime() - new Date(t.created_at).getTime()) / 3_600_000
      )
    );
  const avgTaskHours =
    doneTaskHoursList.length > 0
      ? Number((doneTaskHoursList.reduce((a, b) => a + b, 0) / doneTaskHoursList.length).toFixed(1))
      : null;

  return {
    windowLabel: win.label,
    kpis: {
      totalProjects,
      activeProjects,
      completedProjects,
      atRiskProjects,
      delayedProjects,
      totalTeams: filteredTeams.length,
      totalEmployees: employeeMetrics.length,
      totalTasks: nonCancelledTasks.length,
      completedTasks,
      overallCompletionRate,
      avgProjectCompletionDays,
      taskGrowthPct,
      overdueTasksCount: overdueTasksAll.length,
      pendingTasksCount,
      inProgressTasksCount,
      blockedTasksCount,
      avgTaskHours,
      totalMeetings,
      upcomingMeetings,
      completedMeetings,
      cancelledMeetings,
      avgMeetingDurationMin,
    },
    sparklines: {
      taskDoneSparkline,
      progressSparkline,
    },
    projectMetrics,
    teamMetrics,
    employeeMetrics,
    filteredTasks,
    filteredProgress,
    filteredMilestones,
    filteredMeetings,
    projectStatusDist,
    projectHealthDist,
    taskPriorityDist,
    dailyTrendSeries,
    insights,
  };
}
