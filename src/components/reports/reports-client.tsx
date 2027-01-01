"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  CalendarClock,
  CheckSquare,
  Download,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  GanttChart,
  LayoutDashboard,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import {
  computeBiReportData,
  type BiDailyProgressInput,
  type BiEmployeeInput,
  type BiMeetingInput,
  type BiMilestoneInput,
  type BiProjectInput,
  type BiTaskInput,
  type BiTeamInput,
  type ReportFilterState,
} from "@/lib/reports-engine";
import { formatIST } from "@/lib/timezone";
import { DashboardSkeleton } from "@/components/shared/loading-skeleton";
import type { SavedReportRow } from "@/components/reports/bi-tasks-meetings-custom-tabs";

const BiOverviewTab = dynamic(
  () => import("@/components/reports/bi-overview-tab").then((m) => m.BiOverviewTab),
  { ssr: false, loading: () => <DashboardSkeleton /> }
);
const BiProjectsTab = dynamic(
  () => import("@/components/reports/bi-projects-teams-tabs").then((m) => m.BiProjectsTab),
  { ssr: false, loading: () => <DashboardSkeleton /> }
);
const BiTeamsTab = dynamic(
  () => import("@/components/reports/bi-projects-teams-tabs").then((m) => m.BiTeamsTab),
  { ssr: false, loading: () => <DashboardSkeleton /> }
);
const BiEmployeesTab = dynamic(
  () => import("@/components/reports/bi-employees-tab").then((m) => m.BiEmployeesTab),
  { ssr: false, loading: () => <DashboardSkeleton /> }
);
const BiDailyProgressTab = dynamic(
  () => import("@/components/reports/bi-daily-timeline-tabs").then((m) => m.BiDailyProgressTab),
  { ssr: false, loading: () => <DashboardSkeleton /> }
);
const BiTimelinesTab = dynamic(
  () => import("@/components/reports/bi-daily-timeline-tabs").then((m) => m.BiTimelinesTab),
  { ssr: false, loading: () => <DashboardSkeleton /> }
);
const BiTasksTab = dynamic(
  () => import("@/components/reports/bi-tasks-meetings-custom-tabs").then((m) => m.BiTasksTab),
  { ssr: false, loading: () => <DashboardSkeleton /> }
);
const BiMeetingsTab = dynamic(
  () => import("@/components/reports/bi-tasks-meetings-custom-tabs").then((m) => m.BiMeetingsTab),
  { ssr: false, loading: () => <DashboardSkeleton /> }
);
const BiCustomReportTab = dynamic(
  () => import("@/components/reports/bi-tasks-meetings-custom-tabs").then((m) => m.BiCustomReportTab),
  { ssr: false, loading: () => <DashboardSkeleton /> }
);
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input, Label } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/page-header";

const DEFAULT_FILTERS: ReportFilterState = {
  range: "all",
  customStart: "",
  customEnd: "",
  teamId: "all",
  employeeId: "all",
  projectId: "all",
  status: "all",
  priority: "all",
};

