"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import type { NotificationItem, Profile } from "@/types/database";
import { Sidebar } from "@/components/layout/sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Topbar } from "@/components/layout/topbar";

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
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const [unreadCount, setUnreadCount] = React.useState(initialUnreadCount);
  const [navigatingPulse, setNavigatingPulse] = React.useState(false);

  React.useEffect(() => {
    setUnreadCount(initialUnreadCount);
  }, [initialUnreadCount]);

  React.useEffect(() => {
    setNavigatingPulse(true);
    const t = setTimeout(() => setNavigatingPulse(false), 220);
    return () => clearTimeout(t);
  }, [pathname]);

  return (
    <div className="enterprise-canvas-bg relative flex min-h-dvh w-full bg-background text-foreground">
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
          className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] bg-[#FF5800] opacity-85 transition-opacity"
        />
      )}

      {/* Desktop sidebar */}
      <div className="hidden lg:sticky lg:top-0 lg:block lg:h-dvh lg:shrink-0">
        <Sidebar
          profile={profile}
          unreadCount={unreadCount}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        />
      </div>

      {/* Mobile navigation drawer */}
      <MobileNav
        open={mobileNavOpen}
        onOpenChange={setMobileNavOpen}
        profile={profile}
        unreadCount={unreadCount}
      />

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          profile={profile}
          email={email}
          initialNotifications={initialNotifications}
          unreadCount={unreadCount}
          onUnreadCountChange={setUnreadCount}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />
        <main id="main-content" className="flex-1 px-4 py-4 sm:px-6 sm:py-5 lg:px-7">
          <div className="mx-auto w-full max-w-[1480px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
