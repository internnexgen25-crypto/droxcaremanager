"use client";

import * as React from "react";
import { motion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  ComposedChart,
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
import { EASE_STANDARD } from "@/components/motion/motion-primitives";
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

interface DashboardChartsProps {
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
    <div className="enterprise-grid-pattern flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 text-center">
      <motion.div
        animate={{ scale: [1, 1.06, 1] }}
        transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
        className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-sky-400"
      >
        {icon}
      </motion.div>
      <p className="mt-2.5 text-xs font-semibold text-foreground">Ready for live telemetry</p>
      <p className="mt-0.5 max-w-[210px] text-[11px] leading-relaxed text-muted-foreground">
        {message}
      </p>
    </div>
  );
}

const TOOLTIP_STYLE = {
  borderRadius: "12px",
  border: "1px solid hsl(var(--border))",
  background: "hsl(var(--card))",
  fontSize: "12px",
  boxShadow: "0 12px 28px rgba(0,0,0,0.16)",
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
    <div className="space-y-6">
      {/* Row 1: Velocity (with 7d/30d filter) + Priority + Status Donut */}
      <div className="grid gap-6 xl:grid-cols-12">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08, ease: EASE_STANDARD }}
          className="xl:col-span-5"
        >
          <Card className="h-full overflow-hidden">
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-blue-500" aria-hidden="true" />
                    Task Velocity &amp; Throughput
                  </CardTitle>
                  <CardDescription>
                    Created vs. completed trend (Asia/Kolkata IST).
                  </CardDescription>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setRange("7d")}
                      className={cn(
                        "rounded-md px-2 py-0.5 transition-all",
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
                        "rounded-md px-2 py-0.5 transition-all",
                        range === "30d"
                          ? "bg-card text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      30D
                    </button>
                  </div>
                  <span className="rounded-full bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-blue-600 dark:text-sky-400">
                    {completionRate}%
                  </span>
                </div>
              </div>
            </CardHeader>
            <CardContent className="h-[250px] pt-2">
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
                        <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.38} />
                        <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="entCompleted" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.38} />
                        <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} />
                    <XAxis dataKey="day" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Area
                      type="monotone"
                      dataKey="created"
                      name="Created"
                      stroke="#3B82F6"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#entCreated)"
                      animationDuration={800}
                    />
                    <Area
                      type="monotone"
                      dataKey="completed"
                      name="Completed"
                      stroke="#06B6D4"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#entCompleted)"
                      animationDuration={950}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.14, ease: EASE_STANDARD }}
          className="xl:col-span-4"
        >
          <Card className="h-full overflow-hidden">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-violet-500" aria-hidden="true" />
                Tasks by Priority
              </CardTitle>
              <CardDescription>
                Urgent (Red) · High (Orange) · Medium (Amber) · Low (Teal).
              </CardDescription>
            </CardHeader>
            <CardContent className="h-[250px] pt-2">
              {totalTasks === 0 ? (
                <ChartEmpty
                  icon={<BarChart3 className="h-4 w-4" />}
                  message="Priority breakdown activates as tasks are scheduled."
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={priorityData}
                    margin={{ top: 10, right: 8, left: -24, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                    <Tooltip cursor={{ fill: "rgba(59, 130, 246, 0.08)" }} contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="value" name="Tasks" radius={[8, 8, 2, 2]} animationDuration={850}>
                      {priorityData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2, ease: EASE_STANDARD }}
          className="xl:col-span-3"
        >
          <Card className="h-full overflow-hidden">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <PieChartIcon className="h-4 w-4 text-cyan-500" aria-hidden="true" />
                Status Mix
              </CardTitle>
              <CardDescription>Live workflow breakdown.</CardDescription>
            </CardHeader>
            <CardContent className="flex h-[250px] flex-col justify-between pt-1">
              {totalTasks === 0 ? (
                <ChartEmpty
                  icon={<PieChartIcon className="h-4 w-4" />}
                  message="Workflow donut activates automatically with tasks."
                />
              ) : (
                <>
                  <div className="relative h-[160px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={statusData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={48}
                          outerRadius={72}
                          cornerRadius={6}
                          paddingAngle={4}
                          animationDuration={900}
                        >
                          {statusData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-xl font-extrabold leading-none tabular-nums text-foreground">
                        {totalTasks}
                      </span>
                      <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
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
                        <span className="ml-auto font-bold tabular-nums text-foreground">
                          {item.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Row 2: Planned vs Actual Project Progress + Team Performance Comparison */}
      <div className="grid gap-6 xl:grid-cols-2">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.25, ease: EASE_STANDARD }}
        >
          <Card className="h-full overflow-hidden">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <Gauge className="h-4 w-4 text-[#FF5800]" aria-hidden="true" />
                Planned vs. Actual Project Progress
              </CardTitle>
              <CardDescription>
                Real completion % vs. expected schedule pace across projects.
              </CardDescription>
            </CardHeader>
            <CardContent className="h-[240px] pt-2">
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
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar
                      dataKey="actualPercent"
                      name="Actual %"
                      fill="#2563EB"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={32}
                      animationDuration={900}
                    />
                    <Line
                      type="monotone"
                      dataKey="plannedPercent"
                      name="Expected %"
                      stroke="#FF5800"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: "#FF5800" }}
                      animationDuration={1000}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.3, ease: EASE_STANDARD }}
        >
          <Card className="h-full overflow-hidden">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <Users className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                Team Performance Comparison
              </CardTitle>
              <CardDescription>
                Active &amp; completed projects plus average delivery rate by team.
              </CardDescription>
            </CardHeader>
            <CardContent className="h-[240px] pt-2">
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
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar dataKey="active" name="Active Projects" fill="#7C3AED" radius={[6, 6, 0, 0]} maxBarSize={26} />
                    <Bar dataKey="completed" name="Completed Projects" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={26} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
