import type { UserRole } from "@/types/database";

export type ModuleIntegrationState = "connected" | "phase_2_pending";

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon:
    | "LayoutDashboard"
    | "CheckSquare"
    | "ListTodo"
    | "UserCheck"
    | "Send"
    | "Kanban"
    | "Calendar"
    | "FolderKanban"
    | "Users"
    | "BellRing"
    | "ClockAlert"
    | "BookOpen"
    | "MessageSquareText"
    | "Bell"
    | "BarChart3"
    | "ShieldCheck"
    | "Settings"
    | "TrendingUp"
    | "Video"
    | "MessageCircle"
    | "ScrollText";
  group: "overview" | "tasks" | "execution" | "collaboration" | "administration";
  description: string;
  integrationState: ModuleIntegrationState;
  minRole?: UserRole;
  plannedCapabilities: string[];
}

export const NAV_GROUPS: { key: NavItem["group"]; label: string; prominent?: boolean }[] = [
  { key: "overview", label: "Overview" },
  { key: "tasks", label: "Task Management", prominent: true },
  { key: "execution", label: "Work Execution" },
  { key: "collaboration", label: "Team & Knowledge" },
  { key: "administration", label: "Analytics & Admin" },
];

export const APP_MODULES: NavItem[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    href: "/dashboard",
    icon: "LayoutDashboard",
    group: "overview",
    description: "Task assignments, deadlines, progress metrics, and team workload.",
    integrationState: "connected",
    plannedCapabilities: [
      "Live Supabase read queries for tasks, deadlines, projects, and follow-ups",
      "Completion and workload analytics charts",
      "Priority queue & upcoming IST deadline alerts",
    ],
  },
  {
    id: "my-workspace",
    label: "My Workspace",
    href: "/my-workspace",
    icon: "UserCheck",
    group: "overview",
    description: "Personal task scheduler, daily checklist, and profile preferences.",
    integrationState: "connected",
    plannedCapabilities: [
      "Private personal tasks & timed reminders",
      "Quick profile maintenance",
    ],
  },
  {
    id: "tasks",
    label: "All Tasks",
    href: "/tasks",
    icon: "CheckSquare",
    group: "tasks",
    description: "Master task table with multi-filter search, priorities, and inline status control.",
    integrationState: "connected",
    plannedCapabilities: [
      "Assign tasks to primary owners & collaborators with full metadata",
      "Filter by status, priority, employee, department, project, and deadline",
      "Daily progress logging and immutable activity history",
    ],
  },
  {
    id: "tasks-assigned-by-me",
    label: "Assigned by Me",
    href: "/tasks?scope=assigned_by_me",
    icon: "Send",
    group: "tasks",
    description: "Track tasks you created or delegated across departments and employees.",
    integrationState: "connected",
    plannedCapabilities: [
      "Monitor follow-up compliance and completion rates of delegated work",
    ],
  },
  {
    id: "tasks-assigned-to-me",
    label: "Assigned to Me",
    href: "/tasks?scope=assigned_to_me",
    icon: "ListTodo",
    group: "tasks",
    description: "Focused queue of tasks assigned to your ownership or collaboration.",
    integrationState: "connected",
    plannedCapabilities: [
      "One-click status transitions and daily work progress logs",
    ],
  },
  {
    id: "kanban",
    label: "Kanban Board",
    href: "/kanban",
    icon: "Kanban",
    group: "tasks",
    description: "Visual workflow board organized across active task stages.",
    integrationState: "connected",
    plannedCapabilities: [
      "Drag-and-drop status transitions persisted to Supabase tasks.status & position",
      "WIP visibility and inline priority/assignee indicators",
    ],
  },
  {
    id: "calendar",
    label: "Calendar",
    href: "/calendar",
    icon: "Calendar",
    group: "tasks",
    description: "Monthly and weekly IST schedule for task deadlines, meetings, and follow-ups.",
    integrationState: "connected",
    plannedCapabilities: [
      "Monthly and weekly IST schedule of task deadlines and follow-up checkpoints",
      "Quick inspection of overdue and due-today deliverables",
    ],
  },
  {
    id: "deadlines",
    label: "Deadlines",
    href: "/deadlines",
    icon: "ClockAlert",
    group: "tasks",
    description: "Overdue escalation queue, 48h upcoming alerts, and extension approvals.",
    integrationState: "connected",
    plannedCapabilities: [
      "Review employee deadline extension requests with audit trail",
      "Configurable reminder schedules",
    ],
  },
  {
    id: "projects",
    label: "Projects",
    href: "/projects",
    icon: "FolderKanban",
    group: "execution",
    description: "Project portfolios, team rosters, linked tasks, and completion health.",
    integrationState: "connected",
    plannedCapabilities: [
      "Create & manage company projects with selected employee teams",
      "Track per-project completion rates and overdue risks",
    ],
  },
  {
    id: "follow-ups",
    label: "Follow-ups",
    href: "/follow-ups",
    icon: "BellRing",
    group: "execution",
    description: "Scheduled task check-ins, assignee responses, and follow-up accountability.",
    integrationState: "connected",
    plannedCapabilities: [
      "Schedule follow-ups linked to tasks with instructions and due timestamps",
      "Capture employee progress responses and close or reschedule check-ins",
    ],
  },
  {
    id: "meetings",
    label: "Meetings",
    href: "/meetings",
    icon: "Video",
    group: "execution",
    description: "Schedule Google Meet, Zoom & Teams calls with live availability checks.",
    integrationState: "connected",
    plannedCapabilities: [
      "Detect overlapping tasks & meetings before booking",
      "1-click Google Meet, Zoom & Microsoft Teams links",
    ],
  },
  {
    id: "sales",
    label: "Sales Pipeline",
    href: "/sales",
    icon: "TrendingUp",
    group: "execution",
    description: "Manage sales leads, deal pipeline stages, and revenue funnel.",
    integrationState: "connected",
    plannedCapabilities: [
      "Track leads from New through Proposal, Won, and Lost",
      "Pipeline value KPIs and funnel analytics",
    ],
  },
  {
    id: "team",
    label: "Teams & Employees",
    href: "/team",
    icon: "Users",
    group: "collaboration",
    description: "Employee directory, departments, and weekly capacity workload tracking.",
    integrationState: "connected",
    plannedCapabilities: [
      "View team members by department, designation, and active task load",
      "Compare assigned estimated hours against weekly capacity hours",
    ],
  },
  {
    id: "chat",
    label: "MChat",
    href: "/chat",
    icon: "MessageCircle",
    group: "collaboration",
    description: "Real-time workspace messaging with channels, detached mode, and voice.",
    integrationState: "connected",
    plannedCapabilities: [
      "Direct, group, project & team channels",
      "Rich messaging, voice notes, polls, and real-time sync",
    ],
  },
  {
    id: "notes",
    label: "Notes",
    href: "/notes",
    icon: "BookOpen",
    group: "collaboration",
    description: "Team SOPs, meeting briefs, and pinned project or task documentation.",
    integrationState: "connected",
    plannedCapabilities: [
      "Create private or team-visible notes linked to projects or tasks",
      "Tagging, pinning, and search across organizational knowledge",
    ],
  },
  {
    id: "comments",
    label: "Comments",
    href: "/comments",
    icon: "MessageSquareText",
    group: "collaboration",
    description: "Centralized stream of task comments, updates, and manager feedback.",
    integrationState: "connected",
    plannedCapabilities: [
      "Threaded task comments and structured progress updates",
    ],
  },
  {
    id: "notifications",
    label: "Notifications",
    href: "/notifications",
    icon: "Bell",
    group: "collaboration",
    description: "Inbox for task assignments, overdue escalations, follow-ups, and mentions.",
    integrationState: "connected",
    plannedCapabilities: [
      "In-app notification feed with read/unread state persisted in Supabase",
    ],
  },
  {
    id: "reports",
    label: "Reports",
    href: "/reports",
    icon: "BarChart3",
    group: "administration",
    description: "BI analytics across tasks, employees, projects, daily logs, and meetings.",
    integrationState: "connected",
    plannedCapabilities: [
      "Role-scoped analytics, daily productivity calendar & heatmaps",
      "Custom report builder with PDF, XLSX, CSV, Print exports",
    ],
  },
  {
    id: "users",
    label: "Employees & IDs",
    href: "/users",
    icon: "ShieldCheck",
    group: "administration",
    description: "Admin provisioning, RBAC roles, employee IDs, and departments.",
    integrationState: "connected",
    minRole: "admin",
    plannedCapabilities: [
      "Provision new team accounts and manage role assignments",
      "Manage department assignments and account access status",
    ],
  },
  {
    id: "audit-logs",
    label: "Audit Logs",
    href: "/audit-logs",
    icon: "ScrollText",
    group: "administration",
    description: "Chronological audit trail of governance, task, and system events.",
    integrationState: "connected",
    minRole: "admin",
    plannedCapabilities: [
      "Searchable audit logs with payload inspector & CSV export",
    ],
  },
  {
    id: "settings",
    label: "Settings",
    href: "/settings",
    icon: "Settings",
    group: "administration",
    description: "Profile preferences, Light/Dark/System themes, and workspace policy.",
    integrationState: "connected",
    plannedCapabilities: [
      "Personal profile, theme preference, and notification preferences",
      "Super Admin workspace configuration",
    ],
  },
];

export function getModuleByPath(pathname: string): NavItem | undefined {
  const cleanPath = pathname.split("?")[0];
  return APP_MODULES.find((item) => {
    const baseHref = item.href.split("?")[0];
    return cleanPath === baseHref || cleanPath.startsWith(`${baseHref}/`);
  });
}
