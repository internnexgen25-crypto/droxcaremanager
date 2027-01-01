"use client";

import * as React from "react";
import {
  Check,
  Loader2,
  Paperclip,
  Search,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { createTaskAction, recordTaskAttachmentAction } from "@/app/actions/tasks";
import { createClient } from "@/lib/supabase/client";
import { cn, PRIORITY_META, STATUS_META } from "@/lib/utils";
import type {
  Category,
  Department,
  Profile,
  Project,
  TaskPriority,
  TaskStatus,
} from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";
import { UserAvatar } from "@/components/shared/user-avatar";

export interface TaskMemberOption extends Pick<
  Profile,
  "id" | "full_name" | "email" | "avatar_url" | "designation" | "department_id"
> {
  departmentName?: string | null;
}

interface CreateTaskModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projects: Pick<Project, "id" | "code" | "name" | "color">[];
  categories: Pick<Category, "id" | "name">[];
  departments: Pick<Department, "id" | "name">[];
  teamMembers: TaskMemberOption[];
  currentUserId: string;
  canAssignOthers: boolean;
  onCreated: () => void;
}

export function CreateTaskModal({
  open,
  onOpenChange,
  projects,
  categories,
  departments,
  teamMembers,
  currentUserId,
  canAssignOthers,
  onCreated,
}: CreateTaskModalProps) {
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [additionalInstructions, setAdditionalInstructions] = React.useState("");
  const [projectId, setProjectId] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [deptFilter, setDeptFilter] = React.useState("all");
  const [memberSearch, setMemberSearch] = React.useState("");
  const [primaryAssigneeId, setPrimaryAssigneeId] = React.useState(
    canAssignOthers ? "" : currentUserId
  );
  const [collaboratorIds, setCollaboratorIds] = React.useState<string[]>([]);
  const [startDate, setStartDate] = React.useState("");
  const [deadlineDate, setDeadlineDate] = React.useState("");
  const [deadlineTime, setDeadlineTime] = React.useState("18:00");
  const [priority, setPriority] = React.useState<TaskPriority>("medium");
  const [status, setStatus] = React.useState<TaskStatus>("pending");
  const [estimatedHours, setEstimatedHours] = React.useState("");
  const [queuedFiles, setQueuedFiles] = React.useState<File[]>([]);
  const [errors, setErrors] = React.useState<{
    title?: string;
    deadlineDate?: string;
  }>({});
  const [submitting, setSubmitting] = React.useState(false);

  const selectedOwner = React.useMemo(
    () => teamMembers.find((m) => m.id === primaryAssigneeId) ?? null,
    [teamMembers, primaryAssigneeId]
  );

  const filteredMembers = React.useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return teamMembers.filter((m) => {
      if (deptFilter !== "all" && m.department_id !== deptFilter) return false;
      if (!q) return true;
      return (
        m.full_name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.designation?.toLowerCase().includes(q) ?? false) ||
        (m.departmentName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [teamMembers, deptFilter, memberSearch]);

  function resetForm() {
    setTitle("");
    setDescription("");
    setAdditionalInstructions("");
    setProjectId("");
    setCategoryId("");
    setDeptFilter("all");
    setMemberSearch("");
    setPrimaryAssigneeId(canAssignOthers ? "" : currentUserId);
    setCollaboratorIds([]);
    setStartDate("");
    setDeadlineDate("");
    setDeadlineTime("18:00");
    setPriority("medium");
    setStatus("pending");
    setEstimatedHours("");
    setQueuedFiles([]);
    setErrors({});
  }

  function toggleCollaborator(id: string) {
    if (id === primaryAssigneeId) return;
    setCollaboratorIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleFilesSelected(fileList: FileList | null) {
    if (!fileList) return;
    const valid: File[] = [];
    for (const f of Array.from(fileList)) {
      if (f.size > 25 * 1024 * 1024) {
        toast.error(`"${f.name}" exceeds the 25 MB upload limit.`);
      } else {
        valid.push(f);
      }
    }
    setQueuedFiles((prev) => [...prev, ...valid].slice(0, 6));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: { title?: string; deadlineDate?: string } = {};
    if (title.trim().length < 2) {
      nextErrors.title = "Enter a clear task title (at least 2 characters).";
    }
    if (startDate && deadlineDate && deadlineDate < startDate) {
      nextErrors.deadlineDate = "Deadline cannot be earlier than start date.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    const result = await createTaskAction({
      title: title.trim(),
      description: description.trim(),
      additionalInstructions: additionalInstructions.trim(),
      projectId,
      categoryId,
      primaryAssigneeId,
      collaboratorIds: collaboratorIds.filter((id) => id !== primaryAssigneeId),
      startDate,
      deadlineDate,
      deadlineTime,
      priority,
      status,
      estimatedHours: estimatedHours ? Number(estimatedHours) : null,
    });

    if (!result.ok || !result.taskId) {
      setSubmitting(false);
      toast.error(result.message || "Failed to create task.");
      return;
    }

    // Upload supporting documents if any were attached
    if (queuedFiles.length > 0) {
      const supabase = createClient();
      if (supabase) {
        for (const file of queuedFiles) {
          const safeName = file.name.replace(/[^\w.\-]+/g, "_");
          const path = `${result.taskId}/${Date.now()}_${safeName}`;
          const { error: uploadErr } = await supabase.storage
            .from("task-attachments")
            .upload(path, file, { upsert: false });

          if (uploadErr) {
            toast.error(`Created task, but failed uploading "${file.name}".`);
          } else {
            await recordTaskAttachmentAction({
              taskId: result.taskId,
              fileName: file.name,
              filePath: path,
              fileSize: file.size,
              mimeType: file.type,
            });
          }
        }
      }
    }

    setSubmitting(false);
    toast.success(result.message || "Task created and assigned.");
    resetForm();
    onOpenChange(false);
    onCreated();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Create &amp; Assign Task</DialogTitle>
          <DialogDescription>
            Assign deliverables to team members, set priority &amp; IST deadline, and attach supporting documents.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Title */}
          <div className="space-y-1.5">
            <Label htmlFor="ct-title">
              Task Title <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="ct-title"
              value={title}
              aria-invalid={Boolean(errors.title)}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) setErrors((p) => ({ ...p, title: undefined }));
              }}
              placeholder="e.g., Audit Q1 billing discrepancies & prepare client report"
              required
            />
            {errors.title && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {errors.title}
              </p>
            )}
          </div>

          {/* Assignee Selection Panel */}
          <div className="space-y-2 rounded-xl border border-border bg-muted/25 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="flex items-center gap-1.5 text-xs font-semibold">
                <UserPlus className="h-3.5 w-3.5 text-[#FF5800]" />
                Assign Employee
              </Label>
              {selectedOwner ? (
                <div className="flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-800 dark:border-indigo-800/60 dark:bg-indigo-950/50 dark:text-indigo-200">
                  <UserAvatar name={selectedOwner.full_name} avatarUrl={selectedOwner.avatar_url} size="xs" />
                  <span>Owner: {selectedOwner.full_name}</span>
                  {canAssignOthers && (
                    <button
                      type="button"
                      onClick={() => setPrimaryAssigneeId("")}
                      aria-label="Clear selected owner"
                      className="ml-0.5 rounded-full hover:text-rose-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ) : (
                <span className="text-[11px] text-muted-foreground">No primary owner selected</span>
              )}
            </div>

            {canAssignOthers ? (
              <>
                <div className="grid gap-2 sm:grid-cols-5">
                  <div className="relative sm:col-span-3">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Search employee by name, email, role..."
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                  <SelectField
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value)}
                    aria-label="Filter employees by department"
                    className="h-8 text-xs sm:col-span-2"
                  >
                    <option value="all">All Departments</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </SelectField>
                </div>

                <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-border bg-card p-1.5">
                  {filteredMembers.length === 0 ? (
                    <p className="py-4 text-center text-xs text-muted-foreground">
                      No employees match &ldquo;{memberSearch}&rdquo;.
                    </p>
                  ) : (
                    filteredMembers.map((member) => {
                      const isOwner = primaryAssigneeId === member.id;
                      const isCollab = collaboratorIds.includes(member.id);
                      return (
                        <div
                          key={member.id}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs transition-colors",
                            isOwner ? "bg-indigo-50/70 dark:bg-indigo-950/35" : "hover:bg-muted/60"
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setPrimaryAssigneeId(isOwner ? "" : member.id);
                              setCollaboratorIds((prev) => prev.filter((id) => id !== member.id));
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            <UserAvatar name={member.full_name} avatarUrl={member.avatar_url} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">
                                {member.full_name}
                              </p>
                              <p className="truncate text-[10px] text-muted-foreground">
                                {member.designation || member.email}
                                {member.departmentName ? ` · ${member.departmentName}` : ""}
                              </p>
                            </div>
                          </button>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setPrimaryAssigneeId(isOwner ? "" : member.id);
                                setCollaboratorIds((prev) => prev.filter((id) => id !== member.id));
                              }}
                              className={cn(
                                "rounded px-2 py-1 text-[10px] font-medium transition-colors",
                                isOwner
                                  ? "bg-indigo-600 text-white"
                                  : "border border-border bg-background text-muted-foreground hover:text-foreground"
                              )}
                            >
                              {isOwner ? "Owner ✓" : "Set Owner"}
                            </button>
                            {!isOwner && (
                              <button
                                type="button"
                                onClick={() => toggleCollaborator(member.id)}
                                title="Add as collaborator"
                                className={cn(
                                  "rounded px-1.5 py-1 text-[10px] font-medium transition-colors",
                                  isCollab
                                    ? "bg-[#FF5800] text-white"
                                    : "border border-border bg-background text-muted-foreground hover:text-foreground"
                                )}
                              >
                                {isCollab ? <Check className="h-3 w-3" /> : "+Collab"}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {collaboratorIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                    <span className="flex items-center gap-1 text-muted-foreground">
                      <Users className="h-3 w-3" /> Collaborators:
                    </span>
                    {collaboratorIds.map((id) => {
                      const m = teamMembers.find((u) => u.id === id);
                      if (!m) return null;
                      return (
                        <Badge key={id} variant="default" className="gap-1">
                          {m.full_name}
                          <button
                            type="button"
                            onClick={() => toggleCollaborator(id)}
                            aria-label={`Remove ${m.full_name}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                Tasks you create are automatically assigned to your account.
              </p>
            )}
          </div>

          {/* Priority Pill Picker & Status */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <div className="grid grid-cols-4 gap-1.5">
                {(Object.keys(PRIORITY_META) as TaskPriority[]).map((key) => {
                  const meta = PRIORITY_META[key];
                  const active = priority === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPriority(key)}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors",
                        active
                          ? "border-foreground bg-muted text-foreground"
                          : "border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                      )}
                    >
                      <span className={cn("h-2 w-2 rounded-full", meta.dotClass)} />
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ct-status">Initial Status</Label>
              <SelectField
                id="ct-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
              >
                {(Object.keys(STATUS_META) as TaskStatus[]).map((key) => (
                  <option key={key} value={key}>
                    {STATUS_META[key].label}
                  </option>
                ))}
              </SelectField>
            </div>
          </div>

          {/* Project, Category, Est Hours */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="ct-project">Project</Label>
              <SelectField
                id="ct-project"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
              >
                <option value="">No project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ct-category">Category / Workstream</Label>
              <SelectField
                id="ct-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ct-hours">Estimated Hours</Label>
              <Input
                id="ct-hours"
                type="number"
                min={0}
                max={999}
                step={0.5}
                value={estimatedHours}
                onChange={(e) => setEstimatedHours(e.target.value)}
                placeholder="e.g., 4"
              />
            </div>
          </div>

          {/* Start Date, Deadline Date & Time */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="ct-start">Start Date</Label>
              <Input
                id="ct-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ct-deadline">Deadline Date</Label>
              <Input
                id="ct-deadline"
                type="date"
                aria-invalid={Boolean(errors.deadlineDate)}
                value={deadlineDate}
                onChange={(e) => {
                  setDeadlineDate(e.target.value);
                  if (errors.deadlineDate) setErrors((p) => ({ ...p, deadlineDate: undefined }));
                }}
              />
              {errors.deadlineDate && (
                <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {errors.deadlineDate}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ct-time">Deadline Time (IST)</Label>
              <Input
                id="ct-time"
                type="time"
                value={deadlineTime}
                onChange={(e) => setDeadlineTime(e.target.value)}
              />
            </div>
          </div>

          {/* Description & Additional Instructions */}
          <div className="space-y-1.5">
            <Label htmlFor="ct-desc">Detailed Description</Label>
            <Textarea
              id="ct-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Outline key objectives, expected deliverables, and acceptance criteria..."
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ct-instructions">Additional Instructions (optional)</Label>
            <Input
              id="ct-instructions"
              value={additionalInstructions}
              onChange={(e) => setAdditionalInstructions(e.target.value)}
              placeholder="Dependencies, checklist notes, or reporting format..."
            />
          </div>

          {/* Supporting Documents Upload */}
          <div className="space-y-2 rounded-lg border border-dashed border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <Paperclip className="h-3.5 w-3.5 text-muted-foreground" />
                Supporting Documents (max 25 MB each)
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted">
                <Upload className="h-3.5 w-3.5" />
                Attach Files
                <input
                  type="file"
                  multiple
                  className="sr-only"
                  onChange={(e) => handleFilesSelected(e.target.files)}
                />
              </label>
            </div>
            {queuedFiles.length > 0 && (
              <ul className="space-y-1 text-xs">
                {queuedFiles.map((file, idx) => (
                  <li
                    key={`${file.name}-${idx}`}
                    className="flex items-center justify-between rounded bg-muted/50 px-2.5 py-1"
                  >
                    <span className="truncate font-medium">
                      {file.name}{" "}
                      <span className="text-muted-foreground">
                        ({Math.max(1, Math.round(file.size / 1024))} KB)
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setQueuedFiles((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove ${file.name}`}
                      className="text-muted-foreground hover:text-rose-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Create &amp; Assign Task
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
