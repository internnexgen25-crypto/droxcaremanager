import type { UserRole } from "@/types/database";

export type ModuleIntegrationState = "connected" | "phase_2_pending";

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon:
    | "LayoutDashboard"
    | "CheckSquare"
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
    | "UserCheck"
    | "ScrollText";
  group: "overview" | "execution" | "collaboration" | "administration";
  description: string;
  integrationState: ModuleIntegrationState;
  minRole?: UserRole;
  plannedCapabilities: string[];
}

export const NAV_GROUPS: { key: NavItem["group"]; label: string }[] = [
  { key: "overview", label: "Overview" },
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
    description: "Executive overview of task velocity, deadlines, follow-ups, and team workload.",
    integrationState: "connected",
    plannedCapabilities: [
      "Live Supabase read queries for KPI metrics, tasks, projects, and follow-ups",
      "Status distribution & weekly completion charts via Recharts",
      "Priority tasks table & upcoming IST deadline alerts",
    ],
  },
  {
    id: "my-workspace",
    label: "My Workspace",
    href: "/my-workspace",
    icon: "UserCheck",
    group: "overview",
    description: "Your personal profile, private task scheduler, and daily focus timeline.",
    integrationState: "connected",
    plannedCapabilities: [
      "Private personal tasks & timed reminders",
      "Quick profile maintenance",
    ],
  },
  {
    id: "tasks",
    label: "Tasks",
    href: "/tasks",
    icon: "CheckSquare",
    group: "execution",
    description: "Structured task registry with multi-assignee delegation, priorities, and dependencies.",
    integrationState: "connected",
    plannedCapabilities: [
      "Create & delegate tasks with primary owner + multiple collaborators",
      "Filter by status, priority, project, department, and IST deadline range",
      "Employee progress updates, subtasks, dependencies, and immutable activity history",
    ],
  },
  {
    id: "kanban",
    label: "Kanban",
    href: "/kanban",
    icon: "Kanban",
    group: "execution",
    description: "Visual workflow columns across Pending, In Progress, On Hold, and Completed.",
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
    group: "execution",
    description: "Chronological deadline and follow-up schedule normalized to Asia/Kolkata (IST).",
    integrationState: "connected",
    plannedCapabilities: [
      "Monthly and weekly IST schedule of task deadlines and follow-up checkpoints",
      "Quick inspection of overdue and due-today deliverables",
    ],
  },
  {
    id: "projects",
    label: "Projects",
    href: "/projects",
    icon: "FolderKanban",
    group: "execution",
    description: "Initiative portfolios, project owners, department alignment, and delivery health.",
    integrationState: "connected",
    plannedCapabilities: [
      "Create & manage company projects with unique codes and target dates",
      "Track per-project completion rates, member rosters, and overdue risks",
    ],
  },
  {
    id: "follow-ups",
    label: "Follow-ups",
    href: "/follow-ups",
    icon: "BellRing",
    group: "execution",
    description: "Scheduled manager check-ins, employee responses, and persistent follow-up history.",
    integrationState: "connected",
    plannedCapabilities: [
      "Schedule follow-ups linked to tasks with instructions and due timestamps",
      "Capture employee progress responses and reschedule or close follow-ups",
    ],
  },
  {
    id: "deadlines",
    label: "Deadlines",
    href: "/deadlines",
    icon: "ClockAlert",
    group: "execution",
    description: "Overdue escalation queue, approaching deadlines, and extension approval workflows.",
    integrationState: "connected",
    plannedCapabilities: [
      "Review employee deadline extension requests with audit trail",
      "Configurable reminder schedules (on deadline, 1–3 days prior, custom)",
    ],
  },
  {
    id: "sales",
    label: "Sales Pipeline",
    href: "/sales",
    icon: "TrendingUp",
    group: "execution",
    description: "Manage sales leads, deal pipeline stages, revenue tracking, and follow-ups.",
    integrationState: "connected",
    plannedCapabilities: [
      "Track leads from New through Proposal, Won, and Lost",
      "Pipeline value KPIs and Recharts funnel breakdown",
    ],
  },
  {
    id: "meetings",
    label: "Meetings",
    href: "/meetings",
    icon: "Video",
    group: "execution",
    description: "Schedule Google Meet, Zoom & Teams calls with live Busy / Already Booked conflict checks.",
    integrationState: "connected",
    plannedCapabilities: [
      "Detect overlapping tasks & meetings before booking",
      "1-click Google Meet, Zoom & Microsoft Teams launch & API integration",
    ],
  },
  {
    id: "chat",
    label: "MChat",
    href: "/chat",
    icon: "MessageCircle",
    group: "collaboration",
    description: "Next-generation MChat with detached window mode, animated emojis, custom wallpaper studio, voice & real-time sync.",
    integrationState: "connected",
    plannedCapabilities: [
      "Direct, group, project & team channels with detachable multi-window sync",
      "Animated emoji stage, Wallpaper Studio, polls, scheduled messages & voice notes",
    ],
  },
  {
    id: "team",
    label: "Teams & Employees",
    href: "/team",
    icon: "Users",
    group: "collaboration",
    description: "Employee directory, department structure, and weekly capacity workload tracking.",
    integrationState: "connected",
    plannedCapabilities: [
      "View team members by department, designation, and active task load",
      "Compare assigned estimated hours against weekly capacity hours",
    ],
  },
  {
    id: "notes",
    label: "Notes",
    href: "/notes",
    icon: "BookOpen",
    group: "collaboration",
    description: "Persistent team SOPs, meeting briefs, and private manager/employee notes.",
    integrationState: "connected",
    plannedCapabilities: [
      "Create private or team-visible notes linked to projects, tasks, or people",
      "Tagging, pinning, and full-text search across organizational knowledge",
    ],
  },
  {
    id: "comments",
    label: "Comments",
    href: "/comments",
    icon: "MessageSquareText",
    group: "collaboration",
    description: "Centralized deliverable files in Supabase Storage and structured task discussions.",
    integrationState: "connected",
    plannedCapabilities: [
      "Threaded task comments, @mentions, and manager feedback logs",
      "Signed file uploads and previews via Supabase Storage bucket",
    ],
  },
  {
    id: "notifications",
    label: "Notifications",
    href: "/notifications",
    icon: "Bell",
    group: "collaboration",
    description: "Real-time inbox for assignments, overdue alerts, follow-ups, and approvals.",
    integrationState: "connected",
    plannedCapabilities: [
      "In-app notification feed with read/unread state persisted in Supabase",
      "Optional email delivery preferences via Resend",
    ],
  },
  {
    id: "reports",
    label: "Reports",
    href: "/reports",
    icon: "BarChart3",
    group: "administration",
    description: "Enterprise BI analytics across projects, teams, daily progress, timelines, tasks, and meetings.",
    integrationState: "connected",
    plannedCapabilities: [
      "Role-scoped BI analytics, timeline predictions, daily productivity calendar & heatmaps",
      "Custom report builder with saved presets and PDF, XLSX, CSV, Print exports",
    ],
  },
  {
    id: "users",
    label: "Employees & IDs",
    href: "/users",
    icon: "ShieldCheck",
    group: "administration",
    description: "Admin provisioning, RBAC role assignments, departments, and account activation controls.",
    integrationState: "connected",
    minRole: "admin",
    plannedCapabilities: [
      "Provision new team accounts and assign Super Admin, Admin / Manager, or Team Member roles",
      "Manage department assignments and active/inactive access status",
    ],
  },
  {
    id: "audit-logs",
    label: "Audit Logs",
    href: "/audit-logs",
    icon: "ScrollText",
    group: "administration",
    description: "Immutable governance audit trail covering RBAC changes, tasks, teams, projects, meetings, and emails.",
    integrationState: "connected",
    minRole: "admin",
    plannedCapabilities: [
      "Searchable governance audit logs with JSON payload inspector & CSV export",
      "Combined project and task activity trail across the workspace",
    ],
  },
  {
    id: "settings",
    label: "Settings",
    href: "/settings",
    icon: "Settings",
    group: "administration",
    description: "Workspace configuration, IST working hours, escalation thresholds, and personal preferences.",
    integrationState: "connected",
    plannedCapabilities: [
      "Update personal profile, timezone, and notification preferences",
      "Super Admin workspace policy settings (work hours, escalation & stale thresholds)",
    ],
  },
];

export function getModuleByPath(pathname: string): NavItem | undefined {
  return APP_MODULES.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
}