export function ReportsClient({
  projects,
  teams,
  employees = [],
  tasks,
  dailyProgress,
  milestones,
  meetings,
  savedReports,
  recentActivities,
  totalOrgMembers,
  isSuperAdmin,
  scopeLabel,
  refreshedAtIso,
}: {
  projects: BiProjectInput[];
  teams: BiTeamInput[];
  employees?: BiEmployeeInput[];
  tasks: BiTaskInput[];
  dailyProgress: BiDailyProgressInput[];
  milestones: BiMilestoneInput[];
  meetings: BiMeetingInput[];
  savedReports: SavedReportRow[];
  recentActivities: { id: string; label: string; actor: string; at: string }[];
  totalOrgMembers: number;
  isSuperAdmin: boolean;
  scopeLabel: string;
  refreshedAtIso: string;
}) {
  const router = useRouter();
  const [filters, setFilters] = React.useState<ReportFilterState>(DEFAULT_FILTERS);
  const [refreshing, setRefreshing] = React.useState(false);

  const computed = React.useMemo(
    () =>
      computeBiReportData({
        projects,
        teams,
        employees,
        tasks,
        dailyProgress,
        milestones,
        meetings,
        filters,
      }),
    [projects, teams, employees, tasks, dailyProgress, milestones, meetings, filters]
  );

  const activeFilterCount =
    (filters.range !== "all" ? 1 : 0) +
    (filters.teamId !== "all" ? 1 : 0) +
    ((filters.employeeId ?? "all") !== "all" ? 1 : 0) +
    (filters.projectId !== "all" ? 1 : 0) +
    (filters.status !== "all" ? 1 : 0) +
    (filters.priority !== "all" ? 1 : 0);

  function handleRefresh() {
    setRefreshing(true);
    router.refresh();
    setTimeout(() => {
      setRefreshing(false);
      toast.success("Analytics data refreshed from live database.");
    }, 500);
  }

  return (
    <div className="space-y-6">
      {/* Top Executive BI Header */}
      <PageHeader
        title="Reports & Business Intelligence"
        description="Enterprise analytics across projects, team productivity, daily progress history, intelligent timelines, tasks, and meetings."
        badge={
          <Badge variant="secondary" className="gap-1.5 text-[11px]">
            <ShieldCheck className="h-3 w-3 text-blue-500" />
            {scopeLabel}
          </Badge>
        }
        actions={
          <div className="print:hidden flex flex-wrap items-center gap-2">
            <span className="hidden items-center gap-1 rounded-lg border border-border/80 bg-muted/40 px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground xl:inline-flex">
              <CalendarClock className="h-3.5 w-3.5" />
              Refreshed {formatIST(refreshedAtIso, "dd MMM, HH:mm")} IST
            </span>

            <Button type="button" variant="outline" size="sm" onClick={handleRefresh} disabled={refreshing}>
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              Refresh Data
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" size="sm">
                  <Download className="h-3.5 w-3.5" />
                  Export Reports
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel className="text-[11px]">Export Filtered Dataset</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    void (async () => {
                      const { exportBiPdf } = await import("@/components/reports/bi-exports");
                      exportBiPdf(computed, scopeLabel);
                      toast.success("6+ Page Executive & All-Employee PDF downloaded.");
                    })();
                  }}
                >
                  <FileText className="text-rose-500" />
                  Executive PDF (6+ Pages)
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    void (async () => {
                      const { exportBiExcel } = await import("@/components/reports/bi-exports");
                      exportBiExcel(computed, scopeLabel);
                      toast.success("Multi-sheet Excel workbook exported.");
                    })();
                  }}
                >
                  <FileSpreadsheet className="text-emerald-600" />
                  Excel Workbook (.xlsx)
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    void (async () => {
                      const { exportEmployeesCsv } = await import("@/components/reports/bi-exports");
                      exportEmployeesCsv(computed, scopeLabel);
                      toast.success("All Employees CSV exported.");
                    })();
                  }}
                >
                  <Users className="text-[#FF5800]" />
                  All Employees (.csv)
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    void (async () => {
                      const { exportBiCsv } = await import("@/components/reports/bi-exports");
                      exportBiCsv(computed, scopeLabel);
                      toast.success("Project metrics CSV exported.");
                    })();
                  }}
                >
                  <Download className="text-blue-500" />
                  Project Metrics (.csv)
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => window.print()}>
                  <Printer className="text-muted-foreground" />
                  Print-Friendly View
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      />

      {/* Unified Multi-Dimensional Filter Bar */}
      <Card className="print:hidden border-border/80 bg-card/85 backdrop-blur-md">
        <CardContent className="space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="space-y-1">
              <Label className="text-[11px] font-bold uppercase text-muted-foreground">Date Range</Label>
              <SelectField
                value={filters.range}
                onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value as ReportFilterState["range"] }))}
                className="h-9 text-xs"
              >
                <option value="all">All Time</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="90d">Last 90 Days</option>
                <option value="custom">Custom Range</option>
              </SelectField>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-bold uppercase text-muted-foreground">Team</Label>
              <SelectField
                value={filters.teamId}
                onChange={(e) => setFilters((f) => ({ ...f, teamId: e.target.value }))}
                className="h-9 text-xs"
              >
                <option value="all">All Authorized Teams</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </SelectField>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-bold uppercase text-muted-foreground">Employee</Label>
              <SelectField
                value={filters.employeeId ?? "all"}
                onChange={(e) => setFilters((f) => ({ ...f, employeeId: e.target.value }))}
                className="h-9 text-xs"
              >
                <option value="all">All Employees ({employees.length})</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.full_name}</option>
                ))}
              </SelectField>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-bold uppercase text-muted-foreground">Project</Label>
              <SelectField
                value={filters.projectId}
                onChange={(e) => setFilters((f) => ({ ...f, projectId: e.target.value }))}
                className="h-9 text-xs"
              >
                <option value="all">All Authorized Projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                ))}
              </SelectField>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-bold uppercase text-muted-foreground">Project Status</Label>
              <SelectField
                value={filters.status}
                onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
                className="h-9 text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="not_started">Not Started</option>
                <option value="planning">Planning</option>
                <option value="in_progress">In Progress</option>
                <option value="on_hold">On Hold</option>
                <option value="at_risk">At Risk</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </SelectField>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-bold uppercase text-muted-foreground">Priority</Label>
              <SelectField
                value={filters.priority}
                onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value }))}
                className="h-9 text-xs"
              >
                <option value="all">All Priorities</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </SelectField>
            </div>
          </div>

          {filters.range === "custom" && (
            <div className="grid gap-3 pt-1 sm:grid-cols-2 lg:max-w-md">
              <div className="space-y-1">
                <Label className="text-[11px]">Custom Start Date</Label>
                <Input
                  type="date"
                  value={filters.customStart}
                  onChange={(e) => setFilters((f) => ({ ...f, customStart: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Custom End Date</Label>
                <Input
                  type="date"
                  value={filters.customEnd}
                  onChange={(e) => setFilters((f) => ({ ...f, customEnd: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-muted-foreground">Active Window:</span>
              <Badge variant="outline" className="font-mono text-[11px]">{computed.windowLabel}</Badge>
              {activeFilterCount > 0 && (
                <Badge variant="orange" className="text-[10px]">
                  {activeFilterCount} filter{activeFilterCount === 1 ? "" : "s"} active
                </Badge>
              )}
            </div>
            {activeFilterCount > 0 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setFilters(DEFAULT_FILTERS)}
                className="h-7 gap-1 text-xs"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Filters
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 8 Enterprise BI Navigation Tabs */}
      <Tabs defaultValue="overview" className="space-y-5">
        <TabsList className="print:hidden flex-wrap">
          <TabsTrigger value="overview" className="gap-1.5">
            <LayoutDashboard className="h-3.5 w-3.5" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="projects" className="gap-1.5">
            <FolderKanban className="h-3.5 w-3.5" />
            Projects
          </TabsTrigger>
          <TabsTrigger value="teams" className="gap-1.5">
            <Users className="h-3.5 w-3.5" />
            Teams
          </TabsTrigger>
          <TabsTrigger value="employees" className="gap-1.5">
            <UserCheck className="h-3.5 w-3.5" />
            All Employees
          </TabsTrigger>
          <TabsTrigger value="daily" className="gap-1.5">
            <Activity className="h-3.5 w-3.5" />
            Daily Progress
          </TabsTrigger>
          <TabsTrigger value="timelines" className="gap-1.5">
            <GanttChart className="h-3.5 w-3.5" />
            Timelines
          </TabsTrigger>
          <TabsTrigger value="tasks" className="gap-1.5">
            <CheckSquare className="h-3.5 w-3.5" />
            Tasks
          </TabsTrigger>
          <TabsTrigger value="meetings" className="gap-1.5">
            <Video className="h-3.5 w-3.5" />
            Meetings
          </TabsTrigger>
          <TabsTrigger value="custom" className="gap-1.5">
            <BarChart3 className="h-3.5 w-3.5" />
            <Sparkles className="h-3 w-3 text-blue-500" />
            Custom Reports
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <BiOverviewTab
            data={computed}
            isSuperAdmin={isSuperAdmin}
            totalOrgMembers={totalOrgMembers}
            recentActivities={recentActivities}
          />
        </TabsContent>

        <TabsContent value="projects">
          <BiProjectsTab data={computed} />
        </TabsContent>

        <TabsContent value="teams">
          <BiTeamsTab data={computed} />
        </TabsContent>

        <TabsContent value="employees">
          <BiEmployeesTab data={computed} scopeLabel={scopeLabel} />
        </TabsContent>

        <TabsContent value="daily">
          <BiDailyProgressTab data={computed} />
        </TabsContent>

        <TabsContent value="timelines">
          <BiTimelinesTab data={computed} />
        </TabsContent>

        <TabsContent value="tasks">
          <BiTasksTab data={computed} />
        </TabsContent>

        <TabsContent value="meetings">
          <BiMeetingsTab data={computed} />
        </TabsContent>

        <TabsContent value="custom">
          <BiCustomReportTab data={computed} savedReports={savedReports} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
