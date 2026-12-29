"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowUpDown,
  Award,
  Columns3,
  ExternalLink,
  Search,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn, PRIORITY_META } from "@/lib/utils";
import type { ComputedBiDataset } from "@/components/reports/bi-exports";
import type { ComputedProjectMetric, ComputedTeamMetric } from "@/lib/reports-engine";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";

const TOOLTIP_STYLE = {
  borderRadius: "12px",
  border: "1px solid hsl(var(--border))",
  background: "hsl(var(--card))",
  fontSize: "12px",
};

export function BiProjectsTab({ data }: { data: ComputedBiDataset }) {
  const [selectedHealth, setSelectedHealth] = React.useState<string>("all");
  const [search, setSearch] = React.useState("");
  const [sortBy, setSortBy] = React.useState<"name" | "actualPercent" | "due_date">("actualPercent");
  const [sortDir, setSortDir] = React.useState<"asc" | "desc">("desc");
  const [page, setPage] = React.useState(1);
  const [cols, setCols] = React.useState({
    team: true,
    manager: true,
    priority: true,
    progress: true,
    dates: true,
    health: true,
  });
  const pageSize = 8;

  const nonZeroStatuses = data.projectStatusDist.filter((s) => s.value > 0);
  const nonZeroHealth = data.projectHealthDist.filter((h) => h.value > 0);

  // Project completion trend (started vs completed across projects by week/month date)
  const projectTrendData = React.useMemo(() => {
    const map = new Map<string, { period: string; started: number; completed: number }>();
    for (const p of data.projectMetrics) {
      const startKey = (p.start_date || p.created_at).slice(0, 7); // YYYY-MM
      const cur = map.get(startKey) ?? { period: startKey, started: 0, completed: 0 };
      cur.started += 1;
      map.set(startKey, cur);

      if (p.status === "completed" && p.actual_completed_at) {
        const endKey = p.actual_completed_at.slice(0, 7);
        const curE = map.get(endKey) ?? { period: endKey, started: 0, completed: 0 };
        curE.completed += 1;
        map.set(endKey, curE);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.period.localeCompare(b.period));
  }, [data.projectMetrics]);

  const plannedVsActual = data.projectMetrics.map((p) => ({
    name: p.code,
    planned: p.expectedPercent,
    actual: p.actualPercent,
    projected: p.predictedDate && p.status !== "completed" ? Math.min(100, Math.max(p.actualPercent, p.expectedPercent)) : p.actualPercent,
  }));

  const tableRows = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = data.projectMetrics.filter((p) => {
      if (selectedHealth !== "all" && p.healthBucket !== selectedHealth) return false;
      if (!q) return true;
      return `${p.code} ${p.name} ${p.teamName ?? ""} ${p.ownerName ?? ""}`.toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === "actualPercent") cmp = a.actualPercent - b.actualPercent;
      else if (sortBy === "due_date") cmp = (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999");
      else cmp = a.name.localeCompare(b.name);
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [data.projectMetrics, selectedHealth, search, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(tableRows.length / pageSize));
  const pagedRows = tableRows.slice((page - 1) * pageSize, page * pageSize);

  function toggleSort(field: typeof sortBy) {
    if (sortBy === field) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortBy(field);
      setSortDir("desc");
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-2">
        {/* 7-Status Donut */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Project Status Distribution</CardTitle>
            <CardDescription>
              All 7 lifecycle stages: Not Started, Planning, In Progress, On Hold, At Risk, Completed, Cancelled.
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64 pt-2">
            {nonZeroStatuses.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">No matching projects.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={nonZeroStatuses} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={52} outerRadius={82} cornerRadius={6} paddingAngle={4}>
                    {nonZeroStatuses.map((s) => (
                      <Cell key={s.key} fill={s.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Interactive Clickable Project Health Breakdown */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle className="text-base">Project Health Report (Click Bar to Filter)</CardTitle>
              <CardDescription>Healthy, At Risk, Delayed, Blocked &amp; Completed counts.</CardDescription>
            </div>
            {selectedHealth !== "all" && (
              <Button size="sm" variant="outline" onClick={() => setSelectedHealth("all")} className="h-7 text-xs">
                Clear ({selectedHealth})
              </Button>
            )}
          </CardHeader>
          <CardContent className="h-64 pt-2">
            {nonZeroHealth.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">No project health data.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.projectHealthDist} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar
                    dataKey="value"
                    name="Projects"
                    radius={[8, 8, 2, 2]}
                    cursor="pointer"
                    onClick={(entry) => {
                      const key = (entry as { key?: string })?.key;
                      if (key) {
                        setSelectedHealth((prev) => (prev === key ? "all" : key));
                        setPage(1);
                      }
                    }}
                  >
                    {data.projectHealthDist.map((entry) => (
                      <Cell
                        key={entry.key}
                        fill={entry.color}
                        opacity={selectedHealth === "all" || selectedHealth === entry.key ? 1 : 0.35}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Trends + Planned vs Actual */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Project Completion Trends (Monthly)</CardTitle>
            <CardDescription>Projects started vs. genuinely completed over time.</CardDescription>
          </CardHeader>
          <CardContent className="h-64 pt-2">
            {projectTrendData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">No dated projects.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={projectTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                  <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="started" name="Started" fill="#3B82F6" radius={[6, 6, 0, 0]} maxBarSize={30} />
                  <Bar dataKey="completed" name="Completed" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={30} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Planned vs. Actual vs. Projected Progress</CardTitle>
            <CardDescription>Identifies initiatives running ahead or lagging expected timeline.</CardDescription>
          </CardHeader>
          <CardContent className="h-64 pt-2">
            {plannedVsActual.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">No project progress rows.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={plannedVsActual} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 10 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="actual" name="Actual %" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  <Line type="monotone" dataKey="planned" name="Planned %" stroke="#FF5800" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="projected" name="Projected %" stroke="#10B981" strokeDasharray="4 4" strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Detailed Project Data Table */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Projects Portfolio Matrix ({tableRows.length})</CardTitle>
            <CardDescription>Searchable, sortable table synchronized with active filters.</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Filter table..." className="h-8 pl-8 text-xs" />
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
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-y border-border bg-muted/40 font-semibold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">
                    <button type="button" onClick={() => toggleSort("name")} className="inline-flex items-center gap-1 hover:text-foreground">
                      Project <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  {cols.team && <th className="px-3 py-2.5">Team</th>}
                  {cols.manager && <th className="px-3 py-2.5">Manager</th>}
                  {cols.priority && <th className="px-3 py-2.5">Priority</th>}
                  {cols.progress && (
                    <th className="px-3 py-2.5">
                      <button type="button" onClick={() => toggleSort("actualPercent")} className="inline-flex items-center gap-1 hover:text-foreground">
                        Progress <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  )}
                  {cols.dates && (
                    <th className="px-3 py-2.5">
                      <button type="button" onClick={() => toggleSort("due_date")} className="inline-flex items-center gap-1 hover:text-foreground">
                        Deadline <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  )}
                  {cols.health && <th className="px-4 py-2.5 text-right">Health</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {pagedRows.map((p: ComputedProjectMetric) => {
                  const pm = PRIORITY_META[p.priority];
                  return (
                    <tr key={p.id} className="hover:bg-muted/25">
                      <td className="px-4 py-3">
                        <Link href={`/projects/${p.id}`} className="font-semibold text-foreground hover:text-blue-600 dark:hover:text-sky-400">
                          <span className="mr-1.5 font-mono text-[10px] text-muted-foreground">{p.code}</span>
                          {p.name}
                        </Link>
                      </td>
                      {cols.team && (
                        <td className="px-3 py-3">
                          {p.team_id ? (
                            <Link href={`/team/${p.team_id}`} className="font-medium hover:underline">
                              {p.teamName}
                            </Link>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                      )}
                      {cols.manager && <td className="px-3 py-3 text-muted-foreground">{p.ownerName ?? "—"}</td>}
                      {cols.priority && (
                        <td className="px-3 py-3">
                          <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold", pm.badgeClass)}>{pm.label}</span>
                        </td>
                      )}
                      {cols.progress && (
                        <td className="px-3 py-3 w-36">
                          <div className="flex items-center gap-2">
                            <Progress value={p.actualPercent} className="h-1.5" />
                            <span className="font-bold tabular-nums">{p.actualPercent}%</span>
                          </div>
                        </td>
                      )}
                      {cols.dates && <td className="px-3 py-3 tabular-nums text-muted-foreground">{p.due_date ?? "—"}</td>}
                      {cols.health && (
                        <td className="px-4 py-3 text-right">
                          <Badge
                            variant={p.healthBucket === "completed" ? "success" : p.healthBucket === "delayed" ? "destructive" : "secondary"}
                          >
                            {p.healthLabel}
                          </Badge>
                        </td>
                      )}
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

export function BiTeamsTab({ data }: { data: ComputedBiDataset }) {
  const rankedTeams = React.useMemo(
    () =>
      [...data.teamMetrics].sort(
        (a, b) => b.completionRate - a.completionRate || b.tasksCompleted - a.tasksCompleted
      ),
    [data.teamMetrics]
  );

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-blue-200/70 bg-blue-50/60 px-4 py-3 text-xs text-blue-950 dark:border-blue-900/50 dark:bg-blue-950/25 dark:text-blue-200">
        <strong>Measurement Transparency:</strong> Team metrics show objective counts, completion rates, and workload utilization against weekly capacity. Task counts alone are not treated as complete individual performance scores.
      </div>

      {/* Team Leaderboard */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Award className="h-4 w-4 text-amber-500" />
            Team Performance Leaderboard
          </CardTitle>
          <CardDescription>Ranked by deliverable completion rate and verified completed tasks.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {rankedTeams.slice(0, 3).map((team, idx) => (
            <Link
              key={team.id}
              href={`/team/${team.id}`}
              className="group rounded-2xl border border-border/80 bg-card p-4 transition-all hover:-translate-y-0.5 hover:border-blue-500/45 hover:shadow-card"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                  #{idx + 1} Rank
                </span>
                <span className="text-lg font-extrabold tabular-nums text-blue-600 dark:text-sky-400">
                  {team.completionRate}%
                </span>
              </div>
              <p className="mt-2 font-bold text-foreground group-hover:text-blue-600 dark:group-hover:text-sky-400">
                {team.name}
              </p>
              <p className="text-xs text-muted-foreground">
                Lead: {team.leaderName ?? "Unassigned"} · {team.memberCount} members
              </p>
              <Progress value={team.completionRate} className="mt-3 h-1.5" />
              <p className="mt-2 text-[11px] text-muted-foreground">
                {team.tasksCompleted}/{team.tasksAssigned} tasks · {team.contributionPercent}% org contribution
              </p>
            </Link>
          ))}
        </CardContent>
      </Card>

      {/* Team Comparison Charts */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Team Completion Rate &amp; Contribution</CardTitle>
            <CardDescription>Completion % vs share of total completed tasks.</CardDescription>
          </CardHeader>
          <CardContent className="h-64 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.teamMetrics} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 10 }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="completionRate" name="Completion Rate %" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={28} />
                <Bar dataKey="contributionPercent" name="Contribution %" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Team Workload Distribution</CardTitle>
            <CardDescription>Open estimated task hours vs total weekly capacity.</CardDescription>
          </CardHeader>
          <CardContent className="h-64 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.teamMetrics} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis unit="h" tick={{ fontSize: 10 }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="assignedWorkloadHours" name="Assigned Open (h)" fill="#7C3AED" radius={[6, 6, 0, 0]} maxBarSize={28} />
                <Bar dataKey="totalWeeklyCapacity" name="Team Capacity (h)" fill="#06B6D4" radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Team Breakdown Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Detailed Team Performance Matrix</CardTitle>
          <CardDescription>Click any team to inspect its dedicated workspace analytics.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-y border-border bg-muted/40 font-semibold uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Team</th>
                  <th className="px-3 py-2.5">Leader</th>
                  <th className="px-3 py-2.5">Members</th>
                  <th className="px-3 py-2.5">Projects (Active/Done)</th>
                  <th className="px-3 py-2.5">Tasks (Done/Total)</th>
                  <th className="px-3 py-2.5">Avg Task Time</th>
                  <th className="px-3 py-2.5">Daily Updates</th>
                  <th className="px-4 py-2.5 text-right">Workload %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {data.teamMetrics.map((t: ComputedTeamMetric) => (
                  <tr key={t.id} className="hover:bg-muted/25">
                    <td className="px-4 py-3 font-bold">
                      <Link href={`/team/${t.id}`} className="inline-flex items-center gap-1.5 hover:text-blue-600 dark:hover:text-sky-400">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: t.color }} />
                        {t.name}
                        <ExternalLink className="h-3 w-3 opacity-60" />
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">{t.leaderName ?? "—"}</td>
                    <td className="px-3 py-3 tabular-nums">{t.memberCount}</td>
                    <td className="px-3 py-3 tabular-nums">{t.activeProjects} / {t.completedProjects}</td>
                    <td className="px-3 py-3 tabular-nums">{t.tasksCompleted} / {t.tasksAssigned} ({t.completionRate}%)</td>
                    <td className="px-3 py-3 tabular-nums">{t.avgTaskCompletionHours !== null ? `${t.avgTaskCompletionHours}h` : "—"}</td>
                    <td className="px-3 py-3 tabular-nums">{t.dailyUpdatesCount} ({t.loggedHours}h)</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">{t.workloadUtilization}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
