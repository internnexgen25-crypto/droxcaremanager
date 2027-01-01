import { isTaskDueTodayIST, isTaskOverdue, toISTIsoDate } from "@/lib/timezone";
import { PRIORITY_META } from "@/lib/utils";
import type { Task, TaskPriority, TaskStatus } from "@/types/database";

export type TaskScope = "all" | "assigned_to_me" | "assigned_by_me";
export type TaskDateFilter = "all" | "overdue" | "due_today" | "next_7_days" | "no_deadline";
export type TaskSortKey =
  | "deadline_asc"
  | "priority_desc"
  | "created_desc"
  | "updated_desc"
  | "title_asc";

export interface FilterableTask extends Pick<
  Task,
  | "id"
  | "task_code"
  | "title"
  | "description"
  | "project_id"
  | "category_id"
  | "created_by"
  | "primary_assignee_id"
  | "deadline_at"
  | "priority"
  | "status"
  | "created_at"
  | "updated_at"
> {
  assigneeName?: string | null;
  assigneeEmail?: string | null;
  assigneeDepartmentId?: string | null;
  assigneeDepartmentName?: string | null;
  creatorName?: string | null;
  projectName?: string | null;
  projectCode?: string | null;
  categoryName?: string | null;
  collaboratorIds?: string[];
}

export interface TaskFilterState {
  scope: TaskScope;
  query: string;
  status: string;
  priority: string;
  assigneeId: string;
  departmentId: string;
  projectId: string;
  dateFilter: TaskDateFilter;
  sort: TaskSortKey;
}

export function isTaskInScope(
  task: FilterableTask,
  scope: TaskScope,
  currentUserId: string
): boolean {
  if (scope === "all") return true;
  if (scope === "assigned_by_me") {
    return task.created_by === currentUserId;
  }
  return (
    task.primary_assignee_id === currentUserId ||
    Boolean(task.collaboratorIds?.includes(currentUserId))
  );
}

export function matchesDateFilter(
  task: FilterableTask,
  dateFilter: TaskDateFilter,
  now = new Date()
): boolean {
  if (dateFilter === "all") return true;
  if (dateFilter === "no_deadline") return !task.deadline_at;
  if (dateFilter === "overdue") return isTaskOverdue(task.deadline_at, task.status, now);
  if (dateFilter === "due_today") return isTaskDueTodayIST(task.deadline_at, task.status, now);

  if (dateFilter === "next_7_days") {
    if (!task.deadline_at) return false;
    if (task.status === "completed" || task.status === "cancelled") return false;
    const todayIso = toISTIsoDate(now);
    const plus7Iso = toISTIsoDate(new Date(now.getTime() + 7 * 86_400_000));
    const taskIso = toISTIsoDate(new Date(task.deadline_at));
    return taskIso >= todayIso && taskIso <= plus7Iso;
  }

  return true;
}

export function filterAndSortTasks<T extends FilterableTask>(
  tasks: T[],
  filters: TaskFilterState,
  currentUserId: string,
  now = new Date()
): T[] {
  const q = filters.query.trim().toLowerCase();

  const filtered = tasks.filter((task) => {
    if (!isTaskInScope(task, filters.scope, currentUserId)) return false;
    if (filters.status !== "all" && task.status !== (filters.status as TaskStatus)) {
      return false;
    }
    if (filters.priority !== "all" && task.priority !== (filters.priority as TaskPriority)) {
      return false;
    }
    if (filters.assigneeId !== "all") {
      if (filters.assigneeId === "unassigned") {
        if (task.primary_assignee_id) return false;
      } else if (
        task.primary_assignee_id !== filters.assigneeId &&
        !task.collaboratorIds?.includes(filters.assigneeId)
      ) {
        return false;
      }
    }
    if (filters.departmentId !== "all" && task.assigneeDepartmentId !== filters.departmentId) {
      return false;
    }
    if (filters.projectId !== "all" && task.project_id !== filters.projectId) {
      return false;
    }
    if (!matchesDateFilter(task, filters.dateFilter, now)) {
      return false;
    }
    if (!q) return true;

    const haystack = [
      task.task_code,
      task.title,
      task.description ?? "",
      task.assigneeName ?? "",
      task.assigneeEmail ?? "",
      task.creatorName ?? "",
      task.projectName ?? "",
      task.projectCode ?? "",
      task.assigneeDepartmentName ?? "",
      task.categoryName ?? "",
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(q);
  });

  return [...filtered].sort((a, b) => {
    switch (filters.sort) {
      case "priority_desc": {
        const diff = PRIORITY_META[b.priority].rank - PRIORITY_META[a.priority].rank;
        if (diff !== 0) return diff;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      case "created_desc":
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      case "updated_desc":
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      case "title_asc":
        return a.title.localeCompare(b.title);
      case "deadline_asc":
      default: {
        const aTime = a.deadline_at ? new Date(a.deadline_at).getTime() : Number.MAX_SAFE_INTEGER;
        const bTime = b.deadline_at ? new Date(b.deadline_at).getTime() : Number.MAX_SAFE_INTEGER;
        if (aTime !== bTime) return aTime - bTime;
        return PRIORITY_META[b.priority].rank - PRIORITY_META[a.priority].rank;
      }
    }
  });
}

export function paginateItems<T>(
  items: T[],
  page: number,
  pageSize: number
): {
  items: T[];
  totalPages: number;
  safePage: number;
  startIndex: number;
  endIndex: number;
} {
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(items.length / safeSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * safeSize;
  const sliced = items.slice(start, start + safeSize);
  return {
    items: sliced,
    totalPages,
    safePage,
    startIndex: items.length === 0 ? 0 : start + 1,
    endIndex: Math.min(start + safeSize, items.length),
  };
}
