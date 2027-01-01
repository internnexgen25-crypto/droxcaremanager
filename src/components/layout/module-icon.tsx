import {
  BarChart3,
  Bell,
  BellRing,
  BookOpen,
  Briefcase,
  Calendar,
  CheckSquare,
  ClipboardList,
  FolderKanban,
  Kanban,
  LayoutGrid,
  MessageCircle,
  MessageSquareText,
  ScrollText,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
  Video,
  type LucideIcon,
} from "lucide-react";
import type { ModuleIconName } from "@/lib/navigation";

const ICON_MAP: Record<ModuleIconName, LucideIcon> = {
  LayoutGrid,
  ClipboardList,
  Briefcase,
  CheckSquare,
  Kanban,
  Calendar,
  FolderKanban,
  Users,
  BellRing,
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
  name: ModuleIconName;
  className?: string;
}) {
  const Icon = ICON_MAP[name];
  return <Icon className={className} aria-hidden="true" />;
}
