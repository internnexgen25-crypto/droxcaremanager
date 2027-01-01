"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CalendarCheck2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteTaskAction,
  submitTaskDailyProgressAction,
  updateTaskStatusAction,
} from "@/app/actions/tasks";
import {
  filterAndSortTasks,
  isTaskInScope,
  paginateItems,
  type TaskDateFilter,
  type TaskFilterState,
  type TaskScope,
} from "@/lib/task-filters";
import { toISTIsoDate } from "@/lib/timezone";
import type { Category, Department, Project, TaskStatus } from "@/types/database";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { EmptyState, PageHeader } from "@/components/shared/page-header";
import {
  CreateTaskModal,
  type TaskMemberOption,
} from "@/components/tasks/create-task-modal";
import { TaskCard } from "@/components/tasks/task-card";
import { TaskDetailDrawer } from "@/components/tasks/task-detail-drawer";
import { TaskFilters, type TaskViewMode } from "@/components/tasks/task-filters";
import { TasksCalendarView } from "@/components/tasks/tasks-calendar-view";
import { TasksKanbanView } from "@/components/tasks/tasks-kanban-view";
import { TaskTable } from "@/components/tasks/task-table";
import type { TaskRow } from "@/components/tasks/types";

interface TasksClientProps {
  tasks: TaskRow[];
  projects: Pick<Project, "id" | "code" | "name" | "color">[];
  categories: Pick<Category, "id" | "name">[];
  departments: Pick<Department, "id" | "name">[];
  teamMembers: TaskMemberOption[];
  currentUserId: string;
  todayIST?: string;
  todayLoggedTaskIds?: string[];
  canAssignOthers: boolean;
  canDelete: boolean;
  initialQuery?: string;
  initialScope?: TaskScope;
  initialStatus?: string;
  initialDateFilter?: TaskDateFilter;
  initialOpenCreate?: boolean;
  initialView?: TaskViewMode;
}

const DEFAULT_FILTERS = (
  initialQuery: string,
  initialScope: TaskScope,
  initialStatus: string,
  initialDateFilter: TaskDateFilter = "all"
): TaskFilterState => ({
  scope: initialScope,
  query: initialQuery,
  status: initialStatus,
  priority: "all",
  assigneeId: "all",
  departmentId: "all",
  projectId: "all",
  dateFilter: initialDateFilter,
  sort: "deadline_asc",
});

