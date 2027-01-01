"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { NotificationItem, Profile } from "@/types/database";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";

const SIDEBAR_PINNED_STORAGE_KEY = "droxcare-sidebar-pinned";

interface AppShellProps {
  profile: Profile;
  email: string;
  initialNotifications: NotificationItem[];
  initialUnreadCount: number;
  children: React.ReactNode;
}

export function AppShell({
  profile,
  email,
  initialNotifications,
  initialUnreadCount,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [unreadCount, setUnreadCount] = React.useState(initialUnreadCount);
  const [navigatingPulse, setNavigatingPulse] = React.useState(false);
  const [pinned, setPinned] = React.useState(false);
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);

  React.useEffect(() => {
    try {
      setPinned(window.localStorage.getItem(SIDEBAR_PINNED_STORAGE_KEY) === "true");
    } catch {
      // Ignore storage access errors in restricted browsers
    }
  }, []);

  React.useEffect(() => {
    setUnreadCount(initialUnreadCount);
  }, [initialUnreadCount]);

  React.useEffect(() => {
    setMobileNavOpen(false);
    setNavigatingPulse(true);
    const t = setTimeout(() => setNavigatingPulse(false), 180);
    return () => clearTimeout(t);
  }, [pathname]);

  const handleTogglePin = React.useCallback(() => {
    setPinned((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_PINNED_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  return (
    <div className="enterprise-canvas-bg relative flex min-h-dvh w-full flex-col bg-background text-foreground">
      {/* Keyboard accessibility skip link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-foreground focus:shadow-elevated focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>

      {/* Minimal hairline navigation indicator */}
      {navigatingPulse && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] bg-[#F47B45] opacity-90 transition-opacity"
        />
      )}

      <Sidebar
        profile={profile}
        pathname={pathname}
        unreadCount={unreadCount}
        pinned={pinned}
        onTogglePin={handleTogglePin}
      />

      <MobileNav
        open={mobileNavOpen}
        onOpenChange={setMobileNavOpen}
        profile={profile}
        pathname={pathname}
        unreadCount={unreadCount}
      />

      <div
        className={cn(
          "flex min-h-dvh min-w-0 flex-1 flex-col transition-[padding-left] duration-200 ease-out md:pl-[72px]",
          pinned && "lg:pl-[240px]"
        )}
      >
        <Topbar
          profile={profile}
          email={email}
          initialNotifications={initialNotifications}
          unreadCount={unreadCount}
          onUnreadCountChange={setUnreadCount}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />

        <main id="main-content" className="flex-1 px-4 py-5 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
