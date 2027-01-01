import { describe, expect, it } from "vitest";
import {
  filterAndSortTasks,
  paginateItems,
  type FilterableTask,
  type TaskFilterState,
} from "@/lib/task-filters";
import { createTaskSchema } from "@/lib/validation/workspace";

const CURRENT_USER = "user-1";
const OTHER_USER = "user-2";
const NOW = new Date("2027-01-15T06:00:00.000Z"); // 11:30 AM IST on 2027-01-15

const SAMPLE_TASKS: FilterableTask[] = [
  {
    id: "t1",
    task_code: "TASK-2027-0001",
    title: "Audit Q1 invoices",
    description: "Verify pending client bills",
    project_id: "proj-1",
    category_id: "cat-1",
    created_by: CURRENT_USER,
    primary_assignee_id: OTHER_USER,
    deadline_at: "2027-01-14T12:30:00.000Z", // overdue vs NOW
    priority: "urgent",
    status: "pending",
    created_at: "2027-01-10T05:00:00.000Z",
    updated_at: "2027-01-14T09:00:00.000Z",
    assigneeName: "Raj Ranka",
    assigneeEmail: "raj@droxcare.com",
    assigneeDepartmentId: "dept-eng",
    assigneeDepartmentName: "Engineering",
    creatorName: "Admin Lead",
    projectName: "Billing Revamp",
    projectCode: "BILL",
    categoryName: "Finance",
    collaboratorIds: [OTHER_USER, CURRENT_USER],
  },
  {
    id: "t2",
    task_code: "TASK-2027-0002",
    title: "Ship Linear UI tokens",
    description: "Update global CSS theme tokens",
    project_id: "proj-2",
    category_id: null,
    created_by: OTHER_USER,
    primary_assignee_id: CURRENT_USER,
    deadline_at: "2027-01-15T12:30:00.000Z", // due today IST
    priority: "high",
    status: "in_progress",
    created_at: "2027-01-12T05:00:00.000Z",
    updated_at: "2027-01-15T05:30:00.000Z",
    assigneeName: "Heet Shah",
    assigneeEmail: "heet@droxcare.com",
    assigneeDepartmentId: "dept-design",
    assigneeDepartmentName: "Design",
    creatorName: "Raj Ranka",
    projectName: "Portal Redesign",
    projectCode: "PORTAL",
    categoryName: null,
    collaboratorIds: [CURRENT_USER],
  },
  {
    id: "t3",
    task_code: "TASK-2027-0003",
    title: "Archive old sprint docs",
    description: "Clean documentation repository",
    project_id: "proj-2",
    category_id: null,
    created_by: OTHER_USER,
    primary_assignee_id: "user-3",
    deadline_at: null,
    priority: "low",
    status: "completed",
    created_at: "2027-01-05T05:00:00.000Z",
    updated_at: "2027-01-11T05:00:00.000Z",
    assigneeName: "Intern Employee",
    assigneeEmail: "intern@droxcare.com",
    assigneeDepartmentId: "dept-ops",
    assigneeDepartmentName: "Operations",
    creatorName: "Raj Ranka",
    projectName: "Portal Redesign",
    projectCode: "PORTAL",
    categoryName: null,
    collaboratorIds: [],
  },
];

const BASE_FILTERS: TaskFilterState = {
  scope: "all",
  query: "",
  status: "all",
  priority: "all",
  assigneeId: "all",
  departmentId: "all",
  projectId: "all",
  dateFilter: "all",
  sort: "deadline_asc",
};

