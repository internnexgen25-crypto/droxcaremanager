"use client";

import * as React from "react";
import Link from "next/link";
import {
  ChevronDown,
  LayoutGrid,
  PanelLeftClose,
  Pin,
  PinOff,
  Settings,
} from "lucide-react";
import {
  getModuleByPath,
  getWorkspaceSectionsForRole,
  type WorkspaceSection,
} from "@/lib/navigation";
import { cn, ROLE_META } from "@/lib/utils";
import type { Profile } from "@/types/database";
import { DroxcareMark } from "@/components/brand/droxcare-logo";
import { ModuleIcon } from "@/components/layout/module-icon";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface SidebarProps {
  profile: Profile;
  pathname: string;
  unreadCount: number;
  pinned: boolean;
  onTogglePin: () => void;
}

interface SidebarSectionNavProps {
  sections: WorkspaceSection[];
  expanded: boolean;
  openSectionId: WorkspaceSection["id"] | null;
  activeSectionId: WorkspaceSection["id"] | null;
  activeModuleHref: string | undefined;
  pathname: string;
  unreadCount: number;
  onSectionClick: (sectionId: WorkspaceSection["id"]) => void;
  onNavigate?: () => void;
}

function SidebarTooltip({
  label,
  enabled,
  children,
}: {
  label: string;
  enabled: boolean;
  children: React.ReactNode;
}) {
  if (!enabled) {
    return <>{children}</>;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent
        side="right"
        sideOffset={10}
        className="border-slate-700/80 bg-[#181E29] px-2.5 py-1.5 text-xs font-medium text-slate-100 shadow-lg"
      >
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function isItemActive(
  itemHref: string,
  pathname: string,
  activeModuleHref?: string
): boolean {
  if (activeModuleHref === itemHref) return true;
  const cleanPath = pathname.split("?")[0];
  return cleanPath === itemHref || cleanPath.startsWith(`${itemHref}/`);
}

/**
 * Shared 4-section expandable navigation tree rendered both inside the
 * desktop/tablet sidebar and the mobile slide-out drawer.
 */
export function SidebarSectionNav({
  sections,
  expanded,
  openSectionId,
  activeSectionId,
  activeModuleHref,
  pathname,
  unreadCount,
  onSectionClick,
  onNavigate,
}: SidebarSectionNavProps) {
  return (
    <div className="space-y-1.5">
      {sections.map((section) => {
        const isActiveParent = activeSectionId === section.id;
        const isSubmenuOpen = expanded && openSectionId === section.id;

        return (
          <div key={section.id} className="space-y-1">
            <SidebarTooltip label={section.title} enabled={!expanded}>
              <button
                type="button"
                onClick={() => onSectionClick(section.id)}
                aria-expanded={isSubmenuOpen}
                aria-label={section.title}
                className={cn(
                  "group relative flex h-10 w-full items-center rounded-lg text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70",
                  isActiveParent
                    ? "bg-indigo-500/18 text-white ring-1 ring-inset ring-indigo-400/30"
                    : isSubmenuOpen
                      ? "bg-white/[0.06] text-slate-100"
                      : "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
                )}
              >
                {/* Left accent bar when this section owns the active route */}
                {isActiveParent && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full",
                      section.accent === "orange" ? "bg-[#FF5800]" : "bg-indigo-400"
                    )}
                  />
                )}

                {/* Fixed 40px icon column so icon never shifts during width animation */}
                <span className="flex h-10 w-10 shrink-0 items-center justify-center">
                  <ModuleIcon
                    name={section.icon}
                    className={cn(
                      "h-[18px] w-[18px] transition-colors",
                      isActiveParent
                        ? section.accent === "orange"
                          ? "text-[#FF5800]"
                          : "text-indigo-300"
                        : "text-slate-400 group-hover:text-slate-100"
                    )}
                  />
                </span>

                {/* Label & chevron visible only when expanded */}
                <span
                  className={cn(
                    "flex min-w-0 flex-1 items-center justify-between pr-2.5 transition-opacity duration-150",
                    expanded
                      ? "opacity-100"
                      : "pointer-events-none w-0 overflow-hidden pr-0 opacity-0"
                  )}
                >
                  <span className="truncate text-[13px] font-medium tracking-tight">
                    {section.title}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "ml-1.5 h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200",
                      isSubmenuOpen && "rotate-180 text-slate-200"
                    )}
                  />
                </span>
              </button>
            </SidebarTooltip>

            {/* Expandable child items smoothly revealed via CSS grid transition */}
            <div
              className={cn(
                "grid transition-[grid-template-rows,opacity] duration-200 ease-out",
                isSubmenuOpen
                  ? "grid-rows-[1fr] opacity-100"
                  : "pointer-events-none grid-rows-[0fr] opacity-0"
              )}
              aria-hidden={!isSubmenuOpen}
            >
              <div className="overflow-hidden">
                <ul className="ml-5 space-y-0.5 border-l border-slate-700/70 pl-3 py-0.5">
                  {section.items.map((item) => {
                    const active = isItemActive(item.href, pathname, activeModuleHref);
                    const isNotifications = item.id === "notifications";

                    return (
                      <li key={item.id}>
                        <Link
                          href={item.href}
                          tabIndex={isSubmenuOpen ? 0 : -1}
                          onClick={onNavigate}
                          className={cn(
                            "group/item flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70",
                            active
                              ? "bg-indigo-500/20 text-white"
                              : "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <ModuleIcon
                              name={item.icon}
                              className={cn(
                                "h-3.5 w-3.5 shrink-0",
                                active
                                  ? "text-indigo-300"
                                  : "text-slate-500 group-hover/item:text-slate-200"
                              )}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>

                          {isNotifications && unreadCount > 0 && (
                            <span className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-[#FF5800] px-1 text-[10px] font-semibold text-white">
                              {unreadCount > 99 ? "99+" : unreadCount}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Permanent collapsible left sidebar for desktop & tablet viewports (md+).
 * Collapses to a 64px icon rail displaying only Workspace, 4 section icons,
 * and Settings; expands smoothly to a 248px floating overlay on desktop hover
 * (or tablet click / persisted Pin lock).
 */
export function Sidebar({
  profile,
  pathname,
  unreadCount,
  pinned,
  onTogglePin,
}: SidebarProps) {
  const asideRef = React.useRef<HTMLElement>(null);
  const leaveTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const [hoverExpanded, setHoverExpanded] = React.useState(false);
  const [clickExpanded, setClickExpanded] = React.useState(false);

  const sections = React.useMemo(
    () => getWorkspaceSectionsForRole(profile.role),
    [profile.role]
  );

  const activeModule = React.useMemo(() => getModuleByPath(pathname), [pathname]);
  const activeSectionId = activeModule?.sectionId ?? null;
  const isWorkspaceActive = pathname === "/workspace";
  const isSettingsActive =
    pathname === "/settings" || pathname.startsWith("/settings/");
  const canAccessSettings = React.useMemo(
    () => sections.some((s) => s.items.some((item) => item.href === "/settings")),
    [sections]
  );

  const [openSectionId, setOpenSectionId] = React.useState<
    WorkspaceSection["id"] | null
  >(activeSectionId);

  // Sync default open section whenever route changes so only the active
  // module's category stays open by default.
  React.useEffect(() => {
    setOpenSectionId(activeSectionId);
    setClickExpanded(false);
  }, [activeSectionId, pathname]);

  // Clear pending hover leave timer on unmount
  React.useEffect(() => {
    return () => {
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    };
  }, []);

  // Collapse tablet/keyboard click-expanded sidebar when clicking outside or pressing Escape
  React.useEffect(() => {
    if (!clickExpanded) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        asideRef.current &&
        event.target instanceof Node &&
        !asideRef.current.contains(event.target)
      ) {
        setClickExpanded(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setClickExpanded(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [clickExpanded]);

  const expanded = pinned || hoverExpanded || clickExpanded;
  const isOverlayFloating = expanded && !pinned;

  function canHoverExpandDesktop(): boolean {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(min-width: 1024px) and (hover: hover)").matches;
  }

  function handleMouseEnter() {
    if (!canHoverExpandDesktop()) return;
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    setHoverExpanded(true);
  }

  function handleMouseLeave() {
    if (pinned) return;
    if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    leaveTimerRef.current = setTimeout(() => {
      setHoverExpanded(false);
    }, 110);
  }

  function handleSectionClick(sectionId: WorkspaceSection["id"]) {
    if (!expanded) {
      setClickExpanded(true);
      setOpenSectionId(sectionId);
      return;
    }
    setOpenSectionId((prev) => (prev === sectionId ? null : sectionId));
  }

  function handleNavigate() {
    setClickExpanded(false);
  }

  return (
    <TooltipProvider delayDuration={150}>
      <aside
        ref={asideRef}
        aria-label="Primary Sidebar Navigation"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={cn(
          "fixed bottom-0 left-0 top-0 z-40 hidden h-dvh flex-col overflow-hidden border-r border-slate-800/90 bg-[#10141D] text-slate-200 transition-[width,box-shadow] duration-200 ease-out md:flex",
          expanded ? "w-[248px]" : "w-[64px]",
          isOverlayFloating && "shadow-[12px_0_32px_-8px_rgba(2,6,23,0.55)]"
        )}
      >
        {/* Top Brand Row + Pin/Lock Control */}
        <div className="flex h-14 shrink-0 items-center border-b border-slate-800/80 px-3">
          <Link
            href="/workspace"
            onClick={handleNavigate}
            aria-label="Draxcare Workspace Home"
            className="flex min-w-0 flex-1 items-center rounded-lg py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70"
          >
            <span className="flex h-8 w-10 shrink-0 items-center justify-center">
              <DroxcareMark className="h-7 w-7" />
            </span>
            <span
              className={cn(
                "flex min-w-0 flex-col whitespace-nowrap pl-1 transition-opacity duration-150",
                expanded
                  ? "opacity-100"
                  : "pointer-events-none w-0 overflow-hidden opacity-0"
              )}
            >
              <span className="text-sm font-semibold tracking-tight text-white">
                Draxcare
              </span>
              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Portal
              </span>
            </span>
          </Link>

          {/* Pin / Lock control on desktop lg+; compact close button on tablet click-expand */}
          {expanded && (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onTogglePin}
                title={pinned ? "Unpin sidebar (collapse on leave)" : "Pin sidebar open"}
                aria-label={pinned ? "Unpin sidebar" : "Pin sidebar open"}
                aria-pressed={pinned}
                className={cn(
                  "hidden h-7 w-7 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70 lg:inline-flex",
                  pinned
                    ? "bg-[#FF5800]/15 text-[#FF5800] ring-1 ring-[#FF5800]/35 hover:bg-[#FF5800]/25"
                    : "text-slate-400 hover:bg-white/[0.08] hover:text-white"
                )}
              >
                {pinned ? (
                  <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>

              {clickExpanded && !pinned && (
                <button
                  type="button"
                  onClick={() => setClickExpanded(false)}
                  aria-label="Collapse sidebar"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70 lg:hidden"
                >
                  <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Navigation Rail */}
        <nav
          aria-label="Portal sections"
          className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden px-3 py-3"
        >
          {/* Compact Workspace Home Shortcut */}
          <SidebarTooltip label="Workspace" enabled={!expanded}>
            <Link
              href="/workspace"
              onClick={handleNavigate}
              aria-label="Workspace"
              className={cn(
                "group relative flex h-10 w-full items-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70",
                isWorkspaceActive
                  ? "bg-indigo-500/18 text-white ring-1 ring-inset ring-indigo-400/30"
                  : "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
              )}
            >
              {isWorkspaceActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-[#FF5800]"
                />
              )}
              <span className="flex h-10 w-10 shrink-0 items-center justify-center">
                <LayoutGrid
                  aria-hidden="true"
                  className={cn(
                    "h-[18px] w-[18px] transition-colors",
                    isWorkspaceActive
                      ? "text-[#FF5800]"
                      : "text-slate-400 group-hover:text-slate-100"
                  )}
                />
              </span>
              <span
                className={cn(
                  "truncate text-[13px] font-medium whitespace-nowrap transition-opacity duration-150",
                  expanded
                    ? "opacity-100"
                    : "pointer-events-none w-0 overflow-hidden opacity-0"
                )}
              >
                Workspace
              </span>
            </Link>
          </SidebarTooltip>

          <div
            aria-hidden="true"
            className="my-2.5 border-t border-slate-800/80"
          />

          {/* Four Primary Navigation Sections */}
          <SidebarSectionNav
            sections={sections}
            expanded={expanded}
            openSectionId={openSectionId}
            activeSectionId={activeSectionId}
            activeModuleHref={activeModule?.href}
            pathname={pathname}
            unreadCount={unreadCount}
            onSectionClick={handleSectionClick}
            onNavigate={handleNavigate}
          />
        </nav>

        {/* Bottom Settings Shortcut & Expanded Profile Role Hint */}
        <div className="shrink-0 border-t border-slate-800/80 px-3 py-2.5">
          {canAccessSettings && (
            <SidebarTooltip label="Settings" enabled={!expanded}>
              <Link
                href="/settings"
                onClick={handleNavigate}
                aria-label="Settings"
                className={cn(
                  "group relative flex h-10 w-full items-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70",
                  isSettingsActive
                    ? "bg-indigo-500/18 text-white ring-1 ring-inset ring-indigo-400/30"
                    : "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
                )}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center">
                  <Settings
                    aria-hidden="true"
                    className={cn(
                      "h-[18px] w-[18px] transition-colors",
                      isSettingsActive
                        ? "text-indigo-300"
                        : "text-slate-400 group-hover:text-slate-100"
                    )}
                  />
                </span>
                <span
                  className={cn(
                    "truncate text-[13px] font-medium whitespace-nowrap transition-opacity duration-150",
                    expanded
                      ? "opacity-100"
                      : "pointer-events-none w-0 overflow-hidden opacity-0"
                  )}
                >
                  Settings
                </span>
              </Link>
            </SidebarTooltip>
          )}

          {expanded && (
            <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-2.5 py-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-200">
                  {profile.full_name}
                </p>
                <p className="truncate text-[10px] text-slate-400">
                  {ROLE_META[profile.role].label}
                </p>
              </div>
              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" title="Online" />
            </div>
          )}
        </div>
      </aside>
    </TooltipProvider>
  );
}
