"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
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
import {
  Activity,
  BarChart3,
  FolderKanban,
  Gauge,
  PieChart as PieChartIcon,
  Users,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface ChartDatum {
  name: string;
  value: number;
  color: string;
}

export interface VelocityDatum {
  day: string;
  created: number;
  completed: number;
}

export interface ProjectHealthDatum {
  name: string;
  completed: number;
  open: number;
  actualPercent: number;
  plannedPercent: number;
}

export interface TeamComparisonDatum {
  name: string;
  active: number;
  completed: number;
  avgRate: number;
}

export interface DashboardChartsProps {
  totalTasks: number;
  completionRate: number;
  statusData: ChartDatum[];
  priorityData: ChartDatum[];
  velocityData7d: VelocityDatum[];
  velocityData30d: VelocityDatum[];
  projectHealthData: ProjectHealthDatum[];
  teamComparisonData: TeamComparisonDatum[];
}

function ChartEmpty({ icon, message }: { icon: React.ReactNode; message: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 px-4 text-center">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        {icon}
      </div>
      <p className="mt-2 text-xs font-medium text-foreground">No chart data yet</p>
      <p className="mt-0.5 max-w-[220px] text-[11px] text-muted-foreground">{message}</p>
    </div>
  );
}

const TOOLTIP_STYLE = {
  borderRadius: "8px",
  border: "1px solid hsl(var(--border))",
  background: "hsl(var(--card))",
  fontSize: "12px",
  boxShadow: "0 8px 20px rgba(0,0,0,0.12)",
};

export function DashboardCharts({
  totalTasks,
  completionRate,
  statusData,
  priorityData,
  velocityData7d,
  velocityData30d,
  projectHealthData,
  teamComparisonData,
}: DashboardChartsProps) {
  const [range, setRange] = React.useState<"7d" | "30d">("7d");
  const activeVelocity = range === "7d" ? velocityData7d : velocityData30d;
  const hasVelocity = activeVelocity.some((d) => d.created > 0 || d.completed > 0);
  const hasProjects = projectHealthData.length > 0;
  const hasTeams = teamComparisonData.length > 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-5">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Activity className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                  Task Velocity &amp; Throughput
                </CardTitle>
                <CardDescription>Created vs. completed trend (IST).</CardDescription>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="inline-flex rounded-md border border-border bg-muted/50 p-0.5 text-[11px] font-medium">
                  <button
                    type="button"
                    onClick={() => setRange("7d")}
                    className={cn(
                      "rounded px-2 py-0.5 transition-colors",
                      range === "7d"
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    7D
                  </button>
                  <button
                    type="button"
                    onClick={() => setRange("30d")}
                    className={cn(
                      "rounded px-2 py-0.5 transition-colors",
                      range === "30d"
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    30D
                  </button>
                </div>
                <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  {completionRate}%
                </span>
              </div>
            </div>
          </CardHeader>
          <CardContent className="h-[230px] pt-2">
            {!hasVelocity ? (
              <ChartEmpty
                icon={<Activity className="h-4 w-4" />}
                message="Create or complete tasks to visualize your execution trend."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={activeVelocity}
                  margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="entCreated" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#4F46E5" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="entCompleted" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.16} />
                  <XAxis dataKey="day" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Area
                    type="monotone"
                    dataKey="created"
                    name="Created"
                    stroke="#4F46E5"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#entCreated)"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    name="Completed"
                    stroke="#10B981"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#entCompleted)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <BarChart3 className="h-4 w-4 text-[#FF5800]" aria-hidden="true" />
              Tasks by Priority
            </CardTitle>
            <CardDescription>Distribution across priority bands.</CardDescription>
          </CardHeader>
          <CardContent className="h-[230px] pt-2">
            {totalTasks === 0 ? (
              <ChartEmpty
                icon={<BarChart3 className="h-4 w-4" />}
                message="Priority breakdown activates as tasks are created."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={priorityData}
                  margin={{ top: 10, right: 8, left: -24, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.16} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip cursor={{ fill: "rgba(79, 70, 229, 0.06)" }} contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="value" name="Tasks" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                    {priorityData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-3">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <PieChartIcon className="h-4 w-4 text-blue-500" aria-hidden="true" />
              Status Mix
            </CardTitle>
            <CardDescription>Workflow stage split.</CardDescription>
          </CardHeader>
          <CardContent className="flex h-[230px] flex-col justify-between pt-1">
            {totalTasks === 0 ? (
              <ChartEmpty
                icon={<PieChartIcon className="h-4 w-4" />}
                message="Status breakdown activates automatically with tasks."
              />
            ) : (
              <>
                <div className="relative h-[145px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={44}
                        outerRadius={66}
                        cornerRadius={4}
                        paddingAngle={3}
                        isAnimationActive={false}
                      >
                        {statusData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-lg font-semibold leading-none tabular-nums text-foreground">
                      {totalTasks}
                    </span>
                    <span className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                      Total
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-1">
                  {statusData.slice(0, 4).map((item) => (
                    <div key={item.name} className="flex items-center gap-1.5 text-[11px]">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate text-muted-foreground">{item.name}</span>
                      <span className="ml-auto font-semibold tabular-nums text-foreground">
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {(hasProjects || hasTeams) && (
        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Gauge className="h-4 w-4 text-[#FF5800]" aria-hidden="true" />
                Planned vs. Actual Project Progress
              </CardTitle>
              <CardDescription>
                Actual completion % vs. expected pace across projects.
              </CardDescription>
            </CardHeader>
            <CardContent className="h-[220px] pt-2">
              {!hasProjects ? (
                <ChartEmpty
                  icon={<FolderKanban className="h-4 w-4" />}
                  message="Assign tasks to projects to compare actual vs. expected progress."
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={projectHealthData}
                    margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.16} vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar
                      dataKey="actualPercent"
                      name="Actual %"
                      fill="#4F46E5"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={28}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="plannedPercent"
                      name="Expected %"
                      stroke="#FF5800"
                      strokeWidth={2}
                      dot={{ r: 3.5, fill: "#FF5800" }}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Users className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                Team Delivery Comparison
              </CardTitle>
              <CardDescription>Active vs. completed projects per team.</CardDescription>
            </CardHeader>
            <CardContent className="h-[220px] pt-2">
              {!hasTeams ? (
                <ChartEmpty
                  icon={<Users className="h-4 w-4" />}
                  message="Create teams and assign projects to compare performance."
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={teamComparisonData}
                    margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.16} vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar dataKey="active" name="Active Projects" fill="#4F46E5" radius={[5, 5, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                    <Bar dataKey="completed" name="Completed Projects" fill="#10B981" radius={[5, 5, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
