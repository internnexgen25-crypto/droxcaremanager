"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import type { NotificationItem, Profile } from "@/types/database";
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
  const [unreadCount, setUnreadCount] = React.useState(initialUnreadCount);
  const [navigatingPulse, setNavigatingPulse] = React.useState(false);

  React.useEffect(() => {
    setUnreadCount(initialUnreadCount);
  }, [initialUnreadCount]);

  React.useEffect(() => {
    setNavigatingPulse(true);
    const t = setTimeout(() => setNavigatingPulse(false), 180);
    return () => clearTimeout(t);
  }, [pathname]);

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
          className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] bg-[#FF5800] opacity-85 transition-opacity"
        />
      )}

      <Topbar
        profile={profile}
        email={email}
        initialNotifications={initialNotifications}
        unreadCount={unreadCount}
        onUnreadCountChange={setUnreadCount}
      />

      <main id="main-content" className="flex-1 px-4 py-5 sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-[1440px]">{children}</div>
      </main>
    </div>
  );
}
