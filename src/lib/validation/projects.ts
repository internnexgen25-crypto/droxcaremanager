import { z } from "zod";
import type { ProjectStatus, TaskPriority, UserRole } from "@/types/database";

export const PROJECT_STATUS_VALUES = [
  "not_started",
  "planning",
  "in_progress",
  "active",
  "on_hold",
  "at_risk",
  "completed",
  "cancelled",
  "archived",
] as const satisfies readonly ProjectStatus[];

export const PROJECT_PRIORITY_VALUES = [
  "low",
  "medium",
  "high",
  "urgent",
] as const satisfies readonly TaskPriority[];

/**
 * Only non-admin employee roles may be selected as project team members.
 * Admin, Super Admin, and Manager accounts are excluded.
 */
export const ELIGIBLE_PROJECT_EMPLOYEE_ROLES = [
  "member",
  "team_lead",
] as const satisfies readonly UserRole[];

export function isEligibleProjectEmployeeRole(
  role: string | null | undefined
): boolean {
  return role === "member" || role === "team_lead";
}

/**
 * Validates YYYY-MM-DD format and checks that it represents an actual calendar date.
 */
export function isValidIsoCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [yStr, mStr, dStr] = value.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

const isoDateSchema = z
  .string()
  .trim()
  .min(1, "Date is required.")
  .refine(isValidIsoCalendarDate, "Enter a valid calendar date (YYYY-MM-DD).");

export const projectPayloadSchema = z
  .object({
    code: z
      .string()
      .trim()
      .max(20, "Project code cannot exceed 20 characters.")
      .regex(/^[A-Za-z0-9_-]*$/, "Use letters, numbers, dashes, or underscores.")
      .optional()
      .or(z.literal("")),
    name: z
      .string()
      .trim()
      .min(2, "Project name must be at least 2 characters.")
      .max(120, "Project name cannot exceed 120 characters."),
    description: z
      .string()
      .trim()
      .min(5, "Project description must be at least 5 characters.")
      .max(2000, "Project description cannot exceed 2000 characters."),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9A-Fa-f]{6}$/, "Select a valid hex color.")
      .default("#2563EB"),
    status: z.enum(PROJECT_STATUS_VALUES).default("planning"),
    priority: z.enum(PROJECT_PRIORITY_VALUES).default("medium"),
    departmentId: z
      .string()
      .trim()
      .uuid("Select a valid department.")
      .optional()
      .nullable()
      .or(z.literal("")),
    teamId: z
      .string()
      .trim()
      .uuid("Select a valid team.")
      .optional()
      .nullable()
      .or(z.literal("")),
    startDate: isoDateSchema,
    endDate: isoDateSchema,
    employeeIds: z
      .array(z.string().trim().uuid("Invalid employee identifier."))
      .min(1, "Select at least one employee for the project team."),
  })
  .superRefine((data, ctx) => {
    if (
      isValidIsoCalendarDate(data.startDate) &&
      isValidIsoCalendarDate(data.endDate) &&
      data.endDate < data.startDate
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End date cannot be earlier than start date.",
        path: ["endDate"],
      });
    }
  });

export type ProjectPayloadInput = z.input<typeof projectPayloadSchema>;
export type ValidatedProjectPayload = z.infer<typeof projectPayloadSchema>;

/**
 * Normalizes both snake_case REST API payloads (project_name, project_description,
 * start_date, end_date, employee_ids) and camelCase UI/action payloads.
 * Client-supplied created_by / owner_id fields are intentionally ignored.
 */
export function normalizeProjectPayload(raw: unknown): {
  rawEmployeeIds: unknown[];
  normalized: Record<string, unknown>;
} {
  const src =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const rawEmployeeSource = src.employee_ids ?? src.employeeIds;
  const rawEmployeeIds = Array.isArray(rawEmployeeSource)
    ? rawEmployeeSource
    : [];

  // Deduplicate exact strings for assignment safety while retaining non-strings for Zod error reporting
  const seen = new Set<string>();
  const dedupedEmployees: unknown[] = [];
  for (const item of rawEmployeeIds) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (!seen.has(trimmed)) {
        seen.add(trimmed);
        dedupedEmployees.push(trimmed);
      }
    } else {
      dedupedEmployees.push(item);
    }
  }

  return {
    rawEmployeeIds,
    normalized: {
      code: src.code ?? src.project_code ?? "",
      name: src.project_name ?? src.name ?? "",
      description: src.project_description ?? src.description ?? "",
      color: src.color ?? "#2563EB",
      status: src.status ?? "planning",
      priority: src.priority ?? "medium",
      departmentId: src.department_id ?? src.departmentId ?? "",
      teamId: src.team_id ?? src.teamId ?? "",
      startDate: src.start_date ?? src.startDate ?? "",
      endDate: src.end_date ?? src.endDate ?? src.due_date ?? src.dueDate ?? "",
      employeeIds: dedupedEmployees,
    },
  };
}

/**
 * Generates a readable, schema-compliant uppercase project code (2-20 chars)
 * when the Admin or API caller leaves the optional project code empty.
 */
export function generateProjectCode(projectName: string, randomSuffix?: string): string {
  const alpha = projectName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 4);
  const prefix = alpha.length >= 2 ? alpha : "PRJ";
  const suffix =
    randomSuffix ??
    Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4).padEnd(4, "0");
  return `${prefix}-${suffix}`.slice(0, 20);
}

export function formatEmployeeShortId(uuid: string): string {
  return `EMP-${uuid.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}

export interface EligibleEmployeeDTO {
  id: string;
  employee_code: string;
  full_name: string;
  email: string;
  designation: string | null;
  department_id: string | null;
  department_name: string | null;
  role: UserRole;
  weekly_capacity_hours: number;
  avatar_url: string | null;
}
