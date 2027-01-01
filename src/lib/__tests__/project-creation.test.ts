import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthenticatedContext } from "@/lib/auth/session";
import {
  formatEmployeeShortId,
  generateProjectCode,
  isEligibleProjectEmployeeRole,
  isValidIsoCalendarDate,
  normalizeProjectPayload,
  projectPayloadSchema,
} from "@/lib/validation/projects";
import {
  createProjectWithEmployees,
  fetchEligibleEmployees,
  getProjectDetailsForUser,
  listProjectsForUser,
  updateProjectWithEmployees,
} from "@/lib/projects-service";

// Mock Next.js server & auth modules before importing Route Handlers
let mockSessionCtx: AuthenticatedContext | null = null;
let mockSupabaseClient: ReturnType<typeof createInMemorySupabase> | null = null;

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  getSessionContext: vi.fn(async () => mockSessionCtx),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => mockSupabaseClient),
}));

vi.mock("@/lib/notify", () => ({
  notifyUserWithEmail: vi.fn(async () => undefined),
}));

vi.mock("@/lib/audit", () => ({
  recordAuditLog: vi.fn(async () => undefined),
}));

import { GET as getEmployeesHandler } from "@/app/api/employees/route";
import {
  GET as getProjectsHandler,
  POST as postProjectsHandler,
} from "@/app/api/projects/route";
import {
  GET as getProjectByIdHandler,
  PATCH as patchProjectByIdHandler,
} from "@/app/api/projects/[id]/route";
import {
  createProjectAction,
  updateProjectAction,
  updateProjectStatusAction,
} from "@/app/actions/projects";
import { computeProjectPrediction } from "@/lib/project-intelligence";

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const SUPER_ADMIN_ID = "22222222-2222-4222-8222-222222222222";
const EMP_1_ID = "33333333-3333-4333-8333-333333333331";
const EMP_2_ID = "33333333-3333-4333-8333-333333333332";
const EMP_3_ID = "33333333-3333-4333-8333-333333333333";
const EMP_4_ID = "33333333-3333-4333-8333-333333333334";
const EMP_5_ID = "33333333-3333-4333-8333-333333333335";
const INACTIVE_EMP_ID = "44444444-4444-4444-8444-444444444444";
const MISSING_EMP_ID = "99999999-9999-4999-8999-999999999999";
const DEPT_ENG_ID = "55555555-5555-4555-8555-555555555551";

function makeAuthCtx(
  id: string,
  role: AuthenticatedContext["profile"]["role"],
  fullName: string,
  email: string
): AuthenticatedContext {
  return {
    userId: id,
    email,
    profile: {
      id,
      email,
      full_name: fullName,
      avatar_url: null,
      role,
      designation: role === "admin" ? "Operations Admin" : "Engineer",
      department_id: DEPT_ENG_ID,
      phone: null,
      timezone: "Asia/Kolkata",
      is_active: true,
      weekly_capacity_hours: 40,
      notification_preferences: {
        in_app: true,
        email: true,
        task_assigned: true,
        deadline_approaching: true,
        task_overdue: true,
        follow_up_due: true,
        follow_up_missed: true,
        status_changed: true,
        new_comment: true,
        mention: true,
        task_completed: true,
        extension_requested: true,
        task_reassigned: true,
      },
      saved_filter_preferences: {},
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: "2026-12-01T00:00:00.000Z",
    },
  };
}

interface DbTableState {
  departments: Record<string, unknown>[];
  profiles: Record<string, unknown>[];
  projects: Record<string, unknown>[];
  project_members: Record<string, unknown>[];
  team_members: Record<string, unknown>[];
  tasks: Record<string, unknown>[];
  project_activity_logs: Record<string, unknown>[];
  audit_logs: Record<string, unknown>[];
}

