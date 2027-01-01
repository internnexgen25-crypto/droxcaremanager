"use client";

import * as React from "react";
import {
  AlertCircle,
  Building2,
  Check,
  Loader2,
  RefreshCw,
  Search,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { cn, getInitials, ROLE_META } from "@/lib/utils";
import type { EligibleEmployeeDTO } from "@/lib/validation/projects";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface EmployeeSelectorProps {
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  error?: string;
  disabled?: boolean;
  /** Optional fallback records for employees already assigned to an existing project (e.g., if deactivated later). */
  initialSelectedDetails?: EligibleEmployeeDTO[];
}

export function EmployeeSelector({
  selectedIds,
  onChange,
  error,
  disabled = false,
  initialSelectedDetails = [],
}: EmployeeSelectorProps) {
  const [employees, setEmployees] = React.useState<EligibleEmployeeDTO[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [fetchError, setFetchError] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState("");

  const loadEmployees = React.useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const response = await fetch("/api/employees", {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        employees?: EligibleEmployeeDTO[];
        message?: string;
      };
      if (!response.ok || !payload.ok) {
        setFetchError(payload.message || "Unable to load available employees.");
        setEmployees([]);
      } else {
        setEmployees(payload.employees ?? []);
      }
    } catch {
      setFetchError("Network error while loading employees. Please try again.");
      setEmployees([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadEmployees();
  }, [loadEmployees]);

  // Deduplicated lookup of all known employees (loaded + initial edit fallbacks)
  const employeeMap = React.useMemo(() => {
    const map = new Map<string, EligibleEmployeeDTO>();
    for (const emp of initialSelectedDetails) {
      map.set(emp.id, emp);
    }
    for (const emp of employees) {
      map.set(emp.id, emp);
    }
    return map;
  }, [employees, initialSelectedDetails]);

  const selectedSet = React.useMemo(() => new Set(selectedIds), [selectedIds]);

  const filteredEmployees = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (emp) =>
        emp.full_name.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        emp.id.toLowerCase().includes(q) ||
        emp.employee_code.toLowerCase().includes(q) ||
        (emp.designation?.toLowerCase().includes(q) ?? false) ||
        (emp.department_name?.toLowerCase().includes(q) ?? false)
    );
  }, [employees, searchQuery]);

  const selectedEmployees = React.useMemo(() => {
    const unique: EligibleEmployeeDTO[] = [];
    const seen = new Set<string>();
    for (const id of selectedIds) {
      if (seen.has(id)) continue;
      seen.add(id);
      const found = employeeMap.get(id);
      if (found) unique.push(found);
    }
    return unique;
  }, [selectedIds, employeeMap]);

  function toggleEmployee(employeeId: string) {
    if (disabled) return;
    if (selectedSet.has(employeeId)) {
      onChange(selectedIds.filter((id) => id !== employeeId));
    } else {
      onChange(Array.from(new Set([...selectedIds, employeeId])));
    }
  }

  function removeEmployee(employeeId: string) {
    if (disabled) return;
    onChange(selectedIds.filter((id) => id !== employeeId));
  }

  function clearAllSelected() {
    if (disabled) return;
    onChange([]);
  }

  return (
    <fieldset
      className={cn(
        "space-y-4 rounded-2xl border bg-card/70 p-4 sm:p-5",
        error ? "border-rose-500/70" : "border-border/80"
      )}
      aria-describedby={error ? "employee-selection-error" : undefined}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <legend className="flex items-center gap-2 text-sm font-bold text-foreground">
            <Users className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
            Employee Selection <span aria-hidden="true" className="text-rose-500">*</span>
          </legend>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Select one or more active employees to form the project team. Admin and Super Admin accounts are excluded.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={selectedIds.length > 0 ? "indigo" : "secondary"} className="tabular-nums">
            Total Selected: {selectedIds.length}
          </Badge>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={loading || disabled}
            onClick={() => void loadEmployees()}
            aria-label="Refresh employee list"
            className="h-8 px-2 text-xs"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Available Employees */}
        <div className="flex flex-col rounded-xl border border-border/80 bg-background/60 p-3.5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Available Employees ({filteredEmployees.length})
            </span>
          </div>

          <search className="mb-3">
            <label htmlFor="employee-search" className="sr-only">
              Search employees by name, employee ID, or email
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="employee-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, employee ID, email, or department..."
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={disabled}
                className="min-h-[42px] pl-9 pr-8 text-sm"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear employee search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </search>

          {loading ? (
            <div
              role="status"
              className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/80 bg-muted/20 p-6 text-center"
            >
              <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
              <p className="text-xs font-medium text-muted-foreground">
                Loading available employees...
              </p>
            </div>
          ) : fetchError ? (
            <div
              role="alert"
              className="flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center dark:border-rose-900/60 dark:bg-rose-950/30"
            >
              <AlertCircle className="h-5 w-5 text-rose-600 dark:text-rose-400" />
              <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                {fetchError}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadEmployees()}
              >
                Retry
              </Button>
            </div>
          ) : employees.length === 0 ? (
            <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/80 bg-muted/20 p-6 text-center">
              <Users className="h-6 w-6 text-muted-foreground/70" />
              <p className="text-sm font-semibold text-foreground">
                No employees available
              </p>
              <p className="max-w-xs text-xs text-muted-foreground">
                There are no active non-admin employees in the directory yet. Add employees in Employees &amp; IDs first.
              </p>
            </div>
          ) : filteredEmployees.length === 0 ? (
            <div className="flex min-h-[220px] flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-border/80 bg-muted/20 p-6 text-center">
              <Search className="h-5 w-5 text-muted-foreground/70" />
              <p className="text-sm font-semibold text-foreground">
                No employees found
              </p>
              <p className="max-w-xs text-xs text-muted-foreground">
                No employees match &ldquo;{searchQuery.trim()}&rdquo;. Try searching by name, employee ID, or email.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSearchQuery("")}
              >
                Clear search
              </Button>
            </div>
          ) : (
            <div
              role="group"
              aria-label="Available employees"
              className="max-h-[360px] space-y-2 overflow-y-auto pr-1"
            >
              {filteredEmployees.map((emp) => {
                const checked = selectedSet.has(emp.id);
                const checkboxId = `emp-select-${emp.id}`;
                const roleLabel = ROLE_META[emp.role]?.label ?? emp.role;

                return (
                  <label
                    key={emp.id}
                    htmlFor={checkboxId}
                    className={cn(
                      "flex min-h-[54px] cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition-all select-none",
                      "focus-within:ring-2 focus-within:ring-[#2563EB]/40",
                      checked
                        ? "border-[#2563EB]/70 bg-blue-50/75 shadow-sm dark:border-sky-400/50 dark:bg-blue-950/35"
                        : "border-border/80 bg-card/90 hover:border-[#2563EB]/40 hover:bg-accent/40",
                      disabled && "cursor-not-allowed opacity-60"
                    )}
                  >
                    <input
                      id={checkboxId}
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => toggleEmployee(emp.id)}
                      className="h-4 w-4 shrink-0 rounded border-input accent-[#2563EB] focus-visible:outline-none"
                    />
                    <Avatar className="h-9 w-9 shrink-0">
                      <AvatarFallback className="bg-gradient-to-br from-[#2563EB]/15 to-[#7C3AED]/15 text-xs font-bold text-foreground">
                        {getInitials(emp.full_name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-foreground">
                          {emp.full_name}
                        </span>
                        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
                          {emp.employee_code}
                        </span>
                        {emp.role !== "member" && (
                          <Badge variant="secondary" className="text-[10px]">
                            {roleLabel}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                        <span className="truncate">{emp.email}</span>
                        {emp.designation && (
                          <span className="truncate">· {emp.designation}</span>
                        )}
                        {emp.department_name && (
                          <span className="inline-flex items-center gap-1 truncate">
                            · <Building2 className="h-3 w-3" /> {emp.department_name}
                          </span>
                        )}
                      </div>
                    </div>
                    {checked && (
                      <span
                        aria-hidden="true"
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-white"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Selected Employees */}
        <div className="flex flex-col rounded-xl border border-border/80 bg-background/60 p-3.5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 pb-3">
            <div className="flex items-center gap-1.5">
              <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                Selected Employees ({selectedEmployees.length})
              </span>
            </div>
            {selectedEmployees.length > 0 && (
              <button
                type="button"
                disabled={disabled}
                onClick={clearAllSelected}
                className="text-xs font-semibold text-rose-600 hover:underline disabled:opacity-50 dark:text-rose-400"
              >
                Clear all
              </button>
            )}
          </div>

          {selectedEmployees.length === 0 ? (
            <div className="flex min-h-[220px] flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/80 bg-muted/20 p-6 text-center">
              <UserCheck className="h-6 w-6 text-muted-foreground/70" />
              <p className="text-sm font-semibold text-foreground">
                No employees selected
              </p>
              <p className="max-w-xs text-xs text-muted-foreground">
                Use the checkboxes on the left to select employees for this project team.
              </p>
            </div>
          ) : (
            <ul
              aria-label="Selected employees"
              className="max-h-[360px] space-y-2 overflow-y-auto pr-1"
            >
              {selectedEmployees.map((emp) => (
                <li
                  key={emp.id}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-border/80 bg-card px-3 py-2.5 shadow-sm"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarFallback className="bg-emerald-500/15 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                        {getInitials(emp.full_name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {emp.full_name}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {emp.employee_code} · {emp.email}
                      </p>
                      {(emp.designation || emp.department_name) && (
                        <p className="truncate text-[10px] text-muted-foreground/90">
                          {[emp.designation, emp.department_name]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={disabled}
                    onClick={() => removeEmployee(emp.id)}
                    aria-label={`Remove ${emp.full_name} from selected employees`}
                    className="h-8 shrink-0 rounded-lg px-2 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span className="sr-only sm:not-sr-only">Remove</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3 flex items-center justify-between rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-xs">
            <span className="font-medium text-muted-foreground">Total Selected:</span>
            <span className="font-extrabold tabular-nums text-foreground">
              {selectedEmployees.length}
            </span>
          </div>
        </div>
      </div>

      {error && (
        <p
          id="employee-selection-error"
          role="alert"
          className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}
    </fieldset>
  );
}
