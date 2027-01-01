"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  ArrowRight,
  Bell,
  Check,
  ChevronRight,
  Command,
  FolderPlus,
  Home,
  LogOut,
  Menu,
  Moon,
  Palette,
  Plus,
  Search,
  Settings,
  Sun,
  User,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { ACCENT_THEMES, useAccentTheme } from "@/components/providers/accent-theme-provider";
import { createClient } from "@/lib/supabase/client";
import { canPerform } from "@/lib/auth/permissions";
import { APP_MODULES, getModuleByPath } from "@/lib/navigation";
import { formatIST } from "@/lib/timezone";
import { cn, getInitials, hasMinRole, ROLE_META } from "@/lib/utils";
import type { NotificationItem, Profile } from "@/types/database";
import { NotificationItemMotion } from "@/components/motion/motion-primitives";
import { ModuleIcon } from "@/components/layout/module-icon";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface TopbarProps {
  profile: Profile;
  email: string;
  initialNotifications: NotificationItem[];
  unreadCount: number;
  onUnreadCountChange: (count: number) => void;
  onOpenMobileNav: () => void;
}

export function Topbar({
  profile,
  email,
  initialNotifications,
  unreadCount,
  onUnreadCountChange,
  onOpenMobileNav,
}: TopbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const { accent, preset, setAccent } = useAccentTheme();
  const [mounted, setMounted] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [notifications, setNotifications] = React.useState<NotificationItem[]>(
    initialNotifications
  );
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);
  const [commandOpen, setCommandOpen] = React.useState(false);
  const [commandQuery, setCommandQuery] = React.useState("");
  const [markingAll, setMarkingAll] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    setNotifications(initialNotifications);
  }, [initialNotifications]);

  React.useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const permittedModules = React.useMemo(
    () =>
      APP_MODULES.filter(
        (m) => !m.minRole || hasMinRole(profile.role, m.minRole)
      ),
    [profile.role]
  );

  const filteredCommandModules = React.useMemo(() => {
    const q = commandQuery.trim().toLowerCase();
    if (!q) return permittedModules.slice(0, 8);
    return permittedModules.filter((m) =>
      `${m.label} ${m.description} ${m.group}`.toLowerCase().includes(q)
    );
  }, [permittedModules, commandQuery]);

  const currentModule = getModuleByPath(pathname);
  const roleMeta = ROLE_META[profile.role];
  const segments = pathname.split("/").filter(Boolean);
  const isDetailView = segments.length > 1;
  const canCreateTasks = canPerform(profile.role, "create_tasks");
  const canManageMeetings = canPerform(profile.role, "manage_meetings");
  const canManageProjects = canPerform(profile.role, "manage_projects");

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      router.push("/tasks");
      return;
    }
    router.push(`/tasks?q=${encodeURIComponent(trimmed)}`);
  }

  async function handleMarkAsRead(notificationId: string) {
    const supabase = createClient();
    if (!supabase) return;

    const target = notifications.find((n) => n.id === notificationId);
    if (!target || target.is_read) return;

    const readAt = new Date().toISOString();
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true, read_at: readAt })
      .eq("id", notificationId)
      .eq("recipient_id", profile.id);

    if (error) {
      toast.error("Unable to mark notification as read.");
      return;
    }

    setNotifications((prev) =>
      prev.map((item) =>
        item.id === notificationId
          ? { ...item, is_read: true, read_at: readAt }
          : item
      )
    );
    onUnreadCountChange(Math.max(0, unreadCount - 1));
  }

  async function handleMarkAllRead() {
    const supabase = createClient();
    if (!supabase || unreadCount === 0) return;

    setMarkingAll(true);
    const readAt = new Date().toISOString();
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true, read_at: readAt })
      .eq("recipient_id", profile.id)
      .eq("is_read", false);

    setMarkingAll(false);

    if (error) {
      toast.error("Unable to mark notifications as read.");
      return;
    }

    setNotifications((prev) =>
      prev.map((item) => ({ ...item, is_read: true, read_at: item.read_at ?? readAt }))
    );
    onUnreadCountChange(0);
    toast.success("All notifications marked as read.");
  }

  async function handleSignOut() {
    const supabase = createClient();
    setSigningOut(true);
    if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setSigningOut(false);
        toast.error("Failed to sign out. Please try again.");
        return;
      }
    }
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="glass-panel sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border/80 px-4 sm:px-6">
      {/* Left: Mobile drawer + Breadcrumbs */}
      <div className="flex min-w-0 items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disableMotion
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </Button>

        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex items-center gap-1.5 text-xs">
            <li>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <Home className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Droxcare</span>
              </Link>
            </li>
            {currentModule && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60" />
                <li>
                  <Link
                    href={currentModule.href}
                    className={cn(
                      "truncate font-semibold transition-colors",
                      isDetailView
                        ? "text-muted-foreground hover:text-foreground"
                        : "text-foreground"
                    )}
                  >
                    {currentModule.label}
                  </Link>
                </li>
              </>
            )}
            {isDetailView && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60" />
                <li className="truncate font-semibold text-foreground">
                  Intelligence View
                </li>
              </>
            )}
          </ol>
          {currentModule && (
            <p className="hidden truncate text-[11px] text-muted-foreground lg:block">
              {currentModule.description}
            </p>
          )}
        </nav>
      </div>

      {/* Right: Search, Quick Create, Notifications, Accent Theme, Dark/Light, Profile */}
      <div className="flex items-center gap-1.5 sm:gap-2.5">
        <form
          onSubmit={handleSearchSubmit}
          role="search"
          className="relative hidden md:block md:w-56 lg:w-64"
        >
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search or press Ctrl+K..."
            aria-label="Global search"
            className="h-9 rounded-xl border-border/80 bg-card/80 pl-9 pr-14 text-xs shadow-sm"
          />
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            title="Open Command Palette (Ctrl+K)"
            className="absolute right-1.5 top-1/2 hidden -translate-y-1/2 items-center gap-0.5 rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground transition-colors hover:border-blue-500/40 hover:text-foreground sm:inline-flex"
          >
            <Command className="h-2.5 w-2.5" />K
          </button>
        </form>

        {/* Quick Actions Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="sm"
              className="hidden h-9 gap-1.5 rounded-xl px-3 text-xs font-semibold text-white shadow-sm sm:inline-flex"
              style={{ background: preset.gradient }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Quick Action</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Quick Workspace Actions
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {canCreateTasks && (
              <DropdownMenuItem asChild>
                <Link href="/tasks">
                  <Plus className="text-blue-500" />
                  Create New Task
                </Link>
              </DropdownMenuItem>
            )}
            {canManageProjects && (
              <DropdownMenuItem asChild>
                <Link href="/projects/new">
                  <FolderPlus className="text-violet-500" />
                  New Project
                </Link>
              </DropdownMenuItem>
            )}
            {canManageMeetings && (
              <DropdownMenuItem asChild>
                <Link href="/meetings">
                  <Video className="text-teal-500" />
                  Schedule Meeting
                </Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem asChild>
              <Link href="/my-workspace">
                <User className="text-[#FF5800]" />
                Personal Task
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Notifications popover */}
        <Popover open={notificationsOpen} onOpenChange={setNotificationsOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disableMotion
              aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
              className="relative h-9 w-9 rounded-xl"
            >
              <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-[#FF5800] ring-2 ring-background" />
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-[340px] max-w-[calc(100vw-2rem)] p-0">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-foreground">Notifications</p>
                <p className="text-xs text-muted-foreground">
                  {unreadCount > 0
                    ? `${unreadCount} unread update${unreadCount === 1 ? "" : "s"}`
                    : "You're all caught up"}
                </p>
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={markingAll}
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#2563EB] transition-colors hover:bg-accent disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Mark all read
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <Bell className="mx-auto h-6 w-6 text-muted-foreground/60" aria-hidden="true" />
                  <p className="mt-2 text-sm font-medium text-foreground">
                    No notifications yet
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Task updates, follow-ups, and mentions will appear here.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-border/70">
                  {notifications.map((item) => (
                    <li key={item.id}>
                      <NotificationItemMotion
                        layoutKey={item.id}
                        className={cn(
                          "px-4 py-3 transition-colors hover:bg-muted/50",
                          !item.is_read && "bg-accent/40"
                        )}
                      >
                        <button
                          type="button"
                          onClick={async () => {
                            await handleMarkAsRead(item.id);
                            if (item.action_url) {
                              setNotificationsOpen(false);
                              router.push(item.action_url);
                            }
                          }}
                          className="w-full text-left"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-foreground">
                              {item.title}
                            </p>
                            {!item.is_read && (
                              <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#2563EB]" />
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                            {item.message}
                          </p>
                          <p className="mt-1.5 text-[11px] text-muted-foreground/80">
                            {formatIST(item.created_at)}
                          </p>
                        </button>
                      </NotificationItemMotion>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border-t border-border px-4 py-2.5 text-center">
              <Link
                href="/notifications"
                onClick={() => setNotificationsOpen(false)}
                className="text-xs font-semibold text-[#2563EB] hover:underline dark:text-sky-400"
              >
                View all notifications
              </Link>
            </div>
          </PopoverContent>
        </Popover>

        {/* Dashboard Color Theme Picker */}
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disableMotion
              aria-label="Customize dashboard colors"
              title="Dashboard accent theme"
              className="h-9 w-9 rounded-xl"
            >
              <Palette className="h-[18px] w-[18px]" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-3.5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-foreground">Dashboard Color Themes</p>
                <p className="text-[11px] text-muted-foreground">
                  10 luminous gradients &amp; accents.
                </p>
              </div>
              <span
                className="h-4 w-4 rounded-full shadow-sm"
                style={{ background: preset.gradient }}
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-1.5">
              {ACCENT_THEMES.map((t) => {
                const active = accent === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setAccent(t.id);
                      toast.success(`Theme switched to ${t.name}`);
                    }}
                    className={cn(
                      "flex items-center gap-2 rounded-xl border px-2 py-2 text-[11px] font-medium transition-all",
                      active
                        ? "border-foreground/35 bg-muted font-bold text-foreground shadow-sm"
                        : "border-border/50 text-muted-foreground hover:border-border hover:bg-muted/50 hover:text-foreground"
                    )}
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded-full shadow-sm"
                      style={{ background: t.gradient }}
                    />
                    <span className="flex-1 truncate text-left">{t.name}</span>
                    {active && <Check className="h-3 w-3 shrink-0 text-foreground" />}
                  </button>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>

        {/* Dark / Light Switcher */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disableMotion
          aria-label="Toggle color theme"
          className="h-9 w-9 rounded-xl"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
          {mounted && resolvedTheme === "dark" ? (
            <Sun className="h-[18px] w-[18px] text-amber-300" aria-hidden="true" />
          ) : (
            <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
          )}
        </Button>

        {/* Profile Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Open account menu"
              className="flex items-center gap-2 rounded-full border border-border/60 bg-card/60 p-1 pr-2.5 text-left transition-all hover:border-border hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Avatar className="h-7 w-7">
                {profile.avatar_url && (
                  <AvatarImage src={profile.avatar_url} alt={profile.full_name} />
                )}
                <AvatarFallback className="text-[11px]">{getInitials(profile.full_name)}</AvatarFallback>
              </Avatar>
              <span className="hidden min-w-0 flex-col sm:flex">
                <span className="max-w-[130px] truncate text-xs font-semibold leading-tight text-foreground">
                  {profile.full_name}
                </span>
                <span className="max-w-[130px] truncate text-[10px] leading-tight text-muted-foreground">
                  {profile.designation || roleMeta.label}
                </span>
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col space-y-1">
                <p className="truncate text-sm font-semibold text-foreground">
                  {profile.full_name}
                </p>
                <p className="truncate text-xs text-muted-foreground">{email}</p>
                <div className="pt-1">
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold",
                      roleMeta.badgeClass
                    )}
                  >
                    {roleMeta.label}
                  </span>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/my-workspace">
                <User className="text-muted-foreground" aria-hidden="true" />
                My Workspace &amp; Profile
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/notifications">
                <Bell className="text-muted-foreground" aria-hidden="true" />
                Notifications
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings">
                <Settings className="text-muted-foreground" aria-hidden="true" />
                Workspace Settings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={signingOut}
              onSelect={(event) => {
                event.preventDefault();
                void handleSignOut();
              }}
              className="text-rose-600 focus:bg-rose-50 focus:text-rose-700 dark:text-rose-400 dark:focus:bg-rose-950/40 dark:focus:text-rose-300"
            >
              <LogOut aria-hidden="true" />
              {signingOut ? "Signing out..." : "Sign out"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Command Palette Quick Jump (Ctrl+K / Cmd+K) */}
      <Dialog open={commandOpen} onOpenChange={setCommandOpen}>
        <DialogContent className="max-w-lg p-0 overflow-hidden gap-0">
          <DialogHeader className="sr-only">
            <DialogTitle>Command Palette</DialogTitle>
            <DialogDescription>Jump to any module or search tasks.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              autoFocus
              value={commandQuery}
              onChange={(e) => setCommandQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && filteredCommandModules.length > 0) {
                  e.preventDefault();
                  router.push(filteredCommandModules[0].href);
                  setCommandOpen(false);
                  setCommandQuery("");
                }
              }}
              placeholder="Jump to module or search tasks..."
              className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
          </div>
          <div className="max-h-80 overflow-y-auto p-2 space-y-1">
            {commandQuery.trim() && (
              <button
                type="button"
                onClick={() => {
                  router.push(`/tasks?q=${encodeURIComponent(commandQuery.trim())}`);
                  setCommandOpen(false);
                  setCommandQuery("");
                }}
                className="flex w-full items-center justify-between rounded-xl bg-accent/50 px-3 py-2 text-left text-xs font-semibold text-foreground transition-colors hover:bg-accent"
              >
                <span className="flex items-center gap-2">
                  <Search className="h-3.5 w-3.5 text-[#2563EB]" />
                  Search Tasks for &ldquo;{commandQuery.trim()}&rdquo;
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
            <p className="px-2.5 pt-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Workspace Modules
            </p>
            {filteredCommandModules.map((mod) => (
              <button
                key={mod.id}
                type="button"
                onClick={() => {
                  router.push(mod.href);
                  setCommandOpen(false);
                  setCommandQuery("");
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-muted/70"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                    <ModuleIcon name={mod.icon} className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-foreground">{mod.label}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{mod.description}</p>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </header>
  );
}
