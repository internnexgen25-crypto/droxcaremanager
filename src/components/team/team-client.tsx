"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  FolderKanban,
  Loader2,
  Lock,
  MessageCircle,
  Plus,
  Search,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  addTeamMemberAction,
  createTeamAction,
  removeTeamMemberAction,
  updateTeamAction,
} from "@/app/actions/teams";
import { cn, getInitials, ROLE_META } from "@/lib/utils";
import type { Profile, Team } from "@/types/database";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { SelectField } from "@/components/ui/select-field";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, PageHeader } from "@/components/shared/page-header";

export interface TeamCardData extends Team {
  leader?: Pick<Profile, "id" | "full_name"> | null;
  members: { id: string; full_name: string; role: "leader" | "member" }[];
  activeProjects: number;
  completedProjects: number;
  progressPercent: number;
}

export interface DirectoryMember extends Profile {
  departmentName?: string | null;
  openTasks: number;
  completedTasks: number;
  overdueTasks: number;
  estHours: number;
}

function getWorkloadStatus(activeTasks: number, overdueTasks: number): {
  label: "Available" | "Steady" | "Balanced" | "Heavy Load";
  badgeClass: string;
} {
  if (overdueTasks >= 2 || activeTasks >= 7) {
    return {
      label: "Heavy Load",
      badgeClass:
        "border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300",
    };
  }
  if (activeTasks >= 4 || overdueTasks === 1) {
    return {
      label: "Balanced",
      badgeClass:
        "border border-[#F47B45]/35 bg-[#FFF3ED] text-[#C85420] dark:bg-[#F47B45]/15 dark:text-[#FAB798]",
    };
  }
  if (activeTasks >= 1) {
    return {
      label: "Steady",
      badgeClass:
        "border border-[#6965C9]/30 bg-[#F1F0FB] text-[#5551B3] dark:bg-[#6965C9]/20 dark:text-[#CFCDF5]",
    };
  }
  return {
    label: "Available",
    badgeClass:
      "border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300",
  };
}

const TEAM_COLORS = ["#2563EB", "#7C3AED", "#FF5800", "#0D9488", "#06B6D4", "#E11D48"];

