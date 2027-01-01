"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarClock,
  CheckCircle2,
  FolderKanban,
  MoreHorizontal,
  Pencil,
  Plus,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { updateProjectStatusAction } from "@/app/actions/projects";
import { formatISTDate } from "@/lib/timezone";
import { cn, getInitials, PRIORITY_META } from "@/lib/utils";
import type {
  Department,
  Profile,
  Project,
  ProjectStatus,
  TaskPriority,
  Team,
} from "@/types/database";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { SelectField } from "@/components/ui/select-field";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EASE_STANDARD } from "@/components/motion/motion-primitives";
import { EmptyState, PageHeader } from "@/components/shared/page-header";

export interface ProjectSummary extends Omit<Project, "owner" | "department" | "creator"> {
  owner?: Pick<Profile, "id" | "full_name"> | null;
  creatorName?: string | null;
  department?: Pick<Department, "id" | "name"> | null;
  teamName?: string | null;
  teamColor?: string | null;
  teamMembersList?: {
    id: string;
    full_name: string;
    email?: string;
    designation?: string | null;
  }[];
  assignedEmployeeCount?: number;
  totalTasks: number;
  completedTasks: number;
  predictedDate?: string | null;
  healthLabel?: string;
  scheduleHealth?: string;
}

const PROJECT_STATUS_OPTIONS: { value: ProjectStatus; label: string }[] = [
  { value: "not_started", label: "Not Started" },
  { value: "planning", label: "Planning" },
  { value: "in_progress", label: "In Progress" },
  { value: "on_hold", label: "On Hold" },
  { value: "at_risk", label: "At Risk" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

export function ProjectsClient({
  projects,
  teams,
  canManageProjects,
  initialTeamFilter = "all",
}: {
  projects: ProjectSummary[];
  teams: Pick<Team, "id" | "name" | "color">[];
  canManageProjects: boolean;
  initialTeamFilter?: string;
}) {
  const router = useRouter();
  const [teamFilter, setTeamFilter] = React.useState(initialTeamFilter);

  const scoped = projects.filter(
    (p) => teamFilter === "all" || p.team_id === teamFilter
  );
  const activeList = scoped.filter(
    (p) => p.status !== "completed" && p.status !== "cancelled"
  );
  const completedList = scoped.filter((p) => p.status === "completed");

  function renderCards(list: ProjectSummary[]) {
    if (list.length === 0) {
      return (
        <EmptyState
          icon={<FolderKanban className="h-5 w-5" />}
          title="No projects in this view"
          description="Create a project with start/end dates and assign employees to track deliverables, progress, and timelines."
          action={
            canManageProjects ? (
              <Button asChild variant="gradient">
                <Link href="/projects/new">
                  <Plus className="h-4 w-4" />
                  Create Project
                </Link>
              </Button>
            ) : undefined
          }
        />
      );
    }

    return (
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {list.map((project, idx) => {
          const pct =
            project.status === "completed"
              ? 100
              : project.totalTasks > 0
                ? Math.round((project.completedTasks / project.totalTasks) * 100)
                : Number(project.completion_percent ?? 0);
          const pMeta =
            PRIORITY_META[(project.priority ?? "medium") as TaskPriority];
          const atRisk =
            project.scheduleHealth === "at_risk" ||
            project.scheduleHealth === "delayed" ||
            project.status === "at_risk";
          const isCompleted = project.status === "completed";
          const members = project.teamMembersList ?? [];
          const assignedCount =
            project.assignedEmployeeCount ?? members.length;
          const creatorLabel =
            project.creatorName ?? project.owner?.full_name ?? null;

          return (
            <motion.div
              key={project.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.28,
                delay: Math.min(idx * 0.04, 0.28),
                ease: EASE_STANDARD,
              }}
            >
              <Card
                className={cn(
                  "group relative flex h-full flex-col overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:border-blue-500/50 hover:shadow-elevated dark:hover:border-sky-400/40",
                  atRisk && !isCompleted && "hover:border-rose-500/50"
                )}
              >
                <span
                  className="h-1.5 w-full"
                  style={{
                    background: isCompleted
                      ? "linear-gradient(90deg, #059669, #10B981)"
                      : atRisk
                        ? "linear-gradient(90deg, #E11D48, #FF5800)"
                        : `linear-gradient(90deg, ${project.color || "#2563EB"}, #7C3AED)`,
                  }}
                />
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md border border-border/80 bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-bold text-foreground">
                        {project.code}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold",
                          pMeta.badgeClass
                        )}
                      >
                        <span
                          className={cn("h-1.5 w-1.5 rounded-full", pMeta.dotClass)}
                        />
                        {pMeta.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <Badge
                        variant={
                          isCompleted
                            ? "success"
                            : atRisk
                              ? "destructive"
                              : "secondary"
                        }
                        className="text-[10px] capitalize"
                      >
                        {project.status.replaceAll("_", " ")}
                      </Badge>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disableMotion
                            className="h-7 w-7 rounded-lg"
                            aria-label="Project actions"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuLabel className="text-[11px]">
                            Project Actions
                          </DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem asChild>
                            <Link href={`/projects/${project.id}`}>
                              View Project Details
                            </Link>
                          </DropdownMenuItem>
                          {canManageProjects && (
                            <DropdownMenuItem asChild>
                              <Link href={`/projects/${project.id}/edit`}>
                                <Pencil className="mr-2 h-3.5 w-3.5" />
                                Edit Project &amp; Team
                              </Link>
                            </DropdownMenuItem>
                          )}
                          {project.team_id && (
                            <DropdownMenuItem asChild>
                              <Link href={`/team/${project.team_id}`}>
                                View Team Workspace
                              </Link>
                            </DropdownMenuItem>
                          )}
                          {canManageProjects && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">
                                Set Status
                              </DropdownMenuLabel>
                              {PROJECT_STATUS_OPTIONS.map((opt) => (
                                <DropdownMenuItem
                                  key={opt.value}
                                  onSelect={async () => {
                                    await updateProjectStatusAction(
                                      project.id,
                                      opt.value
                                    );
                                    toast.success(
                                      `Status updated to ${opt.label}`
                                    );
                                    router.refresh();
                                  }}
                                >
                                  {opt.label}
                                </DropdownMenuItem>
                              ))}
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>

                  <Link
                    href={`/projects/${project.id}`}
                    className="group/title block pt-1.5"
                  >
                    <CardTitle className="text-lg transition-colors group-hover/title:text-blue-600 dark:group-hover/title:text-sky-400">
                      {project.name}
                    </CardTitle>
                  </Link>
                  <CardDescription className="line-clamp-2">
                    {project.description || "No description provided."}
                  </CardDescription>
                </CardHeader>

                <CardContent className="mt-auto space-y-4">
                  {/* Creator & Assigned Team Count */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-muted/50 px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                      <Users className="h-3 w-3 text-[#2563EB]" />
                      {assignedCount} employee{assignedCount === 1 ? "" : "s"}
                    </span>

                    {creatorLabel && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                        <UserCheck className="h-3 w-3 text-blue-500" />
                        Created by{" "}
                        <strong className="text-foreground">{creatorLabel}</strong>
                      </span>
                    )}
                  </div>

                  {/* Animated Progress Indicator */}
                  <div className="space-y-1.5 rounded-xl border border-border/70 bg-muted/30 p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        <strong className="text-foreground">
                          {project.completedTasks}
                        </strong>
                        /{project.totalTasks} deliverables
                      </span>
                      <span className="font-extrabold tabular-nums text-foreground">
                        {pct}%
                      </span>
                    </div>
                    <Progress
                      value={pct}
                      indicatorClassName={
                        isCompleted
                          ? "from-emerald-500 to-teal-400"
                          : atRisk
                            ? "from-rose-600 to-amber-500"
                            : undefined
                      }
                    />
                  </div>

                  {/* Dates Strip: Start / End / Forecast */}
                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-border/60 bg-background/60 px-2.5 py-2 text-[10px]">
                    <div>
                      <p className="flex items-center gap-1 font-medium text-muted-foreground">
                        <Calendar className="h-2.5 w-2.5" /> Start
                      </p>
                      <p className="mt-0.5 font-bold tabular-nums text-foreground">
                        {project.start_date
                          ? formatISTDate(project.start_date)
                          : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="flex items-center gap-1 font-medium text-muted-foreground">
                        <CalendarClock className="h-2.5 w-2.5" /> End Date
                      </p>
                      <p className="mt-0.5 font-bold tabular-nums text-foreground">
                        {project.due_date ? formatISTDate(project.due_date) : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="flex items-center gap-1 font-medium text-muted-foreground">
                        <Sparkles className="h-2.5 w-2.5 text-blue-500" />
                        {isCompleted ? "Actual" : "Forecast"}
                      </p>
                      <p className="mt-0.5 font-bold tabular-nums text-blue-600 dark:text-sky-400">
                        {isCompleted
                          ? formatISTDate(project.actual_completed_at)
                          : project.predictedDate
                            ? formatISTDate(project.predictedDate)
                            : "Calculating"}
                      </p>
                    </div>
                  </div>

                  {atRisk && !isCompleted && (
                    <p className="inline-flex w-full items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/80 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      {project.healthLabel || "At Risk"}
                    </p>
                  )}

                  {isCompleted && (
                    <p className="inline-flex w-full items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      Completed &amp; Verified (
                      {formatISTDate(project.actual_completed_at)})
                    </p>
                  )}

                  {/* Footer: Assigned Employee Avatars + Open Link */}
                  <div className="flex items-center justify-between border-t border-border/70 pt-3 text-xs">
                    <div className="flex items-center gap-1.5">
                      {members.length > 0 ? (
                        <div className="flex -space-x-2">
                          {members.slice(0, 4).map((m) => (
                            <Avatar
                              key={m.id}
                              className="h-6 w-6 border-2 border-card"
                              title={m.full_name}
                            >
                              <AvatarFallback className="text-[9px] font-bold">
                                {getInitials(m.full_name)}
                              </AvatarFallback>
                            </Avatar>
                          ))}
                          {members.length > 4 && (
                            <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-card bg-muted text-[9px] font-bold text-foreground">
                              +{members.length - 4}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">
                          No employees assigned
                        </span>
                      )}
                    </div>
                    <Link
                      href={`/projects/${project.id}`}
                      className="inline-flex items-center gap-1 font-bold text-blue-600 hover:underline dark:text-sky-400"
                    >
                      View Details <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects & Portfolio Lifecycle"
        description="Projects with assigned employee teams, creator accountability, real progress percentages, and milestone timelines."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {teams.length > 0 && (
              <SelectField
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                className="h-9 w-44"
                aria-label="Filter projects by team"
              >
                <option value="all">All Teams</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </SelectField>
            )}
            {canManageProjects && (
              <Button asChild variant="gradient">
                <Link href="/projects/new">
                  <Plus className="h-4 w-4" />
                  Create Project
                </Link>
              </Button>
            )}
          </div>
        }
      />

      <Tabs defaultValue="active">
        <TabsList>
          <TabsTrigger value="active">
            Active &amp; Planning ({activeList.length})
          </TabsTrigger>
          <TabsTrigger value="completed">
            Completed Projects ({completedList.length})
          </TabsTrigger>
          <TabsTrigger value="all">All ({scoped.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="active">{renderCards(activeList)}</TabsContent>
        <TabsContent value="completed">{renderCards(completedList)}</TabsContent>
        <TabsContent value="all">{renderCards(scoped)}</TabsContent>
      </Tabs>
    </div>
  );
}
