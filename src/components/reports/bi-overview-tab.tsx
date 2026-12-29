"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  FolderKanban,
  Gauge,
  Info,
  Sparkles,
  TrendingUp,
  Users,
  Video,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatIST } from "@/lib/timezone";
import { cn } from "@/lib/utils";
import type { ComputedBiDataset } from "@/components/reports/bi-exports";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { AnimatedCounter, EASE_STANDARD } from "@/components/motion/motion-primitives";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const TOOLTIP_STYLE = {
  borderRadius: "12px",
  border: "1px solid hsl(var(--border))",
  background: "hsl(var(--card))",
  fontSize: "12px",
};

const SEVERITY_STYLES = {
  critical: {
    box: "border-rose-300/80 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/30",
    pill: "bg-rose-600 text-white",
    icon: <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />,
  },
  warning: {
    box: "border-amber-300/80 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/30",
    pill: "bg-amber-600 text-white",
    icon: <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
  },
  positive: {
    box: "border-emerald-300/80 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/30",
    pill: "bg-emerald-600 text-white",
    icon: <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
  },
  info: {
    box: "border-blue-300/80 bg-blue-50/70 dark:border-blue-900/60 dark:bg-blue-950/30",
    pill: "bg-blue-600 text-white",
    icon: <Info className="h-4 w-4 text-blue-600 dark:text-sky-400" />,
  },
};

