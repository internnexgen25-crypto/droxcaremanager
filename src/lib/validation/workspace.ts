import { z } from "zod";

export const taskPrioritySchema = z.enum(["low", "medium", "high", "urgent"]);
export const taskStatusSchema = z.enum([
  "not_started",
  "pending",
  "in_progress",
  "on_hold",
  "under_review",
  "completed",
  "cancelled",
]);

export const createTaskSchema = z
  .object({
    title: z.string().trim().min(2, "Title must be at least 2 characters.").max(200),
    description: z.string().trim().max(4000).optional().or(z.literal("")),
    additionalInstructions: z.string().trim().max(2000).optional().or(z.literal("")),
    projectId: z.string().uuid().optional().or(z.literal("")),
    categoryId: z.string().uuid().optional().or(z.literal("")),
    parentTaskId: z.string().uuid().optional().or(z.literal("")),
    primaryAssigneeId: z.string().uuid().optional().or(z.literal("")),
    collaboratorIds: z.array(z.string().uuid()).optional(),
    startDate: z.string().optional().or(z.literal("")),
    deadlineDate: z.string().optional().or(z.literal("")),
    deadlineTime: z.string().optional().or(z.literal("")),
    priority: taskPrioritySchema.default("medium"),
    status: taskStatusSchema.default("pending"),
    estimatedHours: z.coerce.number().min(0).max(999).optional().nullable(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.deadlineDate) {
        return data.deadlineDate >= data.startDate;
      }
      return true;
    },
    {
      message: "Deadline cannot be earlier than start date.",
      path: ["deadlineDate"],
    }
  );

export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const updateTaskSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(4000).optional().nullable(),
  projectId: z.string().uuid().optional().nullable().or(z.literal("")),
  primaryAssigneeId: z.string().uuid().optional().nullable().or(z.literal("")),
  deadlineDate: z.string().optional().nullable().or(z.literal("")),
  deadlineTime: z.string().optional().nullable().or(z.literal("")),
  priority: taskPrioritySchema.optional(),
  status: taskStatusSchema.optional(),
  progressPercent: z.coerce.number().int().min(0).max(100).optional(),
  actualHours: z.coerce.number().min(0).max(999).optional().nullable(),
  position: z.number().optional(),
});

export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const projectStatusSchema = z.enum(["active", "on_hold", "completed", "archived"]);

export const createProjectSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Code must be at least 2 characters.")
    .max(20)
    .regex(/^[A-Za-z0-9_-]+$/, "Use letters, numbers, dashes, or underscores."),
  name: z.string().trim().min(2, "Project name is required.").max(120),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Use a valid hex color.")
    .default("#FF5800"),
  status: projectStatusSchema.default("active"),
  ownerId: z.string().uuid().optional().or(z.literal("")),
  departmentId: z.string().uuid().optional().or(z.literal("")),
  startDate: z.string().optional().or(z.literal("")),
  dueDate: z.string().optional().or(z.literal("")),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const createFollowUpSchema = z.object({
  taskId: z.string().uuid("Select a valid task."),
  assignedTo: z.string().uuid().optional().or(z.literal("")),
  followUpDate: z.string().min(1, "Select a date."),
  followUpTime: z.string().default("11:00"),
  instructions: z
    .string()
    .trim()
    .min(3, "Instructions must be at least 3 characters.")
    .max(2000),
});

export type CreateFollowUpInput = z.infer<typeof createFollowUpSchema>;

export const createExtensionRequestSchema = z.object({
  taskId: z.string().uuid("Select a valid task."),
  requestedDeadlineDate: z.string().min(1, "Select a requested deadline date."),
  requestedDeadlineTime: z.string().default("18:00"),
  reason: z.string().trim().min(5, "Provide a brief reason.").max(1000),
});

export type CreateExtensionRequestInput = z.infer<typeof createExtensionRequestSchema>;

export const createNoteSchema = z.object({
  title: z.string().trim().min(2, "Title is required.").max(180),
  content: z.string().trim().min(2, "Note content is required.").max(10000),
  category: z.string().trim().min(1).max(60).default("General"),
  tags: z.array(z.string().trim().min(1).max(30)).optional(),
  visibility: z.enum(["private", "team"]).default("team"),
  projectId: z.string().uuid().optional().or(z.literal("")),
  taskId: z.string().uuid().optional().or(z.literal("")),
  isPinned: z.boolean().default(false),
});

export type CreateNoteInput = z.infer<typeof createNoteSchema>;

export const createCommentSchema = z.object({
  taskId: z.string().uuid("Select a task."),
  content: z.string().trim().min(1, "Comment cannot be empty.").max(4000),
  commentType: z
    .enum(["comment", "progress_update", "manager_feedback", "employee_response"])
    .default("comment"),
});

export type CreateCommentInput = z.infer<typeof createCommentSchema>;

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(2, "Department name is required.").max(80),
  description: z.string().trim().max(400).optional().or(z.literal("")),
});

export const createReminderSchema = z.object({
  taskId: z.string().uuid(),
  reminderType: z.enum([
    "on_deadline",
    "1_day_before",
    "2_days_before",
    "3_days_before",
    "custom",
  ]),
  channel: z.enum(["in_app", "email", "both"]).default("both"),
  customDateTimeIso: z.string().optional(),
});

export const userRoleSchema = z.enum([
  "super_admin",
  "admin",
  "manager",
  "team_lead",
  "member",
]);

export const notificationPrefsSchema = z.object({
  in_app_enabled: z.boolean(),
  email_enabled: z.boolean(),
  task_assigned: z.boolean(),
  task_reassigned: z.boolean(),
  deadline_approaching: z.boolean(),
  task_overdue: z.boolean(),
  follow_up_due: z.boolean(),
  follow_up_missed: z.boolean(),
  status_changed: z.boolean(),
  new_comment: z.boolean(),
  mention: z.boolean(),
  task_completed: z.boolean(),
  extension_requested: z.boolean(),
});

export const submitTaskDailyProgressSchema = z.object({
  taskId: z.string().uuid("Select a valid task."),
  progressDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format."),
  workDone: z
    .string()
    .trim()
    .min(3, "Describe what you accomplished today.")
    .max(4000),
  progressPercent: z.coerce.number().int().min(0).max(100),
  hoursSpent: z.coerce.number().min(0).max(24).default(0),
  blockers: z.string().trim().max(2000).optional().or(z.literal("")),
  nextStep: z.string().trim().max(2000).optional().or(z.literal("")),
});

export type SubmitTaskDailyProgressInput = z.infer<
  typeof submitTaskDailyProgressSchema
>;

export type NotificationPrefsInput = z.infer<typeof notificationPrefsSchema>;
