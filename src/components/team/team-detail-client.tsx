"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  FolderKanban,
  Gauge,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatIST, formatISTDate } from "@/lib/timezone";
import { cn, getInitials, PRIORITY_META } from "@/lib/utils";
import type { Project, TaskPriority, Team } from "@/types/database";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { AnimatedProgressRing, EASE_STANDARD } from "@/components/motion/motion-primitives";

export interface TeamDetailMember {
  id: string;
  full_name: string;
  email: string;
  designation: string | null;
  teamRole: "leader" | "member";
  openTasks: number;
  completedTasks: number;
  estHours: number;
  weeklyCapacity: number;
}

export interface TeamDetailProject extends Pick<Project, "id" | "code" | "name" | "status" | "priority" | "due_date" | "completion_percent"> {
  totalTasks: number;
  completedTasks: number;
}

export interface TeamDetailActivity {
  id: string;
  projectName: string;
  actorName: string;
  action: string;
  createdAt: string;
}

export function TeamDetailClient({
  team,
  leaderName,
  members,
  projects,
  activities,
}: {
  team: Team;
  leaderName: string | null;
  members: TeamDetailMember[];
  projects: TeamDetailProject[];
  activities: TeamDetailActivity[];
}) {
  const activeCount = projects.filter(
    (p) => p.status !== "completed" && p.status !== "cancelled"
  ).length;
  const completedCount = projects.filter((p) => p.status === "completed").length;
  const avgCompletion =
    projects.length > 0
      ? Math.round(
          projects.reduce(
            (sum, p) => sum + (p.status === "completed" ? 100 : Number(p.completion_percent ?? 0)),
            0
          ) / projects.length
        )
      : 0;

  const projectPerfData = projects.map((p) => ({
    name: p.code,
    completion: p.status === "completed" ? 100 : Number(p.completion_percent ?? 0),
  }));

  const workloadData = members.map((m) => ({
    name: m.full_name.split(" ")[0] || m.full_name,
    assignedHours: m.estHours,
    capacity: m.weeklyCapacity,
  }));

  return (
    <div className="space-y-6">
      {/* Team Hero Header */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: EASE_STANDARD }}
        className="relative overflow-hidden rounded-3xl border border-border/80 bg-card p-6 surface-elevated"
      >
        <span
          className="absolute inset-x-0 top-0 h-1.5"
          style={{
            background: `linear-gradient(90deg, ${team.color || "#2563EB"}, #7C3AED, #06B6D4)`,
          }}
        />
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <Link
              href="/team"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-blue-600 dark:hover:text-sky-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Teams Directory
            </Link>

            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className="h-4 w-4 rounded-full ring-4 ring-black/5 dark:ring-white/10"
                style={{ backgroundColor: team.color || "#2563EB" }}
              />
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{team.name}</h1>
              <Badge variant={team.is_active ? "success" : "secondary"}>
                {team.is_active ? "Active Team" : "Inactive"}
              </Badge>
            </div>

            {team.description && (
              <p className="max-w-2xl text-sm text-muted-foreground">{team.description}</p>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-muted-foreground">
              <span>
                Team Leader: <strong className="text-foreground">{leaderName || "Unassigned"}</strong>
              </span>
              <span>
                Roster: <strong className="text-foreground">{members.length} members</strong>
              </span>
              <span>
                Portfolio: <strong className="text-foreground">{activeCount} active · {completedCount} completed</strong>
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-4 rounded-2xl border border-border/80 bg-muted/35 p-4">
            <AnimatedProgressRing
              value={avgCompletion}
              size={100}
              strokeWidth={9}
              colorFrom={team.color || "#2563EB"}
              colorTo="#06B6D4"
              label={`${avgCompletion}%`}
              sublabel="Avg Rate"
            />
            <div className="space-y-1 text-xs">
              <p className="font-bold text-foreground">Team Productivity</p>
              <p className="text-muted-foreground">{projects.length} assigned projects</p>
              <Link
                href={`/projects?team=${team.id}`}
                className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline dark:text-sky-400"
              >
                Filter Projects <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Performance & Workload Charts */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="h-4 w-4 text-blue-500" />
              Assigned Project Completion
            </CardTitle>
            <CardDescription>Real completion percentage per project owned by this team.</CardDescription>
          </CardHeader>
          <CardContent className="h-60 pt-2">
            {projectPerfData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No projects assigned to this team yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={projectPerfData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid hsl(var(--border))",
                      background: "hsl(var(--card))",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="completion" name="Completion %" fill="#2563EB" radius={[8, 8, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Gauge className="h-4 w-4 text-violet-500" />
              Member Workload Distribution
            </CardTitle>
            <CardDescription>Assigned task estimated hours vs. weekly capacity.</CardDescription>
          </CardHeader>
          <CardContent className="h-60 pt-2">
            {workloadData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No members assigned to this team yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={workloadData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis unit="h" tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid hsl(var(--border))",
                      background: "hsl(var(--card))",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="assignedHours" name="Assigned (h)" fill="#7C3AED" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="capacity" name="Weekly Cap (h)" fill="#06B6D4" radius={[6, 6, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Member Directory */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-blue-500" />
            Team Member Directory ({members.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {members.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No members in this team yet.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {members.map((m) => {
                const util = Math.min(Math.round((m.estHours / Math.max(1, m.weeklyCapacity)) * 100), 100);
                return (
                  <div key={m.id} className="space-y-3 rounded-2xl border border-border/80 p-4">
                    <div className="flex items-start gap-3">
                      <Avatar className="h-10 w-10">
                        <AvatarFallback>{getInitials(m.full_name)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-bold">{m.full_name}</p>
                          <Badge variant={m.teamRole === "leader" ? "orange" : "secondary"} className="capitalize text-[10px]">
                            {m.teamRole}
                          </Badge>
                        </div>
                        <p className="truncate text-xs text-muted-foreground">{m.designation || m.email}</p>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-muted-foreground">
                        <span>{m.openTasks} open · {m.completedTasks} done</span>
                        <span className="font-bold tabular-nums text-foreground">{util}% load</span>
                      </div>
                      <Progress value={util} className="h-1.5" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Assigned Projects + Activity Feed */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FolderKanban className="h-4 w-4 text-emerald-500" />
              Assigned Projects ({projects.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {projects.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">No projects linked to this team.</p>
            ) : (
              <div className="space-y-3">
                {projects.map((p) => {
                  const pct = p.status === "completed" ? 100 : Number(p.completion_percent ?? 0);
                  const pm = PRIORITY_META[(p.priority ?? "medium") as TaskPriority];
                  return (
                    <Link
                      key={p.id}
                      href={`/projects/${p.id}`}
                      className="block rounded-xl border border-border/80 p-3.5 transition-all hover:-translate-y-0.5 hover:border-blue-500/45"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-muted-foreground">{p.code}</span>
                          <p className="text-sm font-bold text-foreground">{p.name}</p>
                        </div>
                        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold", pm.badgeClass)}>
                          {pm.label}
                        </span>
                      </div>
                      <div className="mt-2.5 flex items-center gap-2">
                        <Progress value={pct} className="h-1.5" />
                        <span className="w-8 text-right text-xs font-bold tabular-nums">{pct}%</span>
                      </div>
                      <p className="mt-1.5 text-[11px] text-muted-foreground">
                        {p.completedTasks}/{p.totalTasks} tasks · Target {formatISTDate(p.due_date)}
                      </p>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-blue-500" />
              Team Activity Feed
            </CardTitle>
          </CardHeader>
          <CardContent>
            {activities.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">No project activities recorded yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {activities.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 rounded-xl border border-border/80 px-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">
                        {a.projectName}: {a.action.replaceAll("_", " ")}
                      </p>
                      <p className="text-[11px] text-muted-foreground">by {a.actorName}</p>
                    </div>
                    <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                      {formatIST(a.createdAt, "dd MMM, HH:mm")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