describe("task-filters and task creation schema", () => {
  it("filters Assigned to Me including collaborators and Assigned by Me correctly", () => {
    const assignedToMe = filterAndSortTasks(
      SAMPLE_TASKS,
      { ...BASE_FILTERS, scope: "assigned_to_me" },
      CURRENT_USER,
      NOW
    );
    expect(assignedToMe.map((t) => t.id)).toEqual(["t1", "t2"]);

    const assignedByMe = filterAndSortTasks(
      SAMPLE_TASKS,
      { ...BASE_FILTERS, scope: "assigned_by_me" },
      CURRENT_USER,
      NOW
    );
    expect(assignedByMe.map((t) => t.id)).toEqual(["t1"]);
  });

  it("supports search across code, title, assignee, department, and project", () => {
    expect(
      filterAndSortTasks(
        SAMPLE_TASKS,
        { ...BASE_FILTERS, query: "TASK-2027-0002" },
        CURRENT_USER,
        NOW
      ).map((t) => t.id)
    ).toEqual(["t2"]);

    expect(
      filterAndSortTasks(
        SAMPLE_TASKS,
        { ...BASE_FILTERS, query: "engineering" },
        CURRENT_USER,
        NOW
      ).map((t) => t.id)
    ).toEqual(["t1"]);
  });

  it("filters overdue, due today, next 7 days, and no deadline accurately", () => {
    expect(
      filterAndSortTasks(
        SAMPLE_TASKS,
        { ...BASE_FILTERS, dateFilter: "overdue" },
        CURRENT_USER,
        NOW
      ).map((t) => t.id)
    ).toEqual(["t1"]);

    expect(
      filterAndSortTasks(
        SAMPLE_TASKS,
        { ...BASE_FILTERS, dateFilter: "due_today" },
        CURRENT_USER,
        NOW
      ).map((t) => t.id)
    ).toEqual(["t2"]);

    expect(
      filterAndSortTasks(
        SAMPLE_TASKS,
        { ...BASE_FILTERS, dateFilter: "next_7_days" },
        CURRENT_USER,
        NOW
      ).map((t) => t.id)
    ).toEqual(["t2"]);

    expect(
      filterAndSortTasks(
        SAMPLE_TASKS,
        { ...BASE_FILTERS, dateFilter: "no_deadline" },
        CURRENT_USER,
        NOW
      ).map((t) => t.id)
    ).toEqual(["t3"]);
  });

  it("sorts by priority descending and title ascending", () => {
    expect(
      filterAndSortTasks(
        SAMPLE_TASKS,
        { ...BASE_FILTERS, sort: "priority_desc" },
        CURRENT_USER,
        NOW
      ).map((t) => t.id)
    ).toEqual(["t1", "t2", "t3"]);

    expect(
      filterAndSortTasks(
        SAMPLE_TASKS,
        { ...BASE_FILTERS, sort: "title_asc" },
        CURRENT_USER,
        NOW
      ).map((t) => t.id)
    ).toEqual(["t3", "t1", "t2"]);
  });

  it("paginates items safely and handles empty or out-of-range pages", () => {
    const empty = paginateItems([], 2, 15);
    expect(empty).toEqual({
      items: [],
      totalPages: 1,
      safePage: 1,
      startIndex: 0,
      endIndex: 0,
    });

    const page2 = paginateItems([1, 2, 3, 4, 5], 2, 2);
    expect(page2).toEqual({
      items: [3, 4],
      totalPages: 3,
      safePage: 2,
      startIndex: 3,
      endIndex: 4,
    });

    const clamped = paginateItems([1, 2, 3], 99, 2);
    expect(clamped.safePage).toBe(2);
    expect(clamped.items).toEqual([3]);
  });

  it("rejects deadline dates earlier than start dates in createTaskSchema", () => {
    const invalid = createTaskSchema.safeParse({
      title: "Valid task title",
      startDate: "2027-02-10",
      deadlineDate: "2027-02-05",
      priority: "medium",
      status: "pending",
    });
    expect(invalid.success).toBe(false);

    const valid = createTaskSchema.safeParse({
      title: "Valid task title",
      startDate: "2027-02-10",
      deadlineDate: "2027-02-15",
      additionalInstructions: "Keep QA checklist updated.",
      priority: "high",
      status: "pending",
    });
    expect(valid.success).toBe(true);
  });
});
