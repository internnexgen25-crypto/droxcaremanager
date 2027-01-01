"use client";

import * as React from "react";
import Link from "next/link";
import { Calendar, FolderKanban, Kanban, ListTodo, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface DashboardHeroProps {
  firstName: string;
  roleLabel: string;
  roleBadgeClass: string;
  departmentName?: string | null;
  dateLabel: string;
  scopeDescription: string;
  completionRate: number;
  totalTasks: number;
  openTasksCount: number;
  dueTodayCount: number;
  overdueCount: number;
  assignedTodayCount: number;
  canCreateTasks: boolean;
  canCreateProjects: boolean;
}

function getIstGreeting(): string {
  try {
    const hourStr = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      hour12: false,
    }).format(new Date());
    const h = Number(hourStr);
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  } catch {
    return "Welcome back";
  }
}

export function DashboardHero({
  firstName,
  roleLabel,
  roleBadgeClass,
  departmentName,
  dateLabel,
  scopeDescription,
  completionRate,
  totalTasks,
  openTasksCount,
  dueTodayCount,
  overdueCount,
  assignedTodayCount,
  canCreateTasks,
  canCreateProjects,
}: DashboardHeroProps) {
  const [greeting, setGreeting] = React.useState("Welcome back");

  React.useEffect(() => {
    setGreeting(getIstGreeting());
  }, []);

  return (
    <section
      aria-label="Workspace overview header"
      className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
              {greeting}, {firstName}
            </h1>
            <span
              className={cn(
                "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium",
                roleBadgeClass
              )}
            >
              {roleLabel}
            </span>
            {departmentName && (
              <Badge variant="secondary" className="text-[11px]">
                {departmentName}
              </Badge>
            )}
          </div>

          <p className="text-xs text-muted-foreground sm:text-[13px]">
            {dateLabel} (IST) · {scopeDescription}
          </p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs">
            <span className="font-medium text-foreground tabular-nums">
              {openTasksCount} open tasks
            </span>
            <span className="text-muted-foreground tabular-nums">
              {assignedTodayCount} assigned today
            </span>
            <span
              className={cn(
                "tabular-nums",
                dueTodayCount > 0 ? "font-medium text-[#FF5800]" : "text-muted-foreground"
              )}
            >
              {dueTodayCount} due today
            </span>
            {overdueCount > 0 && (
              <Link
                href="/deadlines"
                className="font-medium text-rose-600 hover:underline dark:text-rose-400 tabular-nums"
              >
                {overdueCount} overdue
              </Link>
            )}
            <span className="text-muted-foreground tabular-nums">
              {completionRate}% completion ({totalTasks} total)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" asChild>
            <Link href="/tasks?scope=assigned_to_me">
              <ListTodo className="h-3.5 w-3.5" />
              My Tasks
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/kanban">
              <Kanban className="h-3.5 w-3.5" />
              Kanban
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild className="hidden sm:inline-flex">
            <Link href="/calendar">
              <Calendar className="h-3.5 w-3.5" />
              Calendar
            </Link>
          </Button>
          {canCreateProjects && (
            <Button variant="outline" size="sm" asChild className="hidden sm:inline-flex">
              <Link href="/projects/new">
                <FolderKanban className="h-3.5 w-3.5" />
                New Project
              </Link>
            </Button>
          )}
          {canCreateTasks && (
            <Button size="sm" asChild>
              <Link href="/tasks?new=1">
                <Plus className="h-3.5 w-3.5" />
                Create / Assign Task
              </Link>
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