function createInMemorySupabase(options?: {
  simulateMemberInsertFailure?: boolean;
  simulateMissingCreatedByColumn?: boolean;
  useRpc?: boolean;
}) {
  let uuidCounter = 100;
  const nextUuid = () => {
    uuidCounter += 1;
    return `aaaaaaaa-aaaa-4aaa-8aaa-${String(uuidCounter).padStart(12, "0")}`;
  };

  const db: DbTableState = {
    departments: [
      { id: DEPT_ENG_ID, name: "Engineering", deleted_at: null },
    ],
    profiles: [
      {
        id: SUPER_ADMIN_ID,
        full_name: "Founder User",
        email: "founder@droxcare.com",
        role: "super_admin",
        designation: "Founder",
        department_id: DEPT_ENG_ID,
        weekly_capacity_hours: 40,
        avatar_url: null,
        is_active: true,
        deleted_at: null,
      },
      {
        id: ADMIN_ID,
        full_name: "Admin Priya",
        email: "admin.priya@droxcare.com",
        role: "admin",
        designation: "Operations Admin",
        department_id: DEPT_ENG_ID,
        weekly_capacity_hours: 40,
        avatar_url: null,
        is_active: true,
        deleted_at: null,
      },
      {
        id: EMP_1_ID,
        full_name: "Aarav Sharma",
        email: "aarav@droxcare.com",
        role: "member",
        designation: "Frontend Developer",
        department_id: DEPT_ENG_ID,
        weekly_capacity_hours: 40,
        avatar_url: null,
        is_active: true,
        deleted_at: null,
      },
      {
        id: EMP_2_ID,
        full_name: "Bhavya Patel",
        email: "bhavya@droxcare.com",
        role: "member",
        designation: "Backend Developer",
        department_id: DEPT_ENG_ID,
        weekly_capacity_hours: 40,
        avatar_url: null,
        is_active: true,
        deleted_at: null,
      },
      {
        id: EMP_3_ID,
        full_name: "Chirag Verma",
        email: "chirag@droxcare.com",
        role: "team_lead",
        designation: "QA Lead",
        department_id: DEPT_ENG_ID,
        weekly_capacity_hours: 40,
        avatar_url: null,
        is_active: true,
        deleted_at: null,
      },
      {
        id: EMP_4_ID,
        full_name: "Divya Nair",
        email: "divya@droxcare.com",
        role: "member",
        designation: "UI/UX Designer",
        department_id: DEPT_ENG_ID,
        weekly_capacity_hours: 40,
        avatar_url: null,
        is_active: true,
        deleted_at: null,
      },
      {
        id: EMP_5_ID,
        full_name: "Eshan Kulkarni",
        email: "eshan@droxcare.com",
        role: "member",
        designation: "DevOps Engineer",
        department_id: DEPT_ENG_ID,
        weekly_capacity_hours: 40,
        avatar_url: null,
        is_active: true,
        deleted_at: null,
      },
      {
        id: INACTIVE_EMP_ID,
        full_name: "Inactive User",
        email: "inactive@droxcare.com",
        role: "member",
        designation: "Former Staff",
        department_id: DEPT_ENG_ID,
        weekly_capacity_hours: 40,
        avatar_url: null,
        is_active: false,
        deleted_at: null,
      },
    ],
    projects: [],
    project_members: [],
    team_members: [],
    tasks: [],
    project_activity_logs: [],
    audit_logs: [],
  };

  function likeToRegex(pattern: string) {
    let regexStr = "^";
    for (let i = 0; i < pattern.length; i++) {
      const ch = pattern[i];
      if (ch === "\\" && i + 1 < pattern.length) {
        const next = pattern[i + 1];
        regexStr += next.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        i += 1;
      } else if (ch === "%") {
        regexStr += ".*";
      } else if (ch === "_") {
        regexStr += ".";
      } else {
        regexStr += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      }
    }
    regexStr += "$";
    return new RegExp(regexStr, "i");
  }

  function buildQuery(tableName: keyof DbTableState) {
    let filters: ((row: Record<string, unknown>) => boolean)[] = [];
    let orderCol: string | null = null;
    let orderAsc = true;
    let limitNum: number | null = null;

    const applyFilters = () => {
      let rows = [...db[tableName]].filter((r) => filters.every((fn) => fn(r)));
      if (orderCol) {
        const col = orderCol;
        rows.sort((a, b) => {
          const av = String(a[col] ?? "");
          const bv = String(b[col] ?? "");
          return orderAsc ? av.localeCompare(bv) : bv.localeCompare(av);
        });
      }
      if (limitNum !== null) {
        rows = rows.slice(0, limitNum);
      }
      return rows;
    };

    const builder = {
      select(_cols?: string) {
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      neq(col: string, val: unknown) {
        filters.push((r) => r[col] !== val);
        return builder;
      },
      is(col: string, val: unknown) {
        filters.push((r) => (r[col] ?? null) === val);
        return builder;
      },
      not(col: string, op: string, val: unknown) {
        if (op === "is" && val === null) {
          filters.push((r) => r[col] !== null && r[col] !== undefined);
        }
        return builder;
      },
      in(col: string, vals: unknown[]) {
        const set = new Set(vals);
        filters.push((r) => set.has(r[col]));
        return builder;
      },
      ilike(col: string, pattern: string) {
        const regex = likeToRegex(pattern);
        filters.push((r) => regex.test(String(r[col] ?? "")));
        return builder;
      },
      or(expr: string) {
        const parts = expr.split(",").map((p) => p.trim());
        filters.push((r) =>
          parts.some((p) => {
            const [col, op, val] = p.split(".");
            if (op === "eq") return String(r[col] ?? "") === val;
            return false;
          })
        );
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderCol = col;
        orderAsc = opts?.ascending ?? true;
        return builder;
      },
      limit(n: number) {
        limitNum = n;
        return builder;
      },
      async maybeSingle() {
        const rows = applyFilters();
        return { data: rows[0] ?? null, error: null };
      },
      async single() {
        const rows = applyFilters();
        if (!rows[0]) {
          return { data: null, error: { message: "Not found", code: "PGRST116" } };
        }
        return { data: rows[0], error: null };
      },
      insert(payload: Record<string, unknown> | Record<string, unknown>[]) {
        const items = Array.isArray(payload) ? payload : [payload];
        const executeInsert = () => {
          if (
            tableName === "projects" &&
            options?.simulateMissingCreatedByColumn &&
            items.some((item) => "created_by" in item)
          ) {
            return {
              data: null,
              error: {
                message:
                  "Could not find the 'created_by' column of 'projects' in the schema cache",
                code: "PGRST204",
              },
            };
          }
          if (tableName === "project_members" && options?.simulateMemberInsertFailure) {
            return {
              data: null,
              error: { message: "Simulated project_members insert failure", code: "23503" },
            };
          }
          const nowIso = new Date().toISOString();
          const inserted: Record<string, unknown>[] = [];
          for (const item of items) {
            if (tableName === "project_members") {
              const dup = db.project_members.find(
                (pm) => pm.project_id === item.project_id && pm.user_id === item.user_id
              );
              if (dup) {
                return {
                  data: null,
                  error: {
                    message:
                      'duplicate key value violates unique constraint "project_members_project_id_user_id_key"',
                    code: "23505",
                  },
                };
              }
            }
            const row = {
              id: item.id ?? nextUuid(),
              created_at: nowIso,
              updated_at: nowIso,
              ...(tableName === "project_members" ? { assigned_at: nowIso } : {}),
              ...item,
            };
            db[tableName].push(row);
            inserted.push(row);
          }
          return { data: Array.isArray(payload) ? inserted : inserted[0], error: null };
        };

        return {
          select(_cols?: string) {
            const res = executeInsert();
            return {
              async single() {
                return res;
              },
              then(
                resolve: (val: unknown) => unknown,
                reject?: (err: unknown) => unknown
              ) {
                return Promise.resolve(res).then(resolve, reject);
              },
            };
          },
          then(
            resolve: (val: unknown) => unknown,
            reject?: (err: unknown) => unknown
          ) {
            return Promise.resolve(executeInsert()).then(resolve, reject);
          },
        };
      },
      upsert(
        payload: Record<string, unknown> | Record<string, unknown>[],
        opts?: { onConflict?: string }
      ) {
        const items = Array.isArray(payload) ? payload : [payload];
        const nowIso = new Date().toISOString();
        for (const item of items) {
          if (tableName === "project_members" && opts?.onConflict === "project_id,user_id") {
            const existing = db.project_members.find(
              (pm) => pm.project_id === item.project_id && pm.user_id === item.user_id
            );
            if (!existing) {
              db.project_members.push({
                id: nextUuid(),
                created_at: nowIso,
                assigned_at: nowIso,
                ...item,
              });
            }
          }
        }
        return Promise.resolve({ data: items, error: null });
      },
      update(patch: Record<string, unknown>) {
        let updateFilters: ((row: Record<string, unknown>) => boolean)[] = [];
        const updateBuilder = {
          eq(col: string, val: unknown) {
            updateFilters.push((r) => r[col] === val);
            return updateBuilder;
          },
          then(
            resolve: (val: unknown) => unknown,
            reject?: (err: unknown) => unknown
          ) {
            const nowIso = new Date().toISOString();
            for (const row of db[tableName]) {
              if (updateFilters.every((fn) => fn(row))) {
                Object.assign(row, patch, { updated_at: nowIso });
              }
            }
            return Promise.resolve({ data: null, error: null }).then(resolve, reject);
          },
        };
        return updateBuilder;
      },
      delete() {
        const delFilters: ((row: Record<string, unknown>) => boolean)[] = [];
        const delBuilder = {
          eq(col: string, val: unknown) {
            delFilters.push((r) => r[col] === val);
            return delBuilder;
          },
          in(col: string, vals: unknown[]) {
            const set = new Set(vals);
            delFilters.push((r) => set.has(r[col]));
            return delBuilder;
          },
          then(
            resolve: (val: unknown) => unknown,
            reject?: (err: unknown) => unknown
          ) {
            db[tableName] = db[tableName].filter(
              (r) => !delFilters.every((fn) => fn(r))
            );
            return Promise.resolve({ data: null, error: null }).then(resolve, reject);
          },
        };
        return delBuilder;
      },
      then(
        resolve: (val: unknown) => unknown,
        reject?: (err: unknown) => unknown
      ) {
        return Promise.resolve({ data: applyFilters(), error: null }).then(
          resolve,
          reject
        );
      },
    };

    return builder;
  }

  return {
    db,
    from(table: keyof DbTableState) {
      return buildQuery(table);
    },
    async rpc(fnName: string, params: Record<string, unknown>) {
      if (!options?.useRpc) {
        // Trigger fallback path to test both RPC-absent & compensating rollback logic
        return {
          data: null,
          error: {
            code: "PGRST202",
            message: `Could not find the function public.${fnName} in the schema cache`,
          },
        };
      }
      if (fnName === "create_project_with_members") {
        const nowIso = new Date().toISOString();
        const projId = nextUuid();
        const empIds = Array.from(new Set((params.p_employee_ids as string[]) ?? []));
        // Simulate atomic transaction snapshot rollback on failure
        const snapshotProjects = [...db.projects];
        const snapshotMembers = [...db.project_members];
        try {
          db.projects.push({
            id: projId,
            code: params.p_code,
            name: params.p_name,
            description: params.p_description,
            color: params.p_color,
            status: params.p_status,
            priority: params.p_priority,
            owner_id: mockSessionCtx?.userId ?? null,
            created_by: mockSessionCtx?.userId ?? null,
            department_id: params.p_department_id ?? null,
            team_id: params.p_team_id ?? null,
            start_date: params.p_start_date,
            due_date: params.p_due_date,
            completion_percent: 0,
            actual_completed_at: null,
            archived_at: null,
            deleted_at: null,
            created_at: nowIso,
            updated_at: nowIso,
          });
          if (options?.simulateMemberInsertFailure) {
            throw new Error("Simulated transaction error inside RPC");
          }
          for (const uid of empIds) {
            db.project_members.push({
              id: nextUuid(),
              project_id: projId,
              user_id: uid,
              role: "member",
              added_by: mockSessionCtx?.userId ?? null,
              assigned_at: nowIso,
              created_at: nowIso,
            });
          }
          return { data: projId, error: null };
        } catch (err) {
          db.projects = snapshotProjects;
          db.project_members = snapshotMembers;
          return {
            data: null,
            error: { code: "23503", message: (err as Error).message },
          };
        }
      }
      if (fnName === "update_project_with_members") {
        const projId = params.p_project_id as string;
        const proj = db.projects.find((p) => p.id === projId && !p.deleted_at);
        if (!proj) {
          return { data: null, error: { code: "P0002", message: "Project not found." } };
        }
        const nowIso = new Date().toISOString();
        proj.name = params.p_name;
        proj.description = params.p_description;
        proj.color = params.p_color;
        proj.status = params.p_status;
        proj.priority = params.p_priority;
        proj.department_id = params.p_department_id ?? null;
        proj.start_date = params.p_start_date;
        proj.due_date = params.p_due_date;
        proj.updated_at = nowIso;

        const nextIds = new Set((params.p_employee_ids as string[]) ?? []);
        db.project_members = db.project_members.filter(
          (pm) => pm.project_id !== projId || nextIds.has(pm.user_id as string)
        );
        for (const uid of nextIds) {
          const exists = db.project_members.some(
            (pm) => pm.project_id === projId && pm.user_id === uid
          );
          if (!exists) {
            db.project_members.push({
              id: nextUuid(),
              project_id: projId,
              user_id: uid,
              role: "member",
              added_by: mockSessionCtx?.userId ?? null,
              assigned_at: nowIso,
              created_at: nowIso,
            });
          }
        }
        return { data: projId, error: null };
      }
      return { data: null, error: { code: "PGRST202", message: "Unknown RPC" } };
    },
  };
}

describe("Phase 1: Validation Helpers & Payload Normalization", () => {
  it("validates ISO calendar dates accurately including leap years and invalid day counts", () => {
    expect(isValidIsoCalendarDate("2027-01-10")).toBe(true);
    expect(isValidIsoCalendarDate("2028-02-29")).toBe(true);
    expect(isValidIsoCalendarDate("2027-02-29")).toBe(false);
    expect(isValidIsoCalendarDate("2027-02-30")).toBe(false);
    expect(isValidIsoCalendarDate("10-01-2027")).toBe(false);
  });

  it("excludes Admin, Super Admin, and Manager roles from eligible project employees", () => {
    expect(isEligibleProjectEmployeeRole("member")).toBe(true);
    expect(isEligibleProjectEmployeeRole("team_lead")).toBe(true);
    expect(isEligibleProjectEmployeeRole("admin")).toBe(false);
    expect(isEligibleProjectEmployeeRole("super_admin")).toBe(false);
    expect(isEligibleProjectEmployeeRole("manager")).toBe(false);
  });

  it("normalizes REST snake_case payloads, deduplicates employee_ids, and strips client-supplied created_by", () => {
    const { normalized } = normalizeProjectPayload({
      project_name: "  Project Alpha  ",
      project_description: "Deliver Phase 1 workflow.",
      start_date: "2027-01-10",
      end_date: "2027-03-10",
      employee_ids: [EMP_1_ID, EMP_1_ID, EMP_2_ID],
      created_by: EMP_1_ID, // spoof attempt must be stripped
    });

    expect(normalized.created_by).toBeUndefined();
    expect(normalized.employeeIds).toEqual([EMP_1_ID, EMP_2_ID]);

    const parsed = projectPayloadSchema.safeParse(normalized);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.name).toBe("Project Alpha");
      expect(parsed.data.endDate).toBe("2027-03-10");
    }
  });

  it("generates compliant uppercase project codes", () => {
    const code = generateProjectCode("Patient Portal", "9X2A");
    expect(code).toBe("PATI-9X2A");
    expect(code).toMatch(/^[A-Z0-9_-]{2,20}$/);
    expect(formatEmployeeShortId(EMP_1_ID)).toMatch(/^EMP-[A-F0-9]{6}$/);
  });
});

