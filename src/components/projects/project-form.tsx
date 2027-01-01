"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  FolderKanban,
  Loader2,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import {
  isValidIsoCalendarDate,
  type EligibleEmployeeDTO,
} from "@/lib/validation/projects";
import { cn } from "@/lib/utils";
import type { Department, ProjectStatus, TaskPriority } from "@/types/database";
import { EmployeeSelector } from "@/components/projects/employee-selector";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";

const PROJECT_STATUS_OPTIONS: { value: ProjectStatus; label: string }[] = [
  { value: "not_started", label: "Not Started" },
  { value: "planning", label: "Planning" },
  { value: "in_progress", label: "In Progress" },
  { value: "on_hold", label: "On Hold" },
  { value: "at_risk", label: "At Risk" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "archived", label: "Archived" },
];

export interface ProjectFormInitialData {
  id: string;
  code: string;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  priority: TaskPriority;
  status: ProjectStatus;
  departmentId: string;
  color: string;
  employeeIds: string[];
  selectedEmployeeDetails?: EligibleEmployeeDTO[];
  creatorName?: string | null;
}

interface ProjectFormProps {
  mode: "create" | "edit";
  currentAdminName: string;
  departments: Pick<Department, "id" | "name">[];
  initialData?: ProjectFormInitialData;
  cancelHref?: string;
}

type FieldKey =
  | "name"
  | "description"
  | "startDate"
  | "endDate"
  | "code"
  | "employeeIds";

