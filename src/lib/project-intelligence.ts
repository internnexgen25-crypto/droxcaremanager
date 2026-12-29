import type { MeetingProvider, Task } from "@/types/database";

/**
 * Extracts a clean, display-ready Meeting ID from a Google Meet, Zoom, or Teams URL.
 */
export function extractMeetingId(
  url: string | null | undefined,
  provider: MeetingProvider,
  explicitId?: string | null
): string | null {
  if (explicitId && explicitId.trim()) return explicitId.trim();
  if (!url) return null;
  const trimmed = url.trim();

  if (provider === "gmeet" || trimmed.includes("meet.google.com")) {
    const match = trimmed.match(/meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})/i);
    return match ? match[1].toLowerCase() : null;
  }

  if (provider === "zoom" || trimmed.includes("zoom.us")) {
    const match = trimmed.match(/zoom\.us\/[jw]\/(\d{9,11})/i);
    if (match) {
      const digits = match[1];
      return digits.replace(/(\d{3})(\d{3,4})(\d{4})/, "$1 $2 $3");
    }
    return null;
  }

  if (provider === "teams" || trimmed.includes("teams.microsoft.com")) {
    const match = trimmed.match(/19%3a([a-z0-9_-]+)/i);
    return match ? match[1].slice(0, 12).toUpperCase() : "TEAMS-CALL";
  }

  return null;
}

export type ScheduleHealth = "completed" | "ahead" | "on_track" | "at_risk" | "delayed";

export interface ProjectPrediction {
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  pendingTasks: number;
  completionPercent: number;
  expectedProgressPercent: number;
  daysElapsed: number;
  daysRemaining: number | null;
  avgDailyCompletionRate: number;
  estimatedDaysToFinish: number | null;
  predictedCompletionDate: string | null;
  varianceDays: number | null;
  scheduleHealth: ScheduleHealth;
  healthLabel: string;
  warningMessage: string | null;
}

/**
 * Computes real, non-fabricated project completion predictions from actual tasks,
 * start date, deadline, and completion timestamps.
 */
export function computeProjectPrediction(params: {
  tasks: Pick<Task, "status" | "completed_at" | "created_at">[];
  startDate: string | null;
  dueDate: string | null;
  actualCompletedAt: string | null;
  dailyProgressVelocity?: number;
}): ProjectPrediction {
  const activeTasks = params.tasks.filter((t) => t.status !== "cancelled");
  const totalTasks = activeTasks.length;
  const completedTasks = activeTasks.filter((t) => t.status === "completed").length;
  const inProgressTasks = activeTasks.filter(
    (t) => t.status === "in_progress" || t.status === "under_review"
  ).length;
  const pendingTasks = Math.max(0, totalTasks - completedTasks - inProgressTasks);
  const remainingTasks = Math.max(0, totalTasks - completedTasks);
  const completionPercent =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const now = new Date();
  const start = params.startDate
    ? new Date(`${params.startDate}T00:00:00+05:30`)
    : activeTasks.length > 0
      ? new Date(
          Math.min(...activeTasks.map((t) => new Date(t.created_at).getTime()))
        )
      : now;

  const msPerDay = 86_400_000;
  const daysElapsed = Math.max(1, Math.floor((now.getTime() - start.getTime()) / msPerDay) + 1);

  const due = params.dueDate ? new Date(`${params.dueDate}T23:59:59+05:30`) : null;
  const daysRemaining = due ? Math.ceil((due.getTime() - now.getTime()) / msPerDay) : null;

  let expectedProgressPercent = 0;
  if (due) {
    const totalWindowDays = Math.max(1, Math.ceil((due.getTime() - start.getTime()) / msPerDay));
    expectedProgressPercent = Math.min(100, Math.max(0, Math.round((daysElapsed / totalWindowDays) * 100)));
  }

  // Real daily completion rate (prefer higher signal between actual task rate & daily reports)
  const taskVelocity = completedTasks / daysElapsed;
  const avgDailyCompletionRate =
    params.dailyProgressVelocity && params.dailyProgressVelocity > 0
      ? Number(((taskVelocity + params.dailyProgressVelocity) / 2).toFixed(2))
      : Number(taskVelocity.toFixed(2));

  if (totalTasks > 0 && completedTasks === totalTasks) {
    return {
      totalTasks,
      completedTasks,
      inProgressTasks: 0,
      pendingTasks: 0,
      completionPercent: 100,
      expectedProgressPercent: 100,
      daysElapsed,
      daysRemaining: 0,
      avgDailyCompletionRate,
      estimatedDaysToFinish: 0,
      predictedCompletionDate: params.actualCompletedAt
        ? params.actualCompletedAt.slice(0, 10)
        : now.toISOString().slice(0, 10),
      varianceDays: 0,
      scheduleHealth: "completed",
      healthLabel: "Completed",
      warningMessage: null,
    };
  }

  const estimatedDaysToFinish =
    remainingTasks > 0 && avgDailyCompletionRate > 0
      ? Math.ceil(remainingTasks / avgDailyCompletionRate)
      : null;

  const predictedDateObj =
    estimatedDaysToFinish !== null
      ? new Date(now.getTime() + estimatedDaysToFinish * msPerDay)
      : null;
  const predictedCompletionDate = predictedDateObj
    ? predictedDateObj.toISOString().slice(0, 10)
    : null;

  let varianceDays: number | null = null;
  if (due && predictedDateObj) {
    varianceDays = Math.round((predictedDateObj.getTime() - due.getTime()) / msPerDay);
  }

  let scheduleHealth: ScheduleHealth = "on_track";
  let healthLabel = "On Track";
  let warningMessage: string | null = null;

  if (due && daysRemaining !== null && daysRemaining < 0 && remainingTasks > 0) {
    scheduleHealth = "delayed";
    healthLabel = "Delayed";
    warningMessage = `Past expected deadline by ${Math.abs(daysRemaining)} day${Math.abs(daysRemaining) === 1 ? "" : "s"} with ${remainingTasks} task${remainingTasks === 1 ? "" : "s"} still incomplete.`;
  } else if (varianceDays !== null && varianceDays > 2) {
    scheduleHealth = "at_risk";
    healthLabel = "At Risk";
    warningMessage = `Current pace predicts completion ~${varianceDays} day${varianceDays === 1 ? "" : "s"} late. ${remainingTasks} task${remainingTasks === 1 ? "" : "s"} remaining.`;
  } else if (due && expectedProgressPercent - completionPercent >= 20 && remainingTasks > 0) {
    scheduleHealth = "at_risk";
    healthLabel = "At Risk";
    warningMessage = `Progress (${completionPercent}%) is lagging behind expected timeline (${expectedProgressPercent}%).`;
  } else if (varianceDays !== null && varianceDays <= -2) {
    scheduleHealth = "ahead";
    healthLabel = "Ahead of Schedule";
  } else if (totalTasks === 0) {
    healthLabel = "Awaiting Tasks";
  }

  return {
    totalTasks,
    completedTasks,
    inProgressTasks,
    pendingTasks,
    completionPercent,
    expectedProgressPercent,
    daysElapsed,
    daysRemaining,
    avgDailyCompletionRate,
    estimatedDaysToFinish,
    predictedCompletionDate,
    varianceDays,
    scheduleHealth,
    healthLabel,
    warningMessage,
  };
}