export function BiOverviewTab({
  data,
  isSuperAdmin,
  totalOrgMembers,
  recentActivities,
}: {
  data: ComputedBiDataset;
  isSuperAdmin: boolean;
  totalOrgMembers: number;
  recentActivities: { id: string; label: string; actor: string; at: string }[];
}) {
  const { kpis } = data;
  const nonZeroProjStatuses = data.projectStatusDist.filter((s) => s.value > 0);
  const teamProjDist = data.teamMetrics.map((t) => ({
    name: t.name,
    projects: t.totalProjects,
    tasksDone: t.tasksCompleted,
    color: t.color,
  }));

  return (
    <div className="space-y-6">
      {/* 10 Main KPI Cards (2 clean rows of 5) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard
          label="Total Projects"
          value={kpis.totalProjects}
          trend={`${kpis.activeProjects} active`}
          sparkline={[Math.max(1, kpis.totalProjects - 1), kpis.totalProjects]}
          hint={`${kpis.completedProjects} verified complete`}
          icon={<FolderKanban className="h-5 w-5" />}
          tone="indigo"
          href="/projects"
        />
        <KpiCard
          label="Active Projects"
          value={kpis.activeProjects}
          trend={`${kpis.overallCompletionRate}% avg`}
          sparkline={[kpis.activeProjects, kpis.activeProjects]}
          hint="In planning, progress, or review"
          icon={<TrendingUp className="h-5 w-5" />}
          tone="amber"
          href="/projects"
        />
        <KpiCard
          label="Completed Projects"
          value={kpis.completedProjects}
          trend={
            kpis.totalProjects > 0
              ? `${Math.round((kpis.completedProjects / kpis.totalProjects) * 100)}%`
              : "0%"
          }
          sparkline={[0, kpis.completedProjects]}
          hint="Delivered 100% of tasks"
          icon={<CheckCircle2 className="h-5 w-5" />}
          tone="emerald"
          href="/projects"
        />
        <KpiCard
          label="Projects At Risk"
          value={kpis.atRiskProjects}
          trend={kpis.atRiskProjects > 0 ? "Monitor" : "Clear"}
          sparkline={[kpis.atRiskProjects, kpis.atRiskProjects]}
          hint="Lagging pace or active blockers"
          icon={<AlertTriangle className="h-5 w-5" />}
          tone="rose"
          href="/projects"
        />
        <KpiCard
          label="Delayed Projects"
          value={kpis.delayedProjects}
          trend={`${kpis.overdueTasksCount} overdue tasks`}
          sparkline={[kpis.delayedProjects, kpis.delayedProjects]}
          hint="Past original deadline"
          icon={<Clock className="h-5 w-5" />}
          tone="default"
          href="/deadlines"
        />
      </div>

      {/* Second KPI Row (5 compact executive telemetry cards) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="relative overflow-hidden">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-violet-600 to-cyan-500" />
          <CardContent className="p-4 pt-5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Total Teams
              </p>
              <Users className="h-4 w-4 text-violet-500" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
              <AnimatedCounter value={kpis.totalTeams} />
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {isSuperAdmin ? `${totalOrgMembers} org members` : "Permitted workspaces"}
            </p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-600 to-indigo-500" />
          <CardContent className="p-4 pt-5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Total Tasks
              </p>
              <ClipboardList className="h-4 w-4 text-blue-500" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
              <AnimatedCounter value={kpis.totalTasks} />
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {kpis.pendingTasksCount} pending · {kpis.inProgressTasksCount} active
            </p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-400" />
          <CardContent className="p-4 pt-5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Completed Tasks
              </p>
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <p className="text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                <AnimatedCounter value={kpis.completedTasks} />
              </p>
              {kpis.taskGrowthPct !== null && (
                <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                  {kpis.taskGrowthPct >= 0 ? `+${kpis.taskGrowthPct}%` : `${kpis.taskGrowthPct}%`} vs prev
                </span>
              )}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">Verified deliverables</p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#FF5800] to-amber-400" />
          <CardContent className="p-4 pt-5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Completion Rate
              </p>
              <Gauge className="h-4 w-4 text-[#FF5800]" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
              <AnimatedCounter value={kpis.overallCompletionRate} />%
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">Weighted by task &amp; project</p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-500 to-blue-500" />
          <CardContent className="p-4 pt-5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Avg Project Time
              </p>
              <Video className="h-4 w-4 text-cyan-500" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
              {kpis.avgProjectCompletionDays !== null
                ? `${kpis.avgProjectCompletionDays}d`
                : "N/A"}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {kpis.avgProjectCompletionDays !== null
                ? "Completed projects only"
                : "No completed start→end pair"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Intelligent Automated Rule-Based Insights Panel */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-blue-500" />
              Automated Rule-Based Operational Insights
            </CardTitle>
            <CardDescription>
              Deterministic diagnostics calculated strictly from live project pace, capacity, blockers, and deadline timestamps (no fabricated AI claims).
            </CardDescription>
          </div>
          <Badge variant="secondary" className="text-[10px]">
            {data.insights.length} finding{data.insights.length === 1 ? "" : "s"}
          </Badge>
        </CardHeader>
        <CardContent>
          {data.insights.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/20 py-8 text-center text-xs text-muted-foreground">
              No anomalies or critical alerts detected for the current filter selection.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {data.insights.map((ins, idx) => {
                const st = SEVERITY_STYLES[ins.severity];
                return (
                  <motion.div
                    key={ins.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: Math.min(idx * 0.04, 0.24), ease: EASE_STANDARD }}
                    className={cn("rounded-2xl border p-4", st.box)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {st.icon}
                        <p className="text-sm font-bold text-foreground">{ins.title}</p>
                      </div>
                      <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold", st.pill)}>
                        {ins.metric}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground">{ins.explanation}</p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-black/5 pt-2.5 text-[11px] dark:border-white/10">
                      <span className="font-medium text-foreground">
                        Action: <span className="font-normal text-muted-foreground">{ins.recommendation}</span>
                      </span>
                      <Link
                        href={ins.href}
                        className="inline-flex items-center gap-1 font-bold text-blue-600 hover:underline dark:text-sky-400"
                      >
                        Inspect <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Executive Charts Row */}
      <div className="grid gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Daily Throughput Trend</CardTitle>
            <CardDescription>Created vs. completed tasks across recent days.</CardDescription>
          </CardHeader>
          <CardContent className="h-64 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.dailyTrendSeries} margin={{ top: 8, right: 10, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="biOvCreated" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="biOvDone" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} />
                <XAxis dataKey="day" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Area type="monotone" dataKey="created" name="Created" stroke="#3B82F6" strokeWidth={2.2} fill="url(#biOvCreated)" />
                <Area type="monotone" dataKey="completed" name="Completed" stroke="#10B981" strokeWidth={2.2} fill="url(#biOvDone)" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="xl:col-span-3">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Project Status Mix</CardTitle>
            <CardDescription>Filtered initiatives by lifecycle.</CardDescription>
          </CardHeader>
          <CardContent className="h-64 pt-2">
            {nonZeroProjStatuses.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No matching projects.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={nonZeroProjStatuses}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={76}
                    cornerRadius={6}
                    paddingAngle={4}
                  >
                    {nonZeroProjStatuses.map((s) => (
                      <Cell key={s.key} fill={s.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "10px" }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Projects &amp; Delivery Across Teams</CardTitle>
            <CardDescription>Portfolio &amp; task completion per team.</CardDescription>
          </CardHeader>
          <CardContent className="h-64 pt-2">
            {teamProjDist.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No teams in scope.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={teamProjDist} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="projects" name="Projects" fill="#7C3AED" radius={[6, 6, 0, 0]} maxBarSize={26} />
                  <Bar dataKey="tasksDone" name="Tasks Done" fill="#06B6D4" radius={[6, 6, 0, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Organizational Activity */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Recent Project &amp; Workspace Activity</CardTitle>
          <CardDescription>
            Latest recorded changes within your authorized {isSuperAdmin ? "organization" : "workspace"} scope.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {recentActivities.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">No recent activity logs yet.</p>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {recentActivities.slice(0, 6).map((act) => (
                <div
                  key={act.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border/80 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">{act.label}</p>
                    <p className="text-[11px] text-muted-foreground">by {act.actor}</p>
                  </div>
                  <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                    {formatIST(act.at, "dd MMM, HH:mm")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
