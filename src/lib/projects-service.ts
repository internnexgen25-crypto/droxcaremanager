import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuthenticatedContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import { recordAuditLog } from "@/lib/audit";
import { notifyUserWithEmail } from "@/lib/notify";
import { isAdminOrAbove } from "@/lib/utils";
import {
  formatEmployeeShortId,
  generateProjectCode,
  isEligibleProjectEmployeeRole,
  normalizeProjectPayload,
  projectPayloadSchema,
  type EligibleEmployeeDTO,
} from "@/lib/validation/projects";
import type { Department, Profile, Project, ProjectStatus, TaskPriority } from "@/types/database";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AppSupabaseClient = SupabaseClient<any, "public", any>;

export interface ServiceResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  message: string;
  fieldErrors?: Record<string, string[]>;
  data?: T;
}

export interface ProjectAssignedEmployee {
  id: string;
  employee_code: string;
  full_name: string;
  email: string;
  designation: string | null;
  department_id: string | null;
  department_name: string | null;
  role: string;
  project_role: "manager" | "member" | "viewer";
  assigned_at: string;
}

export interface ProjectWithDetails extends Project {
  creator_name: string | null;
  creator_email: string | null;
  department_name: string | null;
  assigned_employees: ProjectAssignedEmployee[];
  assigned_employee_count: number;
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function safeRevalidateProjectRoutes(projectId?: string) {
  const paths = ["/projects", "/workspace", "/team", "/reports", "/audit-logs"];
  if (projectId) paths.push(`/projects/${projectId}`);
  for (const p of paths) {
    try {
      revalidatePath(p);
    } catch {
      // Ignore outside Next.js request context (e.g., unit tests)
    }
  }
}

function mapZodFieldErrors(
  flatErrors: Record<string, string[] | undefined>
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [key, errs] of Object.entries(flatErrors)) {
    if (errs && errs.length > 0) {
      out[key] = errs;
    }
  }
  return out;
}

function isMissingRpcError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = (err.message ?? "").toLowerCase();
  return (
    err.code === "PGRST202" ||
    err.code === "42883" ||
    msg.includes("could not find the function") ||
    (msg.includes("function") && msg.includes("does not exist"))
  );
}

function isMissingColumnError(
  err: { code?: string; message?: string } | null | undefined,
  columnName: string
): boolean {
  if (!err) return false;
  const msg = (err.message ?? "").toLowerCase();
  const col = columnName.toLowerCase();
  return (
    err.code === "42703" ||
    err.code === "PGRST204" ||
    (msg.includes("schema cache") && msg.includes(col)) ||
    (msg.includes("column") && msg.includes(col))
  );
}

/**
 * Fetches active, non-deleted, non-admin employees eligible for project assignment.
 */
export async function fetchEligibleEmployees(
  supabase: AppSupabaseClient,
  searchQuery?: string
): Promise<ServiceResult<{ employees: EligibleEmployeeDTO[] }>> {
  const [profilesRes, departmentsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "id, full_name, email, role, designation, department_id, weekly_capacity_hours, avatar_url, is_active, deleted_at"
      )
      .eq("is_active", true)
      .is("deleted_at", null)
      .in("role", ["member", "team_lead"])
      .order("full_name", { ascending: true }),
    supabase.from("departments").select("id, name").is("deleted_at", null),
  ]);

  if (profilesRes.error) {
    return {
      ok: false,
      status: 500,
      message: profilesRes.error.message || "Failed to load employees.",
    };
  }

  const deptMap = new Map<string, string>(
    ((departmentsRes.data ?? []) as Pick<Department, "id" | "name">[]).map((d) => [
      d.id,
      d.name,
    ])
  );

  let employees: EligibleEmployeeDTO[] = (
    (profilesRes.data ?? []) as Pick<
      Profile,
      | "id"
      | "full_name"
      | "email"
      | "role"
      | "designation"
      | "department_id"
      | "weekly_capacity_hours"
      | "avatar_url"
    >[]
  )
    .filter((p) => isEligibleProjectEmployeeRole(p.role))
    .map((p) => ({
      id: p.id,
      employee_code: formatEmployeeShortId(p.id),
      full_name: p.full_name,
      email: p.email,
      designation: p.designation,
      department_id: p.department_id,
      department_name: p.department_id ? deptMap.get(p.department_id) ?? null : null,
      role: p.role,
      weekly_capacity_hours: Number(p.weekly_capacity_hours ?? 40),
      avatar_url: p.avatar_url,
    }));

  const q = (searchQuery ?? "").trim().toLowerCase();
  if (q) {
    employees = employees.filter(
      (e) =>
        e.full_name.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.id.toLowerCase().includes(q) ||
        e.employee_code.toLowerCase().includes(q) ||
        (e.designation?.toLowerCase().includes(q) ?? false) ||
        (e.department_name?.toLowerCase().includes(q) ?? false)
    );
  }

  return {
    ok: true,
    status: 200,
    message: "Employees retrieved.",
    data: { employees },
  };
}

