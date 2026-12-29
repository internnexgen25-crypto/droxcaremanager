"use client";

import * as React from "react";
import Link from "next/link";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from "date-fns";
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  Milestone,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toISTIsoDate } from "@/lib/timezone";
import { cn } from "@/lib/utils";
import type { ComputedBiDataset } from "@/components/reports/bi-exports";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

const TOOLTIP_STYLE = {
  borderRadius: "12px",
  border: "1px solid hsl(var(--border))",
  background: "hsl(var(--card))",
  fontSize: "12px",
};

export function BiDailyProgressTab({ data }: { data: ComputedBiDataset }) {
  const [viewMode, setViewMode] = React.useState<"daily" | "weekly" | "monthly">("daily");
  const [cursor, setCursor] = React.useState(() => new Date());
  const todayIST = toISTIsoDate(new Date());
  const [selectedDay, setSelectedDay] = React.useState(todayIST);

  const blockersCount = data.filteredProgress.filter(
    (dp) => dp.blockers && dp.blockers.trim().length > 0
  ).length;
  const totalLoggedHours = Number(
    data.filteredProgress
      .reduce((s, d) => s + Number(d.time_spent_hours || 0), 0)
      .toFixed(1)
  );
  const remainingTasks = Math.max(0, data.kpis.totalTasks - data.kpis.completedTasks);

  // Project-wise daily contribution
  const projectContribution = React.useMemo(() => {
    const map = new Map<string, { name: string; reports: number; hours: number }>();
    for (const dp of data.filteredProgress) {
      const cur = map.get(dp.projectCode) ?? { name: dp.projectCode, reports: 0, hours: 0 };
      cur.reports += 1;
      cur.hours = Number((cur.hours + Number(dp.time_spent_hours || 0)).toFixed(1));
      map.set(dp.projectCode, cur);
    }
    return Array.from(map.values());
  }, [data.filteredProgress]);

  // Weekly aggregated series
  const weeklySeries = React.useMemo(() => {
    const weeks = new Map<string, { label: string; completed: number; updates: number; hours: number }>();
    for (const row of data.dailyTrendSeries) {
      const d = new Date(`${row.iso}T09:00:00+05:30`);
      const wk = format(startOfWeek(d, { weekStartsOn: 1 }), "dd MMM");
      const cur = weeks.get(wk) ?? { label: `Wk ${wk}`, completed: 0, updates: 0, hours: 0 };
      cur.completed += row.completed;
      cur.updates += row.updates;
      cur.hours = Number((cur.hours + row.hours).toFixed(1));
      weeks.set(wk, cur);
    }
    return Array.from(weeks.values());
  }, [data.dailyTrendSeries]);

  // Monthly heatmap (last 35 days strictly from real records)
  const heatmapDays = React.useMemo(() => {
    const now = new Date();
    return Array.from({ length: 35 }, (_, i) => {
      const d = subDays(now, 34 - i);
      const iso = toISTIsoDate(d);
      const dpCount = data.filteredProgress.filter((dp) => dp.progress_date === iso).length;
      const taskCount = data.filteredTasks.filter(
        (t) => t.completed_at && toISTIsoDate(new Date(t.completed_at)) === iso
      ).length;
      return { iso, label: format(d, "dd MMM"), count: dpCount + taskCount };
    });
  }, [data.filteredProgress, data.filteredTasks]);

  // Activity Calendar Month Grid
  const monthStart = startOfMonth(cursor);
  const monthEnd = endOfMonth(cursor);
  const gridDays = eachDayOfInterval({
    start: startOfWeek(monthStart, { weekStartsOn: 1 }),
    end: endOfWeek(monthEnd, { weekStartsOn: 1 }),
  });

  // Day Inspector derived strictly from recorded events on selectedDay
  const daySubmissions = data.filteredProgress.filter((dp) => dp.progress_date === selectedDay);
  const dayTasksDone = data.filteredTasks.filter(
    (t) => t.completed_at && toISTIsoDate(new Date(t.completed_at)) === selectedDay
  );
  const dayMilestones = data.filteredMilestones.filter((m) => m.due_date === selectedDay);
  const dayBlockers = daySubmissions.filter((dp) => dp.blockers && dp.blockers.trim().length > 0);
  const dayContributors = Array.from(new Set(daySubmissions.map((d) => d.authorName)));
  const dayProjectsUpdated = Array.from(new Set(daySubmissions.map((d) => d.projectName)));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid flex-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-[11px] font-bold uppercase text-muted-foreground">Progress Submissions</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">{data.filteredProgress.length}</p>
              <p className="text-[11px] text-muted-foreground">{totalLoggedHours}h total logged</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[11px] font-bold uppercase text-muted-foreground">Tasks Done vs Remaining</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                {data.kpis.completedTasks} <span className="text-sm font-medium text-muted-foreground">/ {remainingTasks} left</span>
              </p>
              <p className="text-[11px] text-muted-foreground">Across scoped window</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[11px] font-bold uppercase text-muted-foreground">Logged Working Hours</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">{totalLoggedHours}h</p>
              <p className="text-[11px] text-muted-foreground">From daily reports only</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[11px] font-bold uppercase text-muted-foreground">Blockers Flagged</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-rose-600 dark:text-rose-400">{blockersCount}</p>
              <p className="text-[11px] text-muted-foreground">Reported in daily updates</p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-4 py-2.5">
        <span className="text-xs font-semibold text-muted-foreground">Granularity &amp; Heatmap Mode</span>
        <div className="inline-flex rounded-xl border border-border bg-muted/50 p-1 text-xs font-semibold">
          {(["daily", "weekly", "monthly"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setViewMode(m)}
              className={cn(
                "rounded-lg px-3 py-1 capitalize transition-all",
                viewMode === m ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              )}
            >
              {m} View
            </button>
          ))}
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {viewMode === "weekly" ? "Weekly Productivity Comparison" : "Daily Productivity & Completed Tasks"}
            </CardTitle>
            <CardDescription>Actual recorded tasks completed, daily reports, and hours logged.</CardDescription>
          </CardHeader>
          <CardContent className="h-64 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              {viewMode === "weekly" ? (
                <BarChart data={weeklySeries} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="completed" name="Tasks Done" fill="#2563EB" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="updates" name="Daily Reports" fill="#10B981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="hours" name="Hours" fill="#7C3AED" radius={[6, 6, 0, 0]} />
                </BarChart>
              ) : (
                <LineChart data={data.dailyTrendSeries} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} />
                  <XAxis dataKey="day" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Line type="monotone" dataKey="completed" name="Completed Tasks" stroke="#10B981" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="created" name="Created Tasks" stroke="#3B82F6" strokeWidth={2} dot={{ r: 2.5 }} />
                  <Line type="monotone" dataKey="updates" name="Daily Reports" stroke="#FF5800" strokeWidth={2} dot={{ r: 2.5 }} />
                </LineChart>
              )}
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Project-Wise Daily Contribution</CardTitle>
            <CardDescription>Daily updates and hours logged per project.</CardDescription>
          </CardHeader>
          <CardContent className="h-64 pt-2">
            {projectContribution.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No daily progress entries recorded in the selected window.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={projectContribution} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="reports" name="Daily Reports" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={30} />
                  <Bar dataKey="hours" name="Logged Hours" fill="#06B6D4" radius={[6, 6, 0, 0]} maxBarSize={30} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Productivity Heatmap */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">35-Day Activity Intensity Heatmap</CardTitle>
          <CardDescription>Click any recorded date square to inspect that day&apos;s actual progress, tasks, and blockers.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-2 sm:grid-cols-12">
            {heatmapDays.map((d) => (
              <button
                key={d.iso}
                type="button"
                onClick={() => setSelectedDay(d.iso)}
                className={cn(
                  "flex flex-col items-center rounded-xl border border-border/50 py-2 text-[10px] font-bold transition-transform hover:scale-105",
                  d.count === 0
                    ? "bg-muted/60 text-muted-foreground"
                    : d.count === 1
                      ? "bg-blue-500/35 text-blue-950 dark:text-white"
                      : "bg-[#2563EB] text-white shadow-sm",
                  selectedDay === d.iso && "ring-2 ring-[#FF5800]"
                )}
              >
                <span>{d.label}</span>
                <span className="text-[9px] opacity-80">{d.count}</span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Interactive Daily Activity Calendar + Day Inspector */}
      <div className="grid gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-7 overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border/70 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarIcon className="h-4 w-4 text-blue-500" />
                Daily Activity Calendar ({format(cursor, "MMMM yyyy")})
              </CardTitle>
              <CardDescription>Days with dots indicate recorded progress, completions, or milestones.</CardDescription>
            </div>
            <div className="flex items-center gap-1">
              <Button size="icon" variant="outline" disableMotion className="h-7 w-7" onClick={() => setCursor((c) => subMonths(c, 1))}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button size="icon" variant="outline" disableMotion className="h-7 w-7" onClick={() => setCursor((c) => addMonths(c, 1))}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-3">
            <div className="grid grid-cols-7 text-center text-[10px] font-bold uppercase text-muted-foreground pb-2">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => <div key={w}>{w}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {gridDays.map((day) => {
                const iso = format(day, "yyyy-MM-dd");
                const count =
                  data.filteredProgress.filter((dp) => dp.progress_date === iso).length +
                  data.filteredTasks.filter((t) => t.completed_at && toISTIsoDate(new Date(t.completed_at)) === iso).length +
                  data.filteredMilestones.filter((m) => m.due_date === iso).length;
                const inMonth = isSameMonth(day, cursor);
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setSelectedDay(iso)}
                    className={cn(
                      "flex h-12 flex-col items-center justify-center rounded-xl border text-xs font-semibold transition-all",
                      !inMonth && "opacity-40",
                      selectedDay === iso
                        ? "border-[#2563EB] bg-blue-500/15 text-blue-600 dark:text-sky-300"
                        : "border-border/60 bg-card hover:border-blue-500/40"
                    )}
                  >
                    <span className="tabular-nums">{format(day, "d")}</span>
                    {count > 0 && (
                      <span className="mt-0.5 rounded-full bg-emerald-500 px-1.5 text-[9px] font-bold text-white">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader className="border-b border-border/70 pb-3">
            <CardTitle className="text-base">Activity Breakdown: {selectedDay}</CardTitle>
            <CardDescription>Recorded data only — no synthetic activity generated.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 p-4 text-xs">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-muted/50 p-2.5">
                <p className="text-base font-extrabold tabular-nums">{dayProjectsUpdated.length}</p>
                <p className="text-[10px] text-muted-foreground">Projects Updated</p>
              </div>
              <div className="rounded-xl bg-muted/50 p-2.5">
                <p className="text-base font-extrabold tabular-nums text-emerald-600">{dayTasksDone.length}</p>
                <p className="text-[10px] text-muted-foreground">Tasks Done</p>
              </div>
              <div className="rounded-xl bg-muted/50 p-2.5">
                <p className="text-base font-extrabold tabular-nums">{dayContributors.length}</p>
                <p className="text-[10px] text-muted-foreground">Contributors</p>
              </div>
            </div>

            {daySubmissions.length === 0 && dayTasksDone.length === 0 && dayMilestones.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">
                No recorded project progress, task completions, or milestones on {selectedDay}.
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {daySubmissions.map((s) => (
                  <div key={s.id} className="rounded-xl border border-border/80 p-3">
                    <div className="flex items-center justify-between font-semibold">
                      <span>{s.projectCode} · {s.authorName}</span>
                      <Badge variant="secondary">{s.progress_percent}% ({s.time_spent_hours}h)</Badge>
                    </div>
                    <p className="mt-1 text-muted-foreground">{s.work_completed}</p>
                  </div>
                ))}
                {dayBlockers.map((b) => (
                  <div key={`blk-${b.id}`} className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/70 p-2.5 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span><strong>Blocker ({b.projectCode}):</strong> {b.blockers}</span>
                  </div>
                ))}
                {dayTasksDone.map((t) => (
                  <div key={t.id} className="rounded-xl border border-emerald-200/70 bg-emerald-50/50 p-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                    <strong>Completed:</strong> {t.task_code} — {t.title} ({t.assigneeName})
                  </div>
                ))}
                {dayMilestones.map((m) => (
                  <div key={m.id} className="flex items-center justify-between rounded-xl border border-border p-2.5">
                    <span><Milestone className="mr-1 inline h-3.5 w-3.5 text-violet-500" /> {m.title} ({m.projectName})</span>
                    <Badge variant="secondary" className="capitalize">{m.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function BiTimelinesTab({ data }: { data: ComputedBiDataset }) {
  // Compute overall Gantt window across filtered projects
  const ganttRange = React.useMemo(() => {
    const dated = data.projectMetrics.filter((p) => p.start_date || p.due_date);
    if (dated.length === 0) return null;
    const times: number[] = [];
    for (const p of dated) {
      if (p.start_date) times.push(new Date(`${p.start_date}T00:00:00+05:30`).getTime());
      if (p.due_date) times.push(new Date(`${p.due_date}T00:00:00+05:30`).getTime());
      if (p.predictedDate) times.push(new Date(`${p.predictedDate}T00:00:00+05:30`).getTime());
    }
    const min = Math.min(...times);
    const max = Math.max(...times);
    const span = Math.max(86_400_000, max - min);
    return { min, max, span };
  }, [data.projectMetrics]);

  return (
    <div className="space-y-6">
      {/* Prediction Methodology Transparency Banner */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-blue-200/80 bg-blue-50/70 p-4 text-xs text-blue-950 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="font-bold">Intelligent Completion Prediction Assumptions &amp; Limitations</p>
          <p className="mt-0.5 opacity-90">
            Forecasts are derived mathematically from <code>completedTasks / daysElapsed</code> (combined with daily progress delta when ≥ 2 reports exist) and divided across remaining non-cancelled tasks. Projects with 0 completed tasks display <strong>Insufficient data</strong> instead of fabricated estimates.
          </p>
        </div>
      </div>

      {/* Gantt-Style Project Overview */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Gantt-Style Portfolio Timeline</CardTitle>
          <CardDescription>Visual start-to-deadline spans with actual progress fill and forecast status.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {!ganttRange ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              Add start and target dates to projects to display the Gantt overview.
            </p>
          ) : (
            <div className="space-y-3 overflow-x-auto pb-2">
              {data.projectMetrics.map((p) => {
                const startMs = p.start_date
                  ? new Date(`${p.start_date}T00:00:00+05:30`).getTime()
                  : ganttRange.min;
                const endMs = p.due_date
                  ? new Date(`${p.due_date}T00:00:00+05:30`).getTime()
                  : startMs + 7 * 86_400_000;
                const leftPct = Math.max(0, Math.min(92, ((startMs - ganttRange.min) / ganttRange.span) * 100));
                const widthPct = Math.max(8, Math.min(100 - leftPct, ((endMs - startMs) / ganttRange.span) * 100));
                const barColor =
                  p.status === "completed"
                    ? "#10B981"
                    : p.healthBucket === "delayed"
                      ? "#EF4444"
                      : p.healthBucket === "at_risk"
                        ? "#F59E0B"
                        : "#2563EB";

                return (
                  <div key={p.id} className="grid min-w-[640px] grid-cols-12 items-center gap-3 text-xs">
                    <div className="col-span-4 truncate">
                      <Link href={`/projects/${p.id}`} className="font-semibold hover:text-blue-600 dark:hover:text-sky-400">
                        <span className="mr-1 font-mono text-[10px] text-muted-foreground">{p.code}</span>
                        {p.name}
                      </Link>
                      <p className="text-[10px] text-muted-foreground">
                        {p.start_date ?? "?"} → {p.due_date ?? "?"}
                      </p>
                    </div>
                    <div className="col-span-8">
                      <div className="relative h-7 w-full rounded-lg bg-muted/50">
                        <div
                          className="absolute top-1 flex h-5 items-center justify-between overflow-hidden rounded-md px-2 text-[10px] font-bold text-white shadow-sm"
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            backgroundColor: barColor,
                          }}
                        >
                          <span className="truncate">{p.actualPercent}%</span>
                          <span className="hidden opacity-85 sm:inline">{p.healthLabel}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Detailed Timeline & Forecast Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Deadline &amp; Forecast Intelligence Table</CardTitle>
          <CardDescription>Compares original deadline, live pace prediction, and variance days.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="border-y border-border bg-muted/40 font-semibold uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Project</th>
                  <th className="px-3 py-2.5">Start</th>
                  <th className="px-3 py-2.5">Deadline</th>
                  <th className="px-3 py-2.5">Predicted / Actual</th>
                  <th className="px-3 py-2.5">Elapsed / Left</th>
                  <th className="px-3 py-2.5">Velocity</th>
                  <th className="px-3 py-2.5">Progress</th>
                  <th className="px-4 py-2.5 text-right">Confidence &amp; Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {data.projectMetrics.map((p) => (
                  <tr key={p.id} className="hover:bg-muted/25">
                    <td className="px-4 py-3 font-semibold">
                      <Link href={`/projects/${p.id}`} className="hover:text-blue-600 dark:hover:text-sky-400">
                        {p.code} — {p.name}
                      </Link>
                    </td>
                    <td className="px-3 py-3 tabular-nums text-muted-foreground">{p.start_date ?? "—"}</td>
                    <td className="px-3 py-3 tabular-nums text-muted-foreground">{p.due_date ?? "—"}</td>
                    <td className="px-3 py-3 font-semibold tabular-nums">
                      {p.status === "completed"
                        ? p.actual_completed_at?.slice(0, 10) ?? "Completed"
                        : p.predictedDate ?? <span className="text-muted-foreground font-normal">Insufficient data</span>}
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      {p.daysElapsed}d / {p.daysRemaining === null ? "—" : `${p.daysRemaining}d`}
                    </td>
                    <td className="px-3 py-3 tabular-nums">{p.avgDailyRate} /day</td>
                    <td className="px-3 py-3 w-32">
                      <div className="flex items-center gap-2">
                        <Progress value={p.actualPercent} className="h-1.5" />
                        <span className="font-bold tabular-nums">{p.actualPercent}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Badge
                        variant={
                          p.healthBucket === "completed"
                            ? "success"
                            : p.healthBucket === "delayed"
                              ? "destructive"
                              : "secondary"
                        }
                        title={p.predictionNote}
                      >
                        {p.healthLabel} · {p.predictionConfidence}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Milestone Tracking Summary */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-4 w-4 text-violet-500" />
            Project Milestones Tracker ({data.filteredMilestones.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.filteredMilestones.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">No milestones defined for filtered projects.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {data.filteredMilestones.map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-2 rounded-xl border border-border/80 p-3 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">{m.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {m.projectName} · {m.phase.toUpperCase()} · Due {m.due_date}
                    </p>
                  </div>
                  <Badge variant={m.status === "completed" ? "success" : m.status === "delayed" ? "destructive" : "secondary"} className="capitalize">
                    {m.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
