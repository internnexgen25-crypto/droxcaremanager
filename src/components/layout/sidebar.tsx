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
  hoveredSectionId?: WorkspaceSection["id"] | null;
  activeSectionId: WorkspaceSection["id"] | null;
  activeModuleHref: string | undefined;
  pathname: string;
  unreadCount: number;
  disableTooltips?: boolean;
  onSectionHover?: (sectionId: WorkspaceSection["id"]) => void;
  onSectionClick: (
    sectionId: WorkspaceSection["id"],
    event: React.MouseEvent<HTMLButtonElement>
  ) => void;
  onNavigate?: () => void;
}

function SidebarTooltip({
  label,
  active,
  disabled = false,
  children,
}: {
  label: string;
  active: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  if (disabled) {
    return <>{children}</>;
  }

  return (
    <Tooltip open={active ? undefined : false}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent
        side="right"
        sideOffset={10}
        className="pointer-events-none border-slate-700/80 bg-[#181E29] px-2.5 py-1.5 text-xs font-medium text-slate-100 shadow-lg"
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
  hoveredSectionId,
  activeSectionId,
  activeModuleHref,
  pathname,
  unreadCount,
  disableTooltips = false,
  onSectionHover,
  onSectionClick,
  onNavigate,
}: SidebarSectionNavProps) {
  return (
    <div className="space-y-1.5">
      {sections.map((section) => {
        const isActiveParent = activeSectionId === section.id;
        const isHovered = expanded && hoveredSectionId === section.id;
        const isSubmenuOpen = expanded && openSectionId === section.id;

        return (
          <div
            key={section.id}
            onMouseEnter={onSectionHover ? () => onSectionHover(section.id) : undefined}
            className="space-y-1"
          >
            <SidebarTooltip
              label={section.title}
              active={!expanded}
              disabled={disableTooltips}
            >
              <button
                type="button"
                onClick={(event) => onSectionClick(section.id, event)}
                aria-expanded={isSubmenuOpen}
                aria-label={section.title}
                className={cn(
                  "group relative flex h-10 w-full items-center rounded-[10px] text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6965C9]/80",
                  isActiveParent
                    ? isHovered || isSubmenuOpen
                      ? "bg-[#6965C9]/22 text-white ring-1 ring-inset ring-[#6965C9]/45"
                      : "bg-[#6965C9]/16 text-white ring-1 ring-inset ring-[#6965C9]/30"
                    : isHovered || isSubmenuOpen
                      ? "bg-white/[0.08] text-white ring-1 ring-inset ring-white/12"
                      : "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
                )}
              >
                {/* Left accent bar when this section owns the active route */}
                {isActiveParent && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full",
                      section.accent === "orange" ? "bg-[#F47B45]" : "bg-[#6965C9]"
                    )}
                  />
                )}

                {/* Fixed 48px icon column so icon stays centered in 72px rail (12px + 48px + 12px) */}
                <span className="flex h-10 w-12 shrink-0 items-center justify-center">
                  <ModuleIcon
                    name={section.icon}
                    className={cn(
                      "h-[18px] w-[18px] transition-colors duration-150",
                      isActiveParent
                        ? section.accent === "orange"
                          ? "text-[#F47B45]"
                          : "text-[#A7A4E9]"
                        : isHovered || isSubmenuOpen
                          ? "text-white"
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
                      "ml-1.5 h-3.5 w-3.5 shrink-0 transition-transform duration-150",
                      isSubmenuOpen ? "rotate-180 text-white" : "text-slate-400"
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
                <ul className="ml-6 space-y-0.5 border-l border-white/10 pl-3 py-0.5">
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
                            "group/item flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6965C9]/80",
                            active
                              ? "bg-[#6965C9]/22 text-white"
                              : "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <ModuleIcon
                              name={item.icon}
                              className={cn(
                                "h-3.5 w-3.5 shrink-0",
                                active
                                  ? "text-[#F47B45]"
                                  : "text-slate-500 group-hover/item:text-slate-200"
                              )}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>

                          {isNotifications && unreadCount > 0 && (
                            <span className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-[#F47B45] px-1 text-[10px] font-semibold text-white">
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
  const lastTouchTimeRef = React.useRef<number>(0);

  const [hoverExpanded, setHoverExpanded] = React.useState(false);
  const [clickExpanded, setClickExpanded] = React.useState(false);
  const [hoveredSectionId, setHoveredSectionId] = React.useState<
    WorkspaceSection["id"] | null
  >(null);
  const [manualOpenSectionId, setManualOpenSectionId] = React.useState<
    WorkspaceSection["id"] | null
  >(null);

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

  // Close tablet/keyboard click-expanded drawer state on route change
  React.useEffect(() => {
    setClickExpanded(false);
    setManualOpenSectionId(null);
  }, [pathname]);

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
        setManualOpenSectionId(null);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setClickExpanded(false);
        setManualOpenSectionId(null);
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
  const openSectionId =
    hoveredSectionId ?? (clickExpanded ? manualOpenSectionId : null);

  function isRecentTouch(): boolean {
    return Date.now() - lastTouchTimeRef.current < 700;
  }

  function clearLeaveTimer() {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  }

  function handleTouchStart() {
    lastTouchTimeRef.current = Date.now();
  }

  function handleMouseEnter() {
    if (isRecentTouch()) return;
    clearLeaveTimer();
    setHoverExpanded(true);
  }

  function handleSectionHover(sectionId: WorkspaceSection["id"]) {
    if (isRecentTouch()) return;
    clearLeaveTimer();
    setHoverExpanded(true);
    setHoveredSectionId(sectionId);
    setManualOpenSectionId(null);
  }

  function handleMouseLeave() {
    clearLeaveTimer();
    leaveTimerRef.current = setTimeout(() => {
      setHoveredSectionId(null);
      setManualOpenSectionId(null);
      setClickExpanded(false);
      if (!pinned) {
        setHoverExpanded(false);
      }
    }, 60);
  }

  function handleSectionClick(
    sectionId: WorkspaceSection["id"],
    event: React.MouseEvent<HTMLButtonElement>
  ) {
    const isKeyboardActivation = event.detail === 0;
    const isTouchTap = isRecentTouch();

    // Desktop mouse hover already opens hovered sections automatically without
    // requiring clicks; avoid collapsing the hovered submenu if the user clicks
    // a section label by habit.
    if (!isKeyboardActivation && !isTouchTap) {
      clearLeaveTimer();
      setHoverExpanded(true);
      setHoveredSectionId(sectionId);
      return;
    }

    if (!expanded) {
      setClickExpanded(true);
      setManualOpenSectionId(sectionId);
      return;
    }

    setManualOpenSectionId((prev) => (prev === sectionId ? null : sectionId));
    if (!clickExpanded && pinned) {
      setClickExpanded(true);
    }
  }

  function handleNavigate() {
    setClickExpanded(false);
    setManualOpenSectionId(null);
  }

  return (
    <TooltipProvider delayDuration={180}>
      <aside
        ref={asideRef}
        aria-label="Primary Sidebar Navigation"
        onTouchStart={handleTouchStart}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={cn(
          "fixed bottom-0 left-0 top-0 z-40 hidden h-dvh flex-col overflow-hidden border-r border-white/[0.07] bg-[#171923] text-slate-200 transition-[width,box-shadow] duration-200 ease-out md:flex",
          expanded ? "w-[240px]" : "w-[72px]",
          isOverlayFloating && "shadow-[12px_0_32px_-8px_rgba(16,18,26,0.48)]"
        )}
      >
        {/* Top Brand Row + Pin/Lock Control */}
        <div className="flex h-14 shrink-0 items-center border-b border-white/[0.07] px-3">
          <Link
            href="/workspace"
            onClick={handleNavigate}
            aria-label="Draxcare Workspace Home"
            className="flex min-w-0 flex-1 items-center rounded-[10px] py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6965C9]/80"
          >
            <span className="flex h-8 w-12 shrink-0 items-center justify-center">
              <DroxcareMark className="h-7 w-7" />
            </span>
            <span
              className={cn(
                "flex min-w-0 flex-col whitespace-nowrap pl-0.5 transition-opacity duration-150",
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
                  "hidden h-7 w-7 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6965C9]/80 lg:inline-flex",
                  pinned
                    ? "bg-[#F47B45]/18 text-[#F47B45] ring-1 ring-[#F47B45]/40 hover:bg-[#F47B45]/25"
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
          <SidebarTooltip label="Workspace" active={!expanded}>
            <Link
              href="/workspace"
              onClick={handleNavigate}
              aria-label="Workspace"
              className={cn(
                "group relative flex h-10 w-full items-center rounded-[10px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6965C9]/80",
                isWorkspaceActive
                  ? "bg-[#6965C9]/18 text-white ring-1 ring-inset ring-[#6965C9]/35"
                  : "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
              )}
            >
              {isWorkspaceActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-[#F47B45]"
                />
              )}
              <span className="flex h-10 w-12 shrink-0 items-center justify-center">
                <LayoutGrid
                  aria-hidden="true"
                  className={cn(
                    "h-[18px] w-[18px] transition-colors",
                    isWorkspaceActive
                      ? "text-[#F47B45]"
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
            className="my-2.5 border-t border-white/[0.07]"
          />

          {/* Four Primary Navigation Sections */}
          <SidebarSectionNav
            sections={sections}
            expanded={expanded}
            openSectionId={openSectionId}
            hoveredSectionId={hoveredSectionId}
            activeSectionId={activeSectionId}
            activeModuleHref={activeModule?.href}
            pathname={pathname}
            unreadCount={unreadCount}
            onSectionHover={handleSectionHover}
            onSectionClick={handleSectionClick}
            onNavigate={handleNavigate}
          />
        </nav>

        {/* Bottom Settings Shortcut & Expanded Profile Role Hint */}
        <div className="shrink-0 border-t border-white/[0.07] px-3 py-2.5">
          {canAccessSettings && (
            <SidebarTooltip label="Settings" active={!expanded}>
              <Link
                href="/settings"
                onClick={handleNavigate}
                aria-label="Settings"
                className={cn(
                  "group relative flex h-10 w-full items-center rounded-[10px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6965C9]/80",
                  isSettingsActive
                    ? "bg-[#6965C9]/18 text-white ring-1 ring-inset ring-[#6965C9]/35"
                    : "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
                )}
              >
                <span className="flex h-10 w-12 shrink-0 items-center justify-center">
                  <Settings
                    aria-hidden="true"
                    className={cn(
                      "h-[18px] w-[18px] transition-colors",
                      isSettingsActive
                        ? "text-[#F47B45]"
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
