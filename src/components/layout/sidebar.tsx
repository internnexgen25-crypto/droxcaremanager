"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  Plus,
} from "lucide-react";
import { canPerform } from "@/lib/auth/permissions";
import { APP_MODULES, NAV_GROUPS } from "@/lib/navigation";
import { cn, hasMinRole, ROLE_META } from "@/lib/utils";
import type { Profile } from "@/types/database";
import { DroxcareLogo } from "@/components/brand/droxcare-logo";
import { ModuleIcon } from "@/components/layout/module-icon";
import { UserAvatar } from "@/components/shared/user-avatar";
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

function SidebarNavContent({
  profile,
  unreadCount,
  collapsed,
  closedGroups,
  onToggleGroup,
  onNavigate,
}: {
  profile: Profile;
  unreadCount: number;
  collapsed: boolean;
  closedGroups: Set<string>;
  onToggleGroup: (key: string) => void;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentScope = searchParams.get("scope");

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

  return (
    <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
      {groupedModules.map((group) => {
        const groupClosed = !collapsed && closedGroups.has(group.key);
        return (
          <div
            key={group.key}
            className={cn(
              "space-y-0.5",
              group.prominent &&
                !collapsed &&
                "rounded-lg bg-white/[0.03] px-1.5 py-2 ring-1 ring-white/[0.06]"
            )}
          >
            {!collapsed ? (
              <button
                type="button"
                onClick={() => onToggleGroup(group.key)}
                className="flex w-full items-center justify-between px-2 py-1 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 transition-colors hover:text-slate-200"
              >
                <span className="flex items-center gap-1.5">
                  {group.prominent && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#FF5800]" />
                  )}
                  {group.label}
                </span>
                <ChevronDown
                  className={cn(
                    "h-3 w-3 text-slate-500 transition-transform duration-150",
                    groupClosed && "-rotate-90"
                  )}
                />
              </button>
            ) : (
              <div className="mx-auto my-1.5 h-px w-5 bg-white/10" />
            )}

            {!groupClosed && (
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const [baseHref, queryString] = item.href.split("?");
                  const itemScope = queryString
                    ? new URLSearchParams(queryString).get("scope")
                    : null;

                  let isActive = false;
                  if (itemScope) {
                    isActive = pathname === baseHref && currentScope === itemScope;
                  } else if (baseHref === "/tasks") {
                    isActive =
                      (pathname === "/tasks" && !currentScope) ||
                      pathname.startsWith("/tasks/");
                  } else {
                    isActive =
                      pathname === baseHref || pathname.startsWith(`${baseHref}/`);
                  }

                  const showUnread = item.id === "notifications" && unreadCount > 0;

                  const linkNode = (
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
                        collapsed && "justify-center px-2 py-2",
                        isActive
                          ? "bg-white/10 font-medium text-white"
                          : "text-slate-300/85 hover:bg-white/[0.05] hover:text-white"
                      )}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[#FF5800]"
                        />
                      )}
                      <ModuleIcon
                        name={item.icon}
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          isActive
                            ? "text-[#FF7A33]"
                            : "text-slate-400 group-hover:text-slate-200"
                        )}
                      />
                      {!collapsed && (
                        <>
                          <span className="flex-1 truncate">{item.label}</span>
                          {showUnread && (
                            <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#FF5800] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
                              {unreadCount > 99 ? "99+" : unreadCount}
                            </span>
                          )}
                        </>
                      )}
                      {collapsed && showUnread && (
                        <span
                          aria-label={`${unreadCount} unread notifications`}
                          className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#FF5800] ring-2 ring-[#0E1117]"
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
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}

export function Sidebar({
  profile,
  unreadCount,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
  className,
}: SidebarProps) {
  const roleMeta = ROLE_META[profile.role];
  const canCreateTasks = canPerform(profile.role, "create_tasks");
  const [closedGroups, setClosedGroups] = React.useState<Set<string>>(() => new Set());

  function toggleGroup(key: string) {
    setClosedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <TooltipProvider delayDuration={100}>
      <aside
        aria-label="Primary navigation"
        className={cn(
          "flex h-full flex-col border-r border-white/[0.08] bg-[#0E1117] text-slate-200 transition-[width] duration-150 ease-out",
          collapsed ? "w-[64px]" : "w-[244px]",
          className
        )}
      >
        {/* Brand Header */}
        <div
          className={cn(
            "flex h-[52px] shrink-0 items-center border-b border-white/[0.07] px-3",
            collapsed ? "justify-center px-2" : "justify-between gap-2"
          )}
        >
          <Link
            href="/dashboard"
            onClick={onNavigate}
            className="flex items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <DroxcareLogo tone="light" compact={collapsed} />
          </Link>

          {onToggleCollapse && !collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/[0.07] hover:text-white lg:inline-flex"
            >
              <ChevronsLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Prominent New Task Shortcut */}
        {canCreateTasks && (
          <div className="shrink-0 px-2.5 pt-3">
            {collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    href="/tasks?new=1"
                    onClick={onNavigate}
                    aria-label="Create task"
                    className="flex h-9 w-full items-center justify-center rounded-lg bg-[#FF5800] text-white transition-colors hover:bg-[#E04D00]"
                  >
                    <Plus className="h-4 w-4" />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right">Assign / Create Task</TooltipContent>
              </Tooltip>
            ) : (
              <Link
                href="/tasks?new=1"
                onClick={onNavigate}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#FF5800] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#E04D00]"
              >
                <Plus className="h-3.5 w-3.5" />
                Assign / Create Task
              </Link>
            )}
          </div>
        )}

        {/* Navigation Groups */}
        <React.Suspense
          fallback={<div className="flex-1 px-3 py-4 text-xs text-slate-500">Loading menu...</div>}
        >
          <SidebarNavContent
            profile={profile}
            unreadCount={unreadCount}
            collapsed={collapsed}
            closedGroups={closedGroups}
            onToggleGroup={toggleGroup}
            onNavigate={onNavigate}
          />
        </React.Suspense>

        {/* Bottom Footer & User Profile */}
        <div className="shrink-0 space-y-2 border-t border-white/[0.07] p-2.5">
          {onToggleCollapse && collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  aria-label="Expand sidebar"
                  className="flex h-9 w-full items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.07] hover:text-white"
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
              className="flex items-center gap-2.5 rounded-lg p-2 transition-colors hover:bg-white/[0.06]"
            >
              <UserAvatar
                name={profile.full_name}
                avatarUrl={profile.avatar_url}
                size="md"
                statusColor="bg-emerald-400"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">
                  {profile.full_name}
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  {roleMeta.label}
                  {profile.department?.name ? ` · ${profile.department.name}` : ""}
                </p>
              </div>
            </Link>
          )}
        </div>
      </aside>
    </TooltipProvider>
  );
}