export function TasksClient({
  tasks,
  projects,
  categories,
  departments,
  teamMembers,
  currentUserId,
  todayIST,
  todayLoggedTaskIds = [],
  canAssignOthers,
  canDelete,
  initialQuery = "",
  initialScope = "all",
  initialStatus = "all",
  initialDateFilter = "all",
  initialOpenCreate = false,
  initialView = "list",
}: TasksClientProps) {
  const router = useRouter();
  const activeTodayIST = todayIST || toISTIsoDate(new Date());
  const todayLoggedSet = React.useMemo(
    () => new Set(todayLoggedTaskIds),
    [todayLoggedTaskIds]
  );

  const [view, setView] = React.useState<TaskViewMode>(initialView);
  const [filters, setFilters] = React.useState<TaskFilterState>(() =>
    DEFAULT_FILTERS(initialQuery, initialScope, initialStatus, initialDateFilter)
  );
  const [searchInput, setSearchInput] = React.useState(initialQuery);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(15);

  const [dialogOpen, setDialogOpen] = React.useState(initialOpenCreate);
  const [inspectTask, setInspectTask] = React.useState<TaskRow | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<TaskRow | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [pendingTaskId, setPendingTaskId] = React.useState<string | null>(null);

  // Quick Everyday Progress modal state
  const [dpModalTask, setDpModalTask] = React.useState<TaskRow | null>(null);
  const [dpDate, setDpDate] = React.useState(activeTodayIST);
  const [dpPercent, setDpPercent] = React.useState(0);
  const [dpHours, setDpHours] = React.useState("1");
  const [dpWorkDone, setDpWorkDone] = React.useState("");
  const [dpBlockers, setDpBlockers] = React.useState("");
  const [dpNextStep, setDpNextStep] = React.useState("");
  const [submittingDp, setSubmittingDp] = React.useState(false);

  // Sync URL search params updates when navigating from Sidebar / Topbar
  React.useEffect(() => {
    setFilters((prev) => ({
      ...prev,
      scope: initialScope,
      query: initialQuery,
      status: initialStatus,
      dateFilter: initialDateFilter,
    }));
    setSearchInput(initialQuery);
    setPage(1);
  }, [initialQuery, initialScope, initialStatus, initialDateFilter]);

  React.useEffect(() => {
    setView(initialView);
  }, [initialView]);

  React.useEffect(() => {
    if (initialOpenCreate) setDialogOpen(true);
  }, [initialOpenCreate]);

  React.useEffect(() => {
    function handleOpenQuickCreate() {
      setDialogOpen(true);
    }
    window.addEventListener("droxcare:open-create-task", handleOpenQuickCreate);
    return () =>
      window.removeEventListener("droxcare:open-create-task", handleOpenQuickCreate);
  }, []);

  React.useEffect(() => {
    setInspectTask((prev) => {
      if (!prev) return null;
      return tasks.find((t) => t.id === prev.id) ?? prev;
    });
  }, [tasks]);

  // Debounce search text updates (200ms) for smooth typing across large datasets
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((prev) => {
        if (prev.query === searchInput) return prev;
        return { ...prev, query: searchInput };
      });
      setPage(1);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const scopeCounts = React.useMemo<Record<TaskScope, number>>(
    () => ({
      all: tasks.length,
      assigned_to_me: tasks.filter((t) => isTaskInScope(t, "assigned_to_me", currentUserId))
        .length,
      assigned_by_me: tasks.filter((t) => isTaskInScope(t, "assigned_by_me", currentUserId))
        .length,
    }),
    [tasks, currentUserId]
  );

  const filteredTasks = React.useMemo(
    () => filterAndSortTasks(tasks, filters, currentUserId),
    [tasks, filters, currentUserId]
  );

  const pagination = React.useMemo(
    () => paginateItems(filteredTasks, page, pageSize),
    [filteredTasks, page, pageSize]
  );

  const updateFilter = React.useCallback(
    <K extends keyof TaskFilterState>(key: K, value: TaskFilterState[K]) => {
      setFilters((prev) => ({ ...prev, [key]: value }));
      setPage(1);
    },
    []
  );

  const resetFilters = React.useCallback(() => {
    setSearchInput("");
    setFilters(DEFAULT_FILTERS("", filters.scope, "all"));
    setPage(1);
  }, [filters.scope]);

  const handleStatusChange = React.useCallback(
    async (taskId: string, nextStatus: TaskStatus) => {
      setPendingTaskId(taskId);
      const result = await updateTaskStatusAction(taskId, nextStatus);
      setPendingTaskId(null);
      if (!result.ok) {
        toast.error(result.message || "Failed to update status.");
        return;
      }
      toast.success("Status updated.");
      router.refresh();
    },
    [router]
  );

  async function confirmDeleteTask() {
    if (!deleteTarget) return;
    setDeleting(true);
    const result = await deleteTaskAction(deleteTarget.id);
    setDeleting(false);
    if (!result.ok) {
      toast.error(result.message || "Failed to archive task.");
      return;
    }
    toast.success(`${deleteTarget.task_code} archived.`);
    setDeleteTarget(null);
    router.refresh();
  }

  const openDailyProgressModal = React.useCallback(
    (task: TaskRow) => {
      setDpModalTask(task);
      setDpDate(activeTodayIST);
      setDpPercent(task.progress_percent);
      setDpHours("1");
      setDpWorkDone("");
      setDpBlockers("");
      setDpNextStep("");
    },
    [activeTodayIST]
  );

  async function handleQuickDailyProgressSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!dpModalTask || !dpWorkDone.trim()) return;
    setSubmittingDp(true);
    const result = await submitTaskDailyProgressAction({
      taskId: dpModalTask.id,
      progressDate: dpDate,
      workDone: dpWorkDone,
      progressPercent: dpPercent,
      hoursSpent: dpHours ? Number(dpHours) : 0,
      blockers: dpBlockers,
      nextStep: dpNextStep,
    });
    setSubmittingDp(false);
    if (!result.ok) {
      toast.error(result.message || "Unable to log daily progress.");
      return;
    }
    toast.success(result.message || "Everyday progress saved.");
    setDpModalTask(null);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Task Management"
        description="Assign deliverables, switch seamlessly between List, Kanban, and Calendar views, and track IST deadlines."
        actions={
          <Button onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create / Assign Task
          </Button>
        }
      />

      <TaskFilters
        view={view}
        onViewChange={setView}
        filters={filters}
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        onUpdateFilter={updateFilter}
        onResetFilters={resetFilters}
        scopeCounts={scopeCounts}
        projects={projects}
        departments={departments}
        teamMembers={teamMembers}
      />

      {filteredTasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="h-5 w-5" />}
          title="No tasks match your current filters"
          description="Create a new task or reset your filters to view tasks in this workspace."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button variant="outline" onClick={resetFilters}>
                Clear filters
              </Button>
              <Button onClick={() => setDialogOpen(true)}>
                <Plus className="h-4 w-4" />
                Assign New Task
              </Button>
            </div>
          }
        />
      ) : view === "kanban" ? (
        <TasksKanbanView
          tasks={filteredTasks}
          pendingTaskId={pendingTaskId}
          onStatusChange={handleStatusChange}
          onInspect={setInspectTask}
        />
      ) : view === "calendar" ? (
        <TasksCalendarView tasks={filteredTasks} onInspect={setInspectTask} />
      ) : (
        <>
          <TaskTable
            tasks={pagination.items}
            todayLoggedSet={todayLoggedSet}
            pendingTaskId={pendingTaskId}
            canDelete={canDelete}
            onStatusChange={handleStatusChange}
            onOpenDailyProgress={openDailyProgressModal}
            onInspect={setInspectTask}
            onRequestDelete={setDeleteTarget}
          />

          {/* Dedicated Responsive Mobile & Small Tablet Card View */}
          <div className="space-y-3 md:hidden">
            {pagination.items.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                todayLogged={todayLoggedSet.has(task.id)}
                busy={pendingTaskId === task.id}
                canDelete={canDelete}
                onStatusChange={handleStatusChange}
                onOpenDailyProgress={openDailyProgressModal}
                onInspect={setInspectTask}
                onRequestDelete={setDeleteTarget}
              />
            ))}
          </div>

          {/* Pagination Controls */}
          <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5 text-xs sm:flex-row">
            <div className="flex items-center gap-3 text-muted-foreground">
              <span className="tabular-nums">
                Showing{" "}
                <strong className="font-medium text-foreground">
                  {pagination.startIndex}–{pagination.endIndex}
                </strong>{" "}
                of <strong className="font-medium text-foreground">{filteredTasks.length}</strong> tasks
              </span>
              <SelectField
                value={String(pageSize)}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Tasks per page"
                className="h-7 w-24 text-xs"
              >
                <option value="15">15 / page</option>
                <option value="25">25 / page</option>
                <option value="50">50 / page</option>
              </SelectField>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={pagination.safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </Button>
              <span className="px-2 tabular-nums text-muted-foreground">
                Page {pagination.safePage} / {pagination.totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={pagination.safePage >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </>
      )}

      {/* Create & Assign Task Modal */}
      <CreateTaskModal
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        projects={projects}
        categories={categories}
        departments={departments}
        teamMembers={teamMembers}
        currentUserId={currentUserId}
        canAssignOthers={canAssignOthers}
        onCreated={() => router.refresh()}
      />

      {/* Quick Detail Slide-Over Drawer */}
      <TaskDetailDrawer
        task={inspectTask}
        onClose={() => setInspectTask(null)}
        onUpdated={() => router.refresh()}
        onOpenDailyProgress={openDailyProgressModal}
        teamMembers={teamMembers}
        canAssignOthers={canAssignOthers}
      />

      {/* Archive Confirmation Dialog */}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Archive ${deleteTarget?.task_code ?? "task"}?`}
        description={`Are you sure you want to archive "${deleteTarget?.title ?? ""}"? It will be removed from active task queues while remaining preserved in audit records.`}
        confirmLabel="Archive Task"
        destructive
        busy={deleting}
        onConfirm={confirmDeleteTask}
      />

      {/* Quick Everyday Progress Dialog */}
      <Dialog
        open={Boolean(dpModalTask)}
        onOpenChange={(open) => !open && setDpModalTask(null)}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarCheck2 className="h-4 w-4 text-[#FF5800]" />
              Log Everyday Task Progress
            </DialogTitle>
            <DialogDescription>
              {dpModalTask ? `${dpModalTask.task_code} — ${dpModalTask.title}` : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleQuickDailyProgressSubmit} className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="qdp-date">Date (IST)</Label>
                <Input
                  id="qdp-date"
                  type="date"
                  value={dpDate}
                  onChange={(e) => setDpDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="qdp-pct">Progress ({dpPercent}%)</Label>
                <input
                  id="qdp-pct"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={dpPercent}
                  onChange={(e) => setDpPercent(Number(e.target.value))}
                  className="mt-2 w-full accent-[#FF5800]"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="qdp-hrs">Hours Spent</Label>
                <Input
                  id="qdp-hrs"
                  type="number"
                  min={0}
                  max={24}
                  step={0.25}
                  value={dpHours}
                  onChange={(e) => setDpHours(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="qdp-work">Work Completed Today</Label>
              <Textarea
                id="qdp-work"
                rows={3}
                value={dpWorkDone}
                onChange={(e) => setDpWorkDone(e.target.value)}
                placeholder="What progress was made on this task today?"
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="qdp-blockers">Blockers (optional)</Label>
                <Input
                  id="qdp-blockers"
                  value={dpBlockers}
                  onChange={(e) => setDpBlockers(e.target.value)}
                  placeholder="Dependencies or risks..."
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="qdp-next">Next Step (optional)</Label>
                <Input
                  id="qdp-next"
                  value={dpNextStep}
                  onChange={(e) => setDpNextStep(e.target.value)}
                  placeholder="Tomorrow's priority..."
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDpModalTask(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submittingDp}>
                {submittingDp ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Save Daily Progress
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
