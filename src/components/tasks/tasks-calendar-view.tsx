"use client";

import * as React from "react";
import {
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { formatISTDate, isTaskOverdue, toISTIsoDate } from "@/lib/timezone";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PriorityBadge, TaskStatusBadge } from "@/components/shared/task-badges";
import type { TaskRow } from "@/components/tasks/types";

interface TasksCalendarViewProps {
  tasks: TaskRow[];
  onInspect: (task: TaskRow) => void;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * Interactive Monthly & Weekly Task Calendar inside All Tasks, rendering
 * active filtered tasks by IST deadline date and highlighting overdue items.
 */
export function TasksCalendarView({ tasks, onInspect }: TasksCalendarViewProps) {
  const [mode, setMode] = React.useState<"month" | "week">("month");
  const [cursor, setCursor] = React.useState(() => new Date());
  const todayKey = toISTIsoDate(new Date());
  const [selectedDay, setSelectedDay] = React.useState<string>(todayKey);

  const monthStart = startOfMonth(cursor);
  const monthEnd = endOfMonth(cursor);
  const gridDays = React.useMemo(() => {
    if (mode === "week") {
      return eachDayOfInterval({
        start: startOfWeek(cursor, { weekStartsOn: 1 }),
        end: endOfWeek(cursor, { weekStartsOn: 1 }),
      });
    }
    return eachDayOfInterval({
      start: startOfWeek(monthStart, { weekStartsOn: 1 }),
      end: endOfWeek(monthEnd, { weekStartsOn: 1 }),
    });
  }, [mode, cursor, monthStart, monthEnd]);

  const tasksByDay = React.useMemo(() => {
    const map = new Map<string, TaskRow[]>();
    for (const t of tasks) {
      if (!t.deadline_at) continue;
      const iso = toISTIsoDate(new Date(t.deadline_at));
      const existing = map.get(iso) ?? [];
      existing.push(t);
      map.set(iso, existing);
    }
    return map;
  }, [tasks]);

  const selectedDayTasks = tasksByDay.get(selectedDay) ?? [];
  const unscheduledTasks = React.useMemo(
    () => tasks.filter((t) => !t.deadline_at),
    [tasks]
  );

  function goPrev() {
    setCursor((d) => (mode === "week" ? subWeeks(d, 1) : subMonths(d, 1)));
  }

  function goNext() {
    setCursor((d) => (mode === "week" ? addWeeks(d, 1) : addMonths(d, 1)));
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-col gap-3 border-b border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[#F47B45]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-foreground">
              {mode === "week"
                ? `Week of ${format(startOfWeek(cursor, { weekStartsOn: 1 }), "d MMM yyyy")}`
                : format(cursor, "MMMM yyyy")}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-[10px] border border-border bg-muted/40 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setMode("month")}
                className={cn(
                  "rounded-lg px-2.5 py-1 font-medium transition-colors",
                  mode === "month"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Month
              </button>
              <button
                type="button"
                onClick={() => setMode("week")}
                className={cn(
                  "rounded-lg px-2.5 py-1 font-medium transition-colors",
                  mode === "week"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Week
              </button>
            </div>

            <div className="flex items-center gap-1">
              <Button type="button" variant="outline" size="xs" onClick={goPrev}>
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => {
                  const now = new Date();
                  setCursor(now);
                  setSelectedDay(toISTIsoDate(now));
                }}
              >
                Today
              </Button>
              <Button type="button" variant="outline" size="xs" onClick={goNext}>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>

        <CardContent className="p-3 sm:p-4">
          <div className="grid grid-cols-7 gap-1.5 pb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {WEEKDAYS.map((day) => (
              <div key={day}>{day}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {gridDays.map((day) => {
              const iso = format(day, "yyyy-MM-dd");
              const dayTasks = tasksByDay.get(iso) ?? [];
              const inMonth = mode === "week" || isSameMonth(day, monthStart);
              const isToday = iso === todayKey;
              const isSelected = iso === selectedDay;

              return (
                <div
                  key={iso}
                  onClick={() => setSelectedDay(iso)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedDay(iso);
                    }
                  }}
                  className={cn(
                    "min-h-[88px] cursor-pointer rounded-[10px] border p-1.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-[108px]",
                    isSelected
                      ? "border-[#6965C9] bg-[#F1F0FB]/50 dark:bg-[#6965C9]/10"
                      : "border-border bg-card hover:border-foreground/20",
                    !inMonth && "bg-muted/30 opacity-55"
                  )}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      className={cn(
                        "inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1 text-[11px] font-semibold tabular-nums",
                        isToday
                          ? "bg-[#F47B45] text-white"
                          : "text-foreground"
                      )}
                    >
                      {format(day, "d")}
                    </span>
                    {dayTasks.length > 0 && (
                      <span className="text-[10px] font-medium tabular-nums text-muted-foreground">
                        {dayTasks.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    {dayTasks.slice(0, mode === "week" ? 6 : 3).map((t) => {
                      const overdue = isTaskOverdue(t.deadline_at, t.status);
                      const completed = t.status === "completed";

                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDay(iso);
                            onInspect(t);
                          }}
                          className={cn(
                            "block w-full truncate rounded-md border px-1.5 py-0.5 text-left text-[10px] font-medium transition-colors",
                            overdue
                              ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
                              : completed
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                                : "border-[#6965C9]/25 bg-[#F1F0FB] text-[#3F3B99] hover:bg-[#E5E3F8] dark:border-[#6965C9]/40 dark:bg-[#6965C9]/20 dark:text-[#CFCDF5]"
                          )}
                        >
                          {t.task_code} · {t.title}
                        </button>
                      );
                    })}
                    {dayTasks.length > (mode === "week" ? 6 : 3) && (
                      <p className="px-1 text-[10px] font-medium text-muted-foreground">
                        +{dayTasks.length - (mode === "week" ? 6 : 3)} more
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Selected Day Agenda + Unscheduled Strip */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <div className="border-b border-border px-4 py-3">
            <h3 className="text-xs font-semibold text-foreground">
              Deadlines on {selectedDay} (IST) · {selectedDayTasks.length} task
              {selectedDayTasks.length === 1 ? "" : "s"}
            </h3>
          </div>
          <CardContent className="divide-y divide-border/80 p-0">
            {selectedDayTasks.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                No tasks due on {selectedDay}. Select another date to inspect its queue.
              </p>
            ) : (
              selectedDayTasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onInspect(t)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/45"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-foreground">
                      <span className="mr-1.5 font-mono text-[10px] text-muted-foreground">
                        {t.task_code}
                      </span>
                      {t.title}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {t.primary_assignee?.full_name ?? "Unassigned"} ·{" "}
                      {t.assigneeDepartmentName ?? "General"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <PriorityBadge priority={t.priority} />
                    <TaskStatusBadge
                      status={t.status}
                      overdue={isTaskOverdue(t.deadline_at, t.status)}
                    />
                  </div>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <div className="border-b border-border px-4 py-3">
            <h3 className="text-xs font-semibold text-foreground">
              Without Deadline ({unscheduledTasks.length})
            </h3>
          </div>
          <CardContent className="max-h-56 divide-y divide-border/70 overflow-y-auto p-0">
            {unscheduledTasks.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                All matching tasks have scheduled IST deadlines.
              </p>
            ) : (
              unscheduledTasks.slice(0, 12).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onInspect(t)}
                  className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs transition-colors hover:bg-muted/45"
                >
                  <span className="truncate font-medium text-foreground">
                    {t.task_code} · {t.title}
                  </span>
                  <span className="shrink-0 text-[10px] text-muted-foreground">
                    {formatISTDate(t.created_at)}
                  </span>
                </button>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
