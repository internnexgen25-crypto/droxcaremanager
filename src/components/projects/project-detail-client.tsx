"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { format, subDays } from "date-fns";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Flag,
  FolderKanban,
  Gauge,
  History,
  LayoutGrid,
  ListChecks,
  Loader2,
  Milestone,
  Paperclip,
  Pencil,
  Plus,
  Sparkles,
  TrendingUp,
  Users,
  Video,
} from "lucide-react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import {
  createMilestoneAction,
  submitDailyProgressAction,
  updateMilestoneStatusAction,
  updateProjectPriorityAction,
  updateProjectStatusAction,
} from "@/app/actions/projects";
import { MEETING_GENERATORS } from "@/lib/meetings";
import { extractMeetingId, type ProjectPrediction } from "@/lib/project-intelligence";
import { formatIST, formatISTDate, isTaskOverdue, toISTIsoDate } from "@/lib/timezone";
import { cn, getInitials, PRIORITY_META, STATUS_META } from "@/lib/utils";
import type {
  Meeting,
  Project,
  ProjectDailyProgress,
  ProjectMilestone,
  ProjectStatus,
  Task,
  TaskPriority,
  Team,
} from "@/types/database";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AnimatedProgressRing, EASE_STANDARD } from "@/components/motion/motion-primitives";

export interface DailyProgressWithAuthor extends ProjectDailyProgress {
  author_name: string;
}

export interface ProjectActivityRow {
  id: string;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
  actor_name: string;
}

export interface ProjectTaskRow
  extends Pick<
    Task,
    | "id"
    | "task_code"
    | "title"
    | "status"
    | "priority"
    | "progress_percent"
    | "deadline_at"
    | "completed_at"
    | "created_at"
  > {
  assignee_name: string | null;
}

export interface ProjectMeetingRow
  extends Pick<
    Meeting,
    "id" | "title" | "provider" | "meeting_url" | "external_meeting_id" | "start_at" | "end_at" | "status"
  > {}

export interface ProjectRosterMember {
  id: string;
  employee_code?: string;
  full_name: string;
  email: string;
  designation: string | null;
  departmentName?: string | null;
  teamRole: string;
  assignedAt?: string | null;
  openTaskCount: number;
}

export interface ProjectFileRow {
  id: string;
  taskId: string;
  taskCode: string;
  fileName: string;
  fileSize: number;
  mimeType: string | null;
  uploadedBy: string;
  createdAt: string;
}