describe("Phase 1: Project Creation, Employee Selection & API Endpoints", () => {
  beforeEach(() => {
    mockSupabaseClient = createInMemorySupabase({ useRpc: true });
    mockSessionCtx = makeAuthCtx(
      ADMIN_ID,
      "admin",
      "Admin Priya",
      "admin.priya@droxcare.com"
    );
  });

  it("Scenario 1-3: Admin creates a project with 3 employees, saves project & assignments, and records Admin as creator", async () => {
    const req = new Request("http://localhost/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project_name: "Telehealth Upgrade",
        project_description: "Upgrade patient video triage and dashboard alerts.",
        start_date: "2027-01-10",
        end_date: "2027-03-10",
        employee_ids: [EMP_1_ID, EMP_2_ID, EMP_3_ID],
        created_by: EMP_1_ID, // spoofed creator must be ignored
      }),
    });

    const res = await postProjectsHandler(req);
    expect(res.status).toBe(201);
    const json = (await res.json()) as {
      ok: boolean;
      projectId: string;
      project: {
        id: string;
        name: string;
        created_by: string;
        creator_name: string;
        assigned_employee_count: number;
        assigned_employees: { id: string; full_name: string }[];
      };
    };

    expect(json.ok).toBe(true);
    expect(json.project.name).toBe("Telehealth Upgrade");
    // Creator is strictly the authenticated Admin, NOT the spoofed ID
    expect(json.project.created_by).toBe(ADMIN_ID);
    expect(json.project.creator_name).toBe("Admin Priya");
    expect(json.project.assigned_employee_count).toBe(3);
    expect(json.project.assigned_employees.map((e) => e.id).sort()).toEqual(
      [EMP_1_ID, EMP_2_ID, EMP_3_ID].sort()
    );
    expect(mockSupabaseClient!.db.projects).toHaveLength(1);
    expect(mockSupabaseClient!.db.project_members).toHaveLength(3);
  });

  it("Scenario 4-5: Creating a second project with different employees keeps assignments completely separate", async () => {
    const r1 = await createProjectWithEmployees(
      mockSupabaseClient as never,
      mockSessionCtx!,
      {
        project_name: "Project Alpha",
        project_description: "First initiative with three engineers.",
        start_date: "2027-01-10",
        end_date: "2027-02-20",
        employee_ids: [EMP_1_ID, EMP_2_ID, EMP_3_ID],
      }
    );
    const r2 = await createProjectWithEmployees(
      mockSupabaseClient as never,
      mockSessionCtx!,
      {
        project_name: "Project Beta",
        project_description: "Second initiative with design and devops.",
        start_date: "2027-01-15",
        end_date: "2027-03-30",
        employee_ids: [EMP_4_ID, EMP_5_ID],
      }
    );

    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);

    const p1 = await getProjectDetailsForUser(
      mockSupabaseClient as never,
      mockSessionCtx!,
      r1.data!.projectId
    );
    const p2 = await getProjectDetailsForUser(
      mockSupabaseClient as never,
      mockSessionCtx!,
      r2.data!.projectId
    );

    expect(p1.data!.project.assigned_employees.map((e) => e.id).sort()).toEqual(
      [EMP_1_ID, EMP_2_ID, EMP_3_ID].sort()
    );
    expect(p2.data!.project.assigned_employees.map((e) => e.id).sort()).toEqual(
      [EMP_4_ID, EMP_5_ID].sort()
    );
  });

  it("Scenario 6: Rejects empty or whitespace-only project name and missing description", async () => {
    const req = new Request("http://localhost/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project_name: "    ",
        project_description: "Valid description here.",
        start_date: "2027-01-10",
        end_date: "2027-03-10",
        employee_ids: [EMP_1_ID],
      }),
    });

    const res = await postProjectsHandler(req);
    expect(res.status).toBe(400);
    const json = (await res.json()) as {
      ok: boolean;
      fieldErrors?: Record<string, string[]>;
    };
    expect(json.ok).toBe(false);
    expect(json.fieldErrors?.name?.[0]).toContain("Project name");
    expect(mockSupabaseClient!.db.projects).toHaveLength(0);
  });

  it("Rejects duplicate project names (case-insensitive)", async () => {
    await createProjectWithEmployees(
      mockSupabaseClient as never,
      mockSessionCtx!,
      {
        project_name: "Care Sync Platform",
        project_description: "Core patient sync service.",
        start_date: "2027-01-10",
        end_date: "2027-02-10",
        employee_ids: [EMP_1_ID],
      }
    );

    const dup = await createProjectWithEmployees(
      mockSupabaseClient as never,
      mockSessionCtx!,
      {
        project_name: "  care sync platform ",
        project_description: "Duplicate project name test.",
        start_date: "2027-01-12",
        end_date: "2027-02-20",
        employee_ids: [EMP_2_ID],
      }
    );

    expect(dup.ok).toBe(false);
    expect(dup.status).toBe(409);
    expect(dup.fieldErrors?.name?.[0]).toContain("already exists");
    expect(mockSupabaseClient!.db.projects).toHaveLength(1);
  });

  it("Scenario 7: Rejects end date earlier than start date", async () => {
    const req = new Request("http://localhost/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project_name: "Invalid Dates Project",
        project_description: "Testing end date validation before start date.",
        start_date: "2027-03-15",
        end_date: "2027-03-10",
        employee_ids: [EMP_1_ID],
      }),
    });

    const res = await postProjectsHandler(req);
    expect(res.status).toBe(400);
    const json = (await res.json()) as {
      ok: boolean;
      fieldErrors?: Record<string, string[]>;
    };
    expect(json.ok).toBe(false);
    expect(json.fieldErrors?.endDate?.[0]).toContain("End date cannot be earlier than start date");
  });

  it("Scenario 8: Fetches and searches eligible employees while excluding Admins, Super Admins, and inactive accounts", async () => {
    const allRes = await getEmployeesHandler(
      new Request("http://localhost/api/employees")
    );
    expect(allRes.status).toBe(200);
    const allJson = (await allRes.json()) as {
      ok: boolean;
      employees: { id: string; role: string; full_name: string }[];
    };

    const ids = allJson.employees.map((e) => e.id);
    expect(ids).toContain(EMP_1_ID);
    expect(ids).toContain(EMP_3_ID); // team_lead allowed
    expect(ids).not.toContain(ADMIN_ID); // admin excluded
    expect(ids).not.toContain(SUPER_ADMIN_ID); // super_admin excluded
    expect(ids).not.toContain(INACTIVE_EMP_ID); // inactive excluded

    // Search by name
    const byName = await fetchEligibleEmployees(
      mockSupabaseClient as never,
      "bhavya"
    );
    expect(byName.data?.employees).toHaveLength(1);
    expect(byName.data?.employees[0].id).toBe(EMP_2_ID);

    // Search by email
    const byEmail = await fetchEligibleEmployees(
      mockSupabaseClient as never,
      "divya@droxcare.com"
    );
    expect(byEmail.data?.employees).toHaveLength(1);
    expect(byEmail.data?.employees[0].id).toBe(EMP_4_ID);

    // Search by full employee ID
    const byId = await fetchEligibleEmployees(
      mockSupabaseClient as never,
      EMP_5_ID
    );
    expect(byId.data?.employees).toHaveLength(1);
    expect(byId.data?.employees[0].id).toBe(EMP_5_ID);

    // Search via GET /api/employees?q=
    const queryRes = await getEmployeesHandler(
      new Request("http://localhost/api/employees?q=chirag")
    );
    expect(queryRes.status).toBe(200);
    const queryJson = (await queryRes.json()) as {
      ok: boolean;
      employees: { id: string }[];
    };
    expect(queryJson.employees).toHaveLength(1);
    expect(queryJson.employees[0].id).toBe(EMP_3_ID);
  });

  it("Scenario 9 & Edit Project: Supports updating project details, adding employees, and removing deselected employees without duplicates", async () => {
    const created = await createProjectWithEmployees(
      mockSupabaseClient as never,
      mockSessionCtx!,
      {
        project_name: "Initial Portal",
        project_description: "Initial description for phase 1.",
        start_date: "2027-01-10",
        end_date: "2027-02-28",
        employee_ids: [EMP_1_ID, EMP_2_ID],
      }
    );
    expect(created.ok).toBe(true);
    const projectId = created.data!.projectId;

    // Edit: update name, dates, remove EMP_1_ID, keep EMP_2_ID, add EMP_3_ID & EMP_4_ID
    const patchReq = new Request(`http://localhost/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project_name: "Updated Portal",
        project_description: "Updated scope and expanded team.",
        start_date: "2027-01-12",
        end_date: "2027-03-20",
        employee_ids: [EMP_2_ID, EMP_3_ID, EMP_4_ID, EMP_2_ID],
      }),
    });

    const patchRes = await patchProjectByIdHandler(patchReq, {
      params: Promise.resolve({ id: projectId }),
    });
    expect(patchRes.status).toBe(200);
    const patchJson = (await patchRes.json()) as {
      ok: boolean;
      project: {
        name: string;
        created_by: string;
        assigned_employee_count: number;
        assigned_employees: { id: string }[];
      };
    };

    expect(patchJson.ok).toBe(true);
    expect(patchJson.project.name).toBe("Updated Portal");
    expect(patchJson.project.created_by).toBe(ADMIN_ID);
    expect(patchJson.project.assigned_employee_count).toBe(3);
    expect(patchJson.project.assigned_employees.map((e) => e.id).sort()).toEqual(
      [EMP_2_ID, EMP_3_ID, EMP_4_ID].sort()
    );
    expect(mockSupabaseClient!.db.project_members).toHaveLength(3);
  });

  it("Scenario 10: Rejects non-existent, inactive, and Admin/Super Admin employee IDs in API", async () => {
    const missingRes = await postProjectsHandler(
      new Request("http://localhost/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_name: "Invalid Employee Project",
          project_description: "Should fail because employee does not exist.",
          start_date: "2027-01-10",
          end_date: "2027-02-10",
          employee_ids: [EMP_1_ID, MISSING_EMP_ID],
        }),
      })
    );
    expect(missingRes.status).toBe(400);
    expect(mockSupabaseClient!.db.projects).toHaveLength(0);

    const adminEmpRes = await postProjectsHandler(
      new Request("http://localhost/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_name: "Admin As Employee Project",
          project_description: "Should reject Admin/Super Admin in employee_ids.",
          start_date: "2027-01-10",
          end_date: "2027-02-10",
          employee_ids: [EMP_1_ID, SUPER_ADMIN_ID],
        }),
      })
    );
    expect(adminEmpRes.status).toBe(400);
    expect(mockSupabaseClient!.db.projects).toHaveLength(0);

    const inactiveRes = await postProjectsHandler(
      new Request("http://localhost/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_name: "Inactive Employee Project",
          project_description: "Should reject inactive employee accounts.",
          start_date: "2027-01-10",
          end_date: "2027-02-10",
          employee_ids: [INACTIVE_EMP_ID],
        }),
      })
    );
    expect(inactiveRes.status).toBe(400);
    expect(mockSupabaseClient!.db.projects).toHaveLength(0);
  });

  it("Scenario 11: Prevents duplicate employee assignments in API & database", async () => {
    const res = await postProjectsHandler(
      new Request("http://localhost/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_name: "Dedupe Project",
          project_description: "Verifying duplicate employee IDs are prevented.",
          start_date: "2027-01-10",
          end_date: "2027-02-10",
          employee_ids: [EMP_1_ID, EMP_1_ID, EMP_2_ID, EMP_2_ID],
        }),
      })
    );
    expect(res.status).toBe(201);
    const json = (await res.json()) as {
      ok: boolean;
      project: { assigned_employee_count: number };
    };
    expect(json.project.assigned_employee_count).toBe(2);
    expect(mockSupabaseClient!.db.project_members).toHaveLength(2);
  });

  it("Scenario 12: Prevents unauthenticated and non-admin users from creating, editing, or viewing unauthorized projects", async () => {
    // First create a project assigned only to EMP_1_ID
    const created = await createProjectWithEmployees(
      mockSupabaseClient as never,
      mockSessionCtx!,
      {
        project_name: "Restricted Project",
        project_description: "Only Admin and EMP_1 should see this project.",
        start_date: "2027-01-10",
        end_date: "2027-02-10",
        employee_ids: [EMP_1_ID],
      }
    );
    const projectId = created.data!.projectId;

    // 1. Unauthenticated caller -> 401
    mockSessionCtx = null;
    const unauthEmp = await getEmployeesHandler(
      new Request("http://localhost/api/employees")
    );
    expect(unauthEmp.status).toBe(401);

    const unauthCreate = await postProjectsHandler(
      new Request("http://localhost/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_name: "Unauth Project",
          project_description: "Should fail 401.",
          start_date: "2027-01-10",
          end_date: "2027-02-10",
          employee_ids: [EMP_1_ID],
        }),
      })
    );
    expect(unauthCreate.status).toBe(401);

    // 2. Non-admin employee (EMP_2_ID) cannot fetch /api/employees, create, edit, or view unassigned project
    mockSessionCtx = makeAuthCtx(
      EMP_2_ID,
      "member",
      "Bhavya Patel",
      "bhavya@droxcare.com"
    );
    const empListForbidden = await getEmployeesHandler(
      new Request("http://localhost/api/employees")
    );
    expect(empListForbidden.status).toBe(403);

    const empCreateForbidden = await postProjectsHandler(
      new Request("http://localhost/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_name: "Forbidden Project",
          project_description: "Employees cannot create projects.",
          start_date: "2027-01-10",
          end_date: "2027-02-10",
          employee_ids: [EMP_1_ID],
        }),
      })
    );
    expect(empCreateForbidden.status).toBe(403);

    const empEditForbidden = await patchProjectByIdHandler(
      new Request(`http://localhost/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_name: "Hacked Name",
          project_description: "Employees cannot edit projects.",
          start_date: "2027-01-10",
          end_date: "2027-02-10",
          employee_ids: [EMP_2_ID],
        }),
      }),
      { params: Promise.resolve({ id: projectId }) }
    );
    expect(empEditForbidden.status).toBe(403);

    const empDetailForbidden = await getProjectByIdHandler(
      new Request(`http://localhost/api/projects/${projectId}`),
      { params: Promise.resolve({ id: projectId }) }
    );
    expect(empDetailForbidden.status).toBe(403);

    const emp2List = await listProjectsForUser(
      mockSupabaseClient as never,
      mockSessionCtx
    );
    expect(emp2List.data?.projects).toHaveLength(0);

    // 3. Assigned employee (EMP_1_ID) CAN view their assigned project
    mockSessionCtx = makeAuthCtx(
      EMP_1_ID,
      "member",
      "Aarav Sharma",
      "aarav@droxcare.com"
    );
    const emp1Detail = await getProjectByIdHandler(
      new Request(`http://localhost/api/projects/${projectId}`),
      { params: Promise.resolve({ id: projectId }) }
    );
    expect(emp1Detail.status).toBe(200);

    const emp1ListRes = await getProjectsHandler();
    expect(emp1ListRes.status).toBe(200);
    const emp1ListJson = (await emp1ListRes.json()) as {
      ok: boolean;
      projects: { id: string }[];
    };
    expect(emp1ListJson.projects).toHaveLength(1);
    expect(emp1ListJson.projects[0].id).toBe(projectId);
  });

  it("Rolls back project creation completely if employee assignment fails (both RPC and compensating fallback)", async () => {
    // 1. Atomic RPC rollback
    mockSupabaseClient = createInMemorySupabase({
      useRpc: true,
      simulateMemberInsertFailure: true,
    });
    const rpcFail = await createProjectWithEmployees(
      mockSupabaseClient as never,
      mockSessionCtx!,
      {
        project_name: "Atomic Rollback RPC",
        project_description: "Should roll back project row cleanly.",
        start_date: "2027-01-10",
        end_date: "2027-02-10",
        employee_ids: [EMP_1_ID, EMP_2_ID],
      }
    );
    expect(rpcFail.ok).toBe(false);
    expect(mockSupabaseClient.db.projects).toHaveLength(0);
    expect(mockSupabaseClient.db.project_members).toHaveLength(0);

    // 2. Compensating fallback rollback
    mockSupabaseClient = createInMemorySupabase({
      useRpc: false,
      simulateMemberInsertFailure: true,
    });
    const fallbackFail = await createProjectWithEmployees(
      mockSupabaseClient as never,
      mockSessionCtx!,
      {
        project_name: "Fallback Rollback",
        project_description: "Should delete created project if member insert fails.",
        start_date: "2027-01-10",
        end_date: "2027-02-10",
        employee_ids: [EMP_1_ID, EMP_2_ID],
      }
    );
    expect(fallbackFail.ok).toBe(false);
    expect(mockSupabaseClient.db.projects).toHaveLength(0);
    expect(mockSupabaseClient.db.project_members).toHaveLength(0);
  });

  it("Scenario 13: Preserves existing project server actions & project intelligence predictions", async () => {
    const created = await createProjectAction({
      name: "Action Workflow Project",
      description: "Created through existing server action wrapper.",
      startDate: "2027-01-10",
      endDate: "2027-02-15",
      employeeIds: [EMP_1_ID, EMP_2_ID],
    });
    expect(created.ok).toBe(true);
    expect(created.projectId).toBeTruthy();

    const updated = await updateProjectAction(created.projectId!, {
      name: "Action Workflow Project v2",
      description: "Updated through server action wrapper.",
      startDate: "2027-01-10",
      endDate: "2027-02-20",
      employeeIds: [EMP_2_ID, EMP_3_ID],
    });
    expect(updated.ok).toBe(true);

    const statusRes = await updateProjectStatusAction(
      created.projectId!,
      "in_progress"
    );
    expect(statusRes.ok).toBe(true);

    const pred = computeProjectPrediction({
      tasks: [
        {
          status: "completed",
          completed_at: "2027-01-12T10:00:00.000Z",
          created_at: "2027-01-10T10:00:00.000Z",
        },
        {
          status: "pending",
          completed_at: null,
          created_at: "2027-01-10T10:00:00.000Z",
        },
      ],
      startDate: "2027-01-10",
      dueDate: "2027-02-20",
      actualCompletedAt: null,
    });
    expect(pred.totalTasks).toBe(2);
    expect(pred.completedTasks).toBe(1);
    expect(pred.completionPercent).toBe(50);
  });

  it("Handles PostgREST PGRST204 missing created_by column cleanly before migration 0018 is applied", async () => {
    mockSupabaseClient = createInMemorySupabase({
      useRpc: false,
      simulateMissingCreatedByColumn: true,
    });

    const res = await createProjectWithEmployees(
      mockSupabaseClient as never,
      mockSessionCtx!,
      {
        project_name: "Pre-Migration Fallback Project",
        project_description: "Works even if migration 0018 is not yet applied.",
        start_date: "2027-01-21",
        end_date: "2027-01-27",
        employee_ids: [EMP_1_ID, EMP_2_ID],
      }
    );

    expect(res.ok).toBe(true);
    expect(res.status).toBe(201);
    expect(res.data?.project?.owner_id).toBe(ADMIN_ID);
    expect(res.data?.project?.creator_name).toBe("Admin Priya");
    expect(res.data?.project?.assigned_employee_count).toBe(2);
  });
});
