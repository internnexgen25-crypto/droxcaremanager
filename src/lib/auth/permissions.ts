import type { UserRole } from "@/types/database";
import { hasMinRole } from "@/lib/utils";

export type PermissionAction =
  | "manage_admins"
  | "manage_users"
  | "manage_departments"
  | "manage_global_settings"
  | "manage_operational_settings"
  | "manage_projects"
  | "archive_projects"
  | "create_tasks"
  | "assign_tasks"
  | "delete_tasks"
  | "approve_extensions"
  | "schedule_follow_ups"
  | "view_internal_notes"
  | "view_reports"
  | "view_org_reports"
  | "view_audit_logs"
  | "view_team_analytics"
  | "manage_sales"
  | "manage_meetings"
  | "manage_chat_groups";

/**
 * 3-Tier RBAC Model:
 * - Super Admin (super_admin): Full platform, roles, global settings, and API keys.
 * - Admin (admin): Manages employees, sales, meetings, projects, tasks, reports, and groups.
 * - Employee (member): Works on assigned tasks, leads, meetings, and team chat.
 */
const ACTION_MIN_ROLE: Record<PermissionAction, UserRole> = {
  manage_admins: "super_admin",
  manage_global_settings: "super_admin",
  view_audit_logs: "admin",
  manage_users: "admin",
  manage_departments: "admin",
  manage_operational_settings: "admin",
  archive_projects: "admin",
  delete_tasks: "admin",
  manage_projects: "admin",
  approve_extensions: "admin",
  view_reports: "member",
  view_org_reports: "super_admin",
  create_tasks: "admin",
  assign_tasks: "admin",
  schedule_follow_ups: "admin",
  view_internal_notes: "admin",
  view_team_analytics: "admin",
  manage_sales: "admin",
  manage_meetings: "admin",
  manage_chat_groups: "member",
};

export function canPerform(
  role: UserRole | null | undefined,
  action: PermissionAction
): boolean {
  if (!role) return false;
  return hasMinRole(role, ACTION_MIN_ROLE[action]);
}

export function canAssignRole(
  actorRole: UserRole | null | undefined,
  actorId: string,
  targetUserId: string,
  targetCurrentRole: UserRole,
  nextRole: UserRole
): { allowed: boolean; reason?: string } {
  if (!actorRole) {
    return { allowed: false, reason: "Unauthenticated actor." };
  }
  if (actorId === targetUserId) {
    return { allowed: false, reason: "You cannot modify your own role." };
  }
  if (actorRole === "super_admin") {
    return { allowed: true };
  }
  if (actorRole === "admin") {
    if (targetCurrentRole === "super_admin") {
      return { allowed: false, reason: "Only Super Admins can modify a Super Admin account." };
    }
    if (nextRole === "super_admin" || nextRole === "admin") {
      return { allowed: false, reason: "Only Super Admins can grant Admin or Super Admin roles." };
    }
    return { allowed: true };
  }
  return { allowed: false, reason: "Insufficient permissions to manage user roles." };
}

/**
 * Only the 3 active roles are exposed in User Management UI.
 */
export function getAssignableRoles(actorRole: UserRole | null | undefined): UserRole[] {
  if (actorRole === "super_admin") {
    return ["super_admin", "admin", "member"];
  }
  if (actorRole === "admin") {
    return ["member"];
  }
  return [];
}
