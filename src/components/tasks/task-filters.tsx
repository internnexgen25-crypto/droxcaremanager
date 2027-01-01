"use client";

import * as React from "react";
import { CalendarDays, FilterX, Kanban, List, Search } from "lucide-react";
import {
  type TaskDateFilter,
  type TaskFilterState,
  type TaskScope,
  type TaskSortKey,
} from "@/lib/task-filters";
import { cn, PRIORITY_META, STATUS_META } from "@/lib/utils";
import type { Department, Profile, Project, TaskPriority, TaskStatus } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";

export type TaskViewMode = "list" | "kanban" | "calendar";

interface TaskFiltersProps {
  view: TaskViewMode;
  onViewChange: (view: TaskViewMode) => void;
  filters: TaskFilterState;
  searchInput: string;
  onSearchInputChange: (val: string) => void;
  onUpdateFilter: <K extends keyof TaskFilterState>(key: K, value: TaskFilterState[K]) => void;
  onResetFilters: () => void;
  scopeCounts: Record<TaskScope, number>;
  projects: Pick<Project, "id" | "code" | "name">[];
  departments: Pick<Department, "id" | "name">[];
  teamMembers: Pick<Profile, "id" | "full_name">[];
}

export function TaskFilters({
  view,
  onViewChange,
  filters,
  searchInput,
  onSearchInputChange,
  onUpdateFilter,
  onResetFilters,
  scopeCounts,
  projects,
  departments,
  teamMembers,
}: TaskFiltersProps) {
  const activeFilterCount = [
    filters.query.trim().length > 0,
    filters.status !== "all",
    filters.priority !== "all",
    filters.assigneeId !== "all",
    filters.departmentId !== "all",
    filters.projectId !== "all",
    filters.dateFilter !== "all",
  ].filter(Boolean).length;

  const scopes: { key: TaskScope; label: string }[] = [
    { key: "all", label: "All Tasks" },
    { key: "assigned_to_me", label: "My Tasks" },
    { key: "assigned_by_me", label: "Assigned by Me" },
  ];

  const views: { key: TaskViewMode; label: string; icon: React.ReactNode }[] = [
    { key: "list", label: "List", icon: <List className="h-3.5 w-3.5" aria-hidden="true" /> },
    { key: "kanban", label: "Kanban", icon: <Kanban className="h-3.5 w-3.5" aria-hidden="true" /> },
    { key: "calendar", label: "Calendar", icon: <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> },
  ];

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-3.5 shadow-[0_1px_2px_rgba(32,33,43,0.03)] sm:p-4">
      {/* Top Bar: Ownership Scope Switcher + Search + Sort + View Selector */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Task ownership views"
            className="inline-flex overflow-x-auto rounded-[10px] border border-border bg-muted/45 p-0.5"
          >
            {scopes.map((s) => {
              const active = filters.scope === s.key;
              return (
                <button
                  key={s.key}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => onUpdateFilter("scope", s.key)}
                  className={cn(
                    "flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                    active
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <span>{s.label}</span>
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[10px] tabular-nums",
                      active
                        ? "bg-[#FFF3ED] text-[#C85420] dark:bg-[#F47B45]/20 dark:text-[#FAB798]"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {scopeCounts[s.key]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Quick Triage Status Chips */}
          <div className="hidden flex-wrap items-center gap-1 sm:flex">
            {(
              [
                { key: "pending", label: "Pending" },
                { key: "in_progress", label: "In Progress" },
                { key: "completed", label: "Completed" },
              ] as const
            ).map((chip) => {
              const active = filters.status === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() =>
                    onUpdateFilter("status", active ? "all" : chip.key)
                  }
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors",
                    active
                      ? "border-[#6965C9] bg-[#F1F0FB] text-[#5551B3] dark:bg-[#6965C9]/20 dark:text-[#CFCDF5]"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  )}
                >
                  {chip.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() =>
                onUpdateFilter(
                  "dateFilter",
                  filters.dateFilter === "overdue" ? "all" : "overdue"
                )
              }
              className={cn(
                "rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors",
                filters.dateFilter === "overdue"
                  ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                  : "border-border bg-background text-muted-foreground hover:text-foreground"
              )}
            >
              Overdue
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56 sm:flex-initial">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchInput}
              onChange={(e) => onSearchInputChange(e.target.value)}
              placeholder="Search code, title, assignee..."
              aria-label="Search tasks"
              className="h-8 pl-8 text-xs"
            />
          </div>

          <SelectField
            value={filters.sort}
            onChange={(e) => onUpdateFilter("sort", e.target.value as TaskSortKey)}
            aria-label="Sort tasks"
            className="h-8 w-36 text-xs"
          >
            <option value="deadline_asc">Sort: Deadline</option>
            <option value="priority_desc">Sort: Priority</option>
            <option value="created_desc">Sort: Newest</option>
            <option value="updated_desc">Sort: Updated</option>
            <option value="title_asc">Sort: Title (A–Z)</option>
          </SelectField>

          {/* Segmented View Selector */}
          <div
            role="group"
            aria-label="Task view mode"
            className="inline-flex rounded-[10px] border border-border bg-muted/45 p-0.5"
          >
            {views.map((v) => {
              const active = view === v.key;
              return (
                <button
                  key={v.key}
                  type="button"
                  onClick={() => onViewChange(v.key)}
                  aria-pressed={active}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                    active
                      ? "bg-[#20212B] text-white shadow-sm dark:bg-[#F47B45]"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {v.icon}
                  <span>{v.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Attribute Filters Row */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <SelectField
          value={filters.status}
          onChange={(e) => onUpdateFilter("status", e.target.value)}
          aria-label="Filter by status"
          className="h-8 text-xs"
        >
          <option value="all">All Statuses</option>
          {(Object.keys(STATUS_META) as TaskStatus[]).map((key) => (
            <option key={key} value={key}>
              {STATUS_META[key].label}
            </option>
          ))}
        </SelectField>

        <SelectField
          value={filters.priority}
          onChange={(e) => onUpdateFilter("priority", e.target.value)}
          aria-label="Filter by priority"
          className="h-8 text-xs"
        >
          <option value="all">All Priorities</option>
          {(Object.keys(PRIORITY_META) as TaskPriority[]).map((key) => (
            <option key={key} value={key}>
              {PRIORITY_META[key].label}
            </option>
          ))}
        </SelectField>

        <SelectField
          value={filters.assigneeId}
          onChange={(e) => onUpdateFilter("assigneeId", e.target.value)}
          aria-label="Filter by employee"
          className="h-8 text-xs"
        >
          <option value="all">All Employees</option>
          <option value="unassigned">Unassigned</option>
          {teamMembers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.full_name}
            </option>
          ))}
        </SelectField>

        <SelectField
          value={filters.departmentId}
          onChange={(e) => onUpdateFilter("departmentId", e.target.value)}
          aria-label="Filter by department"
          className="h-8 text-xs"
        >
          <option value="all">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </SelectField>

        <SelectField
          value={filters.projectId}
          onChange={(e) => onUpdateFilter("projectId", e.target.value)}
          aria-label="Filter by project"
          className="h-8 text-xs"
        >
          <option value="all">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} — {p.name}
            </option>
          ))}
        </SelectField>

        <SelectField
          value={filters.dateFilter}
          onChange={(e) => onUpdateFilter("dateFilter", e.target.value as TaskDateFilter)}
          aria-label="Filter by deadline window"
          className="h-8 text-xs"
        >
          <option value="all">Any Deadline</option>
          <option value="overdue">Overdue Only</option>
          <option value="due_today">Due Today (IST)</option>
          <option value="next_7_days">Next 7 Days</option>
          <option value="no_deadline">No Deadline</option>
        </SelectField>
      </div>

      {activeFilterCount > 0 && (
        <div className="flex items-center justify-between border-t border-border pt-2.5 text-xs">
          <span className="text-muted-foreground">
            {activeFilterCount} filter{activeFilterCount === 1 ? "" : "s"} active across{" "}
            <strong className="font-medium text-foreground capitalize">{view}</strong> view
          </span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={onResetFilters}
            className="text-muted-foreground hover:text-foreground"
          >
            <FilterX className="h-3.5 w-3.5" />
            Clear all filters
          </Button>
        </div>
      )}
    </div>
  );
}