/**
 * Verifies every supplied employee UUID exists, is active, not deleted,
 * and is an eligible non-admin employee.
 */
export async function verifyEligibleEmployees(
  supabase: AppSupabaseClient,
  employeeIds: string[]
): Promise<
  ServiceResult<{
    employees: Pick<Profile, "id" | "full_name" | "email" | "role" | "designation">[];
  }>
> {
  const uniqueIds = Array.from(new Set(employeeIds));
  if (uniqueIds.length === 0) {
    return {
      ok: false,
      status: 400,
      message: "Select at least one employee for the project team.",
      fieldErrors: {
        employeeIds: ["Select at least one employee for the project team."],
      },
    };
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, designation, is_active, deleted_at")
    .in("id", uniqueIds);

  if (error) {
    return {
      ok: false,
      status: 500,
      message: error.message || "Unable to verify selected employees.",
    };
  }

  const rows = (data ?? []) as (Pick<
    Profile,
    "id" | "full_name" | "email" | "role" | "designation" | "is_active"
  > & { deleted_at?: string | null })[];

  const byId = new Map(rows.map((r) => [r.id, r]));
  const missingIds: string[] = [];
  const inactiveIds: string[] = [];
  const privilegedIds: string[] = [];

  for (const id of uniqueIds) {
    const row = byId.get(id);
    if (!row || row.deleted_at) {
      missingIds.push(id);
      continue;
    }
    if (!row.is_active) {
      inactiveIds.push(id);
      continue;
    }
    if (!isEligibleProjectEmployeeRole(row.role)) {
      privilegedIds.push(id);
    }
  }

  if (missingIds.length > 0) {
    return {
      ok: false,
      status: 400,
      message: `One or more selected employees do not exist (${missingIds.join(", ")}).`,
      fieldErrors: {
        employeeIds: ["One or more selected employee IDs do not exist."],
      },
    };
  }

  if (inactiveIds.length > 0) {
    return {
      ok: false,
      status: 400,
      message: "Inactive employees cannot be assigned to a project.",
      fieldErrors: {
        employeeIds: ["Inactive employees cannot be assigned to a project."],
      },
    };
  }

  if (privilegedIds.length > 0) {
    return {
      ok: false,
      status: 400,
      message:
        "Admin, Super Admin, and Manager accounts cannot be assigned as project employees.",
      fieldErrors: {
        employeeIds: [
          "Only eligible employees can be assigned. Admin and Super Admin accounts are excluded.",
        ],
      },
    };
  }

  return {
    ok: true,
    status: 200,
    message: "Employees verified.",
    data: { employees: rows },
  };
}

async function resolveUniqueProjectCode(
  supabase: AppSupabaseClient,
  requestedCode: string,
  projectName: string
): Promise<{ ok: true; code: string } | { ok: false; message: string }> {
  const cleanRequested = requestedCode.trim().toUpperCase();
  if (cleanRequested.length >= 2) {
    const { data: existing } = await supabase
      .from("projects")
      .select("id")
      .ilike("code", escapeLikePattern(cleanRequested))
      .limit(1)
      .maybeSingle();

    if (existing) {
      return {
        ok: false,
        message: `Project code "${cleanRequested}" is already in use.`,
      };
    }
    return { ok: true, code: cleanRequested };
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = generateProjectCode(projectName);
    const { data: existing } = await supabase
      .from("projects")
      .select("id")
      .ilike("code", escapeLikePattern(candidate))
      .limit(1)
      .maybeSingle();
    if (!existing) {
      return { ok: true, code: candidate };
    }
  }

  return {
    ok: true,
    code: `PRJ-${Date.now().toString(36).toUpperCase().slice(-6)}`,
  };
}

async function checkDuplicateProjectName(
  supabase: AppSupabaseClient,
  name: string,
  excludeProjectId?: string
): Promise<boolean> {
  let query = supabase
    .from("projects")
    .select("id")
    .is("deleted_at", null)
    .ilike("name", escapeLikePattern(name.trim()))
    .limit(1);

  if (excludeProjectId) {
    query = query.neq("id", excludeProjectId);
  }

  const { data } = await query.maybeSingle();
  return Boolean(data);
}

/**
 * Creates a project and assigns selected employees atomically inside a DB transaction.
 * The authenticated Admin is always recorded as creator (created_by & owner_id).
 */
export async function createProjectWithEmployees(
  supabase: AppSupabaseClient,
  ctx: AuthenticatedContext,
  rawInput: unknown
): Promise<
  ServiceResult<{
    projectId: string;
    project: ProjectWithDetails | null;
  }>
> {
  if (!ctx.profile.is_active || !canPerform(ctx.profile.role, "manage_projects")) {
    return {
      ok: false,
      status: 403,
      message: "Only authorized Admins and Super Admins can create projects.",
    };
  }

  const { normalized } = normalizeProjectPayload(rawInput);
  const parsed = projectPayloadSchema.safeParse(normalized);
  if (!parsed.success) {
    const fieldErrors = mapZodFieldErrors(parsed.error.flatten().fieldErrors);
    const firstMsg =
      parsed.error.issues[0]?.message || "Please check the project form fields.";
    return {
      ok: false,
      status: 400,
      message: firstMsg,
      fieldErrors,
    };
  }

  const input = parsed.data;

  // Enforce unique project name across active projects
  const isDuplicateName = await checkDuplicateProjectName(supabase, input.name);
  if (isDuplicateName) {
    return {
      ok: false,
      status: 409,
      message: `A project named "${input.name}" already exists.`,
      fieldErrors: {
        name: [`A project named "${input.name}" already exists.`],
      },
    };
  }

  // Verify all selected employee IDs exist & represent eligible employees
  const empCheck = await verifyEligibleEmployees(supabase, input.employeeIds);
  if (!empCheck.ok || !empCheck.data) {
    return {
      ok: false,
      status: empCheck.status,
      message: empCheck.message,
      fieldErrors: empCheck.fieldErrors,
    };
  }

  // Resolve project code
  const codeResult = await resolveUniqueProjectCode(
    supabase,
    input.code ?? "",
    input.name
  );
  if (!codeResult.ok) {
    return {
      ok: false,
      status: 409,
      message: codeResult.message,
      fieldErrors: { code: [codeResult.message] },
    };
  }

  let projectId: string | null = null;

  // Primary path: atomic PostgreSQL RPC transaction
  const rpcRes = await supabase.rpc("create_project_with_members", {
    p_code: codeResult.code,
    p_name: input.name,
    p_description: input.description,
    p_color: input.color,
    p_status: input.status,
    p_priority: input.priority,
    p_department_id: input.departmentId || null,
    p_team_id: input.teamId || null,
    p_start_date: input.startDate,
    p_due_date: input.endDate,
    p_employee_ids: input.employeeIds,
  });

  if (rpcRes.error) {
    if (!isMissingRpcError(rpcRes.error)) {
      const status =
        rpcRes.error.code === "42501"
          ? 403
          : rpcRes.error.code === "23505"
            ? 409
            : 400;
      return {
        ok: false,
        status,
        message: rpcRes.error.message || "Unable to create project.",
      };
    }

    // Compensating rollback fallback when migration 0018 RPC is not yet deployed
    const insertPayload: Record<string, unknown> = {
      code: codeResult.code,
      name: input.name,
      description: input.description,
      color: input.color,
      status: input.status,
      priority: input.priority,
      owner_id: ctx.userId,
      created_by: ctx.userId,
      department_id: input.departmentId || null,
      team_id: input.teamId || null,
      start_date: input.startDate,
      due_date: input.endDate,
    };

    let projInsert = await supabase
      .from("projects")
      .insert(insertPayload)
      .select("id")
      .single();

    if (isMissingColumnError(projInsert.error, "created_by")) {
      delete insertPayload.created_by;
      projInsert = await supabase
        .from("projects")
        .insert(insertPayload)
        .select("id")
        .single();
    }

    if (projInsert.error || !projInsert.data) {
      return {
        ok: false,
        status: projInsert.error?.code === "23505" ? 409 : 400,
        message: projInsert.error?.message || "Unable to create project.",
      };
    }

    const createdId = (projInsert.data as { id: string }).id;
    const memberRows = input.employeeIds.map((uid) => ({
      project_id: createdId,
      user_id: uid,
      role: "member" as const,
      added_by: ctx.userId,
    }));

    let membersInsert = await supabase.from("project_members").insert(memberRows);
    if (isMissingColumnError(membersInsert.error, "added_by")) {
      membersInsert = await supabase.from("project_members").insert(
        input.employeeIds.map((uid) => ({
          project_id: createdId,
          user_id: uid,
          role: "member" as const,
        }))
      );
    }
    if (membersInsert.error) {
      // Roll back the project row so partial creation never persists
      await supabase.from("projects").delete().eq("id", createdId);
      return {
        ok: false,
        status: 400,
        message:
          membersInsert.error.message ||
          "Failed to assign selected employees; project creation was rolled back.",
      };
    }

    await supabase.from("project_activity_logs").insert({
      project_id: createdId,
      actor_id: ctx.userId,
      action: "project_created",
      details: {
        name: input.name,
        code: codeResult.code,
        status: input.status,
        priority: input.priority,
        assigned_employee_count: input.employeeIds.length,
      },
    });

    projectId = createdId;
  } else {
    projectId = rpcRes.data as string;
  }

  if (!projectId) {
    return {
      ok: false,
      status: 500,
      message: "Project creation did not return a project ID.",
    };
  }

  try {
    await recordAuditLog(supabase as never, {
      actorId: ctx.userId,
      entityType: "project",
      entityId: projectId,
      action: "project_created",
      details: {
        code: codeResult.code,
        name: input.name,
        status: input.status,
        employee_ids: input.employeeIds,
      },
    });
  } catch {
    // Non-blocking audit log
  }

  // Notify assigned employees
  for (const emp of empCheck.data.employees) {
    if (emp.id === ctx.userId) continue;
    try {
      await notifyUserWithEmail(supabase as never, {
        recipientId: emp.id,
        actorId: ctx.userId,
        type: "task_assigned",
        prefKey: "task_assigned",
        title: `Added to project: ${input.name}`,
        message: `${ctx.profile.full_name} assigned you to project ${codeResult.code} — ${input.name}.`,
        actionUrl: `/projects/${projectId}`,
        emailPayload: {
          subject: `Project Assignment: ${codeResult.code} — ${input.name}`,
          eyebrow: "PROJECT TEAM ASSIGNMENT",
          title: input.name,
          message: `${ctx.profile.full_name} created a project and assigned you to the project team.`,
          meta: [
            { label: "Project Code", value: codeResult.code },
            { label: "Start Date", value: input.startDate },
            { label: "End Date", value: input.endDate },
            { label: "Created By", value: ctx.profile.full_name },
          ],
          ctaLabel: "View Project Details",
          actionPath: `/projects/${projectId}`,
        },
      });
    } catch {
      // Non-blocking notification
    }
  }

  safeRevalidateProjectRoutes(projectId);

  const detailRes = await getProjectDetailsForUser(supabase, ctx, projectId);
  return {
    ok: true,
    status: 201,
    message: `Project "${input.name}" created with ${input.employeeIds.length} assigned employee${input.employeeIds.length === 1 ? "" : "s"}.`,
    data: {
      projectId,
      project: detailRes.ok ? detailRes.data?.project ?? null : null,
    },
  };
}

/**
 * Updates an existing project and synchronizes its project_members atomically.
 * Preserves original created_by and prevents duplicate assignments.
 */
export async function updateProjectWithEmployees(
  supabase: AppSupabaseClient,
  ctx: AuthenticatedContext,
  projectId: string,
  rawInput: unknown
): Promise<
  ServiceResult<{
    projectId: string;
    project: ProjectWithDetails | null;
  }>
> {
  if (!ctx.profile.is_active || !canPerform(ctx.profile.role, "manage_projects")) {
    return {
      ok: false,
      status: 403,
      message: "Only authorized Admins and Super Admins can edit projects.",
    };
  }

  const { data: existingProj, error: fetchErr } = await supabase
    .from("projects")
    .select("id, code, name, status")
    .eq("id", projectId)
    .is("deleted_at", null)
    .maybeSingle();

  if (fetchErr || !existingProj) {
    return {
      ok: false,
      status: 404,
      message: "Project not found.",
    };
  }

  const { normalized } = normalizeProjectPayload(rawInput);
  const parsed = projectPayloadSchema.safeParse(normalized);
  if (!parsed.success) {
    const fieldErrors = mapZodFieldErrors(parsed.error.flatten().fieldErrors);
    const firstMsg =
      parsed.error.issues[0]?.message || "Please check the project form fields.";
    return {
      ok: false,
      status: 400,
      message: firstMsg,
      fieldErrors,
    };
  }

  const input = parsed.data;

  const isDuplicateName = await checkDuplicateProjectName(
    supabase,
    input.name,
    projectId
  );
  if (isDuplicateName) {
    return {
      ok: false,
      status: 409,
      message: `A project named "${input.name}" already exists.`,
      fieldErrors: {
        name: [`A project named "${input.name}" already exists.`],
      },
    };
  }

  const empCheck = await verifyEligibleEmployees(supabase, input.employeeIds);
  if (!empCheck.ok || !empCheck.data) {
    return {
      ok: false,
      status: empCheck.status,
      message: empCheck.message,
      fieldErrors: empCheck.fieldErrors,
    };
  }

  const { data: previousMembers } = await supabase
    .from("project_members")
    .select("user_id")
    .eq("project_id", projectId);

  const prevIds = new Set(
    ((previousMembers ?? []) as { user_id: string }[]).map((m) => m.user_id)
  );

  const rpcRes = await supabase.rpc("update_project_with_members", {
    p_project_id: projectId,
    p_name: input.name,
    p_description: input.description,
    p_color: input.color,
    p_status: input.status,
    p_priority: input.priority,
    p_department_id: input.departmentId || null,
    p_start_date: input.startDate,
    p_due_date: input.endDate,
    p_employee_ids: input.employeeIds,
  });

  if (rpcRes.error) {
    if (!isMissingRpcError(rpcRes.error)) {
      const status =
        rpcRes.error.code === "42501"
          ? 403
          : rpcRes.error.code === "23505"
            ? 409
            : rpcRes.error.code === "P0002"
              ? 404
              : 400;
      return {
        ok: false,
        status,
        message: rpcRes.error.message || "Unable to update project.",
      };
    }

    // Fallback when migration 0018 RPC is not yet deployed
    const updatePayload: Record<string, unknown> = {
      name: input.name,
      description: input.description,
      color: input.color,
      status: input.status,
      priority: input.priority,
      department_id: input.departmentId || null,
      start_date: input.startDate,
      due_date: input.endDate,
      archived_at: input.status === "archived" ? new Date().toISOString() : null,
    };
    if (input.status === "completed") {
      updatePayload.actual_completed_at = new Date().toISOString();
      updatePayload.completion_percent = 100;
    }

    const updRes = await supabase
      .from("projects")
      .update(updatePayload)
      .eq("id", projectId);

    if (updRes.error) {
      return {
        ok: false,
        status: 400,
        message: updRes.error.message || "Unable to update project.",
      };
    }

    const nextSet = new Set(input.employeeIds);
    const toRemove = Array.from(prevIds).filter((id) => !nextSet.has(id));
    const toAdd = input.employeeIds.filter((id) => !prevIds.has(id));

    if (toRemove.length > 0) {
      const delRes = await supabase
        .from("project_members")
        .delete()
        .eq("project_id", projectId)
        .in("user_id", toRemove);
      if (delRes.error) {
        return { ok: false, status: 400, message: delRes.error.message };
      }
    }

    if (toAdd.length > 0) {
      let addRes = await supabase.from("project_members").upsert(
        toAdd.map((uid) => ({
          project_id: projectId,
          user_id: uid,
          role: "member" as const,
          added_by: ctx.userId,
        })),
        { onConflict: "project_id,user_id" }
      );
      if (isMissingColumnError(addRes.error, "added_by")) {
        addRes = await supabase.from("project_members").upsert(
          toAdd.map((uid) => ({
            project_id: projectId,
            user_id: uid,
            role: "member" as const,
          })),
          { onConflict: "project_id,user_id" }
        );
      }
      if (addRes.error) {
        return { ok: false, status: 400, message: addRes.error.message };
      }
    }

    await supabase.from("project_activity_logs").insert({
      project_id: projectId,
      actor_id: ctx.userId,
      action: "project_updated",
      details: {
        name: input.name,
        status: input.status,
        assigned_employee_count: input.employeeIds.length,
      },
    });
  }

  try {
    await recordAuditLog(supabase as never, {
      actorId: ctx.userId,
      entityType: "project",
      entityId: projectId,
      action: "project_updated",
      details: {
        name: input.name,
        status: input.status,
        employee_ids: input.employeeIds,
      },
    });
  } catch {
    // Non-blocking audit log
  }

  // Notify newly added employees
  for (const emp of empCheck.data.employees) {
    if (prevIds.has(emp.id) || emp.id === ctx.userId) continue;
    try {
      await notifyUserWithEmail(supabase as never, {
        recipientId: emp.id,
        actorId: ctx.userId,
        type: "task_assigned",
        prefKey: "task_assigned",
        title: `Added to project: ${input.name}`,
        message: `${ctx.profile.full_name} added you to project ${existingProj.code} — ${input.name}.`,
        actionUrl: `/projects/${projectId}`,
        emailPayload: {
          subject: `Added to Project: ${existingProj.code} — ${input.name}`,
          eyebrow: "PROJECT TEAM UPDATE",
          title: input.name,
          message: `${ctx.profile.full_name} added you to the project team.`,
          meta: [
            { label: "Project Code", value: existingProj.code },
            { label: "Start Date", value: input.startDate },
            { label: "End Date", value: input.endDate },
          ],
          ctaLabel: "Open Project",
          actionPath: `/projects/${projectId}`,
        },
      });
    } catch {
      // Non-blocking notification
    }
  }

  safeRevalidateProjectRoutes(projectId);

  const detailRes = await getProjectDetailsForUser(supabase, ctx, projectId);
  return {
    ok: true,
    status: 200,
    message: `Project "${input.name}" updated successfully.`,
    data: {
      projectId,
      project: detailRes.ok ? detailRes.data?.project ?? null : null,
    },
  };
}

/**
 * Fetches a single project with its creator and assigned employees, enforcing access control.
 */
export async function getProjectDetailsForUser(
  supabase: AppSupabaseClient,
  ctx: AuthenticatedContext,
  projectId: string
): Promise<ServiceResult<{ project: ProjectWithDetails }>> {
  const { data: projRow, error: projErr } = await supabase
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .is("deleted_at", null)
    .maybeSingle();

  if (projErr) {
    return {
      ok: false,
      status: 500,
      message: projErr.message || "Unable to fetch project.",
    };
  }

  if (!projRow) {
    return { ok: false, status: 404, message: "Project not found." };
  }

  const project = projRow as Project;
  const [membersRes, profilesRes, deptsRes, teamMemRes, taskAccessRes] =
    await Promise.all([
      supabase
        .from("project_members")
        .select("*")
        .eq("project_id", projectId)
        .order("created_at", { ascending: true }),
      supabase
        .from("profiles")
        .select("id, full_name, email, designation, department_id, role")
        .is("deleted_at", null),
      supabase.from("departments").select("id, name").is("deleted_at", null),
      project.team_id
        ? supabase
            .from("team_members")
            .select("user_id, role, added_at")
            .eq("team_id", project.team_id)
        : Promise.resolve({ data: [] }),
      isAdminOrAbove(ctx.profile.role)
        ? Promise.resolve({ data: [] })
        : supabase
            .from("tasks")
            .select("id")
            .eq("project_id", projectId)
            .is("deleted_at", null)
            .or(`primary_assignee_id.eq.${ctx.userId},created_by.eq.${ctx.userId}`)
            .limit(1),
    ]);

  const pmRows = (membersRes.data ?? []) as {
    id: string;
    project_id: string;
    user_id: string;
    role: "manager" | "member" | "viewer";
    created_at: string;
    assigned_at?: string;
  }[];
  const tmRows = (teamMemRes.data ?? []) as {
    user_id: string;
    role: string;
    added_at: string;
  }[];

  const isAssignedMember =
    pmRows.some((m) => m.user_id === ctx.userId) ||
    tmRows.some((m) => m.user_id === ctx.userId) ||
    project.created_by === ctx.userId ||
    project.owner_id === ctx.userId ||
    (taskAccessRes.data?.length ?? 0) > 0;

  if (!isAdminOrAbove(ctx.profile.role) && !isAssignedMember) {
    return {
      ok: false,
      status: 403,
      message: "You do not have permission to view this project.",
    };
  }

  const profileMap = new Map(
    ((profilesRes.data ?? []) as Pick<
      Profile,
      "id" | "full_name" | "email" | "designation" | "department_id" | "role"
    >[]).map((p) => [p.id, p])
  );
  const deptMap = new Map(
    ((deptsRes.data ?? []) as Pick<Department, "id" | "name">[]).map((d) => [
      d.id,
      d.name,
    ])
  );

  const seenUserIds = new Set<string>();
  const assignedEmployees: ProjectAssignedEmployee[] = [];

  for (const pm of pmRows) {
    if (seenUserIds.has(pm.user_id)) continue;
    seenUserIds.add(pm.user_id);
    const prof = profileMap.get(pm.user_id);
    if (!prof) continue;
    assignedEmployees.push({
      id: prof.id,
      employee_code: formatEmployeeShortId(prof.id),
      full_name: prof.full_name,
      email: prof.email,
      designation: prof.designation,
      department_id: prof.department_id,
      department_name: prof.department_id
        ? deptMap.get(prof.department_id) ?? null
        : null,
      role: prof.role,
      project_role: pm.role,
      assigned_at: pm.assigned_at ?? pm.created_at,
    });
  }

  const creatorId = project.created_by ?? project.owner_id ?? null;
  const creatorProf = creatorId ? profileMap.get(creatorId) : undefined;

  return {
    ok: true,
    status: 200,
    message: "Project details retrieved.",
    data: {
      project: {
        ...project,
        status: project.status as ProjectStatus,
        priority: (project.priority ?? "medium") as TaskPriority,
        creator_name: creatorProf?.full_name ?? null,
        creator_email: creatorProf?.email ?? null,
        department_name: project.department_id
          ? deptMap.get(project.department_id) ?? null
          : null,
        assigned_employees: assignedEmployees,
        assigned_employee_count: assignedEmployees.length,
      },
    },
  };
}

/**
 * Lists projects accessible to the authenticated user along with assigned employee counts & creator.
 */
export async function listProjectsForUser(
  supabase: AppSupabaseClient,
  ctx: AuthenticatedContext
): Promise<ServiceResult<{ projects: ProjectWithDetails[] }>> {
  const [projectsRes, membersRes, profilesRes, deptsRes, teamMemRes, tasksRes] =
    await Promise.all([
      supabase
        .from("projects")
        .select("*")
        .is("deleted_at", null)
        .order("updated_at", { ascending: false }),
      supabase.from("project_members").select("*"),
      supabase
        .from("profiles")
        .select("id, full_name, email, designation, department_id, role")
        .is("deleted_at", null),
      supabase.from("departments").select("id, name").is("deleted_at", null),
      supabase.from("team_members").select("team_id, user_id"),
      isAdminOrAbove(ctx.profile.role)
        ? Promise.resolve({ data: [] })
        : supabase
            .from("tasks")
            .select("project_id")
            .is("deleted_at", null)
            .not("project_id", "is", null)
            .or(`primary_assignee_id.eq.${ctx.userId},created_by.eq.${ctx.userId}`),
    ]);

  if (projectsRes.error) {
    return {
      ok: false,
      status: 500,
      message: projectsRes.error.message || "Unable to fetch projects.",
    };
  }

  const profileMap = new Map(
    ((profilesRes.data ?? []) as Pick<
      Profile,
      "id" | "full_name" | "email" | "designation" | "department_id" | "role"
    >[]).map((p) => [p.id, p])
  );
  const deptMap = new Map(
    ((deptsRes.data ?? []) as Pick<Department, "id" | "name">[]).map((d) => [
      d.id,
      d.name,
    ])
  );

  const membersByProject = new Map<string, ProjectAssignedEmployee[]>();
  const myProjectIds = new Set<string>();
  const seenPerProject = new Map<string, Set<string>>();

  for (const pm of (membersRes.data ?? []) as {
    project_id: string;
    user_id: string;
    role: "manager" | "member" | "viewer";
    created_at: string;
    assigned_at?: string;
  }[]) {
    if (pm.user_id === ctx.userId) myProjectIds.add(pm.project_id);
    const seen = seenPerProject.get(pm.project_id) ?? new Set<string>();
    if (seen.has(pm.user_id)) continue;
    seen.add(pm.user_id);
    seenPerProject.set(pm.project_id, seen);

    const prof = profileMap.get(pm.user_id);
    if (!prof) continue;

    const list = membersByProject.get(pm.project_id) ?? [];
    list.push({
      id: prof.id,
      employee_code: formatEmployeeShortId(prof.id),
      full_name: prof.full_name,
      email: prof.email,
      designation: prof.designation,
      department_id: prof.department_id,
      department_name: prof.department_id
        ? deptMap.get(prof.department_id) ?? null
        : null,
      role: prof.role,
      project_role: pm.role,
      assigned_at: pm.assigned_at ?? pm.created_at,
    });
    membersByProject.set(pm.project_id, list);
  }

  const myTeamIds = new Set<string>();
  for (const tm of (teamMemRes.data ?? []) as { team_id: string; user_id: string }[]) {
    if (tm.user_id === ctx.userId) myTeamIds.add(tm.team_id);
  }
  const myTaskProjectIds = new Set<string>();
  for (const t of (tasksRes.data ?? []) as { project_id: string | null }[]) {
    if (t.project_id) myTaskProjectIds.add(t.project_id);
  }

  const admin = isAdminOrAbove(ctx.profile.role);
  const rows = ((projectsRes.data ?? []) as Project[]).filter((p) => {
    if (admin) return true;
    return (
      p.created_by === ctx.userId ||
      p.owner_id === ctx.userId ||
      myProjectIds.has(p.id) ||
      (p.team_id ? myTeamIds.has(p.team_id) : false) ||
      myTaskProjectIds.has(p.id)
    );
  });

  const projects: ProjectWithDetails[] = rows.map((p) => {
    const creatorId = p.created_by ?? p.owner_id ?? null;
    const creator = creatorId ? profileMap.get(creatorId) : undefined;
    const assigned = membersByProject.get(p.id) ?? [];
    return {
      ...p,
      creator_name: creator?.full_name ?? null,
      creator_email: creator?.email ?? null,
      department_name: p.department_id ? deptMap.get(p.department_id) ?? null : null,
      assigned_employees: assigned,
      assigned_employee_count: assigned.length,
    };
  });

  return {
    ok: true,
    status: 200,
    message: "Projects retrieved.",
    data: { projects },
  };
}
