"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from "date-fns";
import {
  AlertTriangle,
  Bell,
  Calendar as CalendarIcon,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ClockAlert,
  Copy,
  ExternalLink,
  GanttChart,
  Loader2,
  Plus,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { createReminderAction } from "@/app/actions/tasks";
import { MEETING_GENERATORS } from "@/lib/meetings";
import { extractMeetingId } from "@/lib/project-intelligence";
import { formatIST, toISTIsoDate } from "@/lib/timezone";
import { cn, PRIORITY_META, STATUS_META } from "@/lib/utils";
import type { FollowUp, Meeting, Profile, Project, ReminderType, Task } from "@/types/database";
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
import { Label } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { SelectField } from "@/components/ui/select-field";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/page-header";
import { ScheduleMeetingDialog } from "@/components/meetings/schedule-meeting-dialog";
import { DeadlinesClient, type ExtensionRow } from "@/components/deadlines/deadlines-client";

interface CalendarClientProps {
  tasks: Pick<
    Task,
    "id" | "task_code" | "title" | "deadline_at" | "priority" | "status" | "progress_percent"
  >[];
  followUps: Pick<FollowUp, "id" | "follow_up_at" | "instructions" | "status">[];
  meetings: Pick<
    Meeting,
    "id" | "title" | "provider" | "meeting_url" | "external_meeting_id" | "start_at" | "end_at" | "status"
  >[];
  overdueTasks?: Pick<
    Task,
    "id" | "task_code" | "title" | "priority" | "status" | "deadline_at"
  >[];
  approachingTasks?: Pick<
    Task,
    "id" | "task_code" | "title" | "priority" | "status" | "deadline_at"
  >[];
  extensionRequests?: ExtensionRow[];
  canApproveExtensions?: boolean;
  initialTab?: "month" | "week" | "deadlines" | "timeline";
  teamMembers: Pick<Profile, "id" | "full_name" | "role">[];
  projects: Pick<Project, "id" | "code" | "name">[];
  currentUserId: string;
  canManageMeetings: boolean;
  busyNowUserIds: string[];
}

type TypeFilter = "all" | "tasks" | "meetings" | "followups";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function CalendarClient({
  tasks,
  followUps,
  meetings,
  overdueTasks = [],
  approachingTasks = [],
  extensionRequests = [],
  canApproveExtensions = false,
  initialTab = "month",
  teamMembers,
  projects,
  currentUserId,
  canManageMeetings,
  busyNowUserIds,
}: CalendarClientProps) {
  const router = useRouter();
  const [cursor, setCursor] = React.useState(() => new Date());
  const todayKey = toISTIsoDate(new Date());
  const [selectedDay, setSelectedDay] = React.useState<string>(todayKey);
  const [typeFilter, setTypeFilter] = React.useState<TypeFilter>("all");
  const [activeTab, setActiveTab] = React.useState<"month" | "week" | "deadlines" | "timeline">(
    initialTab
  );

  React.useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const [meetingModalOpen, setMeetingModalOpen] = React.useState(false);
  const [meetingModalDate, setMeetingModalDate] = React.useState(todayKey);

  const [remOpen, setRemOpen] = React.useState(false);
  const [remTaskId, setRemTaskId] = React.useState(tasks[0]?.id ?? "");
  const [remType, setRemType] = React.useState<ReminderType>("1_day_before");
  const [remChannel, setRemChannel] = React.useState<"in_app" | "email" | "both">("both");
  const [savingRem, setSavingRem] = React.useState(false);

  const monthStart = startOfMonth(cursor);
  const monthEnd = endOfMonth(cursor);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });

  const weekStart = startOfWeek(cursor, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(cursor, { weekStartsOn: 1 });
  const weekDays = eachDayOfInterval({ start: weekStart, end: weekEnd });
  const currentMonthPrefix = format(cursor, "yyyy-MM");

  const showTasks = typeFilter === "all" || typeFilter === "tasks";
  const showMeetings = typeFilter === "all" || typeFilter === "meetings";
  const showFollowUps = typeFilter === "all" || typeFilter === "followups";

  const tasksByDay = React.useMemo(() => {
    const map = new Map<string, typeof tasks>();
    for (const task of tasks) {
      if (!task.deadline_at) continue;
      const key = toISTIsoDate(new Date(task.deadline_at));
      const existing = map.get(key) ?? [];
      existing.push(task);
      map.set(key, existing);
    }
    return map;
  }, [tasks]);

  const meetingsByDay = React.useMemo(() => {
    const map = new Map<string, typeof meetings>();
    for (const m of meetings) {
      if (m.status === "cancelled") continue;
      const key = toISTIsoDate(new Date(m.start_at));
      const existing = map.get(key) ?? [];
      existing.push(m);
      map.set(key, existing);
    }
    return map;
  }, [meetings]);

  const followUpsByDay = React.useMemo(() => {
    const map = new Map<string, typeof followUps>();
    for (const fu of followUps) {
      const key = toISTIsoDate(new Date(fu.follow_up_at));
      const existing = map.get(key) ?? [];
      existing.push(fu);
      map.set(key, existing);
    }
    return map;
  }, [followUps]);

  const monthTasks = tasks.filter(
    (t) => t.deadline_at && toISTIsoDate(new Date(t.deadline_at)).startsWith(currentMonthPrefix)
  );
  const monthCompletedTasks = monthTasks.filter((t) => t.status === "completed").length;
  const monthMeetings = meetings.filter(
    (m) => m.status !== "cancelled" && toISTIsoDate(new Date(m.start_at)).startsWith(currentMonthPrefix)
  );
  const monthFollowUps = followUps.filter((f) =>
    toISTIsoDate(new Date(f.follow_up_at)).startsWith(currentMonthPrefix)
  );
  const urgentOpenCount = tasks.filter(
    (t) => t.priority === "urgent" && t.status !== "completed" && t.status !== "cancelled"
  ).length;

  const timelineGroups = React.useMemo(() => {
    type TimelineItem = {
      id: string;
      dateKey: string;
      kind: "task" | "meeting" | "followup";
      timestamp: number;
      title: string;
      subtitle: string;
      href: string;
      color: string;
      badge: string;
      progress?: number;
      externalUrl?: string | null;
      meetingId?: string | null;
    };

    const items: TimelineItem[] = [];

    if (showTasks) {
      for (const t of tasks) {
        if (!t.deadline_at) continue;
        const meta = PRIORITY_META[t.priority];
        items.push({
          id: `t-${t.id}`,
          dateKey: toISTIsoDate(new Date(t.deadline_at)),
          kind: "task",
          timestamp: new Date(t.deadline_at).getTime(),
          title: `${t.task_code} · ${t.title}`,
          subtitle: `${formatIST(t.deadline_at, "hh:mm a")} IST · ${STATUS_META[t.status].label}`,
          href: `/tasks/${t.id}`,
          color: meta.color,
          badge: `${meta.label} Task`,
          progress: t.progress_percent,
        });
      }
    }

    if (showMeetings) {
      for (const m of meetings) {
        if (m.status === "cancelled") continue;
        const gen = MEETING_GENERATORS[m.provider];
        const mId = extractMeetingId(m.meeting_url, m.provider, m.external_meeting_id);
        items.push({
          id: `m-${m.id}`,
          dateKey: toISTIsoDate(new Date(m.start_at)),
          kind: "meeting",
          timestamp: new Date(m.start_at).getTime(),
          title: m.title,
          subtitle: `${formatIST(m.start_at, "hh:mm a")} – ${formatIST(m.end_at, "hh:mm a")} IST`,
          href: "/meetings",
          color: gen.color,
          badge: gen.label,
          externalUrl: m.meeting_url,
          meetingId: mId,
        });
      }
    }

    if (showFollowUps) {
      for (const fu of followUps) {
        items.push({
          id: `f-${fu.id}`,
          dateKey: toISTIsoDate(new Date(fu.follow_up_at)),
          kind: "followup",
          timestamp: new Date(fu.follow_up_at).getTime(),
          title: fu.instructions,
          subtitle: `${formatIST(fu.follow_up_at, "hh:mm a")} IST · Follow-up`,
          href: "/follow-ups",
          color: "#D97706",
          badge: `Follow-up (${fu.status})`,
        });
      }
    }

    items.sort((a, b) => a.timestamp - b.timestamp);

    const groups: { dateKey: string; items: TimelineItem[] }[] = [];
    for (const item of items) {
      const last = groups[groups.length - 1];
      if (!last || last.dateKey !== item.dateKey) {
        groups.push({ dateKey: item.dateKey, items: [item] });
      } else {
        last.items.push(item);
      }
    }
    return groups;
  }, [tasks, meetings, followUps, showTasks, showMeetings, showFollowUps]);

  const totalTimelineCount = timelineGroups.reduce((acc, g) => acc + g.items.length, 0);

  async function handleCopy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied.`);
    } catch {
      toast.error("Unable to copy to clipboard.");
    }
  }

  function openScheduleForDay(dayKey: string) {
    setMeetingModalDate(dayKey);
    setMeetingModalOpen(true);
  }

  async function handleSaveReminder(e: React.FormEvent) {
    e.preventDefault();
    if (!remTaskId) {
      toast.error("Select a task with a deadline.");
      return;
    }
    setSavingRem(true);
    const res = await createReminderAction({
      taskId: remTaskId,
      reminderType: remType,
      channel: remChannel,
    });
    setSavingRem(false);
    if (!res.ok) {
      toast.error(res.message || "Could not create reminder.");
      return;
    }
    toast.success("Reminder scheduled.");
    setRemOpen(false);
    router.refresh();
  }

  const selTasks = showTasks ? tasksByDay.get(selectedDay) ?? [] : [];
  const selMeetings = showMeetings ? meetingsByDay.get(selectedDay) ?? [] : [];
  const selFollowUps = showFollowUps ? followUpsByDay.get(selectedDay) ?? [] : [];
  const selTotal = selTasks.length + selMeetings.length + selFollowUps.length;

  const selectedDayDateObj = new Date(`${selectedDay}T09:00:00+05:30`);
  const selectedDayLabel = Number.isNaN(selectedDayDateObj.getTime())
    ? selectedDay
    : format(selectedDayDateObj, "EEEE, dd MMM yyyy");

  function renderDayAgendaPanel() {
    return (
      <Card className="flex flex-col xl:col-span-4 2xl:col-span-3">
        <CardHeader className="border-b border-border pb-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-sm font-semibold">{selectedDayLabel}</CardTitle>
                {selectedDay === todayKey && <Badge variant="orange">Today</Badge>}
              </div>
              <CardDescription className="mt-0.5 text-xs">
                {selTotal} scheduled item{selTotal === 1 ? "" : "s"} (IST)
              </CardDescription>
            </div>
          </div>

          {canManageMeetings && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => openScheduleForDay(selectedDay)}
              className="mt-2.5 w-full"
            >
              <CalendarPlus className="h-3.5 w-3.5 text-[#FF5800]" />
              Schedule Meeting on {selectedDay}
            </Button>
          )}
        </CardHeader>

        <CardContent className="flex-1 space-y-2.5 overflow-y-auto p-4 text-xs">
          {selTotal === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 py-10 text-center">
              <CalendarIcon className="h-6 w-6 text-muted-foreground/50" />
              <p className="mt-2 font-medium text-foreground">Clear day</p>
              <p className="mt-0.5 max-w-[200px] text-[11px] text-muted-foreground">
                No tasks, meetings, or follow-ups scheduled for this date.
              </p>
            </div>
          ) : (
            <>
              {selMeetings.map((m) => {
                const gen = MEETING_GENERATORS[m.provider];
                const mId = extractMeetingId(m.meeting_url, m.provider, m.external_meeting_id);
                return (
                  <div
                    key={m.id}
                    className="space-y-2 rounded-lg border border-border bg-card p-3"
                    style={{ borderLeft: `3px solid ${gen.color}` }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-foreground">{m.title}</p>
                      <span
                        className={cn(
                          "shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-medium",
                          gen.badgeClass
                        )}
                      >
                        {gen.shortLabel}
                      </span>
                    </div>
                    <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Clock className="h-3 w-3 text-[#FF5800]" />
                      {formatIST(m.start_at, "hh:mm a")} – {formatIST(m.end_at, "hh:mm a")} IST
                    </p>
                    {mId && (
                      <div className="flex items-center justify-between rounded bg-muted/50 px-2 py-1">
                        <span className="font-mono text-[11px] font-medium text-foreground">
                          ID: {mId}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopy(mId, "Meeting ID")}
                          className="inline-flex items-center gap-1 text-[10px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          <Copy className="h-3 w-3" /> Copy
                        </button>
                      </div>
                    )}
                    {m.meeting_url && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <Button asChild size="xs" className="flex-1">
                          <a href={m.meeting_url} target="_blank" rel="noreferrer">
                            Join Call <ExternalLink className="h-3 w-3" />
                          </a>
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => void handleCopy(m.meeting_url!, "Meeting link")}
                        >
                          <Copy className="h-3 w-3" />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}

              {selTasks.map((t) => {
                const meta = PRIORITY_META[t.priority];
                return (
                  <Link
                    key={t.id}
                    href={`/tasks/${t.id}`}
                    className="block space-y-1.5 rounded-lg border border-border bg-card p-3 transition-colors hover:border-indigo-500/50"
                    style={{ borderLeft: `3px solid ${meta.color}` }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {t.task_code}
                      </span>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[10px] font-medium",
                          meta.badgeClass
                        )}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <p className="font-medium text-foreground">{t.title}</p>
                    <div className="flex items-center gap-2">
                      <Progress value={t.progress_percent} className="h-1.5" />
                      <span className="text-[10px] font-medium tabular-nums text-muted-foreground">
                        {t.progress_percent}%
                      </span>
                    </div>
                  </Link>
                );
              })}

              {selFollowUps.map((f) => (
                <Link
                  key={f.id}
                  href="/follow-ups"
                  className="block rounded-lg border border-amber-200 bg-amber-50/60 p-3 transition-colors hover:border-amber-400 dark:border-amber-800/60 dark:bg-amber-950/30"
                >
                  <p className="font-medium text-amber-900 dark:text-amber-200">
                    {f.instructions}
                  </p>
                  <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                    {formatIST(f.follow_up_at, "hh:mm a")} IST · Follow-up
                  </p>
                </Link>
              ))}
            </>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Calendar & Deadlines"
        description="Unified IST schedule combining task deadlines, overdue tracking, extension requests, meetings, and follow-ups."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <a href="https://meet.google.com/new" target="_blank" rel="noreferrer">
                <Video className="h-3.5 w-3.5 text-emerald-600" />
                Generate GMeet
              </a>
            </Button>

            {canManageMeetings && (
              <Button size="sm" variant="outline" onClick={() => openScheduleForDay(selectedDay)}>
                <Plus className="h-3.5 w-3.5 text-[#FF5800]" />
                Schedule Meeting
              </Button>
            )}

            <Dialog open={remOpen} onOpenChange={setRemOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Bell className="h-3.5 w-3.5" />
                  Set Reminder
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Schedule Automated Reminder</DialogTitle>
                  <DialogDescription>
                    Send timed alerts in-app and via email before a task deadline.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSaveReminder} className="space-y-4">
                  <div className="space-y-1">
                    <Label htmlFor="rem-task">Task</Label>
                    <SelectField id="rem-task" value={remTaskId} onChange={(e) => setRemTaskId(e.target.value)}>
                      {tasks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.task_code} — {t.title}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rem-type">When</Label>
                    <SelectField id="rem-type" value={remType} onChange={(e) => setRemType(e.target.value as ReminderType)}>
                      <option value="on_deadline">On deadline day (09:00 IST)</option>
                      <option value="1_day_before">1 day before</option>
                      <option value="2_days_before">2 days before</option>
                      <option value="3_days_before">3 days before</option>
                    </SelectField>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rem-ch">Channel</Label>
                    <SelectField
                      id="rem-ch"
                      value={remChannel}
                      onChange={(e) => setRemChannel(e.target.value as typeof remChannel)}
                    >
                      <option value="both">Both In-App &amp; Email</option>
                      <option value="in_app">In-App Only</option>
                      <option value="email">Email Only</option>
                    </SelectField>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setRemOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={savingRem}>
                      {savingRem && <Loader2 className="h-4 w-4 animate-spin" />}
                      Save Reminder
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        }
      />

      {canManageMeetings && (
        <ScheduleMeetingDialog
          teamMembers={teamMembers}
          projects={projects}
          currentUserId={currentUserId}
          busyNowUserIds={busyNowUserIds}
          initialDate={meetingModalDate}
          open={meetingModalOpen}
          onOpenChange={setMeetingModalOpen}
          trigger={null}
        />
      )}

      {/* Clean Summary KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-center justify-between rounded-xl border border-border bg-card p-3.5">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Tasks ({format(cursor, "MMM")})
            </p>
            <p className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">
              {monthTasks.length}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {monthCompletedTasks} completed this month
            </p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FFF2EA] text-[#FF5800] dark:bg-[#FF5800]/15">
            <CheckCircle2 className="h-4 w-4" />
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border bg-card p-3.5">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Meetings ({format(cursor, "MMM")})
            </p>
            <p className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">
              {monthMeetings.length}
            </p>
            <p className="text-[11px] text-muted-foreground">Google Meet, Zoom &amp; Teams</p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
            <Video className="h-4 w-4" />
          </span>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab("deadlines")}
          className="flex items-center justify-between rounded-xl border border-border bg-card p-3.5 text-left transition-colors hover:border-[#FF5800]/50"
        >
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Due Within 48h
            </p>
            <p className="mt-0.5 text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {approachingTasks.length}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {monthFollowUps.length} open follow-ups ({format(cursor, "MMM")})
            </p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
            <CalendarClock className="h-4 w-4" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("deadlines")}
          className="flex items-center justify-between rounded-xl border border-border bg-card p-3.5 text-left transition-colors hover:border-rose-500/50"
        >
          <div>
            <p className="text-xs font-medium text-muted-foreground">Overdue Deadlines</p>
            <p className="mt-0.5 text-xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
              {overdueTasks.length}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {urgentOpenCount} urgent open tasks
            </p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
            <AlertTriangle className="h-4 w-4" />
          </span>
        </button>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as typeof activeTab)}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="flex-wrap">
            <TabsTrigger value="month" className="gap-1.5">
              <CalendarIcon className="h-3.5 w-3.5" />
              Month
            </TabsTrigger>
            <TabsTrigger value="week" className="gap-1.5">
              <CalendarDays className="h-3.5 w-3.5" />
              Week
            </TabsTrigger>
            <TabsTrigger value="deadlines" className="gap-1.5">
              <ClockAlert className="h-3.5 w-3.5" />
              Deadlines &amp; Overdue ({overdueTasks.length + approachingTasks.length})
            </TabsTrigger>
            <TabsTrigger value="timeline" className="gap-1.5">
              <GanttChart className="h-3.5 w-3.5" />
              Timeline ({totalTimelineCount})
            </TabsTrigger>
          </TabsList>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "All Events" },
                { id: "tasks", label: "Tasks" },
                { id: "meetings", label: "Meetings" },
                { id: "followups", label: "Follow-ups" },
              ] as { id: TypeFilter; label: string }[]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTypeFilter(f.id)}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                  typeFilter === f.id
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* MONTHLY VIEW */}
        <TabsContent value="month" className="grid gap-4 xl:grid-cols-12">
          <Card className="overflow-hidden xl:col-span-8 2xl:col-span-9">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border bg-muted/25 px-4 py-3">
              <div>
                <CardTitle className="text-base font-semibold">
                  {format(cursor, "MMMM yyyy")}
                </CardTitle>
                <CardDescription className="text-xs">
                  Click any date to inspect scheduled tasks, meetings, and follow-ups.
                </CardDescription>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setCursor((prev) => subMonths(prev, 1))}
                  aria-label="Previous month"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCursor(new Date());
                    setSelectedDay(todayKey);
                  }}
                >
                  Today
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setCursor((prev) => addMonths(prev, 1))}
                  aria-label="Next month"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <div className="min-w-[680px]">
                  <div className="grid grid-cols-7 border-b border-border bg-muted/35 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {WEEKDAYS.map((d) => (
                      <div key={d} className="py-2">
                        {d}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7">
                    {days.map((day) => {
                      const key = format(day, "yyyy-MM-dd");
                      const dTasks = showTasks ? tasksByDay.get(key) ?? [] : [];
                      const dMeetings = showMeetings ? meetingsByDay.get(key) ?? [] : [];
                      const dFus = showFollowUps ? followUpsByDay.get(key) ?? [] : [];
                      const dayTotal = dTasks.length + dMeetings.length + dFus.length;
                      const inMonth = isSameMonth(day, cursor);
                      const isToday = key === todayKey;
                      const isSelected = key === selectedDay;

                      return (
                        <div
                          key={key}
                          onClick={() => setSelectedDay(key)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedDay(key);
                            }
                          }}
                          className={cn(
                            "group relative min-h-[108px] cursor-pointer border-b border-r border-border/70 p-2 text-left align-top transition-colors hover:bg-muted/40",
                            !inMonth && "bg-muted/20 text-muted-foreground/50",
                            isSelected && "bg-indigo-50/60 ring-2 ring-inset ring-indigo-500 dark:bg-indigo-950/25"
                          )}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={cn(
                                "inline-flex h-6 min-w-[24px] items-center justify-center rounded-full px-1 text-xs font-semibold tabular-nums",
                                isToday
                                  ? "bg-[#FF5800] text-white"
                                  : isSelected
                                    ? "bg-foreground text-background"
                                    : "text-foreground"
                              )}
                            >
                              {format(day, "d")}
                            </span>

                            <div className="flex items-center gap-1">
                              {dayTotal > 0 && (
                                <span className="rounded bg-muted px-1.5 py-0.5 text-[9px] font-medium tabular-nums text-muted-foreground">
                                  {dayTotal}
                                </span>
                              )}
                              {canManageMeetings && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedDay(key);
                                    openScheduleForDay(key);
                                  }}
                                  title={`Schedule meeting on ${key}`}
                                  className="hidden h-5 w-5 items-center justify-center rounded bg-[#FF5800] text-white group-hover:inline-flex"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="mt-1.5 space-y-1">
                            {dMeetings.slice(0, 2).map((m) => {
                              const gen = MEETING_GENERATORS[m.provider];
                              return (
                                <div
                                  key={m.id}
                                  className="flex items-center gap-1 truncate rounded px-1.5 py-0.5 text-[10px] font-medium text-white"
                                  style={{ backgroundColor: gen.color }}
                                >
                                  <Video className="h-2.5 w-2.5 shrink-0" />
                                  <span className="truncate">{m.title}</span>
                                </div>
                              );
                            })}
                            {dTasks.slice(0, 2).map((t) => {
                              const m = PRIORITY_META[t.priority];
                              return (
                                <div
                                  key={t.id}
                                  className="truncate rounded border border-border border-l-[3px] bg-card px-1.5 py-0.5 text-[10px] font-medium text-foreground"
                                  style={{ borderLeftColor: m.color }}
                                >
                                  {t.title}
                                </div>
                              );
                            })}
                            {dFus.slice(0, 1).map((f) => (
                              <div
                                key={f.id}
                                className="truncate rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900 dark:bg-amber-950/70 dark:text-amber-200"
                              >
                                {f.instructions}
                              </div>
                            ))}
                            {dayTotal > 4 && (
                              <p className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                                +{dayTotal - 4} more
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {renderDayAgendaPanel()}
        </TabsContent>

        {/* WEEKLY VIEW */}
        <TabsContent value="week" className="grid gap-4 xl:grid-cols-12">
          <Card className="overflow-hidden xl:col-span-8 2xl:col-span-9">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border bg-muted/25 px-4 py-3">
              <div>
                <CardTitle className="text-base font-semibold">
                  Week of {format(weekStart, "dd MMM")} – {format(weekEnd, "dd MMM yyyy")}
                </CardTitle>
                <CardDescription className="text-xs">
                  7-day detailed execution focus board.
                </CardDescription>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setCursor((prev) => subWeeks(prev, 1))}
                  aria-label="Previous week"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCursor(new Date());
                    setSelectedDay(todayKey);
                  }}
                >
                  This Week
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setCursor((prev) => addWeeks(prev, 1))}
                  aria-label="Next week"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <div className="grid divide-y divide-border md:grid-cols-7 md:divide-x md:divide-y-0">
                {weekDays.map((day) => {
                  const key = format(day, "yyyy-MM-dd");
                  const dTasks = showTasks ? tasksByDay.get(key) ?? [] : [];
                  const dMeetings = showMeetings ? meetingsByDay.get(key) ?? [] : [];
                  const dFus = showFollowUps ? followUpsByDay.get(key) ?? [] : [];
                  const isToday = key === todayKey;
                  const isSelected = key === selectedDay;
                  return (
                    <div
                      key={key}
                      onClick={() => setSelectedDay(key)}
                      className={cn(
                        "min-h-[260px] cursor-pointer p-2.5 transition-colors hover:bg-muted/30",
                        isSelected && "bg-indigo-50/40 dark:bg-indigo-950/20"
                      )}
                    >
                      <div className="mb-2 flex items-center justify-between border-b border-border/70 pb-1.5">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {format(day, "EEE")}
                        </span>
                        <span
                          className={cn(
                            "inline-flex h-6 min-w-[24px] items-center justify-center rounded-full px-1 text-xs font-semibold",
                            isToday
                              ? "bg-[#FF5800] text-white"
                              : isSelected
                                ? "bg-foreground text-background"
                                : "text-foreground"
                          )}
                        >
                          {format(day, "d")}
                        </span>
                      </div>
                      <div className="space-y-1.5 text-[11px]">
                        {dMeetings.map((m) => (
                          <div
                            key={m.id}
                            className="rounded px-1.5 py-1 font-medium text-white"
                            style={{ backgroundColor: MEETING_GENERATORS[m.provider].color }}
                          >
                            <p className="truncate">{m.title}</p>
                            <p className="text-[10px] opacity-85">{formatIST(m.start_at, "hh:mm a")}</p>
                          </div>
                        ))}
                        {dTasks.map((t) => (
                          <Link
                            key={t.id}
                            href={`/tasks/${t.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="block rounded border border-border border-l-[3px] bg-card px-1.5 py-1 hover:border-indigo-500"
                            style={{ borderLeftColor: PRIORITY_META[t.priority].color }}
                          >
                            <p className="line-clamp-2 font-medium text-foreground">{t.title}</p>
                            <p className="mt-0.5 text-[10px] text-muted-foreground">
                              {t.task_code} · {t.progress_percent}%
                            </p>
                          </Link>
                        ))}
                        {dFus.map((f) => (
                          <div
                            key={f.id}
                            className="rounded bg-amber-100 px-1.5 py-1 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200"
                          >
                            <p className="line-clamp-2 font-medium">{f.instructions}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {renderDayAgendaPanel()}
        </TabsContent>

        {/* DEADLINES & OVERDUE VIEW */}
        <TabsContent value="deadlines">
          <DeadlinesClient
            embedded
            overdueTasks={overdueTasks}
            approachingTasks={approachingTasks}
            extensionRequests={extensionRequests}
            canApprove={canApproveExtensions}
          />
        </TabsContent>

        {/* TIMELINE VIEW */}
        <TabsContent value="timeline">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Execution Timeline (IST)</CardTitle>
              <CardDescription>
                Chronological feed of task deadlines, meetings, and scheduled follow-ups.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {timelineGroups.length === 0 ? (
                <p className="py-12 text-center text-xs text-muted-foreground">
                  No timeline items match the selected filter.
                </p>
              ) : (
                <div className="space-y-5">
                  {timelineGroups.map((group) => {
                    const isToday = group.dateKey === todayKey;
                    const gDate = new Date(`${group.dateKey}T09:00:00+05:30`);
                    const heading = Number.isNaN(gDate.getTime())
                      ? group.dateKey
                      : format(gDate, "EEE, dd MMM yyyy");

                    return (
                      <div key={group.dateKey} className="space-y-2.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "rounded-md px-2.5 py-1 font-mono text-xs font-semibold",
                              isToday
                                ? "bg-[#FF5800] text-white"
                                : "bg-muted text-foreground"
                            )}
                          >
                            {heading}
                            {isToday ? " · Today" : ""}
                          </span>
                          <div className="h-px flex-1 bg-border" />
                        </div>

                        <div className="relative space-y-2.5 pl-5 before:absolute before:bottom-2 before:left-[8px] before:top-2 before:w-px before:bg-border">
                          {group.items.map((item) => (
                            <div
                              key={item.id}
                              className="relative rounded-lg border border-border bg-card p-3.5 transition-colors hover:border-indigo-500/40"
                            >
                              <span
                                className="absolute -left-[20px] top-4 h-3 w-3 rounded-full border-2 border-background"
                                style={{ backgroundColor: item.color }}
                              />
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white"
                                      style={{ backgroundColor: item.color }}
                                    >
                                      {item.badge}
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                      <Clock className="h-3 w-3" />
                                      {item.subtitle}
                                    </span>
                                    {item.meetingId && (
                                      <button
                                        type="button"
                                        onClick={() => void handleCopy(item.meetingId!, "Meeting ID")}
                                        className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 font-mono text-[10px] font-semibold text-foreground hover:bg-muted/80"
                                      >
                                        ID: {item.meetingId} <Copy className="h-2.5 w-2.5" />
                                      </button>
                                    )}
                                  </div>
                                  <Link
                                    href={item.href}
                                    className="block text-sm font-medium text-foreground hover:text-indigo-600 dark:hover:text-indigo-400"
                                  >
                                    {item.title}
                                  </Link>
                                </div>

                                {item.externalUrl && (
                                  <Button asChild size="xs">
                                    <a href={item.externalUrl} target="_blank" rel="noreferrer">
                                      Join <ExternalLink className="h-3 w-3" />
                                    </a>
                                  </Button>
                                )}
                              </div>

                              {item.progress !== undefined && (
                                <div className="mt-2.5 flex items-center gap-2">
                                  <Progress value={item.progress} className="h-1.5" />
                                  <span className="w-8 text-right text-[10px] font-medium tabular-nums text-muted-foreground">
                                    {item.progress}%
                                  </span>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
