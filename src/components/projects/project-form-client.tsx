"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  FolderKanban,
  Loader2,
  Search,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { createProjectAction, updateProjectAction } from "@/app/actions/projects";
import type { ProjectMemberInput, ProjectMemberRole } from "@/lib/validation/project";
import { cn, getInitials, ROLE_META } from "@/lib/utils";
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
import { Input, Label, Textarea } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";

export interface ProjectEmployeeOption
  extends Pick<Profile, "id" | "full_name" | "email" | "role" | "designation"> {
  departmentName?: string | null;
}

interface ProjectFormClientProps {
  mode: "create" | "edit";
  project?: Project | null;
  initialMembers?: ProjectMemberInput[];
  teams: Pick<Team, "id" | "name" | "color">[];
  departments: Pick<Department, "id" | "name">[];
  employees: ProjectEmployeeOption[];
  currentUserId: string;
}

const COLOR_SWATCHES = ["#2563EB", "#FF5800", "#7C3AED", "#0D9488", "#06B6D4", "#E11D48"];

const PROJECT_STATUS_OPTIONS: { value: ProjectStatus; label: string }[] = [
  { value: "not_started", label: "Not Started" },
  { value: "planning", label: "Planning" },
  { value: "in_progress", label: "In Progress" },
  { value: "on_hold", label: "On Hold" },
  { value: "at_risk", label: "At Risk" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

export function ProjectFormClient({
  mode,
  project,
  initialMembers = [],
  teams,
  departments,
  employees,
  currentUserId,
}: ProjectFormClientProps) {
  const router = useRouter();
  const isEdit = mode === "edit" && Boolean(project);

  const [code, setCode] = React.useState(project?.code ?? "");
  const [name, setName] = React.useState(project?.name ?? "");
  const [description, setDescription] = React.useState(project?.description ?? "");
  const [color, setColor] = React.useState(project?.color ?? "#2563EB");
  const [status, setStatus] = React.useState<ProjectStatus>(
    project?.status === "active" ? "in_progress" : project?.status ?? "planning"
  );
  const [priority, setPriority] = React.useState<TaskPriority>(project?.priority ?? "high");
  const [teamId, setTeamId] = React.useState(project?.team_id ?? "");
  const [departmentId, setDepartmentId] = React.useState(project?.department_id ?? "");
  const [ownerId, setOwnerId] = React.useState(project?.owner_id ?? currentUserId);
  const [startDate, setStartDate] = React.useState(project?.start_date ?? "");
  const [dueDate, setDueDate] = React.useState(project?.due_date ?? "");

  const [selectedMembers, setSelectedMembers] = React.useState<Record<string, ProjectMemberRole>>(
    () => {
      const map: Record<string, ProjectMemberRole> = {};
      for (const m of initialMembers) {
        map[m.userId] = m.role;
      }
      if (project?.owner_id && !map[project.owner_id]) {
        map[project.owner_id] = "manager";
      } else if (!project && currentUserId) {
        map[currentUserId] = "manager";
      }
      return map;
    }
  );

  const [memberSearch, setMemberSearch] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const employeeMap = React.useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees]
  );

  const filteredEmployees = React.useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.full_name.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        (e.designation?.toLowerCase().includes(q) ?? false) ||
        (e.departmentName?.toLowerCase().includes(q) ?? false)
    );
  }, [employees, memberSearch]);

  const selectedEntries = Object.entries(selectedMembers) as [string, ProjectMemberRole][];

  function toggleEmployee(userId: string) {
    setSelectedMembers((prev) => {
      const next = { ...prev };
      if (next[userId]) {
        if (userId === ownerId) {
          toast.info("The selected Project Manager stays assigned to the project.");
          return prev;
        }
        delete next[userId];
      } else {
        next[userId] = userId === ownerId ? "manager" : "member";
      }
      return next;
    });
  }

  function handleOwnerChange(nextOwnerId: string) {
    setOwnerId(nextOwnerId);
    if (nextOwnerId) {
      setSelectedMembers((prev) => ({
        ...prev,
        [nextOwnerId]: "manager",
      }));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);

    const membersPayload: ProjectMemberInput[] = selectedEntries.map(([userId, role]) => ({
      userId,
      role,
    }));

    const payload = {
      code,
      name,
      description,
      color,
      status,
      priority,
      teamId,
      departmentId,
      ownerId,
      startDate,
      dueDate,
      members: membersPayload,
    };

    if (isEdit && project) {
      const res = await updateProjectAction(project.id, payload);
      setSubmitting(false);
      if (!res.ok) {
        toast.error(res.message || "Unable to update project.");
        return;
      }
      toast.success("Project updated successfully.");
      router.push(`/projects/${project.id}`);
      router.refresh();
      return;
    }

    const res = await createProjectAction(payload);
    setSubmitting(false);
    if (!res.ok || !res.projectId) {
      toast.error(res.message || "Unable to create project.");
      return;
    }
    toast.success("Project created successfully.");
    router.push(`/projects/${res.projectId}`);
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href={isEdit && project ? `/projects/${project.id}` : "/projects"}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {isEdit ? "Back to Project Intelligence" : "Back to Projects"}
          </Link>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            {isEdit ? `Edit Project · ${project?.code}` : "Create New Project"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure project timeline, ownership, and searchable employee team assignments.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FolderKanban className="h-4 w-4 text-[#2563EB]" />
              Project Details &amp; Schedule
            </CardTitle>
            <CardDescription>
              Core metadata, assigned team, project manager, and target delivery dates.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="prj-code">Project Code *</Label>
                <Input
                  id="prj-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="PRJ-105"
                  required
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="prj-name">Project Name *</Label>
                <Input
                  id="prj-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Droxcare Partner Clinic Portal v2"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prj-desc">Description &amp; Deliverables</Label>
              <Textarea
                id="prj-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Outline project objectives, milestones, and deliverables..."
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="prj-team">Assigned Team</Label>
                <SelectField
                  id="prj-team"
                  value={teamId}
                  onChange={(e) => setTeamId(e.target.value)}
                >
                  <option value="">No team workspace</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </SelectField>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prj-owner">Project Manager</Label>
                <SelectField
                  id="prj-owner"
                  value={ownerId}
                  onChange={(e) => handleOwnerChange(e.target.value)}
                >
                  {employees.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} ({ROLE_META[m.role].label})
                    </option>
                  ))}
                </SelectField>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prj-dept">Department</Label>
                <SelectField
                  id="prj-dept"
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                >
                  <option value="">None</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </SelectField>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prj-priority">Priority</Label>
                <SelectField
                  id="prj-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                >
                  <option value="urgent">Urgent</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </SelectField>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prj-status">Status</Label>
                <SelectField
                  id="prj-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                >
                  {PROJECT_STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </SelectField>
              </div>

              <div className="space-y-1.5">
                <Label>Accent Color</Label>
                <div className="flex h-9 items-center gap-2">
                  {COLOR_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      aria-label={`Color ${c}`}
                      className={cn(
                        "h-6 w-6 rounded-full border-2 transition-transform",
                        color === c ? "scale-110 border-foreground" : "border-transparent"
                      )}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <Input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="h-8 w-10 p-0.5"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prj-start">Start Date</Label>
                <Input
                  id="prj-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prj-due">Expected Completion Date</Label>
                <Input
                  id="prj-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Search & Select Employees Card */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#FF5800]" />
                  Assign Employees ({selectedEntries.length} selected)
                </CardTitle>
                <CardDescription>
                  Search and select employees directly for this project roster.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const all: Record<string, ProjectMemberRole> = {};
                    for (const emp of employees) {
                      all[emp.id] = emp.id === ownerId ? "manager" : selectedMembers[emp.id] ?? "member";
                    }
                    setSelectedMembers(all);
                  }}
                >
                  Select All
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setSelectedMembers(ownerId ? { [ownerId]: "manager" } : {});
                  }}
                >
                  Clear Extras
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {selectedEntries.length > 0 && (
              <div className="flex flex-wrap gap-2 rounded-xl border border-border/70 bg-muted/30 p-3">
                {selectedEntries.map(([uid, role]) => {
                  const emp = employeeMap.get(uid);
                  if (!emp) return null;
                  return (
                    <span
                      key={uid}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium shadow-sm"
                    >
                      <span className="font-semibold text-foreground">{emp.full_name}</span>
                      <Badge variant="secondary" className="text-[10px] capitalize">
                        {role}
                      </Badge>
                      {uid !== ownerId && (
                        <button
                          type="button"
                          onClick={() => toggleEmployee(uid)}
                          className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                          aria-label={`Remove ${emp.full_name}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            )}

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search employees by name, email, designation, or department..."
                className="pl-9"
              />
            </div>

            <div className="max-h-80 divide-y divide-border/70 overflow-y-auto rounded-xl border border-border">
              {filteredEmployees.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  No employees match &ldquo;{memberSearch}&rdquo;.
                </div>
              ) : (
                filteredEmployees.map((emp) => {
                  const assignedRole = selectedMembers[emp.id];
                  const isSelected = Boolean(assignedRole);
                  return (
                    <div
                      key={emp.id}
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 transition-colors",
                        isSelected ? "bg-blue-50/50 dark:bg-blue-950/20" : "hover:bg-muted/40"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => toggleEmployee(emp.id)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <span
                          className={cn(
                            "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                            isSelected
                              ? "border-[#2563EB] bg-[#2563EB] text-white"
                              : "border-input bg-background"
                          )}
                        >
                          {isSelected && <Check className="h-3.5 w-3.5" />}
                        </span>
                        <Avatar className="h-8 w-8 shrink-0">
                          <AvatarFallback className="text-[11px] font-bold">
                            {getInitials(emp.full_name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {emp.full_name}
                            {emp.id === ownerId && (
                              <Badge variant="outline" className="ml-2 text-[10px]">
                                Project Manager
                              </Badge>
                            )}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {emp.email}
                            {emp.designation ? ` · ${emp.designation}` : ""}
                            {emp.departmentName ? ` · ${emp.departmentName}` : ""}
                          </p>
                        </div>
                      </button>

                      {isSelected && (
                        <SelectField
                          value={assignedRole}
                          disabled={emp.id === ownerId}
                          onChange={(e) =>
                            setSelectedMembers((prev) => ({
                              ...prev,
                              [emp.id]: e.target.value as ProjectMemberRole,
                            }))
                          }
                          aria-label={`Project role for ${emp.full_name}`}
                          className="h-8 w-28 text-xs"
                        >
                          <option value="manager">Manager</option>
                          <option value="member">Member</option>
                          <option value="viewer">Viewer</option>
                        </SelectField>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button asChild type="button" variant="outline">
            <Link href={isEdit && project ? `/projects/${project.id}` : "/projects"}>
              Cancel
            </Link>
          </Button>
          <Button type="submit" variant="gradient" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? "Save Project Changes" : "Create Project"}
          </Button>
        </div>
      </form>
    </div>
  );
}
