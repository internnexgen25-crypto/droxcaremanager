"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useAccentTheme } from "@/components/providers/accent-theme-provider";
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
  const { preset } = useAccentTheme();
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const [unreadCount, setUnreadCount] = React.useState(initialUnreadCount);
  const [navigatingPulse, setNavigatingPulse] = React.useState(false);

  React.useEffect(() => {
    setUnreadCount(initialUnreadCount);
  }, [initialUnreadCount]);

  React.useEffect(() => {
    setNavigatingPulse(true);
    const t = setTimeout(() => setNavigatingPulse(false), 380);
    return () => clearTimeout(t);
  }, [pathname]);

  return (
    <div className="enterprise-canvas-bg relative flex min-h-screen w-full bg-background text-foreground">
      {/* Keyboard accessibility skip link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-card focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-foreground focus:shadow-elevated focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>

      {/* Route transition progress beam */}
      <AnimatePresence>
        {navigatingPulse && (
          <motion.div
            key={pathname}
            initial={{ scaleX: 0, opacity: 0.9 }}
            animate={{ scaleX: 1, opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2.5px] origin-left"
            style={{ background: preset.gradient }}
          />
        )}
      </AnimatePresence>

      {/* Desktop sidebar */}
      <div className="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:shrink-0">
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
        <main id="main-content" className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
