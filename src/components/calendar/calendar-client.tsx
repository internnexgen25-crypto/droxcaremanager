"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import {
  AlertTriangle,
  Bell,
  BellRing,
  Calendar as CalendarIcon,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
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

  // Controlled Schedule Meeting Modal (opens with selected/clicked day prefilled)
  const [meetingModalOpen, setMeetingModalOpen] = React.useState(false);
  const [meetingModalDate, setMeetingModalDate] = React.useState(todayKey);

  // Reminder modal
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

  // Month stats for top KPI strip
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

  // Timeline items grouped chronologically by IST date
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
      toast.success(`${label} copied!`);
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
    toast.success("Reminder scheduled (in-app & email ready)!");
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar & Timeline"
        description="Unified IST schedule combining tasks, meetings (Generate → Copy → Paste), follow-ups, and automated email reminders."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <a href="https://meet.google.com/new" target="_blank" rel="noreferrer">
                <Video className="h-3.5 w-3.5 text-teal-600" />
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
                    Send timed alerts in-app and via your Droxcare branded email service.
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

      {/* Shared Generate -> Copy -> Paste Meeting Dialog */}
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

      {/* Calendar Summary KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="relative overflow-hidden border-border/80">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#FF5800] to-[#FFAC80]" />
          <CardContent className="flex items-center justify-between p-4 pt-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Tasks ({format(cursor, "MMM")})
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-foreground">
                {monthTasks.length}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {monthCompletedTasks} completed this month
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF2EA] text-[#FF5800] dark:bg-[#FF5800]/20">
              <CheckCircle2 className="h-5 w-5" />
            </span>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden border-border/80">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-teal-500 to-blue-600" />
          <CardContent className="flex items-center justify-between p-4 pt-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Meetings ({format(cursor, "MMM")})
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-foreground">
                {monthMeetings.length}
              </p>
              <p className="text-[11px] text-muted-foreground">Active GMeet, Zoom &amp; Teams</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-300">
              <Video className="h-5 w-5" />
            </span>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden border-border/80">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-500 to-orange-400" />
          <CardContent className="flex items-center justify-between p-4 pt-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Follow-ups ({format(cursor, "MMM")})
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-foreground">
                {monthFollowUps.length}
              </p>
              <p className="text-[11px] text-muted-foreground">Scheduled check-ins</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300">
              <BellRing className="h-5 w-5" />
            </span>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden border-border/80">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-rose-600 to-red-400" />
          <CardContent className="flex items-center justify-between p-4 pt-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Urgent Open Tasks
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
                {urgentOpenCount}
              </p>
              <p className="text-[11px] text-muted-foreground">Requiring immediate attention</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300">
              <AlertTriangle className="h-5 w-5" />
            </span>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="calendar" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="calendar" className="gap-1.5">
              <CalendarIcon className="h-3.5 w-3.5" />
              Monthly Calendar
            </TabsTrigger>
            <TabsTrigger value="timeline" className="gap-1.5">
              <GanttChart className="h-3.5 w-3.5" />
              Chronological Timeline ({totalTimelineCount})
            </TabsTrigger>
          </TabsList>

          {/* Type Filter Pills */}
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
                  "rounded-full border px-3 py-1 text-xs font-semibold transition-all",
                  typeFilter === f.id
                    ? "border-[#FF5800] bg-[#FF5800] text-white shadow-sm"
                    : "border-border bg-card text-muted-foreground hover:border-[#FF5800]/45 hover:text-foreground"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* MONTHLY CALENDAR VIEW */}
        <TabsContent value="calendar" className="grid gap-6 xl:grid-cols-12">
          <Card className="xl:col-span-8 2xl:col-span-9 overflow-hidden shadow-card">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border/70 bg-muted/20 px-5 py-4">
              <div>
                <CardTitle className="text-xl font-extrabold tracking-tight">
                  {format(cursor, "MMMM yyyy")}
                </CardTitle>
                <CardDescription className="text-xs">
                  Click any day to inspect agenda · Hover a day to quick-book a meeting
                </CardDescription>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disableMotion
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
                  disableMotion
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
                  disableMotion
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
                  <div className="grid grid-cols-7 border-b border-border bg-muted/40 text-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {WEEKDAYS.map((d) => (
                      <div key={d} className="py-2.5">
                        {d}
                      </div>
                    ))}
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={format(cursor, "yyyy-MM")}
                      initial={{ opacity: 0, x: 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -12 }}
                      transition={{ duration: 0.22 }}
                      className="grid grid-cols-7"
                    >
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
                              "group relative min-h-[118px] cursor-pointer border-b border-r border-border/60 p-2 text-left align-top transition-all hover:bg-[#FFF2EA]/45 dark:hover:bg-[#FF5800]/10",
                              !inMonth && "bg-muted/25 text-muted-foreground/55",
                              isSelected &&
                                "bg-[#FFF2EA]/75 ring-2 ring-inset ring-[#FF5800] dark:bg-[#FF5800]/15"
                            )}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={cn(
                                  "inline-flex h-6 min-w-[24px] items-center justify-center rounded-full px-1 text-xs font-bold tabular-nums",
                                  isToday
                                    ? "bg-gradient-to-br from-[#FF5800] to-[#FF8A47] text-white shadow-sm ring-2 ring-[#FF5800]/25"
                                    : isSelected
                                      ? "bg-[#121214] text-white dark:bg-white dark:text-[#121214]"
                                      : "text-foreground"
                                )}
                              >
                                {format(day, "d")}
                              </span>

                              <div className="flex items-center gap-1">
                                {dayTotal > 0 && (
                                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-muted-foreground">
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
                                    className="hidden h-5 w-5 items-center justify-center rounded-full bg-[#FF5800] text-white shadow-sm transition-transform hover:scale-110 group-hover:inline-flex"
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
                                    className="flex items-center gap-1 truncate rounded px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm"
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
                                    className="truncate rounded border border-border/60 border-l-[3px] bg-background/95 px-1.5 py-0.5 text-[10px] font-medium text-foreground shadow-sm dark:bg-[#1B1319]"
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
                                  Bell: {f.instructions}
                                </div>
                              ))}
                              {dayTotal > 4 && (
                                <p className="text-[10px] font-bold text-[#FF5800]">
                                  +{dayTotal - 4} more
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Right Day Agenda Inspector */}
          <Card className="flex flex-col xl:col-span-4 2xl:col-span-3 shadow-card">
            <CardHeader className="border-b border-border/70 bg-muted/20 pb-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-base font-bold">{selectedDayLabel}</CardTitle>
                    {selectedDay === todayKey && (
                      <Badge variant="orange" className="text-[10px]">
                        Today
                      </Badge>
                    )}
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
                  className="mt-2.5 w-full gap-1.5 border-[#FF5800]/40 text-[#FF5800] hover:bg-[#FFF2EA] dark:text-[#FFAC80] dark:hover:bg-[#FF5800]/15"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Schedule Meeting on {selectedDay}
                </Button>
              )}
            </CardHeader>

            <CardContent className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
              {selTotal === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 py-12 text-center">
                  <CalendarIcon className="h-7 w-7 text-muted-foreground/50" />
                  <p className="mt-2 font-semibold text-foreground">Clear day</p>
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
                        className="space-y-2 rounded-xl border border-border bg-card p-3 shadow-sm"
                        style={{ borderLeft: `4px solid ${gen.color}` }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-bold text-foreground">{m.title}</p>
                          <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold", gen.badgeClass)}>
                            {gen.shortLabel}
                          </span>
                        </div>
                        <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Clock className="h-3 w-3 text-[#FF5800]" />
                          {formatIST(m.start_at, "hh:mm a")} – {formatIST(m.end_at, "hh:mm a")} IST
                        </p>
                        {mId && (
                          <div className="flex items-center justify-between rounded-lg bg-muted/50 px-2.5 py-1.5">
                            <span className="font-mono text-[11px] font-bold text-foreground">
                              ID: {mId}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(mId, "Meeting ID")}
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#FF5800] hover:underline"
                            >
                              <Copy className="h-3 w-3" /> Copy
                            </button>
                          </div>
                        )}
                        {m.meeting_url && (
                          <div className="flex items-center gap-2 pt-0.5">
                            <Button asChild size="sm" className="h-7 flex-1 text-xs">
                              <a href={m.meeting_url} target="_blank" rel="noreferrer">
                                Join Call <ExternalLink className="h-3 w-3" />
                              </a>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disableMotion
                              onClick={() => void handleCopy(m.meeting_url!, "Meeting link")}
                              className="h-7 px-2 text-xs"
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
                        className="block space-y-1.5 rounded-xl border border-border bg-card p-3 transition-all hover:border-[#FF5800] hover:shadow-sm"
                        style={{ borderLeft: `4px solid ${meta.color}` }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {t.task_code}
                          </span>
                          <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", meta.badgeClass)}>
                            {meta.label}
                          </span>
                        </div>
                        <p className="font-semibold text-foreground">{t.title}</p>
                        <div className="flex items-center gap-2 pt-0.5">
                          <Progress value={t.progress_percent} className="h-1.5" />
                          <span className="text-[10px] font-bold tabular-nums text-muted-foreground">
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
                      className="block rounded-xl border border-amber-200 bg-amber-50/70 p-3 transition-colors hover:border-amber-400 dark:border-amber-800 dark:bg-amber-950/30"
                    >
                      <p className="font-semibold text-amber-900 dark:text-amber-200">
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
        </TabsContent>

        {/* CHRONOLOGICAL TIMELINE VIEW */}
        <TabsContent value="timeline">
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle>Corporate Execution Timeline (IST)</CardTitle>
              <CardDescription>
                Day-by-day chronological feed of deliverables, video meetings, and follow-ups.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {timelineGroups.length === 0 ? (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  No timeline items match the selected filter.
                </p>
              ) : (
                <div className="space-y-6">
                  {timelineGroups.map((group) => {
                    const isToday = group.dateKey === todayKey;
                    const gDate = new Date(`${group.dateKey}T09:00:00+05:30`);
                    const heading = Number.isNaN(gDate.getTime())
                      ? group.dateKey
                      : format(gDate, "EEE, dd MMM yyyy");

                    return (
                      <div key={group.dateKey} className="space-y-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "rounded-full px-3 py-1 font-mono text-xs font-bold",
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

                        <div className="relative space-y-3 pl-6 before:absolute before:bottom-2 before:left-[9px] before:top-2 before:w-[2px] before:bg-gradient-to-b before:from-[#FF5800]/60 before:to-border">
                          {group.items.map((item, idx) => (
                            <motion.div
                              key={item.id}
                              initial={{ opacity: 0, x: -10 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ duration: 0.24, delay: Math.min(idx * 0.04, 0.25) }}
                              className="relative rounded-xl border border-border bg-card p-4 shadow-sm transition-all hover:border-[#FF5800]/50 hover:shadow-card"
                            >
                              <span
                                className="absolute -left-[22px] top-5 h-3.5 w-3.5 rounded-full border-2 border-background shadow-sm"
                                style={{ backgroundColor: item.color }}
                              />
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase text-white"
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
                                        className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 font-mono text-[10px] font-bold text-foreground hover:bg-muted/80"
                                      >
                                        ID: {item.meetingId} <Copy className="h-2.5 w-2.5" />
                                      </button>
                                    )}
                                  </div>
                                  <Link
                                    href={item.href}
                                    className="block text-sm font-bold text-foreground hover:text-[#FF5800]"
                                  >
                                    {item.title}
                                  </Link>
                                </div>

                                {item.externalUrl && (
                                  <Button asChild size="sm">
                                    <a href={item.externalUrl} target="_blank" rel="noreferrer">
                                      Join <ExternalLink className="h-3.5 w-3.5" />
                                    </a>
                                  </Button>
                                )}
                              </div>

                              {item.progress !== undefined && (
                                <div className="mt-3 flex items-center gap-2">
                                  <Progress value={item.progress} className="h-1.5" />
                                  <span className="w-8 text-right text-[10px] font-semibold tabular-nums text-muted-foreground">
                                    {item.progress}%
                                  </span>
                                </div>
                              )}
                            </motion.div>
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