export function ProjectForm({
  mode,
  currentAdminName,
  departments,
  initialData,
  cancelHref,
}: ProjectFormProps) {
  const router = useRouter();
  const isEdit = mode === "edit";

  const [name, setName] = React.useState(initialData?.name ?? "");
  const [description, setDescription] = React.useState(initialData?.description ?? "");
  const [startDate, setStartDate] = React.useState(initialData?.startDate ?? "");
  const [endDate, setEndDate] = React.useState(initialData?.endDate ?? "");
  const [code, setCode] = React.useState(initialData?.code ?? "");
  const [priority, setPriority] = React.useState<TaskPriority>(
    initialData?.priority ?? "medium"
  );
  const [status, setStatus] = React.useState<ProjectStatus>(
    initialData?.status ?? "planning"
  );
  const [departmentId, setDepartmentId] = React.useState(
    initialData?.departmentId ?? ""
  );
  const [color, setColor] = React.useState(initialData?.color ?? "#2563EB");
  const [employeeIds, setEmployeeIds] = React.useState<string[]>(
    initialData?.employeeIds ?? []
  );

  const [touched, setTouched] = React.useState<Partial<Record<FieldKey, boolean>>>({});
  const [errors, setErrors] = React.useState<Partial<Record<FieldKey, string>>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = React.useState(false);

  const nameRef = React.useRef<HTMLInputElement>(null);
  const descRef = React.useRef<HTMLTextAreaElement>(null);
  const startRef = React.useRef<HTMLInputElement>(null);
  const endRef = React.useRef<HTMLInputElement>(null);
  const codeRef = React.useRef<HTMLInputElement>(null);

  const validateSingleField = React.useCallback(
    (
      field: FieldKey,
      values?: {
        name?: string;
        description?: string;
        startDate?: string;
        endDate?: string;
        code?: string;
        employeeIds?: string[];
      }
    ): string | undefined => {
      const vName = (values?.name ?? name).trim();
      const vDesc = (values?.description ?? description).trim();
      const vStart = (values?.startDate ?? startDate).trim();
      const vEnd = (values?.endDate ?? endDate).trim();
      const vCode = (values?.code ?? code).trim();
      const vEmployees = values?.employeeIds ?? employeeIds;

      switch (field) {
        case "name":
          if (!vName) return "Project name is required.";
          if (vName.length < 2) return "Project name must be at least 2 characters.";
          if (vName.length > 120) return "Project name cannot exceed 120 characters.";
          return undefined;
        case "description":
          if (!vDesc) return "Project description is required.";
          if (vDesc.length < 5)
            return "Project description must be at least 5 characters.";
          if (vDesc.length > 2000)
            return "Project description cannot exceed 2000 characters.";
          return undefined;
        case "startDate":
          if (!vStart) return "Project start date is required.";
          if (!isValidIsoCalendarDate(vStart))
            return "Select a valid project start date.";
          return undefined;
        case "endDate":
          if (!vEnd) return "Project end date is required.";
          if (!isValidIsoCalendarDate(vEnd))
            return "Select a valid project end date.";
          if (vStart && isValidIsoCalendarDate(vStart) && vEnd < vStart) {
            return "End date cannot be earlier than start date.";
          }
          return undefined;
        case "code":
          if (!vCode) return undefined;
          if (vCode.length < 2)
            return "Project code must be at least 2 characters if provided.";
          if (vCode.length > 20)
            return "Project code cannot exceed 20 characters.";
          if (!/^[A-Za-z0-9_-]+$/.test(vCode))
            return "Use only letters, numbers, dashes, or underscores.";
          return undefined;
        case "employeeIds":
          if (vEmployees.length === 0) {
            return "Select at least one employee to work on this project.";
          }
          return undefined;
        default:
          return undefined;
      }
    },
    [name, description, startDate, endDate, code, employeeIds]
  );

  function handleBlur(field: FieldKey) {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateSingleField(field);
    setErrors((prev) => ({ ...prev, [field]: err }));
  }

  function clearErrorIfResolved(
    field: FieldKey,
    overrideValues?: Parameters<typeof validateSingleField>[1]
  ) {
    if (!errors[field] && !touched[field]) return;
    const err = validateSingleField(field, overrideValues);
    setErrors((prev) => ({ ...prev, [field]: err }));
  }

  function validateAll(): Partial<Record<FieldKey, string>> {
    const fields: FieldKey[] = [
      "name",
      "description",
      "startDate",
      "endDate",
      "code",
      "employeeIds",
    ];
    const nextErrors: Partial<Record<FieldKey, string>> = {};
    for (const f of fields) {
      const msg = validateSingleField(f);
      if (msg) nextErrors[f] = msg;
    }
    return nextErrors;
  }

  function focusFirstError(errMap: Partial<Record<FieldKey, string>>) {
    if (errMap.name) nameRef.current?.focus();
    else if (errMap.description) descRef.current?.focus();
    else if (errMap.startDate) startRef.current?.focus();
    else if (errMap.endDate) endRef.current?.focus();
    else if (errMap.code) codeRef.current?.focus();
    else if (errMap.employeeIds) {
      document.getElementById("employee-search")?.focus();
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setFormError(null);
    const nextErrors = validateAll();
    setTouched({
      name: true,
      description: true,
      startDate: true,
      endDate: true,
      code: true,
      employeeIds: true,
    });
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      focusFirstError(nextErrors);
      toast.error("Please fix the highlighted validation errors before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isEdit
        ? `/api/projects/${initialData!.id}`
        : "/api/projects";
      const method = isEdit ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_name: name.trim(),
          project_description: description.trim(),
          start_date: startDate,
          end_date: endDate,
          employee_ids: Array.from(new Set(employeeIds)),
          code: code.trim() || undefined,
          priority,
          status,
          department_id: departmentId || undefined,
          color,
        }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        message?: string;
        projectId?: string;
        fieldErrors?: Record<string, string[]>;
      };

      if (!response.ok || !payload.ok) {
        const mapped: Partial<Record<FieldKey, string>> = {};
        if (payload.fieldErrors) {
          if (payload.fieldErrors.name?.[0]) mapped.name = payload.fieldErrors.name[0];
          if (payload.fieldErrors.description?.[0])
            mapped.description = payload.fieldErrors.description[0];
          if (payload.fieldErrors.startDate?.[0])
            mapped.startDate = payload.fieldErrors.startDate[0];
          if (payload.fieldErrors.endDate?.[0])
            mapped.endDate = payload.fieldErrors.endDate[0];
          if (payload.fieldErrors.code?.[0]) mapped.code = payload.fieldErrors.code[0];
          if (payload.fieldErrors.employeeIds?.[0])
            mapped.employeeIds = payload.fieldErrors.employeeIds[0];
        }
        if (Object.keys(mapped).length > 0) {
          setErrors((prev) => ({ ...prev, ...mapped }));
          focusFirstError(mapped);
        }
        const msg = payload.message || "Unable to save project.";
        setFormError(msg);
        toast.error(msg);
        return;
      }

      toast.success(
        payload.message ||
          (isEdit ? "Project updated successfully." : "Project created successfully.")
      );
      const destination = isEdit
        ? `/projects/${initialData!.id}`
        : "/projects";
      router.push(destination);
      router.refresh();
    } catch {
      const msg = "Network error while saving the project. Please try again.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  function handleConfirmReset() {
    setName(initialData?.name ?? "");
    setDescription(initialData?.description ?? "");
    setStartDate(initialData?.startDate ?? "");
    setEndDate(initialData?.endDate ?? "");
    setCode(initialData?.code ?? "");
    setPriority(initialData?.priority ?? "medium");
    setStatus(initialData?.status ?? "planning");
    setDepartmentId(initialData?.departmentId ?? "");
    setColor(initialData?.color ?? "#2563EB");
    setEmployeeIds(initialData?.employeeIds ?? []);
    setTouched({});
    setErrors({});
    setFormError(null);
    setResetConfirmOpen(false);
    toast.info(isEdit ? "Changes reverted to saved project values." : "Form reset.");
  }

  function handleCancel() {
    if (submitting) return;
    if (cancelHref) {
      router.push(cancelHref);
      return;
    }
    if (isEdit && initialData?.id) {
      router.push(`/projects/${initialData.id}`);
    } else {
      router.push("/projects");
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="project-form-heading"
      className="space-y-6"
    >
      {/* Creator Attribution Banner — Automatic, No Admin Assignment Dropdown */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200/80 bg-blue-50/70 px-4 py-3 text-xs dark:border-sky-800/60 dark:bg-blue-950/30">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-sm">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="font-bold text-foreground">
              {isEdit
                ? `Project Creator: ${initialData?.creatorName || currentAdminName}`
                : `Project Creator: ${currentAdminName}`}
            </p>
            <p className="text-muted-foreground">
              {isEdit
                ? "Original project creator is preserved automatically from authentication."
                : "Recorded automatically from your authenticated Admin session. Select employees below to build the project team."}
            </p>
          </div>
        </div>
        <Badge variant="indigo">
          {isEdit ? "Edit Project" : "New Project"}
        </Badge>
      </div>

      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      {/* Core Project Information */}
      <Card>
        <CardHeader>
          <CardTitle id="project-form-heading" className="flex items-center gap-2 text-base">
            <FolderKanban className="h-4 w-4 text-[#FF5800]" aria-hidden="true" />
            Project Information
          </CardTitle>
          <CardDescription>
            Enter the project name, objectives, and schedule dates. Fields marked with * are required.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* A. Project Name */}
          <div className="space-y-1.5">
            <Label htmlFor="project-name">
              Project Name <span aria-hidden="true" className="text-rose-500">*</span>
            </Label>
            <Input
              ref={nameRef}
              id="project-name"
              name="project_name"
              type="text"
              value={name}
              onChange={(e) => {
                const next = e.target.value;
                setName(next);
                clearErrorIfResolved("name", { name: next });
              }}
              onBlur={() => handleBlur("name")}
              placeholder="e.g., Patient Onboarding Portal Revamp"
              required
              minLength={2}
              maxLength={120}
              aria-required="true"
              aria-invalid={errors.name ? "true" : "false"}
              aria-describedby={errors.name ? "project-name-error" : "project-name-hint"}
              disabled={submitting}
              className={cn(
                "min-h-[42px]",
                errors.name && "border-rose-500 focus-visible:ring-rose-500/25"
              )}
            />
            <p id="project-name-hint" className="text-[11px] text-muted-foreground">
              Unique, descriptive name (2–120 characters).
            </p>
            {errors.name && (
              <p
                id="project-name-error"
                className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {errors.name}
              </p>
            )}
          </div>

          {/* B. Project Description */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="project-description">
                Project Description <span aria-hidden="true" className="text-rose-500">*</span>
              </Label>
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {description.trim().length} / 2000
              </span>
            </div>
            <Textarea
              ref={descRef}
              id="project-description"
              name="project_description"
              rows={4}
              value={description}
              onChange={(e) => {
                const next = e.target.value;
                setDescription(next);
                clearErrorIfResolved("description", { description: next });
              }}
              onBlur={() => handleBlur("description")}
              placeholder="Describe the project objectives, key deliverables, scope, and requirements..."
              required
              minLength={5}
              maxLength={2000}
              aria-required="true"
              aria-invalid={errors.description ? "true" : "false"}
              aria-describedby={
                errors.description
                  ? "project-description-error"
                  : "project-description-hint"
              }
              disabled={submitting}
              className={cn(
                "min-h-[112px] resize-y",
                errors.description && "border-rose-500 focus-visible:ring-rose-500/25"
              )}
            />
            <p id="project-description-hint" className="text-[11px] text-muted-foreground">
              Outline objectives, requirements, and context for the project team (5–2000 characters).
            </p>
            {errors.description && (
              <p
                id="project-description-error"
                className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {errors.description}
              </p>
            )}
          </div>

          {/* C & D. Start Date & End Date */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="project-start-date" className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                Project Start Date <span aria-hidden="true" className="text-rose-500">*</span>
              </Label>
              <Input
                ref={startRef}
                id="project-start-date"
                name="start_date"
                type="date"
                value={startDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setStartDate(next);
                  clearErrorIfResolved("startDate", { startDate: next });
                  if (endDate) {
                    const endErr = validateSingleField("endDate", {
                      startDate: next,
                      endDate,
                    });
                    setErrors((prev) => ({ ...prev, endDate: endErr }));
                  }
                }}
                onBlur={() => handleBlur("startDate")}
                required
                aria-required="true"
                aria-invalid={errors.startDate ? "true" : "false"}
                aria-describedby={errors.startDate ? "start-date-error" : undefined}
                disabled={submitting}
                className={cn(
                  "min-h-[42px]",
                  errors.startDate && "border-rose-500 focus-visible:ring-rose-500/25"
                )}
              />
              {errors.startDate && (
                <p
                  id="start-date-error"
                  className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  {errors.startDate}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="project-end-date" className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                Project End Date <span aria-hidden="true" className="text-rose-500">*</span>
              </Label>
              <Input
                ref={endRef}
                id="project-end-date"
                name="end_date"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => {
                  const next = e.target.value;
                  setEndDate(next);
                  const err = validateSingleField("endDate", { endDate: next });
                  setErrors((prev) => ({ ...prev, endDate: err }));
                }}
                onBlur={() => handleBlur("endDate")}
                required
                aria-required="true"
                aria-invalid={errors.endDate ? "true" : "false"}
                aria-describedby={errors.endDate ? "end-date-error" : undefined}
                disabled={submitting}
                className={cn(
                  "min-h-[42px]",
                  errors.endDate && "border-rose-500 focus-visible:ring-rose-500/25"
                )}
              />
              {errors.endDate && (
                <p
                  id="end-date-error"
                  className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  {errors.endDate}
                </p>
              )}
            </div>
          </div>

          {/* Optional Project Classification Fields */}
          <div className="grid gap-4 border-t border-border/70 pt-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5">
              <Label htmlFor="project-code">Project Code (Optional)</Label>
              <Input
                ref={codeRef}
                id="project-code"
                name="code"
                value={code}
                onChange={(e) => {
                  const next = e.target.value.toUpperCase();
                  setCode(next);
                  clearErrorIfResolved("code", { code: next });
                }}
                onBlur={() => handleBlur("code")}
                placeholder="Auto-generated"
                readOnly={isEdit}
                disabled={submitting || isEdit}
                aria-invalid={errors.code ? "true" : "false"}
                aria-describedby={errors.code ? "project-code-error" : undefined}
                className="font-mono uppercase"
              />
              {errors.code && (
                <p id="project-code-error" className="text-xs text-rose-600">
                  {errors.code}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="project-status">Status</Label>
              <SelectField
                id="project-status"
                name="status"
                value={status}
                disabled={submitting}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              >
                {PROJECT_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </SelectField>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="project-priority">Priority</Label>
              <SelectField
                id="project-priority"
                name="priority"
                value={priority}
                disabled={submitting}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </SelectField>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="project-department">Department (Optional)</Label>
              <SelectField
                id="project-department"
                name="department_id"
                value={departmentId}
                disabled={submitting}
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
              <Label htmlFor="project-color">Accent Color</Label>
              <Input
                id="project-color"
                name="color"
                type="color"
                value={color}
                disabled={submitting}
                onChange={(e) => setColor(e.target.value)}
                className="h-9 cursor-pointer p-1"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* E. Employee Selection Section */}
      <EmployeeSelector
        selectedIds={employeeIds}
        onChange={(nextIds) => {
          setEmployeeIds(nextIds);
          if (errors.employeeIds || touched.employeeIds) {
            const err = validateSingleField("employeeIds", { employeeIds: nextIds });
            setErrors((prev) => ({ ...prev, employeeIds: err }));
          }
        }}
        error={errors.employeeIds}
        disabled={submitting}
        initialSelectedDetails={initialData?.selectedEmployeeDetails}
      />

      {/* Form Actions */}
      <div className="flex flex-col-reverse gap-3 rounded-2xl border border-border/80 bg-card/85 px-5 py-4 surface-elevated sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={handleCancel}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={submitting}
            onClick={() => setResetConfirmOpen(true)}
            className="text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="h-4 w-4" />
            {isEdit ? "Reset Changes" : "Reset"}
          </Button>
        </div>

        <Button
          type="submit"
          variant="gradient"
          size="lg"
          disabled={submitting}
          className="w-full sm:w-auto"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting
            ? isEdit
              ? "Saving Project..."
              : "Creating Project..."
            : isEdit
              ? "Save Project Changes"
              : "Create Project"}
        </Button>
      </div>

      {/* Reset Confirmation Dialog */}
      <Dialog open={resetConfirmOpen} onOpenChange={setResetConfirmOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {isEdit ? "Revert project changes?" : "Reset project form?"}
            </DialogTitle>
            <DialogDescription>
              {isEdit
                ? "This will discard your unsaved edits and restore the original project details and assigned employees."
                : "This will clear all entered project details and remove all selected employees."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setResetConfirmOpen(false)}
            >
              Keep Editing
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmReset}
            >
              {isEdit ? "Revert Changes" : "Confirm Reset"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}
