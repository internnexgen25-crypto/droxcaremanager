"use client";

import * as React from "react";
import { FilterX, Search } from "lucide-react";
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

interface TaskFiltersProps {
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
    { key: "assigned_to_me", label: "Assigned to Me" },
    { key: "assigned_by_me", label: "Assigned by Me" },
  ];

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-3.5 sm:p-4">
      {/* Scope Switcher + Search + Sort */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Task ownership views"
          className="inline-flex w-full overflow-x-auto rounded-lg border border-border bg-muted/40 p-1 sm:w-auto"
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
                  "flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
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
                      ? "bg-[#FFF2EA] text-[#C94500] dark:bg-[#FF5800]/20 dark:text-[#FFAC80]"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {scopeCounts[s.key]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-1 flex-col gap-2 sm:flex-row lg:max-w-lg">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchInput}
              onChange={(e) => onSearchInputChange(e.target.value)}
              placeholder="Search code, title, assignee, project..."
              aria-label="Search tasks"
              className="h-9 pl-8 text-xs"
            />
          </div>
          <SelectField
            value={filters.sort}
            onChange={(e) => onUpdateFilter("sort", e.target.value as TaskSortKey)}
            aria-label="Sort tasks"
            className="h-9 text-xs sm:w-44"
          >
            <option value="deadline_asc">Sort: Deadline</option>
            <option value="priority_desc">Sort: Priority</option>
            <option value="created_desc">Sort: Newest Created</option>
            <option value="updated_desc">Sort: Recently Updated</option>
            <option value="title_asc">Sort: Title (A–Z)</option>
          </SelectField>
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
            {activeFilterCount} filter{activeFilterCount === 1 ? "" : "s"} active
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
