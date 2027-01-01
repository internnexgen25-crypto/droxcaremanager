"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import {
  ArrowRight,
  Bell,
  Check,
  ChevronRight,
  LayoutGrid,
  ListTodo,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { canPerform } from "@/lib/auth/permissions";
import { APP_MODULES, getModuleByPath } from "@/lib/navigation";
import { formatIST } from "@/lib/timezone";
import { cn, hasMinRole, ROLE_META } from "@/lib/utils";
import type { NotificationItem, Profile } from "@/types/database";
import { DroxcareLogo } from "@/components/brand/droxcare-logo";
import { ModuleIcon } from "@/components/layout/module-icon";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface TopbarProps {
  profile: Profile;
  email: string;
  initialNotifications: NotificationItem[];
  unreadCount: number;
  onUnreadCountChange: (count: number) => void;
  onOpenMobileNav?: () => void;
}

function BreadcrumbTrail({ pathname }: { pathname: string }) {
  const searchParams = useSearchParams();
  const scope = searchParams.get("scope");
  const currentModule = getModuleByPath(pathname);
  const segments = pathname.split("/").filter(Boolean);
  const isWorkspaceRoot = currentModule?.id === "workspace";
  const isDetailView = !isWorkspaceRoot && segments.length > 1;

  let activeLabel = currentModule?.label;
  if (pathname === "/tasks" && scope === "assigned_by_me") activeLabel = "All Tasks · Assigned by Me";
  if (pathname === "/tasks" && scope === "assigned_to_me") activeLabel = "All Tasks · Assigned to Me";

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex items-center gap-1.5 text-xs">
        <li>
          <Link
            href="/workspace"
            className={cn(
              "inline-flex items-center gap-1 font-medium transition-colors",
              isWorkspaceRoot
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Workspace</span>
          </Link>
        </li>

        {currentModule && !isWorkspaceRoot && (
          <>
            {currentModule.sectionTitle && (
              <span className="hidden items-center gap-1.5 text-muted-foreground sm:inline-flex">
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50" />
                <Link href="/workspace" className="truncate transition-colors hover:text-foreground">
                  {currentModule.sectionTitle}
                </Link>
              </span>
            )}
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50" />
            <li className="min-w-0">
              <Link
                href={currentModule.href}
                className={cn(
                  "block truncate font-medium transition-colors",
                  isDetailView
                    ? "text-muted-foreground hover:text-foreground"
                    : "text-foreground"
                )}
              >
                {activeLabel}
              </Link>
            </li>
          </>
        )}

        {isDetailView && (
          <>
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50" />
            <li className="truncate font-medium text-foreground">Details</li>
          </>
        )}
      </ol>
    </nav>
  );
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
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [notifications, setNotifications] = React.useState<NotificationItem[]>(
    initialNotifications
  );
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);
  const [commandOpen, setCommandOpen] = React.useState(false);
  const [commandQuery, setCommandQuery] = React.useState("");
  const [paletteTasks, setPaletteTasks] = React.useState<
    { id: string; task_code: string; title: string; status: string }[]
  >([]);
  const [paletteEmployees, setPaletteEmployees] = React.useState<
    { id: string; full_name: string; email: string; designation: string | null }[]
  >([]);
  const [paletteLoading, setPaletteLoading] = React.useState(false);
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const [markingAll, setMarkingAll] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    if (!commandOpen) return;
    setSelectedIndex(0);

    const supabase = createClient();
    if (!supabase) return;

    let cancelled = false;
    setPaletteLoading(true);
    Promise.all([
      supabase
        .from("tasks")
        .select("id, task_code, title, status")
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .limit(30),
      supabase
        .from("profiles")
        .select("id, full_name, email, designation")
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("full_name", { ascending: true })
        .limit(40),
    ])
      .then(([tRes, eRes]) => {
        if (cancelled) return;
        if (tRes.data) setPaletteTasks(tRes.data as typeof paletteTasks);
        if (eRes.data) setPaletteEmployees(eRes.data as typeof paletteEmployees);
      })
      .finally(() => {
        if (!cancelled) setPaletteLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [commandOpen]);

  React.useEffect(() => {
    setNotifications(initialNotifications);
  }, [initialNotifications]);

  React.useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if (
        event.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        document.activeElement?.tagName !== "SELECT"
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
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
    if (!q) return permittedModules.slice(0, 6);
    return permittedModules
      .filter((m) =>
        `${m.label} ${m.description} ${m.sectionTitle ?? ""}`.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [permittedModules, commandQuery]);

  const filteredCommandTasks = React.useMemo(() => {
    const q = commandQuery.trim().toLowerCase();
    if (!q) return paletteTasks.slice(0, 4);
    return paletteTasks
      .filter((t) => `${t.task_code} ${t.title} ${t.status}`.toLowerCase().includes(q))
      .slice(0, 5);
  }, [paletteTasks, commandQuery]);

  const filteredCommandEmployees = React.useMemo(() => {
    const q = commandQuery.trim().toLowerCase();
    if (!q) return [];
    return paletteEmployees
      .filter((e) =>
        `${e.full_name} ${e.email} ${e.designation ?? ""}`.toLowerCase().includes(q)
      )
      .slice(0, 4);
  }, [paletteEmployees, commandQuery]);

  const roleMeta = ROLE_META[profile.role];
  const canCreateTasks = canPerform(profile.role, "create_tasks");

  function triggerQuickCreateTask() {
    if (pathname === "/workspace" || pathname === "/tasks") {
      window.dispatchEvent(new CustomEvent("droxcare:open-create-task"));
    } else {
      router.push("/tasks?new=1");
    }
  }

  type PaletteEntry = {
    key: string;
    category: "Actions" | "Tasks" | "Employees" | "Navigation";
    title: string;
    subtitle?: string;
    icon: React.ReactNode;
    onSelect: () => void;
  };

  const paletteEntries = React.useMemo<PaletteEntry[]>(() => {
    const entries: PaletteEntry[] = [];
    const trimmed = commandQuery.trim();

    if (canCreateTasks && !trimmed) {
      entries.push({
        key: "act-create-task",
        category: "Actions",
        title: "Create / Assign New Task",
        subtitle: "Open Quick Assign modal",
        icon: <Plus className="h-3.5 w-3.5 text-[#F47B45]" />,
        onSelect: () => triggerQuickCreateTask(),
      });
    }

    if (trimmed) {
      entries.push({
        key: "act-search-tasks",
        category: "Actions",
        title: `Search tasks for "${trimmed}"`,
        subtitle: "Open All Tasks filtered results",
        icon: <Search className="h-3.5 w-3.5 text-[#F47B45]" />,
        onSelect: () => router.push(`/tasks?q=${encodeURIComponent(trimmed)}`),
      });
    }

    for (const t of filteredCommandTasks) {
      entries.push({
        key: `task-${t.id}`,
        category: "Tasks",
        title: `${t.task_code} · ${t.title}`,
        subtitle: t.status.replaceAll("_", " "),
        icon: <ListTodo className="h-3.5 w-3.5 text-[#6965C9]" />,
        onSelect: () => router.push(`/tasks/${t.id}`),
      });
    }

    for (const emp of filteredCommandEmployees) {
      entries.push({
        key: `emp-${emp.id}`,
        category: "Employees",
        title: emp.full_name,
        subtitle: emp.designation || emp.email,
        icon: <Users className="h-3.5 w-3.5 text-emerald-600" />,
        onSelect: () => router.push(`/tasks?q=${encodeURIComponent(emp.full_name)}`),
      });
    }

    for (const mod of filteredCommandModules) {
      entries.push({
        key: `mod-${mod.id}`,
        category: "Navigation",
        title: mod.label,
        subtitle: mod.description,
        icon: <ModuleIcon name={mod.icon} className="h-3.5 w-3.5" />,
        onSelect: () => router.push(mod.href),
      });
    }

    return entries;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    canCreateTasks,
    commandQuery,
    filteredCommandTasks,
    filteredCommandEmployees,
    filteredCommandModules,
    pathname,
  ]);

  React.useEffect(() => {
    setSelectedIndex(0);
  }, [commandQuery]);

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
    <header className="glass-panel sticky top-0 z-30 border-b border-border">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Left: Mobile Drawer Menu + Brand Logo (mobile) + Breadcrumbs */}
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          {onOpenMobileNav && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onOpenMobileNav}
              aria-label="Open navigation menu"
              className="shrink-0 text-muted-foreground hover:text-foreground md:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}

          <Link
            href="/workspace"
            aria-label="Draxcare Workspace Home"
            className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
          >
            <DroxcareLogo />
          </Link>

          <span className="hidden h-5 w-px bg-border sm:inline-block md:hidden" aria-hidden="true" />

          <div className="hidden min-w-0 sm:block">
            <React.Suspense
              fallback={<span className="text-xs font-medium text-foreground">Workspace</span>}
            >
              <BreadcrumbTrail pathname={pathname} />
            </React.Suspense>
          </div>
        </div>

        {/* Right: Global Search, Compact Create Task CTA, Notifications, Theme Switcher, Profile */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <form
            onSubmit={handleSearchSubmit}
            role="search"
            className="relative hidden md:block md:w-56 lg:w-64"
          >
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search tasks or Ctrl+K..."
              aria-label="Global task search"
              className="h-8 rounded-lg border-border bg-muted/40 pl-8 pr-12 text-xs"
            />
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              title="Open quick switcher (Ctrl+K)"
              className="absolute right-1.5 top-1/2 hidden -translate-y-1/2 items-center rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
            >
              Ctrl+K
            </button>
          </form>

          {/* Mobile Search Icon */}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Search or jump to page"
            className="md:hidden"
            onClick={() => setCommandOpen(true)}
          >
            <Search className="h-4 w-4" />
          </Button>

          {/* Compact Primary Task Action */}
          {canCreateTasks && (
            <>
              <Button
                type="button"
                size="sm"
                onClick={triggerQuickCreateTask}
                className="hidden h-8 px-3 text-xs sm:inline-flex"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New Task
              </Button>
              <Button
                type="button"
                size="icon"
                onClick={triggerQuickCreateTask}
                aria-label="Create / Assign Task"
                className="h-8 w-8 sm:hidden"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </Button>
            </>
          )}

          {/* Notifications Popover */}
          <Popover open={notificationsOpen} onOpenChange={setNotificationsOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
                className="relative"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#F47B45] ring-2 ring-background" />
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[340px] max-w-[calc(100vw-2rem)] p-0">
              <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-foreground">Notifications</p>
                  <p className="text-[11px] text-muted-foreground">
                    {unreadCount > 0
                      ? `${unreadCount} unread update${unreadCount === 1 ? "" : "s"}`
                      : "All caught up"}
                  </p>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    disabled={markingAll}
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#F47B45] hover:bg-muted disabled:opacity-50"
                  >
                    <Check className="h-3 w-3" aria-hidden="true" />
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-72 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <Bell className="mx-auto h-5 w-5 text-muted-foreground/60" aria-hidden="true" />
                    <p className="mt-2 text-xs font-medium text-foreground">
                      No notifications yet
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Task updates, follow-ups, and mentions appear here.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-border/70">
                    {notifications.map((item) => (
                      <li
                        key={item.id}
                        className={cn(
                          "px-4 py-2.5 transition-colors hover:bg-muted/50",
                          !item.is_read && "bg-[#FFF3ED]/55 dark:bg-[#F47B45]/10"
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
                            <p className="text-xs font-medium text-foreground">
                              {item.title}
                            </p>
                            {!item.is_read && (
                              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F47B45]" />
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                            {item.message}
                          </p>
                          <p className="mt-1 text-[10px] text-muted-foreground/80">
                            {formatIST(item.created_at)}
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="border-t border-border px-4 py-2 text-center">
                <Link
                  href="/notifications"
                  onClick={() => setNotificationsOpen(false)}
                  className="text-xs font-medium text-[#F47B45] hover:underline"
                >
                  View all notifications
                </Link>
              </div>
            </PopoverContent>
          </Popover>

          {/* Theme Switcher (Light / Dark / System) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Theme mode"
                title="Theme (Light / Dark / System)"
              >
                {mounted && theme === "system" ? (
                  <Monitor className="h-4 w-4" aria-hidden="true" />
                ) : mounted && resolvedTheme === "dark" ? (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuLabel className="text-[11px] text-muted-foreground">
                Theme
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setTheme("light")}>
                <Sun className="h-3.5 w-3.5" />
                <span className="flex-1">Light</span>
                {mounted && theme === "light" && <Check className="h-3.5 w-3.5 text-[#F47B45]" />}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setTheme("dark")}>
                <Moon className="h-3.5 w-3.5" />
                <span className="flex-1">Dark</span>
                {mounted && theme === "dark" && <Check className="h-3.5 w-3.5 text-[#F47B45]" />}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setTheme("system")}>
                <Monitor className="h-3.5 w-3.5" />
                <span className="flex-1">System</span>
                {mounted && theme === "system" && <Check className="h-3.5 w-3.5 text-[#F47B45]" />}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Profile Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Account menu"
                className="flex items-center gap-2 rounded-lg border border-transparent px-1.5 py-1 text-left transition-colors hover:border-border hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <UserAvatar
                  name={profile.full_name}
                  avatarUrl={profile.avatar_url}
                  size="sm"
                />
                <span className="hidden min-w-0 flex-col lg:flex">
                  <span className="max-w-[120px] truncate text-xs font-medium leading-tight text-foreground">
                    {profile.full_name}
                  </span>
                  <span className="max-w-[120px] truncate text-[10px] leading-tight text-muted-foreground">
                    {profile.designation || roleMeta.label}
                  </span>
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col space-y-1">
                  <p className="truncate text-xs font-semibold text-foreground">
                    {profile.full_name}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">{email}</p>
                  <span
                    className={cn(
                      "mt-1 inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[10px] font-medium",
                      roleMeta.badgeClass
                    )}
                  >
                    {roleMeta.label}
                  </span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/workspace">
                  <LayoutGrid className="text-muted-foreground" aria-hidden="true" />
                  Workspace Hub
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/my-workspace">
                  <UserCheck className="text-muted-foreground" aria-hidden="true" />
                  Personal Tasks &amp; Profile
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
                  Settings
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
      </div>

      {/* Enhanced Categorized Command Palette (Ctrl+K / Cmd+K) */}
      <Dialog open={commandOpen} onOpenChange={setCommandOpen}>
        <DialogContent className="max-w-xl gap-0 overflow-hidden p-0">
          <DialogHeader className="sr-only">
            <DialogTitle>Command Palette &amp; Quick Search</DialogTitle>
            <DialogDescription>
              Search tasks, employees, quick actions, and modules.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              autoFocus
              value={commandQuery}
              onChange={(e) => setCommandQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setSelectedIndex((prev) =>
                    paletteEntries.length === 0 ? 0 : (prev + 1) % paletteEntries.length
                  );
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setSelectedIndex((prev) =>
                    paletteEntries.length === 0
                      ? 0
                      : (prev - 1 + paletteEntries.length) % paletteEntries.length
                  );
                } else if (e.key === "Enter" && paletteEntries[selectedIndex]) {
                  e.preventDefault();
                  paletteEntries[selectedIndex].onSelect();
                  setCommandOpen(false);
                  setCommandQuery("");
                }
              }}
              placeholder="Search tasks, employees, actions, or jump to module..."
              className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            <span className="hidden rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
              ESC
            </span>
          </div>

          <div className="max-h-96 space-y-2 overflow-y-auto p-2.5">
            {paletteLoading && paletteEntries.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Loading workspace items...
              </p>
            ) : paletteEntries.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No tasks, employees, or modules match &ldquo;{commandQuery}&rdquo;.
              </p>
            ) : (
              (["Actions", "Tasks", "Employees", "Navigation"] as const).map((cat) => {
                const group = paletteEntries.filter((e) => e.category === cat);
                if (group.length === 0) return null;

                return (
                  <div key={cat} className="space-y-0.5">
                    <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {cat}
                    </p>
                    {group.map((entry) => {
                      const idx = paletteEntries.indexOf(entry);
                      const isSelected = idx === selectedIndex;
                      return (
                        <button
                          key={entry.key}
                          type="button"
                          onMouseEnter={() => setSelectedIndex(idx)}
                          onClick={() => {
                            entry.onSelect();
                            setCommandOpen(false);
                            setCommandQuery("");
                          }}
                          className={cn(
                            "flex w-full items-center justify-between rounded-[10px] px-3 py-2 text-left transition-colors",
                            isSelected ? "bg-muted text-foreground" : "hover:bg-muted/60"
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground">
                              {entry.icon}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-foreground">
                                {entry.title}
                              </p>
                              {entry.subtitle && (
                                <p className="truncate text-[11px] capitalize text-muted-foreground">
                                  {entry.subtitle}
                                </p>
                              )}
                            </div>
                          </div>
                          <ArrowRight
                            className={cn(
                              "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-opacity",
                              isSelected ? "opacity-100" : "opacity-40"
                            )}
                          />
                        </button>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
          <div className="flex items-center justify-between border-t border-border bg-muted/30 px-4 py-2 text-[10px] text-muted-foreground">
            <span>Use ↑ ↓ arrows to navigate · Enter to open</span>
            <span>Ctrl+K</span>
          </div>
        </DialogContent>
      </Dialog>
    </header>
  );
}
