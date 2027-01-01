"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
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
import { EASE_STANDARD } from "@/components/motion/motion-primitives";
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
  estHours: number;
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

  const [manageTeam, setManageTeam] = React.useState<TeamCardData | null>(null);
  const [addMemberId, setAddMemberId] = React.useState("");

  const filteredDirectory = React.useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    return directory.filter((m) => {
      if (dirRole === "member" && m.role !== "member" && m.role !== "team_lead") return false;
      if (dirRole === "admin" && m.role !== "admin" && m.role !== "manager") return false;
      if (dirRole === "super_admin" && m.role !== "super_admin") return false;
      if (!q) return true;
      return (
        m.full_name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.designation?.toLowerCase().includes(q) ?? false) ||
        (m.departmentName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [directory, dirSearch, dirRole]);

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

      <Tabs defaultValue="teams">
        <TabsList>
          <TabsTrigger value="teams">Team Workspaces ({teams.length})</TabsTrigger>
          <TabsTrigger value="directory">Employee Directory ({directory.length})</TabsTrigger>
        </TabsList>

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
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {teams.map((team, idx) => (
                <motion.div
                  key={team.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, delay: Math.min(idx * 0.04, 0.25), ease: EASE_STANDARD }}
                >
                  <Card
                    className={cn(
                      "group flex h-full flex-col overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:border-blue-500/45 hover:shadow-elevated",
                      !team.is_active && "opacity-65"
                    )}
                  >
                    <span
                      className="h-1.5 w-full"
                      style={{
                        background: `linear-gradient(90deg, ${team.color || "#2563EB"}, #7C3AED)`,
                      }}
                    />
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/team/${team.id}`} className="group/title">
                          <CardTitle className="text-lg transition-colors group-hover/title:text-blue-600 dark:group-hover/title:text-sky-400">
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
                </motion.div>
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
                const cap = Number(member.weekly_capacity_hours || 40);
                const utilization = Math.min(Math.round((member.estHours / cap) * 100), 100);
                const roleMeta = ROLE_META[member.role];
                return (
                  <Card key={member.id} className="transition-all hover:-translate-y-0.5 hover:border-blue-500/40">
                    <CardContent className="space-y-4 p-5">
                      <div className="flex items-start gap-3">
                        <Avatar className="h-10 w-10">
                          <AvatarFallback className="bg-gradient-to-br from-[#2563EB]/15 to-[#FF5800]/15 font-bold">
                            {getInitials(member.full_name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-semibold">{member.full_name}</p>
                            <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", roleMeta.badgeClass)}>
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
                      <div className="space-y-1.5 border-t border-border/70 pt-3">
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>{member.openTasks} open tasks · {member.estHours}h est.</span>
                          <span className="font-semibold tabular-nums text-foreground">{utilization}%</span>
                        </div>
                        <Progress value={utilization} />
                      </div>
                      <div className="flex justify-end">
                        <Button asChild size="sm" variant="ghost" className="h-7 px-2 text-xs">
                          <Link href="/chat">
                            <MessageCircle className="h-3.5 w-3.5 text-[#2563EB]" />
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
