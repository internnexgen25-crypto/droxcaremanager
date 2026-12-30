"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  Moon,
  Settings,
  Sparkles,
  Sun,
} from "lucide-react";
import { APP_MODULES, NAV_GROUPS } from "@/lib/navigation";
import { cn, getInitials, hasMinRole, ROLE_META } from "@/lib/utils";
import { useAccentTheme } from "@/components/providers/accent-theme-provider";
import type { Profile } from "@/types/database";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DroxcareLogo } from "@/components/brand/droxcare-logo";
import { ModuleIcon } from "@/components/layout/module-icon";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface SidebarProps {
  profile: Profile;
  unreadCount: number;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  className?: string;
}

export function Sidebar({
  profile,
  unreadCount,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
  className,
}: SidebarProps) {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  const roleMeta = ROLE_META[profile.role];
  const { preset } = useAccentTheme();
  const [closedGroups, setClosedGroups] = React.useState<Set<string>>(() => new Set());

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const groupedModules = React.useMemo(() => {
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: APP_MODULES.filter(
        (item) =>
          item.group === group.key &&
          (!item.minRole || hasMinRole(profile.role, item.minRole))
      ),
    })).filter((group) => group.items.length > 0);
  }, [profile.role]);

  function toggleGroup(key: string) {
    setClosedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <TooltipProvider delayDuration={120}>
      <aside
        aria-label="Primary navigation"
        className={cn(
          "relative flex h-full flex-col overflow-hidden border-r border-white/[0.08] bg-[#070B14] text-slate-200 transition-[width] duration-250 ease-out",
          collapsed ? "w-[80px]" : "w-[268px]",
          className
        )}
      >
        {/* Ambient luminous accent orbs */}
        <motion.div
          aria-hidden="true"
          animate={{ opacity: [0.16, 0.30, 0.16], scale: [1, 1.08, 1] }}
          transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full blur-3xl"
          style={{ background: preset.gradient }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-24 h-56 w-56 rounded-full bg-blue-600/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-white/5 via-white/15 to-white/5"
        />

        {/* Brand Header */}
        <div
          className={cn(
            "relative z-10 flex h-[74px] shrink-0 items-center border-b border-white/[0.08] px-3.5",
            collapsed ? "justify-center px-2" : "justify-between gap-2"
          )}
        >
          <Link
            href="/dashboard"
            onClick={onNavigate}
            className={cn(
              "flex items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              collapsed && "justify-center"
            )}
          >
            <DroxcareLogo tone="light" compact={collapsed} />
          </Link>

          {onToggleCollapse && !collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-slate-400 transition-colors hover:bg-white/10 hover:text-white lg:inline-flex"
            >
              <ChevronsLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="relative z-10 flex-1 space-y-4 overflow-y-auto px-3 py-4">
          {groupedModules.map((group) => {
            const groupClosed = !collapsed && closedGroups.has(group.key);
            return (
              <div key={group.key} className="space-y-1">
                {!collapsed ? (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.key)}
                    className="flex w-full items-center justify-between px-2.5 pb-1 text-left text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400/90 transition-colors hover:text-white"
                  >
                    <span>{group.label}</span>
                    <ChevronDown
                      className={cn(
                        "h-3 w-3 transition-transform duration-200",
                        groupClosed && "-rotate-90"
                      )}
                    />
                  </button>
                ) : (
                  <div className="mx-auto my-1.5 h-px w-6 bg-white/10" />
                )}

                <AnimatePresence initial={false}>
                  {!groupClosed && (
                    <motion.ul
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.18 }}
                      className="space-y-0.5 overflow-hidden"
                    >
                      {group.items.map((item) => {
                        const isActive =
                          pathname === item.href || pathname.startsWith(`${item.href}/`);
                        const showUnread = item.id === "notifications" && unreadCount > 0;

                        const linkNode = (
                          <Link
                            href={item.href}
                            onClick={onNavigate}
                            aria-current={isActive ? "page" : undefined}
                            className={cn(
                              "group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-all duration-150 focus-visible:outline-none",
                              collapsed && "justify-center px-2",
                              isActive
                                ? "font-semibold text-white"
                                : "text-slate-300/80 hover:translate-x-0.5 hover:bg-white/[0.06] hover:text-white"
                            )}
                          >
                            {isActive && (
                              <motion.span
                                layoutId="sidebar-active-pill"
                                transition={{ type: "spring", stiffness: 380, damping: 30 }}
                                className="absolute inset-0 rounded-xl shadow-md"
                                style={{
                                  background: `linear-gradient(135deg, ${preset.primary}E6 0%, ${preset.secondary}99 100%)`,
                                }}
                              />
                            )}
                            <span
                              className={cn(
                                "relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-transform duration-150 group-hover:scale-105",
                                isActive
                                  ? "bg-white/20 text-white"
                                  : "bg-white/[0.04] text-slate-400 group-hover:text-white"
                              )}
                            >
                              <ModuleIcon name={item.icon} className="h-4 w-4" />
                            </span>
                            {!collapsed && (
                              <>
                                <span className="relative z-10 flex-1 truncate">
                                  {item.label}
                                </span>
                                {showUnread && (
                                  <span
                                    className="relative z-10 inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white shadow-sm"
                                    style={{ backgroundColor: isActive ? "#070B14" : preset.primary }}
                                  >
                                    {unreadCount > 99 ? "99+" : unreadCount}
                                  </span>
                                )}
                              </>
                            )}
                            {collapsed && showUnread && (
                              <span
                                aria-label={`${unreadCount} unread notifications`}
                                className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-[#070B14]"
                                style={{ backgroundColor: preset.primary }}
                              />
                            )}
                          </Link>
                        );

                        return (
                          <li key={item.id}>
                            {collapsed ? (
                              <Tooltip>
                                <TooltipTrigger asChild>{linkNode}</TooltipTrigger>
                                <TooltipContent side="right">
                                  {item.label}
                                  {showUnread ? ` (${unreadCount})` : ""}
                                </TooltipContent>
                              </Tooltip>
                            ) : (
                              linkNode
                            )}
                          </li>
                        );
                      })}
                    </motion.ul>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </nav>

        {/* User Profile, Quick Shortcuts & Expand Footer */}
        <div className="relative z-10 shrink-0 space-y-2 border-t border-white/[0.08] p-3">
          {!collapsed && (
            <div className="flex items-center justify-between gap-1 rounded-xl border border-white/[0.08] bg-white/[0.03] px-2 py-1.5">
              <Link
                href="/notifications"
                onClick={onNavigate}
                title="Notifications"
                className="relative flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/[0.07] hover:text-white"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>Alerts</span>
                {unreadCount > 0 && (
                  <span
                    className="inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white"
                    style={{ backgroundColor: preset.primary }}
                  >
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </Link>
              <span className="h-4 w-px bg-white/10" />
              <Link
                href="/settings"
                onClick={onNavigate}
                title="Workspace Settings"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/[0.07] hover:text-white"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Settings</span>
              </Link>
              <span className="h-4 w-px bg-white/10" />
              <button
                type="button"
                onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
                title="Toggle light/dark theme"
                aria-label="Toggle theme"
                className="flex h-7 w-8 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/[0.07] hover:text-white"
              >
                {mounted && resolvedTheme === "dark" ? (
                  <Sun className="h-3.5 w-3.5 text-amber-300" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          )}

          {onToggleCollapse && collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  aria-label="Expand sidebar"
                  className="flex h-10 w-full items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <ChevronsRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">Expand navigation</TooltipContent>
            </Tooltip>
          ) : (
            <Link
              href="/my-workspace"
              onClick={onNavigate}
              className="block overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-3 backdrop-blur-md transition-colors hover:border-white/20 hover:bg-white/[0.07]"
            >
              <div
                className="mb-2.5 h-[3px] w-full rounded-full"
                style={{ background: preset.gradient }}
              />
              <div className="flex items-center gap-2.5">
                <div className="relative shrink-0">
                  <Avatar className="h-9 w-9 border border-white/15">
                    {profile.avatar_url && (
                      <AvatarImage src={profile.avatar_url} alt={profile.full_name} />
                    )}
                    <AvatarFallback className="bg-white/10 text-xs font-bold text-white">
                      {getInitials(profile.full_name)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#070B14]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-white">
                    {profile.full_name}
                  </p>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white"
                      style={{ backgroundColor: preset.primary }}
                    >
                      <Sparkles className="h-2.5 w-2.5" />
                      {roleMeta.label}
                    </span>
                  </div>
                </div>
              </div>
              {profile.department?.name && (
                <p className="mt-2 truncate text-[10px] text-slate-400">
                  {profile.department.name}
                </p>
              )}
            </Link>
          )}
        </div>
      </aside>
    </TooltipProvider>
  );
}
