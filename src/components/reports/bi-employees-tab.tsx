"use client";

import * as React from "react";
import {
  AlertTriangle,
  Clock,
  Download,
  FileText,
  Info,
  Search,
  Users,
  Video,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { cn, getInitials } from "@/lib/utils";
import type { ComputedBiDataset } from "@/components/reports/bi-exports";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";

const TOOLTIP_STYLE = {
  borderRadius: "12px",
  border: "1px solid hsl(var(--border))",
  background: "hsl(var(--card))",
  fontSize: "12px",
};

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super Admin",
  admin: "Admin / Manager",
  manager: "Manager",
  team_lead: "Team Lead",
  member: "Employee",
};

export function BiEmployeesTab({
  data,
  scopeLabel,
}: {
  data: ComputedBiDataset;
  scopeLabel: string;
}) {
  const [search, setSearch] = React.useState("");
  const [sortBy, setSortBy] = React.useState<"completion" | "hours" | "tasks" | "logs">("tasks");

  const employees = data.employeeMetrics;

  const totalHours = Number(
    employees.reduce((sum, e) => sum + e.loggedHours, 0).toFixed(1)
  );
  const totalLogs = employees.reduce((sum, e) => sum + e.dailyLogsCount, 0);
  const totalOverdue = employees.reduce((sum, e) => sum + e.tasksOverdue, 0);
  const avgCompletion =
    employees.length > 0
      ? Math.round(
          employees.reduce((sum, e) => sum + e.completionRate, 0) / employees.length
        )
      : 0;

  const chartData = React.useMemo(
    () =>
      employees.map((e) => ({
        name: e.full_name.split(" ")[0] || e.full_name,
        completed: e.tasksCompleted,
        inProgress: e.tasksInProgress,
        pending: e.tasksPending,
        hours: e.loggedHours,
        logs: e.dailyLogsCount,
      })),
    [employees]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = employees.filter((e) => {
      if (!q) return true;
      return `${e.full_name} ${e.email} ${e.departmentName ?? ""} ${e.jobTitle ?? ""} ${e.teamNames.join(" ")}`
        .toLowerCase()
        .includes(q);
    });
    return [...list].sort((a, b) => {
      if (sortBy === "completion") return b.completionRate - a.completionRate;
      if (sortBy === "hours") return b.loggedHours - a.loggedHours;
      if (sortBy === "logs") return b.dailyLogsCount - a.dailyLogsCount;
      return b.tasksAssigned - a.tasksAssigned;
    });
  }, [employees, search, sortBy]);

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-gradient-to-r from-[#FF5800]/10 via-blue-500/5 to-transparent p-4">
        <div className="space-y-0.5">
          <p className="text-sm font-bold text-foreground">
            All-Employee Organization Report &amp; Delivery Breakdown
          </p>
          <p className="text-xs text-muted-foreground">
            Covering {employees.length} active employee{employees.length === 1 ? "" : "s"} across assigned deliverables, everyday progress logs, hours spent, workload utilization, and meetings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              void (async () => {
                const { exportEmployeesCsv } = await import("@/components/reports/bi-exports");
                exportEmployeesCsv(data, scopeLabel);
                toast.success("All-Employee CSV report downloaded.");
              })();
            }}
          >
            <Download className="h-3.5 w-3.5" />
            Employees CSV
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              void (async () => {
                const { exportBiPdf } = await import("@/components/reports/bi-exports");
                exportBiPdf(
                  data,
                  scopeLabel,
                  "Droxcare Manager Portal — Multi-Page Executive & All-Employee Report"
                );
                toast.success("6+ Page Executive & All-Employee PDF downloaded.");
              })();
            }}
          >
            <FileText className="h-3.5 w-3.5" />
            Download Full 6+ Page PDF Report
          </Button>
        </div>
      </div>

      {/* Employee KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-[11px] font-bold uppercase text-muted-foreground">
                Employees Covered
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">
                {employees.length}
              </p>
              <p className="text-[11px] text-muted-foreground">Active directory profiles</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
              <Users className="h-5 w-5" />
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-[11px] font-bold uppercase text-muted-foreground">
                Avg Completion Rate
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                {avgCompletion}%
              </p>
              <p className="text-[11px] text-muted-foreground">Across scoped deliverables</p>
            </div>
            <Progress value={avgCompletion} className="h-2 w-16" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-[11px] font-bold uppercase text-muted-foreground">
                Everyday Logs &amp; Hours
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">
                {totalHours}h
              </p>
              <p className="text-[11px] text-muted-foreground">
                {totalLogs} daily submission{totalLogs === 1 ? "" : "s"}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF2EA] text-[#FF5800] dark:bg-[#FF5800]/20 dark:text-[#FFAC80]">
              <Clock className="h-5 w-5" />
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-[11px] font-bold uppercase text-muted-foreground">
                Overdue Assignments
              </p>
              <p
                className={cn(
                  "mt-1 text-2xl font-extrabold tabular-nums",
                  totalOverdue > 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-foreground"
                )}
              >
                {totalOverdue}
              </p>
              <p className="text-[11px] text-muted-foreground">Past IST deadline</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
              <AlertTriangle className="h-5 w-5" />
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Employee Task Delivery Comparison</CardTitle>
            <CardDescription>
              Completed, in-progress, and pending deliverables per employee.
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64 pt-2">
            {chartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No employee records in current filter scope.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="completed" name="Completed" stackId="a" fill="#10B981" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="inProgress" name="In Progress" stackId="a" fill="#2563EB" />
                  <Bar dataKey="pending" name="Pending" stackId="a" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Everyday Updates &amp; Hours Logged per Employee</CardTitle>
            <CardDescription>
              Recorded daily progress submissions and cumulative working hours.
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64 pt-2">
            {chartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No employee activity in current filter scope.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="hours" name="Logged Hours" fill="#FF5800" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="logs" name="Daily Logs" fill="#7C3AED" radius={[6, 6, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Transparency Note */}
      <div className="flex items-start gap-2 rounded-xl border border-blue-200/70 bg-blue-50/50 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-900/40 dark:bg-blue-950/30 dark:text-blue-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
        <span>
          <strong>Objective Metrics Policy:</strong> Task counts and logged hours reflect assigned tasks and submitted daily updates in the current filter window and are not a standalone evaluation of individual performance.
        </span>
      </div>

      {/* Detailed Employee Scorecard Table */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">All Employees Scorecard ({filtered.length})</CardTitle>
            <CardDescription>
              Real-time employee workload, completion rate, daily updates, and meeting participation.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee or dept..."
                className="h-8 pl-8 text-xs"
              />
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-border p-0.5 text-[11px]">
              {(
                [
                  ["tasks", "Tasks"],
                  ["completion", "Rate %"],
                  ["logs", "Logs"],
                  ["hours", "Hours"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSortBy(k)}
                  className={cn(
                    "rounded-md px-2 py-1 font-medium transition-colors",
                    sortBy === k
                      ? "bg-[#FF5800] text-white"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead>
                <tr className="border-y border-border/80 bg-muted/30 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2.5">Employee</th>
                  <th className="px-3 py-2.5">Role &amp; Dept</th>
                  <th className="px-3 py-2.5">Teams</th>
                  <th className="px-3 py-2.5 text-center">Done / Assigned</th>
                  <th className="px-3 py-2.5">Completion</th>
                  <th className="px-3 py-2.5 text-center">Daily Logs</th>
                  <th className="px-3 py-2.5 text-center">Hours</th>
                  <th className="px-3 py-2.5 text-center">Workload</th>
                  <th className="px-3 py-2.5 text-center">Overdue</th>
                  <th className="px-4 py-2.5 text-center">Meetings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-xs text-muted-foreground">
                      No employees match your filter criteria.
                    </td>
                  </tr>
                ) : (
                  filtered.map((emp) => (
                    <tr key={emp.id} className="hover:bg-accent/30">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar className="h-8 w-8">
                            <AvatarFallback className="text-[11px]">
                              {getInitials(emp.full_name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground">{emp.full_name}</p>
                            <p className="truncate text-[11px] text-muted-foreground">{emp.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        <Badge variant="outline" className="text-[10px]">
                          {ROLE_LABEL[emp.role] ?? emp.role}
                        </Badge>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {emp.departmentName || emp.jobTitle || "General"}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-xs text-muted-foreground">
                        {emp.teamNames.length > 0 ? emp.teamNames.join(", ") : "Unassigned"}
                      </td>
                      <td className="px-3 py-3 text-center text-xs font-semibold tabular-nums">
                        {emp.tasksCompleted} / {emp.tasksAssigned}
                      </td>
                      <td className="px-3 py-3 w-32">
                        <div className="flex items-center gap-2">
                          <Progress value={emp.completionRate} className="h-1.5" />
                          <span className="w-8 text-right text-[11px] font-medium tabular-nums">
                            {emp.completionRate}%
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center text-xs tabular-nums">
                        {emp.dailyLogsCount}
                      </td>
                      <td className="px-3 py-3 text-center text-xs font-medium tabular-nums">
                        {emp.loggedHours}h
                      </td>
                      <td className="px-3 py-3 text-center">
                        <Badge
                          variant={emp.workloadUtilization > 90 ? "destructive" : "secondary"}
                          className="text-[10px] tabular-nums"
                        >
                          {emp.workloadUtilization}% ({emp.assignedWorkloadHours}h / {emp.weeklyCapacityHours}h)
                        </Badge>
                      </td>
                      <td className="px-3 py-3 text-center text-xs font-semibold tabular-nums">
                        <span className={emp.tasksOverdue > 0 ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground"}>
                          {emp.tasksOverdue}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center text-xs tabular-nums">
                        <span className="inline-flex items-center gap-1 text-muted-foreground">
                          <Video className="h-3 w-3" />
                          {emp.meetingsParticipated}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