export function TeamClient({
  teams,
  directory,
  isSuperAdmin,
  canManageUsers = false,
}: {
  teams: TeamCardData[];
  directory: DirectoryMember[];
  isSuperAdmin: boolean;
  canManageUsers?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [color, setColor] = React.useState("#2563EB");
  const [leaderId, setLeaderId] = React.useState("");
  const [memberIds, setMemberIds] = React.useState<string[]>([]);
  const [dirSearch, setDirSearch] = React.useState("");
  const [dirRole, setDirRole] = React.useState<"all" | "member" | "admin" | "super_admin">("all");
  const [dirDept, setDirDept] = React.useState<string>("all");
  const [workloadLayout, setWorkloadLayout] = React.useState<"table" | "cards">("table");

  const [manageTeam, setManageTeam] = React.useState<TeamCardData | null>(null);
  const [addMemberId, setAddMemberId] = React.useState("");

  const departments = React.useMemo(() => {
    const names = new Set<string>();
    for (const m of directory) {
      if (m.departmentName) names.add(m.departmentName);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [directory]);

  const filteredDirectory = React.useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    return directory.filter((m) => {
      if (dirRole === "member" && m.role !== "member" && m.role !== "team_lead") return false;
      if (dirRole === "admin" && m.role !== "admin" && m.role !== "manager") return false;
      if (dirRole === "super_admin" && m.role !== "super_admin") return false;
      if (dirDept !== "all" && (m.departmentName ?? "Unassigned") !== dirDept) return false;
      if (!q) return true;
      return (
        m.full_name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.designation?.toLowerCase().includes(q) ?? false) ||
        (m.departmentName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [directory, dirSearch, dirRole, dirDept]);

  const sortedByWorkload = React.useMemo(
    () =>
      [...filteredDirectory].sort((a, b) => {
        if (b.overdueTasks !== a.overdueTasks) return b.overdueTasks - a.overdueTasks;
        return b.openTasks - a.openTasks;
      }),
    [filteredDirectory]
  );

  async function handleCreateTeam(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await createTeamAction({
      name,
      description,
      color,
      leaderId,
      memberIds,
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.message || "Unable to create team.");
      return;
    }
    toast.success(res.message || "Team created!");
    setName("");
    setDescription("");
    setLeaderId("");
    setMemberIds([]);
    setOpen(false);
    router.refresh();
  }

  async function handleToggleActive(team: TeamCardData) {
    const res = await updateTeamAction({
      id: team.id,
      name: team.name,
      description: team.description ?? "",
      color: team.color,
      leaderId: team.leader_id ?? "",
      isActive: !team.is_active,
    });
    if (!res.ok) {
      toast.error(res.message || "Unable to update team.");
      return;
    }
    toast.success(team.is_active ? "Team deactivated." : "Team reactivated.");
    router.refresh();
  }

  async function handleAddMember() {
    if (!manageTeam || !addMemberId) return;
    const res = await addTeamMemberAction(manageTeam.id, addMemberId, "member");
    if (!res.ok) {
      toast.error(res.message || "Failed to add member.");
      return;
    }
    setAddMemberId("");
    toast.success("Member assigned.");
    router.refresh();
  }

  async function handleRemoveMember(teamId: string, userId: string) {
    const res = await removeTeamMemberAction(teamId, userId);
    if (!res.ok) {
      toast.error(res.message || "Failed to remove member.");
      return;
    }
    toast.success("Member removed.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Teams & Organization Directory"
        description="Super Admin-governed team workspaces, leadership rosters, capacity tracking, and per-team analytics."
        actions={
          isSuperAdmin ? (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4" />
                  Create Team
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create New Team (Super Admin)</DialogTitle>
                  <DialogDescription>
                    Every team has a unique name and its own dedicated workspace linked to projects.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleCreateTeam} className="space-y-4">
                  <div className="space-y-1">
                    <Label htmlFor="tm-name">Unique Team Name</Label>
                    <Input
                      id="tm-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Clinical Operations"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="tm-desc">Description</Label>
                    <Textarea
                      id="tm-desc"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Scope and mission of this team..."
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="tm-leader">Team Leader / Manager</Label>
                    <SelectField
                      id="tm-leader"
                      value={leaderId}
                      onChange={(e) => setLeaderId(e.target.value)}
                    >
                      <option value="">Select leader (optional)</option>
                      {directory.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name} ({ROLE_META[m.role].label})
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Team Accent Color</Label>
                    <div className="flex gap-2">
                      {TEAM_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setColor(c)}
                          className={cn(
                            "h-7 w-7 rounded-full border-2 transition-transform",
                            color === c ? "scale-110 border-foreground" : "border-transparent"
                          )}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Assign Members</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {directory.map((m) => {
                        const selected = memberIds.includes(m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() =>
                              setMemberIds((prev) =>
                                prev.includes(m.id) ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                              )
                            }
                            className={cn(
                              "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                              selected
                                ? "border-[#2563EB] bg-[#2563EB] text-white"
                                : "border-border bg-card"
                            )}
                          >
                            {m.full_name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={submitting}>
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      Create Team
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          ) : (
            <Badge variant="secondary" className="gap-1.5 py-1.5">
              <Lock className="h-3.5 w-3.5" />
              Super Admin Only to Create Teams
            </Badge>
          )
        }
      />

      <Tabs defaultValue="workload">
        <TabsList>
          <TabsTrigger value="workload">Team Workload ({directory.length})</TabsTrigger>
          <TabsTrigger value="teams">Team Workspaces ({teams.length})</TabsTrigger>
          <TabsTrigger value="directory">Employee Directory ({directory.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="workload" className="space-y-4">
          {/* Workload Filter & Layout Controls */}
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-60">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={dirSearch}
                  onChange={(e) => setDirSearch(e.target.value)}
                  placeholder="Search employee or role..."
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <SelectField
                value={dirDept}
                onChange={(e) => setDirDept(e.target.value)}
                aria-label="Filter workload by department"
                className="h-8 w-44 text-xs"
              >
                <option value="all">All Departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </SelectField>
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden rounded-[10px] border border-border bg-muted/40 p-0.5 text-xs md:inline-flex">
                <button
                  type="button"
                  onClick={() => setWorkloadLayout("table")}
                  className={cn(
                    "rounded-lg px-2.5 py-1 font-medium transition-colors",
                    workloadLayout === "table"
                      ? "bg-[#20212B] text-white dark:bg-[#F47B45]"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Table
                </button>
                <button
                  type="button"
                  onClick={() => setWorkloadLayout("cards")}
                  className={cn(
                    "rounded-lg px-2.5 py-1 font-medium transition-colors",
                    workloadLayout === "cards"
                      ? "bg-[#20212B] text-white dark:bg-[#F47B45]"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Cards
                </button>
              </div>
              {canManageUsers && (
                <Button asChild size="sm" variant="outline">
                  <Link href="/users">Manage Employees</Link>
                </Button>
              )}
            </div>
          </div>

          {sortedByWorkload.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="No matching team members"
              description="Adjust your department or search filter to view employee capacity."
            />
          ) : (
            <>
              {workloadLayout === "table" && (
                <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
                  <div className="overflow-x-auto">
                    <table className="enterprise-table w-full min-w-[760px] text-left text-xs">
                      <thead>
                        <tr>
                          <th className="px-4 py-2.5">Employee</th>
                          <th className="px-3 py-2.5">Department</th>
                          <th className="px-3 py-2.5 text-right">Active Tasks</th>
                          <th className="px-3 py-2.5 text-right">Completed</th>
                          <th className="px-3 py-2.5 text-right">Overdue</th>
                          <th className="px-3 py-2.5">Workload</th>
                          <th className="px-4 py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedByWorkload.map((member) => {
                          const load = getWorkloadStatus(member.openTasks, member.overdueTasks);
                          return (
                            <tr key={member.id}>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2.5">
                                  <Avatar className="h-8 w-8">
                                    <AvatarFallback className="bg-muted text-xs font-semibold">
                                      {getInitials(member.full_name)}
                                    </AvatarFallback>
                                  </Avatar>
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-foreground">
                                      {member.full_name}
                                    </p>
                                    <p className="truncate text-[11px] text-muted-foreground">
                                      {member.designation || ROLE_META[member.role].label}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-3 text-muted-foreground">
                                {member.departmentName || "Unassigned"}
                              </td>
                              <td className="px-3 py-3 text-right font-semibold tabular-nums text-foreground">
                                {member.openTasks}
                              </td>
                              <td className="px-3 py-3 text-right font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                                {member.completedTasks}
                              </td>
                              <td
                                className={cn(
                                  "px-3 py-3 text-right font-semibold tabular-nums",
                                  member.overdueTasks > 0
                                    ? "text-rose-600 dark:text-rose-400"
                                    : "text-muted-foreground"
                                )}
                              >
                                {member.overdueTasks}
                              </td>
                              <td className="px-3 py-3">
                                <span
                                  className={cn(
                                    "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium",
                                    load.badgeClass
                                  )}
                                >
                                  {load.label}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <Button asChild size="xs" variant="ghost">
                                  <Link href={`/tasks?q=${encodeURIComponent(member.full_name)}`}>
                                    View Tasks
                                  </Link>
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div
                className={cn(
                  "grid gap-3.5 md:grid-cols-2 xl:grid-cols-3",
                  workloadLayout === "table" && "md:hidden"
                )}
              >
                {sortedByWorkload.map((member) => {
                  const load = getWorkloadStatus(member.openTasks, member.overdueTasks);
                  return (
                    <Card key={member.id} className="transition-colors hover:border-[#6965C9]/40">
                      <CardContent className="space-y-3.5 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Avatar className="h-9 w-9">
                              <AvatarFallback className="bg-muted text-xs font-semibold">
                                {getInitials(member.full_name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-foreground">
                                {member.full_name}
                              </p>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {member.departmentName || member.designation || ROLE_META[member.role].label}
                              </p>
                            </div>
                          </div>
                          <span
                            className={cn(
                              "shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold",
                              load.badgeClass
                            )}
                          >
                            {load.label}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-muted/35 p-2.5 text-center">
                          <div>
                            <p className="text-base font-semibold tabular-nums text-foreground">
                              {member.openTasks}
                            </p>
                            <p className="text-[10px] text-muted-foreground">Active</p>
                          </div>
                          <div>
                            <p className="text-base font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                              {member.completedTasks}
                            </p>
                            <p className="text-[10px] text-muted-foreground">Completed</p>
                          </div>
                          <div>
                            <p
                              className={cn(
                                "text-base font-semibold tabular-nums",
                                member.overdueTasks > 0
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-muted-foreground"
                              )}
                            >
                              {member.overdueTasks}
                            </p>
                            <p className="text-[10px] text-muted-foreground">Overdue</p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[11px] text-muted-foreground">
                            {member.estHours}h estimated open load
                          </span>
                          <Link
                            href={`/tasks?q=${encodeURIComponent(member.full_name)}`}
                            className="font-medium text-[#6965C9] hover:underline"
                          >
                            Inspect tasks
                          </Link>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="teams">
          {teams.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="No teams created yet"
              description={
                isSuperAdmin
                  ? "Create your first team and assign projects to it."
                  : "Teams created by the Super Admin will appear here."
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {teams.map((team) => (
                <Card
                  key={team.id}
                  className={cn(
                    "group flex h-full flex-col overflow-hidden transition-colors hover:border-indigo-500/45",
                    !team.is_active && "opacity-65"
                  )}
                >
                  <span
                    className="h-1 w-full"
                    style={{ backgroundColor: team.color || "#4F46E5" }}
                  />
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/team/${team.id}`} className="group/title">
                        <CardTitle className="text-base font-semibold transition-colors group-hover/title:text-indigo-600 dark:group-hover/title:text-indigo-400">
                          {team.name}
                        </CardTitle>
                      </Link>
                        <Badge variant={team.is_active ? "success" : "secondary"}>
                          {team.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      <CardDescription className="line-clamp-2">
                        {team.description || "Operational team workspace."}
                      </CardDescription>
                    </CardHeader>

                    <CardContent className="mt-auto space-y-4">
                      <div className="grid grid-cols-3 gap-2 rounded-xl border border-border/60 bg-muted/40 p-3 text-center">
                        <div>
                          <p className="text-lg font-extrabold tabular-nums text-foreground">
                            {team.members.length}
                          </p>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Members
                          </p>
                        </div>
                        <div>
                          <p className="text-lg font-extrabold tabular-nums text-blue-600 dark:text-sky-400">
                            {team.activeProjects}
                          </p>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Active
                          </p>
                        </div>
                        <div>
                          <p className="text-lg font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {team.completedProjects}
                          </p>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Completed
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Sparkles className="h-3 w-3 text-blue-500" />
                            Completion Rate
                          </span>
                          <span className="font-bold tabular-nums text-foreground">
                            {team.progressPercent}%
                          </span>
                        </div>
                        <Progress value={team.progressPercent} />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex -space-x-2">
                          {team.members.slice(0, 5).map((m) => (
                            <Avatar key={m.id} className="h-7 w-7 border-2 border-card" title={m.full_name}>
                              <AvatarFallback className="text-[10px] font-bold">
                                {getInitials(m.full_name)}
                              </AvatarFallback>
                            </Avatar>
                          ))}
                        </div>
                        <span className="truncate text-[11px] text-muted-foreground">
                          Lead:{" "}
                          <strong className="text-foreground">
                            {team.leader?.full_name || "Unassigned"}
                          </strong>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-3">
                        <Button asChild size="sm" className="flex-1">
                          <Link href={`/team/${team.id}`}>
                            Team Details <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/projects?team=${team.id}`} title="View Team Projects">
                            <FolderKanban className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                        {isSuperAdmin && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => setManageTeam(team)}
                              title="Manage members"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => void handleToggleActive(team)}
                            >
                              {team.is_active ? "Disable" : "Enable"}
                            </Button>
                          </>
                        )}
                      </div>
                    </CardContent>
                  </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="directory" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-card p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={dirSearch}
                  onChange={(e) => setDirSearch(e.target.value)}
                  placeholder="Search employees..."
                  className="h-9 pl-8 text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "member", label: "Employees" },
                    { id: "admin", label: "Admins" },
                    { id: "super_admin", label: "Super Admins" },
                  ] as const
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setDirRole(r.id)}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                      dirRole === r.id
                        ? "bg-foreground text-background"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
            {canManageUsers && (
              <Button asChild size="sm" variant="gradient">
                <Link href="/users">
                  <UserPlus className="h-3.5 w-3.5" />
                  Create / Manage Employee IDs
                </Link>
              </Button>
            )}
          </div>

          {filteredDirectory.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="No employees found"
              description="Try another search filter or add employees from Employee & User Management."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredDirectory.map((member) => {
                const roleMeta = ROLE_META[member.role];
                const load = getWorkloadStatus(member.openTasks, member.overdueTasks);
                return (
                  <Card key={member.id} className="transition-colors hover:border-[#6965C9]/40">
                    <CardContent className="space-y-4 p-5">
                      <div className="flex items-start gap-3">
                        <Avatar className="h-10 w-10">
                          <AvatarFallback className="bg-muted font-semibold text-foreground">
                            {getInitials(member.full_name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-semibold">{member.full_name}</p>
                            <span className={cn("rounded-md px-2 py-0.5 text-[10px] font-semibold", roleMeta.badgeClass)}>
                              {roleMeta.label}
                            </span>
                          </div>
                          <p className="truncate text-xs text-muted-foreground">
                            {member.designation || roleMeta.label}
                            {member.departmentName ? ` · ${member.departmentName}` : ""}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">{member.email}</p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between border-t border-border/70 pt-3 text-xs text-muted-foreground">
                        <span>
                          {member.openTasks} active · {member.completedTasks} done
                          {member.overdueTasks > 0 ? ` · ${member.overdueTasks} overdue` : ""}
                        </span>
                        <span className={cn("rounded-md px-2 py-0.5 text-[10px] font-semibold", load.badgeClass)}>
                          {load.label}
                        </span>
                      </div>
                      <div className="flex justify-end gap-2">
                        <Button asChild size="sm" variant="ghost" className="h-7 px-2 text-xs">
                          <Link href={`/tasks?q=${encodeURIComponent(member.full_name)}`}>
                            View Tasks
                          </Link>
                        </Button>
                        <Button asChild size="sm" variant="ghost" className="h-7 px-2 text-xs">
                          <Link href="/chat">
                            <MessageCircle className="h-3.5 w-3.5 text-[#6965C9]" />
                            Message
                          </Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Manage Team Members Dialog (Super Admin) */}
      <Dialog open={Boolean(manageTeam)} onOpenChange={(o) => !o && setManageTeam(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage {manageTeam?.name} Members</DialogTitle>
            <DialogDescription>Assign or remove employees from this team workspace.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex gap-2">
              <SelectField value={addMemberId} onChange={(e) => setAddMemberId(e.target.value)} className="flex-1">
                <option value="">Select employee to add...</option>
                {directory
                  .filter((d) => !manageTeam?.members.some((m) => m.id === d.id))
                  .map((d) => (
                    <option key={d.id} value={d.id}>{d.full_name}</option>
                  ))}
              </SelectField>
              <Button type="button" onClick={handleAddMember} disabled={!addMemberId}>Add</Button>
            </div>
            <div className="space-y-2">
              {manageTeam?.members.map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs">
                  <span className="font-semibold">{m.full_name} <Badge variant="secondary" className="ml-1 capitalize">{m.role}</Badge></span>
                  <button type="button" onClick={() => void handleRemoveMember(manageTeam.id, m.id)} className="rounded p-1 text-muted-foreground hover:bg-red-50 hover:text-red-600">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
