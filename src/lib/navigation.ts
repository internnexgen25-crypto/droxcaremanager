import { hasMinRole } from "@/lib/utils";
import type { UserRole } from "@/types/database";

export type ModuleIconName =
  | "LayoutGrid"
  | "ClipboardList"
  | "Briefcase"
  | "CheckSquare"
  | "Kanban"
  | "Calendar"
  | "FolderKanban"
  | "BellRing"
  | "Video"
  | "TrendingUp"
  | "Users"
  | "MessageCircle"
  | "BookOpen"
  | "MessageSquareText"
  | "Bell"
  | "BarChart3"
  | "ShieldCheck"
  | "ScrollText"
  | "Settings"
  | "UserCheck";

export interface WorkspaceSubItem {
  id: string;
  label: string;
  href: string;
  icon: ModuleIconName;
  description: string;
  minRole?: UserRole;
}

export interface WorkspaceSection {
  id:
    | "task_management"
    | "projects_operations"
    | "people_communication"
    | "reports_admin";
  title: string;
  description: string;
  icon: ModuleIconName;
  accent?: "orange" | "neutral";
  items: WorkspaceSubItem[];
}

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: ModuleIconName;
  sectionId?: WorkspaceSection["id"];
  sectionTitle?: string;
  description: string;
  minRole?: UserRole;
}

export const WORKSPACE_SECTIONS: WorkspaceSection[] = [
  {
    id: "task_management",
    title: "Task Management",
    description: "Create, assign, organize, and track tasks and deadlines across your team.",
    icon: "ClipboardList",
    accent: "orange",
    items: [
      {
        id: "tasks",
        label: "All Tasks",
        href: "/tasks",
        icon: "CheckSquare",
        description: "Filter all tasks, Assigned to Me, Assigned by Me, priorities, and status updates.",
      },
      {
        id: "kanban",
        label: "Kanban Board",
        href: "/kanban",
        icon: "Kanban",
        description: "Organize and move tasks visually across active workflow stages.",
      },
      {
        id: "calendar",
        label: "Calendar & Deadlines",
        href: "/calendar",
        icon: "Calendar",
        description: "View task schedules, upcoming due dates, overdue escalations, and extensions.",
      },
    ],
  },
  {
    id: "projects_operations",
    title: "Projects & Operations",
    description: "Coordinate active projects, scheduled follow-ups, client meetings, and sales.",
    icon: "Briefcase",
    items: [
      {
        id: "projects",
        label: "Projects",
        href: "/projects",
        icon: "FolderKanban",
        description: "Create projects, manage assigned employee teams, and monitor delivery progress.",
      },
      {
        id: "follow-ups",
        label: "Follow-ups",
        href: "/follow-ups",
        icon: "BellRing",
        description: "Schedule task check-ins and capture employee progress responses.",
      },
      {
        id: "meetings",
        label: "Meetings",
        href: "/meetings",
        icon: "Video",
        description: "Schedule Google Meet, Zoom, and Teams calls with availability checks.",
      },
      {
        id: "sales",
        label: "Sales Pipeline",
        href: "/sales",
        icon: "TrendingUp",
        description: "Track client leads, conversion stages, and active pipeline value.",
      },
    ],
  },
  {
    id: "people_communication",
    title: "People & Communication",
    description: "Collaborate with employees and teams through messaging, notes, and updates.",
    icon: "Users",
    items: [
      {
        id: "team",
        label: "Teams & Employees",
        href: "/team",
        icon: "Users",
        description: "View departments, employee directory, and active task workload.",
      },
      {
        id: "chat",
        label: "MChat",
        href: "/chat",
        icon: "MessageCircle",
        description: "Real-time team, project, and direct chat channels.",
      },
      {
        id: "notes",
        label: "Notes",
        href: "/notes",
        icon: "BookOpen",
        description: "Shared documentation, SOPs, and pinned team briefs.",
      },
      {
        id: "comments",
        label: "Comments",
        href: "/comments",
        icon: "MessageSquareText",
        description: "Centralized stream of task comments, feedback, and updates.",
      },
      {
        id: "notifications",
        label: "Notifications",
        href: "/notifications",
        icon: "Bell",
        description: "Inbox for task assignments, deadline alerts, and mentions.",
      },
    ],
  },
  {
    id: "reports_admin",
    title: "Reports & Administration",
    description: "Monitor business operations, employee IDs, audit history, and preferences.",
    icon: "BarChart3",
    items: [
      {
        id: "reports",
        label: "Reports",
        href: "/reports",
        icon: "BarChart3",
        description: "Execution reports and PDF, Excel, and CSV exports.",
      },
      {
        id: "users",
        label: "Employee IDs",
        href: "/users",
        icon: "ShieldCheck",
        minRole: "admin",
        description: "Manage staff accounts, roles, departments, and employee IDs.",
      },
      {
        id: "audit-logs",
        label: "Audit Logs",
        href: "/audit-logs",
        icon: "ScrollText",
        minRole: "admin",
        description: "Review immutable chronological logs across system actions.",
      },
      {
        id: "settings",
        label: "Settings",
        href: "/settings",
        icon: "Settings",
        description: "Manage your profile, Light/Dark/System theme, and notifications.",
      },
    ],
  },
];

export function getWorkspaceSectionsForRole(role: UserRole): WorkspaceSection[] {
  return WORKSPACE_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter(
      (item) => !item.minRole || hasMinRole(role, item.minRole)
    ),
  })).filter((section) => section.items.length > 0);
}

export const APP_MODULES: NavItem[] = [
  {
    id: "workspace",
    label: "Workspace",
    href: "/workspace",
    icon: "LayoutGrid",
    description: "Main navigation hub across Task Management, Projects, People, and Reports.",
  },
  ...WORKSPACE_SECTIONS.flatMap((section) =>
    section.items.map((item) => ({
      ...item,
      sectionId: section.id,
      sectionTitle: section.title,
    }))
  ),
  {
    id: "my-workspace",
    label: "Personal Tasks & Profile",
    href: "/my-workspace",
    icon: "UserCheck",
    description: "Private personal task checklist and profile settings.",
  },
];

export function getModuleByPath(pathname: string): NavItem | undefined {
  const cleanPath = pathname.split("?")[0];
  if (cleanPath === "/deadlines") {
    return APP_MODULES.find((m) => m.id === "calendar");
  }
  return APP_MODULES.find(
    (item) => cleanPath === item.href || cleanPath.startsWith(`${item.href}/`)
  );
}
