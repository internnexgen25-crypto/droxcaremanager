"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  ArrowUpDown,
  Columns3,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  Save,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { deleteReportPresetAction, saveReportPresetAction } from "@/app/actions/reports";
import { extractMeetingId } from "@/lib/project-intelligence";
import { formatIST, formatISTDate } from "@/lib/timezone";
import { cn, PRIORITY_META, STATUS_META } from "@/lib/utils";
import type { ComputedBiDataset } from "@/components/reports/bi-exports";
import type { BiTaskInput } from "@/lib/reports-engine";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input, Label } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { SelectField } from "@/components/ui/select-field";

const TOOLTIP_STYLE = {
  borderRadius: "12px",
  border: "1px solid hsl(var(--border))",
  background: "hsl(var(--card))",
  fontSize: "12px",
};

const COLORS = ["#2563EB", "#7C3AED", "#06B6D4", "#10B981", "#FF5800", "#F59E0B", "#E11D48"];

export function BiTasksTab({ data }: { data: ComputedBiDataset }) {
  const [search, setSearch] = React.useState("");
  const [sortBy, setSortBy] = React.useState<"deadline" | "priority" | "progress">("deadline");
  const [sortDir, setSortDir] = React.useState<"asc" | "desc">("asc");
  const [page, setPage] = React.useState(1);
  const [cols, setCols] = React.useState({
    project: true,
    team: true,
    assignee: true,
    priority: true,
    status: true,
    progress: true,
  });
  const pageSize = 10;

  const statusSeries = React.useMemo(() => {
    const keys = Object.keys(STATUS_META) as (keyof typeof STATUS_META)[];
    return keys
      .map((k) => ({
        name: STATUS_META[k].label,
        value: data.filteredTasks.filter((t) => t.status === k).length,
      }))
      .filter((s) => s.value > 0);
  }, [data.filteredTasks]);

  const tasksByTeam = data.teamMetrics.map((t) => ({
    name: t.name,
    completed: t.tasksCompleted,
    pending: Math.max(0, t.tasksAssigned - t.tasksCompleted),
  }));

  const sortedRows = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = data.filteredTasks.filter((t) => {
      if (!q) return true;
      return `${t.task_code} ${t.title} ${t.projectName ?? ""} ${t.assigneeName}`.toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === "progress") cmp = a.progress_percent - b.progress_percent;
      else if (sortBy === "priority") cmp = PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank;
      else cmp = (a.deadline_at ?? "9999").localeCompare(b.deadline_at ?? "9999");
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [data.filteredTasks, search, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const pagedRows = sortedRows.slice((page - 1) * pageSize, page * pageSize);

  function toggleSort(f: typeof sortBy) {
    if (sortBy === f) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortBy(f);
      setSortDir("desc");
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Total Tasks", val: data.kpis.totalTasks, tone: "" },
          { label: "Completed", val: data.kpis.completedTasks, tone: "text-emerald-600 dark:text-emerald-400" },
          { label: "In Progress", val: data.kpis.inProgressTasksCount, tone: "text-blue-600 dark:text-sky-400" },
          { label: "Pending", val: data.kpis.pendingTasksCount, tone: "text-amber-600 dark:text-amber-400" },
          { label: "Overdue", val: data.kpis.overdueTasksCount, tone: "text-rose-600 dark:text-rose-400" },
          { label: "Avg Comp. Time", val: data.kpis.avgTaskHours !== null ? `${data.kpis.avgTaskHours}h` : "—", tone: "" },
        ].map((k) => (
          <Card key={k.label}>
            <CardContent className="p-4">
              <p className="text-[10px] font-bold uppercase text-muted-foreground">{k.label}</p>
              <p className={cn("mt-1 text-xl font-extrabold tabular-nums", k.tone)}>{k.val}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Priority Distribution</CardTitle>
          </CardHeader>
          <CardContent className="h-60 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.taskPriorityDist} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={45} outerRadius={74} cornerRadius={6} paddingAngle={4}>
                  {data.taskPriorityDist.map((entry) => <Cell key={entry.key} fill={entry.color} />)}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Status Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="h-60 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusSeries} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="value" name="Tasks" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Task Completion by Team</CardTitle>
          </CardHeader>
          <CardContent className="h-60 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={tasksByTeam} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="completed" name="Completed" stackId="a" fill="#10B981" />
                <Bar dataKey="pending" name="Open" stackId="a" fill="#FF5800" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Detailed Task Table */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Task Management Analytics Table ({sortedRows.length})</CardTitle>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search tasks..." className="h-8 pl-8 text-xs" />
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs">
                  <Columns3 className="h-3.5 w-3.5" /> Columns
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {(Object.keys(cols) as (keyof typeof cols)[]).map((k) => (
                  <DropdownMenuCheckboxItem
                    key={k}
                    checked={cols[k]}
                    onCheckedChange={(v) => setCols((prev) => ({ ...prev, [k]: Boolean(v) }))}
                    className="capitalize"
                  >
                    {k}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-y border-border bg-muted/40 font-semibold uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Task</th>
                  {cols.project && <th className="px-3 py-2.5">Project</th>}
                  {cols.team && <th className="px-3 py-2.5">Team</th>}
                  {cols.assignee && <th className="px-3 py-2.5">Assignee</th>}
                  {cols.priority && (
                    <th className="px-3 py-2.5">
                      <button type="button" onClick={() => toggleSort("priority")} className="inline-flex items-center gap-1 hover:text-foreground">
                        Priority <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  )}
                  {cols.status && <th className="px-3 py-2.5">Status</th>}
                  {cols.progress && (
                    <th className="px-3 py-2.5">
                      <button type="button" onClick={() => toggleSort("progress")} className="inline-flex items-center gap-1 hover:text-foreground">
                        Progress <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  )}
                  <th className="px-4 py-2.5 text-right">
                    <button type="button" onClick={() => toggleSort("deadline")} className="inline-flex items-center gap-1 hover:text-foreground">
                      Deadline <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {pagedRows.map((t: BiTaskInput) => {
                  const pm = PRIORITY_META[t.priority];
                  const sm = STATUS_META[t.status];
                  return (
                    <tr key={t.id} className="hover:bg-muted/25">
                      <td className="px-4 py-3 font-semibold">
                        <Link href={`/tasks/${t.id}`} className="hover:text-blue-600 dark:hover:text-sky-400">
                          <span className="mr-1.5 font-mono text-[10px] text-muted-foreground">{t.task_code}</span>
                          {t.title}
                        </Link>
                      </td>
                      {cols.project && (
                        <td className="px-3 py-3">
                          {t.project_id ? <Link href={`/projects/${t.project_id}`} className="hover:underline">{t.projectName}</Link> : "—"}
                        </td>
                      )}
                      {cols.team && (
                        <td className="px-3 py-3">
                          {t.teamId ? <Link href={`/team/${t.teamId}`} className="hover:underline">{t.teamName}</Link> : "—"}
                        </td>
                      )}
                      {cols.assignee && <td className="px-3 py-3 text-muted-foreground">{t.assigneeName}</td>}
                      {cols.priority && (
                        <td className="px-3 py-3">
                          <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold", pm.badgeClass)}>{pm.label}</span>
                        </td>
                      )}
                      {cols.status && (
                        <td className="px-3 py-3">
                          <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", sm.badgeClass)}>{sm.label}</span>
                        </td>
                      )}
                      {cols.progress && (
                        <td className="px-3 py-3 w-32">
                          <div className="flex items-center gap-2">
                            <Progress value={t.progress_percent} className="h-1.5" />
                            <span className="font-bold tabular-nums">{t.progress_percent}%</span>
                          </div>
                        </td>
                      )}
                      <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">{formatISTDate(t.deadline_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
              <span>Page {page} of {totalPages}</span>
              <div className="flex gap-1.5">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((x) => x - 1)} className="h-7 text-xs">Prev</Button>
                <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((x) => x + 1)} className="h-7 text-xs">Next</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function BiMeetingsTab({ data }: { data: ComputedBiDataset }) {
  const providerCounts = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const m of data.filteredMeetings) {
      const k = m.provider.toUpperCase();
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [data.filteredMeetings]);

  const weeklyMeetings = React.useMemo(() => {
    const map = new Map<string, { week: string; scheduled: number; cancelled: number }>();
    for (const m of data.filteredMeetings) {
      const wk = format(new Date(m.start_at), "yyyy-'W'II");
      const cur = map.get(wk) ?? { week: wk, scheduled: 0, cancelled: 0 };
      if (m.status === "cancelled") cur.cancelled += 1;
      else cur.scheduled += 1;
      map.set(wk, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.week.localeCompare(b.week));
  }, [data.filteredMeetings]);

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          <strong>Reporting Accuracy Note:</strong> Meeting metrics track scheduled calls, invite counts, scheduled durations, and cancellation records. Scheduled status does not imply verified live attendance.
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card><CardContent className="p-4"><p className="text-[10px] font-bold uppercase text-muted-foreground">Total Meetings</p><p className="mt-1 text-2xl font-extrabold tabular-nums">{data.kpis.totalMeetings}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-[10px] font-bold uppercase text-muted-foreground">Upcoming</p><p className="mt-1 text-2xl font-extrabold tabular-nums text-blue-600">{data.kpis.upcomingMeetings}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-[10px] font-bold uppercase text-muted-foreground">Completed</p><p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-600">{data.kpis.completedMeetings}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-[10px] font-bold uppercase text-muted-foreground">Cancelled</p><p className="mt-1 text-2xl font-extrabold tabular-nums text-rose-600">{data.kpis.cancelledMeetings}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-[10px] font-bold uppercase text-muted-foreground">Avg Duration</p><p className="mt-1 text-2xl font-extrabold tabular-nums">{data.kpis.avgMeetingDurationMin !== null ? `${data.kpis.avgMeetingDurationMin}m` : "—"}</p></CardContent></Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Weekly Meeting Frequency</CardTitle>
          </CardHeader>
          <CardContent className="h-60 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyMeetings} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="scheduled" name="Active / Completed" fill="#2563EB" radius={[6, 6, 0, 0]} />
                <Bar dataKey="cancelled" name="Cancelled" fill="#EF4444" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Meetings by Platform</CardTitle>
          </CardHeader>
          <CardContent className="h-60 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={providerCounts} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={78} cornerRadius={6} paddingAngle={4}>
                  {providerCounts.map((e, idx) => <Cell key={e.name} fill={COLORS[idx % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Meeting History Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Meeting History &amp; Details ({data.filteredMeetings.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead className="border-y border-border bg-muted/40 font-semibold uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Meeting Title</th>
                  <th className="px-3 py-2.5">Platform &amp; ID</th>
                  <th className="px-3 py-2.5">Project / Team</th>
                  <th className="px-3 py-2.5">Schedule (IST)</th>
                  <th className="px-3 py-2.5">Invited</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Join</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {data.filteredMeetings.map((m) => {
                  const mId = extractMeetingId(m.meeting_url, m.provider, m.external_meeting_id);
                  return (
                    <tr key={m.id} className="hover:bg-muted/25">
                      <td className="px-4 py-3 font-semibold">{m.title}</td>
                      <td className="px-3 py-3">
                        <span className="mr-1.5 font-bold uppercase">{m.provider}</span>
                        {mId && (
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(mId);
                              toast.success("Meeting ID copied!");
                            }}
                            className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]"
                          >
                            {mId} <Copy className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </td>
                      <td className="px-3 py-3 text-muted-foreground">{m.projectName || m.teamName || "Workspace"}</td>
                      <td className="px-3 py-3 tabular-nums text-muted-foreground">{formatIST(m.start_at, "dd MMM, hh:mm a")} ({m.durationMinutes}m)</td>
                      <td className="px-3 py-3 tabular-nums">{m.participantCount}</td>
                      <td className="px-3 py-3">
                        <Badge variant={m.status === "cancelled" ? "destructive" : m.status === "completed" ? "success" : "secondary"} className="capitalize">
                          {m.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {m.meeting_url && m.status !== "cancelled" ? (
                          <a href={m.meeting_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline dark:text-sky-400">
                            Join <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export interface SavedReportRow {
  id: string;
  name: string;
  category: string;
  config: Record<string, unknown>;
  created_at: string;
}

type BuilderChartType =
  | "bar"
  | "stacked_bar"
  | "line"
  | "area"
  | "donut"
  | "pie"
  | "heatmap"
  | "progress"
  | "timeline"
  | "gantt";

export function BiCustomReportTab({
  data,
  savedReports,
}: {
  data: ComputedBiDataset;
  savedReports: SavedReportRow[];
}) {
  const router = useRouter();
  const [presetName, setPresetName] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const [category, setCategory] = React.useState<"projects" | "teams" | "tasks" | "daily_progress" | "meetings">("projects");
  const [metric, setMetric] = React.useState<string>("progress");
  const [chartType, setChartType] = React.useState<BuilderChartType>("bar");
  const [compareBaseline, setCompareBaseline] = React.useState(true);

  const chartSeries = React.useMemo(() => {
    if (category === "projects") {
      return data.projectMetrics.map((p) => ({
        name: p.code,
        primary: metric === "tasks" ? p.completedTasks : p.actualPercent,
        secondary: metric === "tasks" ? p.totalTasks : p.expectedPercent,
      }));
    }
    if (category === "teams") {
      return data.teamMetrics.map((t) => ({
        name: t.name,
        primary: metric === "workload" ? t.workloadUtilization : t.completionRate,
        secondary: metric === "workload" ? 100 : t.contributionPercent,
      }));
    }
    if (category === "daily_progress") {
      return data.dailyTrendSeries.map((d) => ({
        name: d.day,
        primary: d.completed,
        secondary: d.updates,
      }));
    }
    if (category === "meetings") {
      return [
        { name: "Upcoming", primary: data.kpis.upcomingMeetings, secondary: 0 },
        { name: "Completed", primary: data.kpis.completedMeetings, secondary: 0 },
        { name: "Cancelled", primary: data.kpis.cancelledMeetings, secondary: 0 },
      ];
    }
    return data.taskPriorityDist.map((p) => ({
      name: p.name,
      primary: p.value,
      secondary: 0,
    }));
  }, [category, metric, data]);

  async function handleSavePreset(e: React.FormEvent) {
    e.preventDefault();
    if (!presetName.trim()) {
      toast.error("Enter a report name first.");
      return;
    }
    setSaving(true);
    const res = await saveReportPresetAction({
      name: presetName,
      category,
      config: { category, metric, chartType, compareBaseline },
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.message || "Unable to save report.");
      return;
    }
    toast.success(res.message || "Report saved!");
    setPresetName("");
    router.refresh();
  }

  function applyPreset(row: SavedReportRow) {
    const cfg = row.config ?? {};
    if (cfg.category) setCategory(cfg.category as typeof category);
    if (cfg.metric) setMetric(String(cfg.metric));
    if (cfg.chartType) setChartType(cfg.chartType as BuilderChartType);
    if (typeof cfg.compareBaseline === "boolean") setCompareBaseline(cfg.compareBaseline);
    toast.success(`Loaded "${row.name}"`);
  }

  async function handleDeletePreset(id: string) {
    const res = await deleteReportPresetAction(id);
    if (!res.ok) {
      toast.error(res.message || "Unable to delete.");
      return;
    }
    toast.success("Preset deleted.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-12">
        {/* Builder Controls */}
        <Card className="xl:col-span-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-blue-500" />
              Interactive Report Builder
            </CardTitle>
            <CardDescription>
              Configure dimensions, metrics, comparison baselines, and any of 10 chart formats—synced with global filters.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Report Category</Label>
              <SelectField value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
                <option value="projects">Projects Portfolio</option>
                <option value="teams">Team Performance</option>
                <option value="tasks">Tasks &amp; Priorities</option>
                <option value="daily_progress">Daily Productivity</option>
                <option value="meetings">Meetings Activity</option>
              </SelectField>
            </div>

            <div className="space-y-1.5">
              <Label>Primary Metric</Label>
              <SelectField value={metric} onChange={(e) => setMetric(e.target.value)}>
                <option value="progress">Completion / Progress %</option>
                <option value="tasks">Task Counts</option>
                <option value="workload">Workload Utilization %</option>
              </SelectField>
            </div>

            <div className="space-y-1.5">
              <Label>Chart Visualization (10 Types)</Label>
              <SelectField value={chartType} onChange={(e) => setChartType(e.target.value as BuilderChartType)}>
                <option value="bar">Bar Chart</option>
                <option value="stacked_bar">Stacked Bar Chart</option>
                <option value="line">Line Chart</option>
                <option value="area">Area Chart</option>
                <option value="donut">Donut Chart</option>
                <option value="pie">Pie Chart</option>
                <option value="heatmap">Activity Heatmap</option>
                <option value="progress">Progress Bars</option>
                <option value="timeline">Chronological Timeline</option>
                <option value="gantt">Gantt Bars</option>
              </SelectField>
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-muted/35 px-3 py-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={compareBaseline}
                onChange={(e) => setCompareBaseline(e.target.checked)}
                className="h-4 w-4 accent-[#2563EB]"
              />
              <span>Include Comparison / Target Baseline</span>
            </label>

            <form onSubmit={handleSavePreset} className="space-y-2 border-t border-border pt-3">
              <Label htmlFor="save-rpt-name">Save Custom Preset to Database</Label>
              <div className="flex gap-2">
                <Input
                  id="save-rpt-name"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="e.g., Weekly Executive Health"
                  className="h-9 text-xs"
                />
                <Button type="submit" size="sm" disabled={saving}>
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Save
                </Button>
              </div>
            </form>

            {savedReports.length > 0 && (
              <div className="space-y-2 border-t border-border pt-3">
                <p className="text-[11px] font-bold uppercase text-muted-foreground">Saved Presets ({savedReports.length})</p>
                <div className="space-y-1.5">
                  {savedReports.map((sr) => (
                    <div key={sr.id} className="flex items-center justify-between gap-2 rounded-xl border border-border px-2.5 py-1.5 text-xs">
                      <button type="button" onClick={() => applyPreset(sr)} className="flex-1 truncate text-left font-semibold hover:text-blue-600">
                        {sr.name}
                      </button>
                      <button type="button" onClick={() => void handleDeletePreset(sr.id)} className="text-muted-foreground hover:text-rose-600">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Live Custom Chart Canvas */}
        <Card className="xl:col-span-8">
          <CardHeader>
            <CardTitle className="text-base capitalize">
              Custom Visualization · {category.replace("_", " ")} ({chartType.replace("_", " ")})
            </CardTitle>
            <CardDescription>Window: {data.windowLabel}</CardDescription>
          </CardHeader>
          <CardContent className="min-h-[340px]">
            {chartSeries.length === 0 ? (
              <div className="flex h-72 items-center justify-center text-xs text-muted-foreground">
                No matching records under current filters.
              </div>
            ) : chartType === "progress" || chartType === "gantt" ? (
              <div className="space-y-3 pt-2">
                {chartSeries.map((row, idx) => (
                  <div key={row.name} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold">{row.name}</span>
                      <span className="font-bold tabular-nums">
                        {row.primary}
                        {compareBaseline && row.secondary > 0 ? ` / ${row.secondary}` : ""}
                      </span>
                    </div>
                    <Progress
                      value={Math.min(100, row.primary)}
                      className={chartType === "gantt" ? "h-4 rounded-md" : "h-2"}
                      indicatorClassName={idx % 2 === 0 ? undefined : "from-emerald-500 to-cyan-400"}
                    />
                  </div>
                ))}
              </div>
            ) : chartType === "heatmap" ? (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                {chartSeries.map((row) => (
                  <div
                    key={row.name}
                    className="rounded-xl border border-border p-3 text-center"
                    style={{
                      backgroundColor: `rgba(37, 99, 235, ${Math.min(0.85, Math.max(0.12, row.primary / 100))})`,
                    }}
                  >
                    <p className="text-xs font-bold text-foreground">{row.name}</p>
                    <p className="mt-1 text-lg font-extrabold tabular-nums text-foreground">{row.primary}</p>
                  </div>
                ))}
              </div>
            ) : chartType === "timeline" ? (
              <div className="space-y-3 pl-4 border-l-2 border-blue-500/60">
                {chartSeries.map((row) => (
                  <div key={row.name} className="rounded-xl border border-border bg-muted/20 p-3 text-xs">
                    <p className="font-bold">{row.name}</p>
                    <p className="text-muted-foreground">Metric value: {row.primary}</p>
                  </div>
                ))}
              </div>
            ) : chartType === "donut" || chartType === "pie" ? (
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartSeries}
                      dataKey="primary"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={chartType === "donut" ? 60 : 0}
                      outerRadius={110}
                      paddingAngle={3}
                    >
                      {chartSeries.map((e, idx) => <Cell key={e.name} fill={COLORS[idx % COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : chartType === "line" ? (
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartSeries} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Line type="monotone" dataKey="primary" name="Primary" stroke="#2563EB" strokeWidth={2.5} />
                    {compareBaseline && <Line type="monotone" dataKey="secondary" name="Baseline" stroke="#FF5800" strokeWidth={2} strokeDasharray="4 4" />}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : chartType === "area" ? (
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartSeries} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Area type="monotone" dataKey="primary" name="Primary" stroke="#2563EB" fill="#3B82F6" fillOpacity={0.28} />
                    {compareBaseline && <Area type="monotone" dataKey="secondary" name="Baseline" stroke="#10B981" fill="#10B981" fillOpacity={0.18} />}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartSeries} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar dataKey="primary" name="Primary" stackId={chartType === "stacked_bar" ? "s" : undefined} fill="#2563EB" radius={[6, 6, 0, 0]} />
                    {compareBaseline && (
                      <Bar dataKey="secondary" name="Baseline" stackId={chartType === "stacked_bar" ? "s" : undefined} fill="#7C3AED" radius={[6, 6, 0, 0]} />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