const PROJECT_STATUS_OPTIONS: { value: ProjectStatus; label: string }[] = [
  { value: "not_started", label: "Not Started" },
  { value: "planning", label: "Planning" },
  { value: "in_progress", label: "In Progress" },
  { value: "on_hold", label: "On Hold" },
  { value: "at_risk", label: "At Risk" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const PROJECT_PRIORITY_OPTIONS: { value: TaskPriority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

const HEALTH_STYLES: Record<
  ProjectPrediction["scheduleHealth"],
  { banner: string; pill: string; icon: React.ReactNode; ringFrom: string; ringTo: string }
> = {
  completed: {
    banner:
      "border-emerald-200 bg-emerald-50/90 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200",
    pill: "bg-emerald-600 text-white",
    icon: <CheckCircle2 className="h-4 w-4 shrink-0" />,
    ringFrom: "#059669",
    ringTo: "#34D399",
  },
  ahead: {
    banner:
      "border-teal-200 bg-teal-50/90 text-teal-900 dark:border-teal-800/60 dark:bg-teal-950/40 dark:text-teal-200",
    pill: "bg-teal-600 text-white",
    icon: <TrendingUp className="h-4 w-4 shrink-0" />,
    ringFrom: "#0D9488",
    ringTo: "#22D3EE",
  },
  on_track: {
    banner:
      "border-blue-200 bg-blue-50/90 text-blue-950 dark:border-blue-800/60 dark:bg-blue-950/40 dark:text-blue-200",
    pill: "bg-blue-600 text-white",
    icon: <Gauge className="h-4 w-4 shrink-0" />,
    ringFrom: "#2563EB",
    ringTo: "#06B6D4",
  },
  at_risk: {
    banner:
      "border-amber-300 bg-amber-50/90 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200",
    pill: "bg-amber-600 text-white",
    icon: <AlertTriangle className="h-4 w-4 shrink-0" />,
    ringFrom: "#D97706",
    ringTo: "#FF5800",
  },
  delayed: {
    banner:
      "border-rose-300 bg-rose-50/90 text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200",
    pill: "bg-rose-600 text-white",
    icon: <AlertTriangle className="h-4 w-4 shrink-0" />,
    ringFrom: "#E11D48",
    ringTo: "#FB7185",
  },
};

type TimelineTone = "completed" | "ongoing" | "upcoming" | "delayed";

interface UnifiedTimelineEvent {
  id: string;
  date: string;
  sortTime: number;
  tone: TimelineTone;
  category: "Project" | "Milestone" | "Daily Progress" | "Task Completed" | "Meeting" | "Deadline";
  title: string;
  subtitle?: string;
  meta?: string;
  milestoneId?: string;
  milestoneStatus?: ProjectMilestone["status"];
  href?: string;
}

const TIMELINE_TONE_CLASSES: Record<
  TimelineTone,
  { dot: string; ring: string; badge: string; label: string; border: string }
> = {
  completed: {
    dot: "bg-emerald-500",
    ring: "ring-emerald-500/25",
    badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    label: "Completed",
    border: "border-l-emerald-500",
  },
  ongoing: {
    dot: "bg-blue-500",
    ring: "ring-blue-500/25",
    badge: "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
    label: "Ongoing",
    border: "border-l-blue-500",
  },
  upcoming: {
    dot: "bg-orange-500",
    ring: "ring-orange-500/25",
    badge: "bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300",
    label: "Upcoming",
    border: "border-l-orange-500",
  },
  delayed: {
    dot: "bg-rose-500",
    ring: "ring-rose-500/25",
    badge: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
    label: "Delayed / Blocked",
    border: "border-l-rose-500",
  },
};

function formatActivityLabel(action: string, details: Record<string, unknown>): string {
  switch (action) {
    case "project_created":
      return `Created project "${String(details.name ?? "")}"`;
    case "status_changed":
      return `Changed status to ${String(details.status ?? "").replace("_", " ")}`;
    case "daily_progress_submitted":
      return `Logged daily progress (${details.progress_percent ?? 0}% for ${String(details.date ?? "")})`;
    case "milestone_updated":
      return `Updated milestone status to ${String(details.status ?? "")}`;
    case "auto_completed":
      return "Project automatically completed after all deliverables finished";
    default:
      return action.replaceAll("_", " ");
  }
}

export function ProjectDetailClient({
  project,
  team,
  roster,
  ownerName,
  creatorEmail,
  departmentName,
  tasks,
  dailyProgress,
  milestones,
  meetings,
  files,
  activities,
  prediction,
  canManageProjects,
}: {
  project: Project;
  team: Pick<Team, "id" | "name" | "color"> | null;
  roster: ProjectRosterMember[];
  ownerName: string | null;
  creatorEmail?: string | null;
  departmentName: string | null;
  tasks: ProjectTaskRow[];
  dailyProgress: DailyProgressWithAuthor[];
  milestones: ProjectMilestone[];
  meetings: ProjectMeetingRow[];
  files: ProjectFileRow[];
  activities: ProjectActivityRow[];
  prediction: ProjectPrediction;
  canManageProjects: boolean;
}) {
  const router = useRouter();
  const todayIST = React.useMemo(() => toISTIsoDate(new Date()), []);
  const yesterdayIST = React.useMemo(
    () => toISTIsoDate(new Date(Date.now() - 86_400_000)),
    []
  );

  // Daily progress form state
  const [progressDialogOpen, setProgressDialogOpen] = React.useState(false);
  const [progressSubmitting, setProgressSubmitting] = React.useState(false);
  const [progressDate, setProgressDate] = React.useState(todayIST);
  const [workCompleted, setWorkCompleted] = React.useState("");
  const [tasksCompletedCount, setTasksCompletedCount] = React.useState(
    String(prediction.completedTasks)
  );
  const [tasksInProgressCount, setTasksInProgressCount] = React.useState(
    String(prediction.inProgressTasks)
  );
  const [tasksPendingCount, setTasksPendingCount] = React.useState(
    String(prediction.pendingTasks)
  );
  const [blockers, setBlockers] = React.useState("");
  const [nextDayPlan, setNextDayPlan] = React.useState("");
  const [timeSpentHours, setTimeSpentHours] = React.useState("6");
  const [progressPercent, setProgressPercent] = React.useState(
    String(prediction.completionPercent)
  );

  // Milestone modal
  const [milestoneOpen, setMilestoneOpen] = React.useState(false);
  const [milestoneSubmitting, setMilestoneSubmitting] = React.useState(false);
  const [msTitle, setMsTitle] = React.useState("");
  const [msDesc, setMsDesc] = React.useState("");
  const [msPhase, setMsPhase] = React.useState<"planning" | "milestone" | "delivery" | "meeting">("milestone");
  const [msDueDate, setMsDueDate] = React.useState(todayIST);
  const [msStatus, setMsStatus] = React.useState<"upcoming" | "ongoing" | "completed" | "delayed">("upcoming");

  // View toggles & date filters
  const [timelineLayout, setTimelineLayout] = React.useState<"vertical" | "horizontal">("vertical");
  const [progressView, setProgressView] = React.useState<"daily" | "weekly" | "monthly" | "timeline">("daily");
  const [selectedProgressDate, setSelectedProgressDate] = React.useState<string>("all");
  const [selectedTimelineDate, setSelectedTimelineDate] = React.useState<string>("all");
  const [updatingStatus, setUpdatingStatus] = React.useState(false);
  const [updatingMilestoneId, setUpdatingMilestoneId] = React.useState<string | null>(null);

  const isCompleted = project.status === "completed";
  const ringPercent = isCompleted ? 100 : prediction.completionPercent;
  const healthStyle = HEALTH_STYLES[prediction.scheduleHealth];
  const priorityMeta = PRIORITY_META[project.priority ?? "medium"];

  const sortedProgressDesc = React.useMemo(
    () =>
      [...dailyProgress].sort((a, b) => {
        if (a.progress_date !== b.progress_date) {
          return b.progress_date.localeCompare(a.progress_date);
        }
        return b.created_at.localeCompare(a.created_at);
      }),
    [dailyProgress]
  );

  const uniqueProgressDates = React.useMemo(() => {
    const set = new Set<string>();
    for (const row of sortedProgressDesc) set.add(row.progress_date);
    return Array.from(set);
  }, [sortedProgressDesc]);

  const todayEntry = sortedProgressDesc.find((d) => d.progress_date === todayIST) ?? null;
  const yesterdayEntry =
    sortedProgressDesc.find((d) => d.progress_date === yesterdayIST) ?? null;

  const filteredProgressHistory = React.useMemo(() => {
    if (selectedProgressDate !== "all") {
      return sortedProgressDesc.filter((d) => d.progress_date === selectedProgressDate);
    }
    if (progressView === "weekly") {
      const cutoff = toISTIsoDate(subDays(new Date(), 6));
      return sortedProgressDesc.filter((d) => d.progress_date >= cutoff);
    }
    return sortedProgressDesc;
  }, [sortedProgressDesc, selectedProgressDate, progressView]);

  // Progress chart data
  const progressChartData = React.useMemo(() => {
    const byDate = new Map<string, { date: string; progress: number; completed: number; hours: number }>();
    const asc = [...dailyProgress].sort((a, b) => a.created_at.localeCompare(b.created_at));
    for (const entry of asc) {
      const existing = byDate.get(entry.progress_date);
      byDate.set(entry.progress_date, {
        date: entry.progress_date.slice(5),
        progress: entry.progress_percent,
        completed: entry.tasks_completed_count,
        hours: Number(((existing?.hours ?? 0) + Number(entry.time_spent_hours || 0)).toFixed(1)),
      });
    }
    return Array.from(byDate.values());
  }, [dailyProgress]);

  // Team contribution breakdown from actual daily progress records
  const contributionData = React.useMemo(() => {
    const map = new Map<string, { name: string; entries: number; hours: number }>();
    for (const dp of dailyProgress) {
      const prev = map.get(dp.author_name) ?? { name: dp.author_name, entries: 0, hours: 0 };
      prev.entries += 1;
      prev.hours = Number((prev.hours + Number(dp.time_spent_hours || 0)).toFixed(1));
      map.set(dp.author_name, prev);
    }
    return Array.from(map.values());
  }, [dailyProgress]);

  // 35-day activity heatmap data built strictly from real daily progress + task completions
  const heatmapDays = React.useMemo(() => {
    const countMap = new Map<string, number>();
    for (const dp of dailyProgress) {
      countMap.set(dp.progress_date, (countMap.get(dp.progress_date) ?? 0) + 1);
    }
    for (const t of tasks) {
      if (t.completed_at) {
        const key = toISTIsoDate(new Date(t.completed_at));
        countMap.set(key, (countMap.get(key) ?? 0) + 1);
      }
    }
    const now = new Date();
    return Array.from({ length: 35 }, (_, idx) => {
      const d = subDays(now, 34 - idx);
      const iso = toISTIsoDate(d);
      return {
        iso,
        label: format(d, "dd MMM"),
        count: countMap.get(iso) ?? 0,
      };
    });
  }, [dailyProgress, tasks]);

  const recentBlockers = React.useMemo(
    () =>
      sortedProgressDesc
        .filter((d) => d.blockers && d.blockers.trim().length > 0)
        .slice(0, 4),
    [sortedProgressDesc]
  );

  const timelineEvents = React.useMemo<UnifiedTimelineEvent[]>(() => {
    const events: UnifiedTimelineEvent[] = [];

    const createdDate = toISTIsoDate(new Date(project.created_at));
    events.push({
      id: `created-${project.id}`,
      date: project.start_date ?? createdDate,
      sortTime: new Date(project.start_date ? `${project.start_date}T09:00:00+05:30` : project.created_at).getTime(),
      tone: "completed",
      category: "Project",
      title: `Project Started: ${project.name}`,
      subtitle: `Initialized (${project.code})${ownerName ? ` · Manager: ${ownerName}` : ""}`,
      meta: project.start_date ? `Start ${project.start_date}` : formatISTDate(project.created_at),
    });

    for (const m of milestones) {
      let tone: TimelineTone = m.status;
      if (m.status !== "completed" && m.due_date < todayIST) {
        tone = "delayed";
      }
      events.push({
        id: `ms-${m.id}`,
        date: m.due_date,
        sortTime: new Date(`${m.due_date}T12:00:00+05:30`).getTime(),
        tone,
        category: "Milestone",
        title: m.title,
        subtitle: m.description ?? `Phase: ${m.phase}`,
        meta: `${m.phase.toUpperCase()} · Due ${m.due_date}`,
        milestoneId: m.id,
        milestoneStatus: m.status,
      });
    }

    for (const dp of dailyProgress) {
      const hasBlocker = Boolean(dp.blockers && dp.blockers.trim().length > 0);
      events.push({
        id: `dp-${dp.id}`,
        date: dp.progress_date,
        sortTime: new Date(dp.created_at).getTime(),
        tone: hasBlocker ? "delayed" : dp.progress_percent >= 100 ? "completed" : "ongoing",
        category: "Daily Progress",
        title: `${dp.progress_percent}% progress · ${dp.tasks_completed_count} tasks done`,
        subtitle: dp.work_completed,
        meta: `${dp.author_name} · ${dp.time_spent_hours}h${hasBlocker ? " · Has blocker" : ""}`,
      });
    }

    for (const t of tasks) {
      if (t.status === "completed" && t.completed_at) {
        const d = toISTIsoDate(new Date(t.completed_at));
        events.push({
          id: `task-done-${t.id}`,
          date: d,
          sortTime: new Date(t.completed_at).getTime(),
          tone: "completed",
          category: "Task Completed",
          title: `Completed: ${t.title}`,
          subtitle: `${t.task_code}${t.assignee_name ? ` · ${t.assignee_name}` : ""}`,
          meta: formatIST(t.completed_at),
          href: `/tasks/${t.id}`,
        });
      }
    }

    for (const mt of meetings) {
      const d = toISTIsoDate(new Date(mt.start_at));
      const tone: TimelineTone =
        mt.status === "completed"
          ? "completed"
          : mt.status === "cancelled"
            ? "delayed"
            : mt.status === "live"
              ? "ongoing"
              : d < todayIST
                ? "completed"
                : "upcoming";
      events.push({
        id: `mtg-${mt.id}`,
        date: d,
        sortTime: new Date(mt.start_at).getTime(),
        tone,
        category: "Meeting",
        title: `Meeting: ${mt.title}`,
        subtitle: `${mt.provider.toUpperCase()}${mt.external_meeting_id ? ` · ID: ${mt.external_meeting_id}` : ""}`,
        meta: `${mt.status.toUpperCase()} · ${formatIST(mt.start_at)}`,
        href: "/meetings",
      });
    }

    if (project.due_date) {
      const isLate = project.status !== "completed" && project.due_date < todayIST;
      events.push({
        id: `due-${project.id}`,
        date: project.due_date,
        sortTime: new Date(`${project.due_date}T23:59:59+05:30`).getTime(),
        tone: project.status === "completed" ? "completed" : isLate ? "delayed" : "upcoming",
        category: "Deadline",
        title: "Expected Completion Date",
        subtitle:
          project.status === "completed"
            ? "Target deadline archive"
            : isLate
              ? "Deadline passed with remaining work"
              : `Predicted: ${prediction.predictedCompletionDate ?? "Calculating"}`,
        meta: project.due_date,
      });
    }

    if (project.actual_completed_at) {
      const d = toISTIsoDate(new Date(project.actual_completed_at));
      events.push({
        id: `actual-done-${project.id}`,
        date: d,
        sortTime: new Date(project.actual_completed_at).getTime(),
        tone: "completed",
        category: "Deadline",
        title: "Actual Project Completion",
        subtitle: "All required deliverables completed and verified (100%).",
        meta: formatIST(project.actual_completed_at),
      });
    }

    return events.sort((a, b) => a.sortTime - b.sortTime);
  }, [project, ownerName, milestones, dailyProgress, tasks, meetings, todayIST, prediction.predictedCompletionDate]);

  const timelineDates = React.useMemo(() => {
    const set = new Set<string>();
    for (const ev of timelineEvents) set.add(ev.date);
    return Array.from(set).sort();
  }, [timelineEvents]);

  const visibleTimelineEvents =
    selectedTimelineDate === "all"
      ? timelineEvents
      : timelineEvents.filter((ev) => ev.date === selectedTimelineDate);

  async function handleCopy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied!`);
    } catch {
      toast.error("Unable to copy.");
    }
  }

  async function handleStatusChange(next: string) {
    setUpdatingStatus(true);
    const res = await updateProjectStatusAction(project.id, next as ProjectStatus);
    setUpdatingStatus(false);
    if (!res.ok) {
      toast.error(res.message || "Unable to update status.");
      return;
    }
    toast.success("Project status updated.");
    router.refresh();
  }

  async function handlePriorityChange(next: string) {
    const res = await updateProjectPriorityAction(project.id, next as TaskPriority);
    if (!res.ok) {
      toast.error(res.message || "Unable to update priority.");
      return;
    }
    toast.success("Project priority updated.");
    router.refresh();
  }

  async function handleProgressSubmit(e: React.FormEvent) {
    e.preventDefault();
    setProgressSubmitting(true);
    const res = await submitDailyProgressAction({
      projectId: project.id,
      progressDate,
      workCompleted,
      tasksCompletedCount: Number(tasksCompletedCount || 0),
      tasksInProgressCount: Number(tasksInProgressCount || 0),
      tasksPendingCount: Number(tasksPendingCount || 0),
      blockers,
      nextDayPlan,
      timeSpentHours: Number(timeSpentHours || 0),
      progressPercent: Number(progressPercent || 0),
    });
    setProgressSubmitting(false);
    if (!res.ok) {
      toast.error(res.message || "Unable to submit daily progress.");
      return;
    }
    toast.success("Daily progress saved permanently to project history.");
    setProgressDialogOpen(false);
    setWorkCompleted("");
    setBlockers("");
    setNextDayPlan("");
    router.refresh();
  }

  async function handleMilestoneCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!msTitle.trim()) {
      toast.error("Milestone title is required.");
      return;
    }
    setMilestoneSubmitting(true);
    const res = await createMilestoneAction({
      projectId: project.id,
      title: msTitle,
      description: msDesc,
      phase: msPhase,
      dueDate: msDueDate,
      status: msStatus,
    });
    setMilestoneSubmitting(false);
    if (!res.ok) {
      toast.error(res.message || "Unable to add milestone.");
      return;
    }
    toast.success("Milestone added to timeline.");
    setMilestoneOpen(false);
    setMsTitle("");
    setMsDesc("");
    router.refresh();
  }

  async function handleMilestoneStatus(
    milestoneId: string,
    status: "upcoming" | "ongoing" | "completed" | "delayed"
  ) {
    setUpdatingMilestoneId(milestoneId);
    const res = await updateMilestoneStatusAction(milestoneId, project.id, status);
    setUpdatingMilestoneId(null);
    if (!res.ok) {
      toast.error(res.message || "Unable to update milestone.");
      return;
    }
    toast.success("Milestone updated.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {/* Cinematic Project Hero Header */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, ease: EASE_STANDARD }}
        className="relative overflow-hidden rounded-3xl border border-border/80 bg-card p-6 surface-elevated"
      >
        <span
          className="absolute inset-x-0 top-0 h-1.5"
          style={{
            background: isCompleted
              ? "linear-gradient(90deg, #059669, #34D399)"
              : `linear-gradient(90deg, ${project.color || "#2563EB"}, #7C3AED, #06B6D4)`,
          }}
        />
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2.5">
            <Link
              href="/projects"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-blue-600 dark:hover:text-sky-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Projects Portfolio
            </Link>

            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-lg border border-border bg-muted/60 px-2.5 py-0.5 font-mono text-xs font-bold text-foreground">
                {project.code}
              </span>
              <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                {project.name}
              </h1>
              {isCompleted && (
                <Badge className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600">
                  <CheckCircle2 className="h-3 w-3" /> Completed
                </Badge>
              )}
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                  priorityMeta.badgeClass
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", priorityMeta.dotClass)} />
                {priorityMeta.label} Priority
              </span>
            </div>

            {project.description && (
              <p className="max-w-3xl text-sm text-muted-foreground">{project.description}</p>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-muted-foreground">
              {team && (
                <Link
                  href={`/team/${team.id}`}
                  className="inline-flex items-center gap-1.5 font-semibold text-foreground hover:text-blue-600 dark:hover:text-sky-400"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: team.color || "#2563EB" }}
                  />
                  <Users className="h-3.5 w-3.5 text-muted-foreground" />
                  {team.name}
                </Link>
              )}
              {ownerName && (
                <span className="inline-flex items-center gap-1.5">
                  <Flag className="h-3.5 w-3.5" />
                  Created by: <strong className="text-foreground">{ownerName}</strong>
                  {creatorEmail ? ` (${creatorEmail})` : ""}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                Team: <strong className="text-foreground">{roster.length} employee{roster.length === 1 ? "" : "s"}</strong>
              </span>
              {departmentName && (
                <span className="inline-flex items-center gap-1.5">
                  <FolderKanban className="h-3.5 w-3.5" />
                  {departmentName}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                Start: <strong className="text-foreground">{project.start_date || "Not set"}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="h-3.5 w-3.5" />
                End Date:{" "}
                <strong className="text-foreground">{project.due_date || "Not set"}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                Created: <strong className="text-foreground">{formatISTDate(project.created_at)}</strong>
              </span>
            </div>

            {/* Admin Actions */}
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              {canManageProjects && (
                <>
                  <Button asChild variant="outline" className="h-9 gap-1.5">
                    <Link href={`/projects/${project.id}/edit`}>
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Project
                    </Link>
                  </Button>
                  <div className="w-36">
                    <SelectField
                      value={project.priority ?? "medium"}
                      onChange={(e) => handlePriorityChange(e.target.value)}
                      aria-label="Project priority"
                      className="h-9"
                    >
                      {PROJECT_PRIORITY_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label} Priority
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <div className="w-40">
                    <SelectField
                      value={project.status === "active" ? "in_progress" : project.status}
                      disabled={updatingStatus}
                      onChange={(e) => handleStatusChange(e.target.value)}
                      aria-label="Project status"
                      className="h-9"
                    >
                      {PROJECT_STATUS_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                </>
              )}

              <Dialog open={progressDialogOpen} onOpenChange={setProgressDialogOpen}>
                <DialogTrigger asChild>
                  <Button className="gap-1.5 bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-white shadow-sm hover:opacity-95">
                    <Plus className="h-4 w-4" />
                    Log Daily Progress
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                  <DialogHeader>
                    <DialogTitle>Submit Daily Progress Report</DialogTitle>
                    <DialogDescription>
                      Entries are append-only and permanently preserved in this project&apos;s timeline history.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleProgressSubmit} className="space-y-3.5">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="dp-date">Date</Label>
                        <Input
                          id="dp-date"
                          type="date"
                          value={progressDate}
                          onChange={(e) => setProgressDate(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="dp-pct">Overall Progress (%)</Label>
                        <Input
                          id="dp-pct"
                          type="number"
                          min={0}
                          max={100}
                          value={progressPercent}
                          onChange={(e) => setProgressPercent(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="dp-work">Work Completed Today</Label>
                      <Textarea
                        id="dp-work"
                        rows={3}
                        placeholder="Summarize completed deliverables, milestones reached, or code shipped..."
                        value={workCompleted}
                        onChange={(e) => setWorkCompleted(e.target.value)}
                        required
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="space-y-1">
                        <Label htmlFor="dp-done">Done</Label>
                        <Input
                          id="dp-done"
                          type="number"
                          min={0}
                          value={tasksCompletedCount}
                          onChange={(e) => setTasksCompletedCount(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="dp-wip">In Progress</Label>
                        <Input
                          id="dp-wip"
                          type="number"
                          min={0}
                          value={tasksInProgressCount}
                          onChange={(e) => setTasksInProgressCount(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="dp-pend">Pending</Label>
                        <Input
                          id="dp-pend"
                          type="number"
                          min={0}
                          value={tasksPendingCount}
                          onChange={(e) => setTasksPendingCount(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="dp-hours">Hours</Label>
                        <Input
                          id="dp-hours"
                          type="number"
                          step="0.5"
                          min={0}
                          max={24}
                          value={timeSpentHours}
                          onChange={(e) => setTimeSpentHours(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="dp-blockers">Issues / Blockers (optional)</Label>
                      <Textarea
                        id="dp-blockers"
                        rows={2}
                        placeholder="Any dependencies, risks, or delays holding progress..."
                        value={blockers}
                        onChange={(e) => setBlockers(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="dp-plan">Next Day&apos;s Plan (optional)</Label>
                      <Textarea
                        id="dp-plan"
                        rows={2}
                        placeholder="Top priorities for tomorrow..."
                        value={nextDayPlan}
                        onChange={(e) => setNextDayPlan(e.target.value)}
                      />
                    </div>
                    <DialogFooter>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setProgressDialogOpen(false)}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" disabled={progressSubmitting}>
                        {progressSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Save Progress
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </div>

          {/* Animated Completion Ring Widget */}
          <div className="flex shrink-0 items-center gap-5 rounded-2xl border border-border/80 bg-muted/35 p-4 backdrop-blur-sm">
            <AnimatedProgressRing
              value={ringPercent}
              size={112}
              strokeWidth={10}
              colorFrom={healthStyle.ringFrom}
              colorTo={healthStyle.ringTo}
              label={`${ringPercent}%`}
              sublabel="Done"
            />
            <div className="space-y-1.5 text-xs">
              <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold", healthStyle.pill)}>
                {prediction.healthLabel}
              </span>
              <p className="font-bold text-foreground">
                {prediction.completedTasks}/{prediction.totalTasks} tasks complete
              </p>
              <p className="text-muted-foreground">
                Pace: <strong className="text-foreground">{prediction.avgDailyCompletionRate}/day</strong>
              </p>
              <p className="text-muted-foreground">
                {isCompleted
                  ? `Finished ${project.actual_completed_at?.slice(0, 10) ?? ""}`
                  : prediction.predictedCompletionDate
                    ? `Forecast: ${prediction.predictedCompletionDate}`
                    : "Awaiting velocity"}
              </p>
            </div>
          </div>
        </div>
      </motion.section>

      {/* 8-Tab Cinematic Navigation */}
      <Tabs defaultValue="overview" className="space-y-5">
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview" className="gap-1.5">
            <LayoutGrid className="h-3.5 w-3.5" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="tasks" className="gap-1.5">
            <ListChecks className="h-3.5 w-3.5" />
            Tasks ({tasks.length})
          </TabsTrigger>
          <TabsTrigger value="timeline" className="gap-1.5">
            <Milestone className="h-3.5 w-3.5" />
            Timeline ({timelineEvents.length})
          </TabsTrigger>
          <TabsTrigger value="progress" className="gap-1.5">
            <TrendingUp className="h-3.5 w-3.5" />
            Daily Progress ({dailyProgress.length})
          </TabsTrigger>
          <TabsTrigger value="team" className="gap-1.5">
            <Users className="h-3.5 w-3.5" />
            Team ({roster.length})
          </TabsTrigger>
          <TabsTrigger value="meetings" className="gap-1.5">
            <Video className="h-3.5 w-3.5" />
            Meetings ({meetings.length})
          </TabsTrigger>
          <TabsTrigger value="files" className="gap-1.5">
            <Paperclip className="h-3.5 w-3.5" />
            Files ({files.length})
          </TabsTrigger>
          <TabsTrigger value="activity" className="gap-1.5">
            <History className="h-3.5 w-3.5" />
            Activity ({activities.length})
          </TabsTrigger>
        </TabsList>

        {/* 1. OVERVIEW TAB */}
        <TabsContent value="overview" className="space-y-6">
          {/* Intelligent Forecast Banner */}
          <div className={cn("rounded-2xl border p-4 shadow-sm", healthStyle.banner)}>
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex items-start gap-3">
                <div className={cn("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl", healthStyle.pill)}>
                  {healthStyle.icon}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider">
                      <Sparkles className="h-3.5 w-3.5" />
                      Intelligent Schedule Forecast
                    </span>
                    {prediction.varianceDays !== null && !isCompleted && (
                      <span className="text-xs font-semibold">
                        {prediction.varianceDays > 0
                          ? `+${prediction.varianceDays}d predicted delay`
                          : prediction.varianceDays < 0
                            ? `${Math.abs(prediction.varianceDays)}d ahead of deadline`
                            : "Right on target deadline"}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs opacity-90">
                    {prediction.warningMessage
                      ? prediction.warningMessage
                      : isCompleted
                        ? `All ${prediction.totalTasks} deliverables verified and completed on ${project.actual_completed_at ? formatISTDate(project.actual_completed_at) : "record"}.`
                        : prediction.totalTasks === 0
                          ? "Assign tasks to this project to activate live pace and completion-date predictions."
                          : `Calculated strictly from ${prediction.completedTasks}/${prediction.totalTasks} completed tasks at ${prediction.avgDailyCompletionRate} tasks/day.`}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-4 text-xs font-medium">
                <div>
                  <p className="opacity-70">Original Deadline</p>
                  <p className="text-sm font-bold tabular-nums">{project.due_date || "—"}</p>
                </div>
                <div className="h-8 w-px bg-current opacity-20" />
                <div>
                  <p className="opacity-70">
                    {isCompleted ? "Actual Completion" : "Predicted Completion"}
                  </p>
                  <p className="text-sm font-bold tabular-nums">
                    {isCompleted
                      ? project.actual_completed_at?.slice(0, 10) ?? "Completed"
                      : prediction.predictedCompletionDate ?? "Insufficient pace"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-muted-foreground">Actual vs. Expected</p>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="text-2xl font-extrabold tabular-nums text-foreground">
                    {ringPercent}%
                  </span>
                  <span className="text-xs font-medium text-muted-foreground">
                    Expected {prediction.expectedProgressPercent}%
                  </span>
                </div>
                <div className="mt-3 space-y-1.5">
                  <Progress value={ringPercent} className="h-2" />
                  <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-slate-400/70 dark:bg-slate-500"
                      style={{ width: `${prediction.expectedProgressPercent}%` }}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-muted-foreground">Task Summary</p>
                <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-foreground">
                  {prediction.completedTasks}
                  <span className="text-base font-medium text-muted-foreground">
                    /{prediction.totalTasks}
                  </span>
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  <strong className="text-blue-600 dark:text-sky-400">
                    {prediction.inProgressTasks}
                  </strong>{" "}
                  in progress ·{" "}
                  <strong className="text-amber-600 dark:text-amber-400">
                    {prediction.pendingTasks}
                  </strong>{" "}
                  pending
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-muted-foreground">Timeline Elapsed</p>
                <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-foreground">
                  {prediction.daysElapsed}d
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {prediction.daysRemaining === null
                    ? "No target deadline set"
                    : prediction.daysRemaining < 0
                      ? `${Math.abs(prediction.daysRemaining)} days past deadline`
                      : `${prediction.daysRemaining} days until deadline`}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-muted-foreground">Daily Velocity</p>
                <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-foreground">
                  {prediction.avgDailyCompletionRate}
                  <span className="ml-1 text-sm font-medium text-muted-foreground">tasks/day</span>
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {isCompleted
                    ? "Project finished"
                    : prediction.estimatedDaysToFinish !== null
                      ? `~${prediction.estimatedDaysToFinish} days remaining`
                      : "Complete tasks to compute pace"}
                </p>
              </CardContent>
            </Card>
          </div>

          {recentBlockers.length > 0 && !isCompleted && (
            <Card className="border-rose-200 bg-rose-50/50 dark:border-rose-900/50 dark:bg-rose-950/20">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm text-rose-800 dark:text-rose-200">
                  <AlertTriangle className="h-4 w-4" />
                  Active Blockers Reported in Daily Updates
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {recentBlockers.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-rose-200/70 bg-white/80 px-3 py-2 text-xs dark:border-rose-900/40 dark:bg-background/70"
                  >
                    <p className="text-foreground">{entry.blockers}</p>
                    <span className="shrink-0 font-mono text-[11px] text-rose-700 dark:text-rose-300">
                      {entry.progress_date} · {entry.author_name}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Assigned Employees & Creation Info */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Users className="h-4 w-4 text-[#2563EB]" />
                  Assigned Project Team ({roster.length})
                </CardTitle>
                <CardDescription>
                  Created by {ownerName || "Admin"} on {formatIST(project.created_at)} IST
                </CardDescription>
              </div>
              {canManageProjects && (
                <Button asChild size="sm" variant="outline">
                  <Link href={`/projects/${project.id}/edit`}>
                    <Pencil className="h-3.5 w-3.5" />
                    Manage Employees
                  </Link>
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {roster.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No employees assigned to this project yet.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {roster.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center gap-3 rounded-xl border border-border/80 bg-background/60 p-3"
                    >
                      <Avatar className="h-9 w-9 shrink-0">
                        <AvatarFallback className="text-xs font-bold">
                          {getInitials(m.full_name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {m.full_name}
                          </p>
                          {m.employee_code && (
                            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
                              {m.employee_code}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {m.email}
                        </p>
                        {(m.designation || m.departmentName) && (
                          <p className="truncate text-[11px] text-muted-foreground/90">
                            {[m.designation, m.departmentName].filter(Boolean).join(" · ")}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Overview Split: Milestones + Upcoming Deadlines */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Upcoming Milestones</CardTitle>
                <CardDescription>Key delivery gates &amp; checkpoints.</CardDescription>
              </CardHeader>
              <CardContent>
                {milestones.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">No milestones defined yet.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {milestones.slice(0, 5).map((m) => (
                      <li
                        key={m.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border/80 px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-foreground">{m.title}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {m.phase.toUpperCase()} · Due {m.due_date}
                          </p>
                        </div>
                        <Badge
                          variant={
                            m.status === "completed"
                              ? "success"
                              : m.status === "delayed"
                                ? "destructive"
                                : "secondary"
                          }
                          className="capitalize"
                        >
                          {m.status}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Upcoming Task Deadlines</CardTitle>
                <CardDescription>Open deliverables sorted by priority &amp; due date.</CardDescription>
              </CardHeader>
              <CardContent>
                {tasks.filter((t) => t.status !== "completed" && t.status !== "cancelled").length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">All project deliverables completed!</p>
                ) : (
                  <ul className="space-y-2.5">
                    {tasks
                      .filter((t) => t.status !== "completed" && t.status !== "cancelled")
                      .slice(0, 5)
                      .map((t) => (
                        <li key={t.id}>
                          <Link
                            href={`/tasks/${t.id}`}
                            className="flex items-center justify-between gap-3 rounded-xl border border-border/80 px-3 py-2.5 text-xs transition-colors hover:border-blue-500/45"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-foreground">{t.title}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {t.task_code} · {t.assignee_name || "Unassigned"}
                              </p>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] font-semibold text-muted-foreground">
                              {formatISTDate(t.deadline_at)}
                            </span>
                          </Link>
                        </li>
                      ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 2. TASKS TAB */}
        <TabsContent value="tasks">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-base">Project Tasks &amp; Deliverables</CardTitle>
                <CardDescription>
                  Completing all required non-cancelled tasks automatically marks this project COMPLETED (100%).
                </CardDescription>
              </div>
              <Link href="/tasks">
                <Button variant="outline" size="sm">
                  Open Task Board
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {tasks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 py-10 text-center text-sm text-muted-foreground">
                  No tasks assigned to this project yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                        <th className="pb-2.5 pr-4">Task</th>
                        <th className="pb-2.5 pr-4">Assignee</th>
                        <th className="pb-2.5 pr-4">Priority</th>
                        <th className="pb-2.5 pr-4">Status</th>
                        <th className="w-28 pb-2.5 pr-4">Progress</th>
                        <th className="pb-2.5 text-right">Deadline</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {tasks.map((t) => {
                        const pm = PRIORITY_META[t.priority];
                        const sm = STATUS_META[t.status];
                        const overdue = isTaskOverdue(t.deadline_at, t.status);
                        return (
                          <tr key={t.id} className="hover:bg-muted/30">
                            <td className="py-3 pr-4">
                              <Link href={`/tasks/${t.id}`} className="group block">
                                <span className="font-mono text-[11px] text-muted-foreground">
                                  {t.task_code}
                                </span>
                                <p className="font-medium text-foreground group-hover:text-blue-600 dark:group-hover:text-sky-400">
                                  {t.title}
                                </p>
                              </Link>
                            </td>
                            <td className="py-3 pr-4 text-xs text-muted-foreground">
                              {t.assignee_name || "Unassigned"}
                            </td>
                            <td className="py-3 pr-4">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]",
                                  pm.badgeClass
                                )}
                              >
                                <span className={cn("h-1.5 w-1.5 rounded-full", pm.dotClass)} />
                                {pm.label}
                              </span>
                            </td>
                            <td className="py-3 pr-4">
                              <span
                                className={cn(
                                  "inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium",
                                  sm.badgeClass
                                )}
                              >
                                {sm.label}
                              </span>
                            </td>
                            <td className="py-3 pr-4">
                              <div className="flex items-center gap-2">
                                <Progress value={t.progress_percent} className="h-1.5" />
                                <span className="w-7 text-right text-[10px] tabular-nums text-muted-foreground">
                                  {t.progress_percent}%
                                </span>
                              </div>
                            </td>
                            <td
                              className={cn(
                                "py-3 text-right text-xs tabular-nums",
                                overdue ? "font-semibold text-rose-600" : "text-muted-foreground"
                              )}
                            >
                              {formatISTDate(t.deadline_at)}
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
        </TabsContent>

        {/* 3. INTERACTIVE TIMELINE TAB (Vertical + Horizontal Layouts) */}
        <TabsContent value="timeline" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Interactive Project Timeline</CardTitle>
                <CardDescription>
                  Green: Completed · Blue: Ongoing · Orange: Upcoming · Red: Delayed / Blocked
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setTimelineLayout("vertical")}
                    className={cn(
                      "rounded-md px-2.5 py-1 transition-all",
                      timelineLayout === "vertical"
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground"
                    )}
                  >
                    Vertical
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimelineLayout("horizontal")}
                    className={cn(
                      "rounded-md px-2.5 py-1 transition-all",
                      timelineLayout === "horizontal"
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground"
                    )}
                  >
                    Horizontal
                  </button>
                </div>

                {canManageProjects && (
                  <Dialog open={milestoneOpen} onOpenChange={setMilestoneOpen}>
                    <DialogTrigger asChild>
                      <Button variant="outline" size="sm" className="gap-1.5">
                        <Plus className="h-3.5 w-3.5" />
                        Add Milestone
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md">
                      <DialogHeader>
                        <DialogTitle>Add Project Milestone</DialogTitle>
                        <DialogDescription>
                          Place a planning phase, delivery gate, or checkpoint on the timeline.
                        </DialogDescription>
                      </DialogHeader>
                      <form onSubmit={handleMilestoneCreate} className="space-y-3">
                        <div className="space-y-1.5">
                          <Label htmlFor="ms-title">Title</Label>
                          <Input
                            id="ms-title"
                            value={msTitle}
                            onChange={(e) => setMsTitle(e.target.value)}
                            placeholder="e.g., Phase 1 UAT Sign-off"
                            required
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="ms-desc">Description</Label>
                          <Textarea
                            id="ms-desc"
                            rows={2}
                            value={msDesc}
                            onChange={(e) => setMsDesc(e.target.value)}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <Label htmlFor="ms-phase">Phase</Label>
                            <SelectField
                              id="ms-phase"
                              value={msPhase}
                              onChange={(e) => setMsPhase(e.target.value as typeof msPhase)}
                            >
                              <option value="planning">Planning</option>
                              <option value="milestone">Milestone</option>
                              <option value="delivery">Delivery</option>
                              <option value="meeting">Meeting</option>
                            </SelectField>
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="ms-status">Status</Label>
                            <SelectField
                              id="ms-status"
                              value={msStatus}
                              onChange={(e) => setMsStatus(e.target.value as typeof msStatus)}
                            >
                              <option value="upcoming">Upcoming</option>
                              <option value="ongoing">Ongoing</option>
                              <option value="completed">Completed</option>
                              <option value="delayed">Delayed</option>
                            </SelectField>
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="ms-date">Due Date</Label>
                          <Input
                            id="ms-date"
                            type="date"
                            value={msDueDate}
                            onChange={(e) => setMsDueDate(e.target.value)}
                            required
                          />
                        </div>
                        <DialogFooter>
                          <Button type="button" variant="outline" onClick={() => setMilestoneOpen(false)}>
                            Cancel
                          </Button>
                          <Button type="submit" disabled={milestoneSubmitting}>
                            {milestoneSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Save Milestone
                          </Button>
                        </DialogFooter>
                      </form>
                    </DialogContent>
                  </Dialog>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              {/* Clickable day selector */}
              <div className="flex flex-wrap items-center gap-1.5 pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedTimelineDate("all")}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                    selectedTimelineDate === "all"
                      ? "bg-[#2563EB] text-white"
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  )}
                >
                  Full Journey ({timelineEvents.length})
                </button>
                {timelineDates.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelectedTimelineDate(d)}
                    className={cn(
                      "rounded-full px-2.5 py-1 font-mono text-[11px] font-medium transition-colors",
                      selectedTimelineDate === d
                        ? "bg-[#0B1120] text-white dark:bg-[#38BDF8] dark:text-[#070B14]"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                    )}
                  >
                    {d}
                  </button>
                ))}
              </div>

              {timelineLayout === "horizontal" ? (
                <div className="overflow-x-auto pb-4">
                  <div className="relative flex min-w-max items-stretch gap-4 pt-6 before:absolute before:left-4 before:right-4 before:top-3 before:h-0.5 before:bg-gradient-to-r before:from-blue-500 before:via-violet-500 before:to-cyan-500">
                    {visibleTimelineEvents.map((ev) => {
                      const style = TIMELINE_TONE_CLASSES[ev.tone];
                      return (
                        <div key={ev.id} className="relative w-64 shrink-0 pt-2">
                          <span
                            className={cn(
                              "absolute -top-[18px] left-6 h-4 w-4 rounded-full border-2 border-background ring-4",
                              style.dot,
                              style.ring
                            )}
                          />
                          <div
                            className={cn(
                              "flex h-full flex-col justify-between rounded-2xl border border-border/80 border-l-4 bg-card p-3.5 shadow-sm",
                              style.border
                            )}
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[10px] font-bold text-muted-foreground">
                                  {ev.date}
                                </span>
                                <span className={cn("rounded-full px-2 py-0.5 text-[9px] font-bold", style.badge)}>
                                  {ev.category}
                                </span>
                              </div>
                              <p className="text-xs font-bold text-foreground">{ev.title}</p>
                              {ev.subtitle && (
                                <p className="line-clamp-2 text-[11px] text-muted-foreground">
                                  {ev.subtitle}
                                </p>
                              )}
                            </div>
                            {ev.meta && (
                              <p className="mt-2 border-t border-border/60 pt-1.5 text-[10px] text-muted-foreground">
                                {ev.meta}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="relative space-y-4 pl-6 before:absolute before:bottom-2 before:left-[9px] before:top-2 before:w-0.5 before:bg-gradient-to-b before:from-blue-500/70 before:via-violet-500/50 before:to-border">
                  {visibleTimelineEvents.map((ev, idx) => {
                    const style = TIMELINE_TONE_CLASSES[ev.tone];
                    return (
                      <motion.div
                        key={ev.id}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.22, delay: Math.min(idx * 0.03, 0.25) }}
                        className="relative"
                      >
                        <span
                          className={cn(
                            "absolute -left-6 top-3 h-5 w-5 rounded-full border-2 border-background ring-4",
                            style.dot,
                            style.ring
                          )}
                        />
                        <div
                          className={cn(
                            "rounded-2xl border border-border/80 border-l-4 bg-card p-3.5 shadow-sm transition-shadow hover:shadow-card",
                            style.border
                          )}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                                  {ev.date}
                                </span>
                                <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", style.badge)}>
                                  {ev.category} · {style.label}
                                </span>
                              </div>
                              <p className="text-sm font-semibold text-foreground">
                                {ev.href ? (
                                  <Link href={ev.href} className="hover:text-blue-600 hover:underline dark:hover:text-sky-400">
                                    {ev.title}
                                  </Link>
                                ) : (
                                  ev.title
                                )}
                              </p>
                              {ev.subtitle && (
                                <p className="whitespace-pre-line text-xs text-muted-foreground">
                                  {ev.subtitle}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-col items-end gap-1.5">
                              {ev.meta && (
                                <span className="text-[11px] font-medium text-muted-foreground">
                                  {ev.meta}
                                </span>
                              )}
                              {ev.milestoneId && canManageProjects && (
                                <div className="w-32">
                                  <SelectField
                                    value={ev.milestoneStatus ?? "upcoming"}
                                    disabled={updatingMilestoneId === ev.milestoneId}
                                    onChange={(e) =>
                                      handleMilestoneStatus(
                                        ev.milestoneId!,
                                        e.target.value as ProjectMilestone["status"]
                                      )
                                    }
                                    className="h-7 text-[11px]"
                                    aria-label="Update milestone status"
                                  >
                                    <option value="upcoming">Upcoming</option>
                                    <option value="ongoing">Ongoing</option>
                                    <option value="completed">Completed</option>
                                    <option value="delayed">Delayed</option>
                                  </SelectField>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. DAILY PROGRESS TAB (Daily / Weekly / Monthly Heatmap / Timeline Views) */}
        <TabsContent value="progress" className="space-y-6">
          {/* View Mode Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card p-3">
            <p className="text-xs font-semibold text-muted-foreground">
              Daily Progress Visualization Mode
            </p>
            <div className="inline-flex flex-wrap rounded-xl border border-border bg-muted/50 p-1 text-xs font-semibold">
              {(
                [
                  { id: "daily", label: "Daily View" },
                  { id: "weekly", label: "Weekly View (7d)" },
                  { id: "monthly", label: "Monthly Heatmap" },
                  { id: "timeline", label: "Timeline View" },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setProgressView(v.id)}
                  className={cn(
                    "rounded-lg px-3 py-1 transition-all",
                    progressView === v.id
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Today&apos;s Progress
                </p>
                <p className="mt-1 text-2xl font-extrabold text-blue-600 dark:text-sky-400">
                  {todayEntry ? `${todayEntry.progress_percent}%` : "No update"}
                </p>
                <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                  {todayEntry ? todayEntry.work_completed : `IST Date: ${todayIST}`}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Yesterday&apos;s Progress
                </p>
                <p className="mt-1 text-2xl font-extrabold text-foreground">
                  {yesterdayEntry ? `${yesterdayEntry.progress_percent}%` : "No update"}
                </p>
                <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                  {yesterdayEntry ? yesterdayEntry.work_completed : `IST Date: ${yesterdayIST}`}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Total Hours Logged
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-foreground">
                  {dailyProgress
                    .reduce((acc, row) => acc + Number(row.time_spent_hours || 0), 0)
                    .toFixed(1)}
                  h
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Across {dailyProgress.length} immutable entries
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Pending Workload
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-amber-600 dark:text-amber-400">
                  {prediction.totalTasks - prediction.completedTasks}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {prediction.completedTasks} completed overall
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Monthly 35-Day Productivity Heatmap */}
          {progressView === "monthly" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">35-Day Productivity Heatmap</CardTitle>
                <CardDescription>
                  Click any square with activity to filter daily progress logs for that date.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-7 gap-2 sm:grid-cols-12">
                  {heatmapDays.map((day) => {
                    const bg =
                      day.count === 0
                        ? "bg-muted/70 text-muted-foreground"
                        : day.count === 1
                          ? "bg-blue-500/35 text-blue-950 dark:text-white"
                          : day.count === 2
                            ? "bg-blue-500/70 text-white"
                            : "bg-[#2563EB] text-white shadow-sm";
                    return (
                      <button
                        key={day.iso}
                        type="button"
                        onClick={() => setSelectedProgressDate(day.iso)}
                        title={`${day.iso}: ${day.count} update/completion(s)`}
                        className={cn(
                          "flex flex-col items-center justify-center rounded-lg border border-border/50 py-2 text-[10px] font-bold transition-transform hover:scale-105",
                          bg,
                          selectedProgressDate === day.iso && "ring-2 ring-[#FF5800]"
                        )}
                      >
                        <span>{day.label}</span>
                        <span className="text-[9px] opacity-80">{day.count}</span>
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Charts: Trend + Team Contribution */}
          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Daily Progress Trend</CardTitle>
                <CardDescription>
                  Real day-by-day completion percentage and hours logged.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {progressChartData.length === 0 ? (
                  <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 text-center">
                    <Activity className="h-7 w-7 text-muted-foreground/60" />
                    <p className="mt-2 text-sm font-medium">No daily progress trend yet</p>
                  </div>
                ) : (
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={progressChartData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                        <defs>
                          <linearGradient id="projProgressGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#2563EB" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#2563EB" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis yAxisId="left" domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                        <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} unit="h" />
                        <Tooltip
                          contentStyle={{
                            borderRadius: "12px",
                            border: "1px solid hsl(var(--border))",
                            background: "hsl(var(--card))",
                            fontSize: "12px",
                          }}
                        />
                        <Bar yAxisId="right" dataKey="hours" name="Hours" fill="#06B6D4" radius={[6, 6, 0, 0]} maxBarSize={26} />
                        <Area
                          yAxisId="left"
                          type="monotone"
                          dataKey="progress"
                          name="Progress %"
                          stroke="#2563EB"
                          strokeWidth={2.5}
                          fill="url(#projProgressGrad)"
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Team Contribution Breakdown</CardTitle>
                <CardDescription>
                  Logged hours &amp; daily updates submitted per contributor.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {contributionData.length === 0 ? (
                  <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 text-center">
                    <Users className="h-7 w-7 text-muted-foreground/60" />
                    <p className="mt-2 text-sm font-medium">No contributor hours yet</p>
                  </div>
                ) : (
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={contributionData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip
                          contentStyle={{
                            borderRadius: "12px",
                            border: "1px solid hsl(var(--border))",
                            background: "hsl(var(--card))",
                            fontSize: "12px",
                          }}
                        />
                        <Bar dataKey="hours" name="Hours Logged" fill="#7C3AED" radius={[6, 6, 0, 0]} maxBarSize={32} />
                        <Bar dataKey="entries" name="Updates" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={32} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Immutable Chronological History */}
          <Card>
            <CardHeader className="space-y-3">
              <div>
                <CardTitle className="text-base">Chronological Daily Progress History</CardTitle>
                <CardDescription>
                  Click any date pill below to inspect exact work completed on that day. Records are never overwritten.
                </CardDescription>
              </div>
              {uniqueProgressDates.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedProgressDate("all")}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                      selectedProgressDate === "all"
                        ? "bg-[#2563EB] text-white"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                    )}
                  >
                    All Dates ({sortedProgressDesc.length})
                  </button>
                  {uniqueProgressDates.map((date) => (
                    <button
                      key={date}
                      type="button"
                      onClick={() => setSelectedProgressDate(date)}
                      className={cn(
                        "rounded-full px-3 py-1 font-mono text-xs font-medium transition-colors",
                        selectedProgressDate === date
                          ? "bg-[#0B1120] text-white dark:bg-[#38BDF8] dark:text-[#070B14]"
                          : "bg-muted text-muted-foreground hover:bg-muted/80"
                      )}
                    >
                      {date}
                    </button>
                  ))}
                </div>
              )}
            </CardHeader>
            <CardContent>
              {filteredProgressHistory.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 py-10 text-center text-sm text-muted-foreground">
                  No progress entries recorded for this selection.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredProgressHistory.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm transition-colors hover:border-blue-500/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-blue-500/10 px-2 py-0.5 font-mono text-xs font-bold text-blue-600 dark:text-sky-400">
                            {entry.progress_date}
                          </span>
                          <span className="text-sm font-semibold text-foreground">
                            {entry.author_name}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock className="h-3 w-3" /> {entry.time_spent_hours}h
                          </span>
                        </div>
                        <Badge variant="secondary" className="font-bold tabular-nums">
                          {entry.progress_percent}% Complete
                        </Badge>
                      </div>

                      <div className="mt-3 space-y-2.5 text-sm">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                            Work Completed
                          </p>
                          <p className="mt-0.5 whitespace-pre-line text-foreground">
                            {entry.work_completed}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-3 text-xs">
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            Completed: {entry.tasks_completed_count}
                          </span>
                          <span className="rounded-full bg-blue-100 px-2.5 py-0.5 font-medium text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                            In Progress: {entry.tasks_in_progress_count}
                          </span>
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            Pending: {entry.tasks_pending_count}
                          </span>
                        </div>

                        {entry.blockers && (
                          <div className="rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
                            <strong>Blockers:</strong> {entry.blockers}
                          </div>
                        )}

                        {entry.next_day_plan && (
                          <div className="rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                            <strong className="text-foreground">Next Day&apos;s Plan:</strong>{" "}
                            {entry.next_day_plan}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. TEAM TAB */}
        <TabsContent value="team">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-base">
                  Assigned Employees ({roster.length})
                </CardTitle>
                <CardDescription>
                  {team
                    ? `Team Workspace: ${team.name} · Created by ${ownerName || "Admin"}`
                    : `Employees assigned to this project · Created by ${ownerName || "Admin"}`}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                {canManageProjects && (
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/projects/${project.id}/edit`}>
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Team
                    </Link>
                  </Button>
                )}
                {team && (
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/team/${team.id}`}>Open Team Workspace</Link>
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {roster.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No employees assigned to this project yet.
                </p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {roster.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-start gap-3 rounded-2xl border border-border/80 bg-card p-3.5"
                    >
                      <Avatar className="h-10 w-10 shrink-0">
                        <AvatarFallback>{getInitials(m.full_name)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold">{m.full_name}</p>
                          <Badge
                            variant={m.teamRole === "leader" ? "orange" : "secondary"}
                            className="capitalize text-[10px]"
                          >
                            {m.teamRole}
                          </Badge>
                        </div>
                        {m.employee_code && (
                          <p className="font-mono text-[10px] font-semibold text-muted-foreground">
                            {m.employee_code}
                          </p>
                        )}
                        <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                        {(m.designation || m.departmentName) && (
                          <p className="truncate text-xs text-muted-foreground">
                            {[m.designation, m.departmentName].filter(Boolean).join(" · ")}
                          </p>
                        )}
                        <div className="flex items-center justify-between pt-1 text-[11px]">
                          <span className="font-medium text-blue-600 dark:text-sky-400">
                            {m.openTaskCount} active task{m.openTaskCount === 1 ? "" : "s"}
                          </span>
                          {m.assignedAt && (
                            <span className="text-muted-foreground">
                              Assigned {formatISTDate(m.assignedAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 6. MEETINGS TAB */}
        <TabsContent value="meetings">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-base">Project Meetings</CardTitle>
                <CardDescription>
                  Calls linked to {project.name} with prominent Meeting IDs and join buttons.
                </CardDescription>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href="/meetings">Open Meetings Hub</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {meetings.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No meetings linked to this project yet.
                </p>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {meetings.map((mtg) => {
                    const gen = MEETING_GENERATORS[mtg.provider];
                    const mId = extractMeetingId(mtg.meeting_url, mtg.provider, mtg.external_meeting_id);
                    return (
                      <div key={mtg.id} className="space-y-3 rounded-2xl border border-border/80 bg-card p-4">
                        <div className="flex items-start justify-between gap-2">
                          <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold", gen.badgeClass)}>
                            {gen.label}
                          </span>
                          <Badge variant={mtg.status === "cancelled" ? "destructive" : "secondary"} className="capitalize">
                            {mtg.status}
                          </Badge>
                        </div>
                        <div>
                          <p className="font-bold text-foreground">{mtg.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatIST(mtg.start_at, "dd MMM yyyy, hh:mm a")} – {formatIST(mtg.end_at, "hh:mm a")} IST
                          </p>
                        </div>
                        {mId && (
                          <div className="flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2 text-xs">
                            <span className="font-mono font-bold">ID: {mId}</span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(mId, "Meeting ID")}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline"
                            >
                              <Copy className="h-3 w-3" /> Copy ID
                            </button>
                          </div>
                        )}
                        {mtg.meeting_url && mtg.status !== "cancelled" && (
                          <Button asChild size="sm" className="w-full">
                            <a href={mtg.meeting_url} target="_blank" rel="noreferrer">
                              Join Meeting <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 7. FILES TAB */}
        <TabsContent value="files">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-base">Project Files &amp; Attachments</CardTitle>
                <CardDescription>
                  Deliverables uploaded across tasks inside this project.
                </CardDescription>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href="/comments">Files Hub</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {files.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 py-10 text-center text-sm text-muted-foreground">
                  No task attachments uploaded for this project yet.
                </div>
              ) : (
                <div className="divide-y divide-border/70">
                  {files.map((f) => (
                    <div key={f.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-sky-400">
                          <FileText className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-foreground">{f.fileName}</p>
                          <p className="text-xs text-muted-foreground">
                            {f.taskCode} · {Math.max(1, Math.round(f.fileSize / 1024))} KB · by {f.uploadedBy}
                          </p>
                        </div>
                      </div>
                      <Link
                        href={`/tasks/${f.taskId}`}
                        className="shrink-0 text-xs font-semibold text-blue-600 hover:underline dark:text-sky-400"
                      >
                        Open Task
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 8. ACTIVITY TAB */}
        <TabsContent value="activity">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Project Activity &amp; Audit History</CardTitle>
              <CardDescription>
                Automatic log of creations, status changes, daily updates, and milestones.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {activities.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 py-10 text-center text-sm text-muted-foreground">
                  No project activities recorded yet.
                </div>
              ) : (
                <ul className="space-y-3">
                  {activities.map((act) => (
                    <li
                      key={act.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-500/10 text-blue-600 dark:text-sky-400">
                          {act.action.includes("meeting") ? (
                            <Video className="h-3.5 w-3.5" />
                          ) : (
                            <Activity className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <div>
                          <p className="font-medium text-foreground">
                            {formatActivityLabel(act.action, act.details)}
                          </p>
                          <p className="text-xs text-muted-foreground">by {act.actor_name}</p>
                        </div>
                      </div>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {formatIST(act.created_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
