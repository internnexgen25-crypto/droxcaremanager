import {
  LayoutDashboard,
  CheckSquare,
  ListTodo,
  Send,
  Kanban,
  Calendar,
  FolderKanban,
  Users,
  BellRing,
  ClockAlert,
  BookOpen,
  MessageSquareText,
  Bell,
  BarChart3,
  ShieldCheck,
  Settings,
  TrendingUp,
  Video,
  MessageCircle,
  UserCheck,
  ScrollText,
  type LucideIcon,
} from "lucide-react";
import type { NavItem } from "@/lib/navigation";

const ICON_MAP: Record<NavItem["icon"], LucideIcon> = {
  LayoutDashboard,
  CheckSquare,
  ListTodo,
  Send,
  Kanban,
  Calendar,
  FolderKanban,
  Users,
  BellRing,
  ClockAlert,
  BookOpen,
  MessageSquareText,
  Bell,
  BarChart3,
  ShieldCheck,
  Settings,
  TrendingUp,
  Video,
  MessageCircle,
  UserCheck,
  ScrollText,
};

export function ModuleIcon({
  name,
  className,
}: {
  name: NavItem["icon"];
  className?: string;
}) {
  const Icon = ICON_MAP[name];
  return <Icon className={className} aria-hidden="true" />;
}
