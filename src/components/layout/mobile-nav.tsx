"use client";

import * as React from "react";
import Link from "next/link";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { LayoutGrid, Settings, X } from "lucide-react";
import {
  getModuleByPath,
  getWorkspaceSectionsForRole,
  type WorkspaceSection,
} from "@/lib/navigation";
import { cn, ROLE_META } from "@/lib/utils";
import type { Profile } from "@/types/database";
import { DroxcareMark } from "@/components/brand/droxcare-logo";
import { SidebarSectionNav } from "@/components/layout/sidebar";
import { UserAvatar } from "@/components/shared/user-avatar";

interface MobileNavProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: Profile;
  pathname: string;
  unreadCount: number;
}

/**
 * Slide-out mobile navigation drawer (< 768px).
 * Hover auto-expand is disabled on touch screens; users tap any of the
 * four main sections to expand/collapse subcategories, and navigating
 * automatically closes the drawer.
 */
export function MobileNav({
  open,
  onOpenChange,
  profile,
  pathname,
  unreadCount,
}: MobileNavProps) {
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

  React.useEffect(() => {
    setOpenSectionId(activeSectionId);
  }, [activeSectionId, open]);

  function handleSectionClick(sectionId: WorkspaceSection["id"]) {
    setOpenSectionId((prev) => (prev === sectionId ? null : sectionId));
  }

  function handleNavigate() {
    onOpenChange(false);
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 md:hidden"
        />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed bottom-0 left-0 top-0 z-50 flex h-dvh w-[min(272px,82vw)] flex-col border-r border-white/[0.08] bg-[#171923] text-slate-200 shadow-2xl duration-200 focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left md:hidden"
        >
          <DialogPrimitive.Title className="sr-only">
            Draxcare Navigation Menu
          </DialogPrimitive.Title>

          {/* Top Brand Header + Explicit Close Button */}
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-800/80 px-3">
            <Link
              href="/workspace"
              onClick={handleNavigate}
              className="flex items-center gap-2 rounded-lg py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70"
            >
              <span className="flex h-8 w-9 items-center justify-center">
                <DroxcareMark className="h-7 w-7" />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-sm font-semibold tracking-tight text-white">
                  Draxcare
                </span>
                <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  Portal
                </span>
              </span>
            </Link>

            <DialogPrimitive.Close
              aria-label="Close navigation menu"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>

          {/* Scrollable Drawer Nav */}
          <nav
            aria-label="Mobile navigation"
            className="flex flex-1 flex-col overflow-y-auto px-3 py-3"
          >
            <Link
              href="/workspace"
              onClick={handleNavigate}
              className={cn(
                "relative flex h-10 w-full items-center rounded-[10px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6965C9]/80",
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
                    "h-[18px] w-[18px]",
                    isWorkspaceActive ? "text-[#F47B45]" : "text-slate-400"
                  )}
                />
              </span>
              <span className="truncate text-[13px] font-medium">Workspace</span>
            </Link>

            <div
              aria-hidden="true"
              className="my-2.5 border-t border-white/[0.07]"
            />

            <SidebarSectionNav
              sections={sections}
              expanded={true}
              openSectionId={openSectionId}
              activeSectionId={activeSectionId}
              activeModuleHref={activeModule?.href}
              pathname={pathname}
              unreadCount={unreadCount}
              disableTooltips={true}
              onSectionClick={handleSectionClick}
              onNavigate={handleNavigate}
            />
          </nav>

          {/* Footer Settings + Profile */}
          <div className="shrink-0 space-y-2 border-t border-slate-800/80 px-3 py-3">
            {canAccessSettings && (
              <Link
                href="/settings"
                onClick={handleNavigate}
                className={cn(
                  "flex h-10 w-full items-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70",
                  isSettingsActive
                    ? "bg-indigo-500/18 text-white ring-1 ring-inset ring-indigo-400/30"
                    : "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
                )}
              >
                <span className="flex h-10 w-12 shrink-0 items-center justify-center">
                  <Settings
                    aria-hidden="true"
                    className={cn(
                      "h-[18px] w-[18px]",
                      isSettingsActive ? "text-[#F47B45]" : "text-slate-400"
                    )}
                  />
                </span>
                <span className="truncate text-[13px] font-medium">Settings</span>
              </Link>
            )}

            <div className="flex items-center gap-2.5 rounded-lg bg-white/[0.04] px-2.5 py-2">
              <UserAvatar
                name={profile.full_name}
                avatarUrl={profile.avatar_url}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-slate-100">
                  {profile.full_name}
                </p>
                <p className="truncate text-[10px] text-slate-400">
                  {ROLE_META[profile.role].label}
                </p>
              </div>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
