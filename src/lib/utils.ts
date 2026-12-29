import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type {
  FollowUpStatus,
  TaskPriority,
  TaskStatus,
  UserRole,
} from "@/types/database";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getInitials(name: string | null | undefined): string {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export const ROLE_RANK: Record<UserRole, number> = {
  super_admin: 5,
  admin: 4,
  manager: 3,
  team_lead: 2,
  member: 1,
};

export function hasMinRole(
  role: UserRole | null | undefined,
  minRole: UserRole
): boolean {
  if (!role) return false;
  return ROLE_RANK[role] >= ROLE_RANK[minRole];
}

export function isManagerRole(role: UserRole | null | undefined): boolean {
  return role === "super_admin" || role === "admin" || role === "manager";
}

export function isTeamLeadOrAbove(role: UserRole | null | undefined): boolean {
  return (
    role === "super_admin" ||
    role === "admin" ||
    role === "manager" ||
    role === "team_lead"
  );
}

export function isAdminOrAbove(role: UserRole | null | undefined): boolean {
  return role === "super_admin" || role === "admin";
}

export function isSuperAdminRole(role: UserRole | null | undefined): boolean {
  return role === "super_admin";
}

export const ROLE_META: Record<UserRole, { label: string; description: string; badgeClass: string }> = {
  super_admin: {
    label: "Super Admin",
    description: "Full access across all workspaces, user roles, reports, and system settings.",
    badgeClass: "bg-[#121214] text-white dark:bg-[#FF5800] dark:text-white",
  },
  admin: {
    label: "Admin",
    description: "Manage employees, departments, projects, tasks, reports, and operational settings.",
    badgeClass: "bg-[#FFF2EA] text-[#C94500] dark:bg-[#FF5800]/20 dark:text-[#FFAC80] border border-[#FFAC80]/70 dark:border-[#FF5800]/40",
  },
  manager: {
    label: "Manager",
    description: "Manage assigned teams, delegate tasks, approve extensions, and review reports.",
    badgeClass: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60",
  },
  team_lead: {
    label: "Team Lead",
    description: "Manage permitted team tasks, assign work within scope, and coordinate follow-ups.",
    badgeClass: "bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200 dark:border-teal-800/60",
  },
  member: {
    label: "Employee",
    description: "View assigned tasks, sales leads, meetings, availability, and team chat.",
    badgeClass: "bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300 border border-teal-200 dark:border-teal-800/60",
  },
};

export const PRIORITY_META: Record<
  TaskPriority,
  {
    label: string;
    color: string;
    softBg: string;
    dotClass: string;
    badgeClass: string;
    stripeClass: string;
    rank: number;
  }
> = {
  urgent: {
    label: "Urgent",
    color: "#DC2626",
    softBg: "#FEF2F2",
    dotClass: "bg-red-600",
    badgeClass:
      "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border border-red-200 dark:border-red-800/70 font-semibold",
    stripeClass: "border-l-[3px] border-l-red-600",
    rank: 4,
  },
  high: {
    label: "High",
    color: "#FF5800",
    softBg: "#FFF2EA",
    dotClass: "bg-[#FF5800]",
    badgeClass:
      "bg-[#FFF2EA] text-[#C94500] dark:bg-[#FF5800]/20 dark:text-[#FFAC80] border border-[#FFAC80] dark:border-[#FF5800]/50 font-semibold",
    stripeClass: "border-l-[3px] border-l-[#FF5800]",
    rank: 3,
  },
  medium: {
    label: "Medium",
    color: "#D97706",
    softBg: "#FFFBEB",
    dotClass: "bg-amber-500",
    badgeClass:
      "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 font-medium",
    stripeClass: "border-l-[3px] border-l-amber-500",
    rank: 2,
  },
  low: {
    label: "Low",
    color: "#0D9488",
    softBg: "#F0FDFA",
    dotClass: "bg-teal-600",
    badgeClass:
      "bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300 border border-teal-200 dark:border-teal-800/60 font-medium",
    stripeClass: "border-l-[3px] border-l-teal-600",
    rank: 1,
  },
};

export const STATUS_META: Record<
  TaskStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  not_started: {
    label: "Not Started",
    dotClass: "bg-slate-400",
    badgeClass: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
  },
  pending: {
    label: "Pending",
    dotClass: "bg-amber-500",
    badgeClass: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/40",
  },
  in_progress: {
    label: "In Progress",
    dotClass: "bg-blue-600",
    badgeClass: "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/40",
  },
  on_hold: {
    label: "On Hold",
    dotClass: "bg-slate-500",
    badgeClass: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
  under_review: {
    label: "Under Review",
    dotClass: "bg-[#FF5800]",
    badgeClass: "bg-[#FFF2EA] text-[#C94500] dark:bg-[#FF5800]/20 dark:text-[#FFAC80] border border-[#FFAC80]/70 dark:border-[#FF5800]/40",
  },
  completed: {
    label: "Completed",
    dotClass: "bg-emerald-600",
    badgeClass: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/40",
  },
  cancelled: {
    label: "Cancelled",
    dotClass: "bg-rose-500",
    badgeClass: "bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400",
  },
};

export const KANBAN_COLUMNS: { status: TaskStatus; title: string; accent: string }[] = [
  { status: "pending", title: "Pending", accent: "bg-amber-500" },
  { status: "in_progress", title: "In Progress", accent: "bg-blue-600" },
  { status: "on_hold", title: "On Hold", accent: "bg-slate-500" },
  { status: "under_review", title: "Under Review", accent: "bg-[#FF5800]" },
  { status: "completed", title: "Completed", accent: "bg-emerald-600" },
];

export const FOLLOW_UP_STATUS_META: Record<
  FollowUpStatus,
  { label: string; badgeClass: string }
> = {
  scheduled: {
    label: "Scheduled",
    badgeClass: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  },
  due: {
    label: "Due Today",
    badgeClass: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200/60",
  },
  missed: {
    label: "Missed",
    badgeClass: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200/60",
  },
  rescheduled: {
    label: "Rescheduled",
    badgeClass: "bg-[#FFF2EA] text-[#C94500] dark:bg-[#FF5800]/20 dark:text-[#FFAC80]",
  },
  completed: {
    label: "Completed",
    badgeClass: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
  },
};

export function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** idx).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}
