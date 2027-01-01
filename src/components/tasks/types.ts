import type { FilterableTask } from "@/lib/task-filters";
import type { Category, Profile, Project, Task } from "@/types/database";

export interface TaskRow
  extends Omit<Task, "project" | "primary_assignee" | "category" | "creator">,
    Pick<
      FilterableTask,
      | "assigneeName"
      | "assigneeEmail"
      | "assigneeDepartmentId"
      | "assigneeDepartmentName"
      | "creatorName"
      | "projectName"
      | "projectCode"
      | "categoryName"
      | "collaboratorIds"
    > {
  project?: Pick<Project, "id" | "code" | "name" | "color"> | null;
  category?: Pick<Category, "id" | "name"> | null;
  primary_assignee?: Pick<
    Profile,
    "id" | "full_name" | "email" | "avatar_url" | "designation" | "department_id"
  > | null;
  creator?: Pick<Profile, "id" | "full_name" | "avatar_url"> | null;
  daily_logs_count?: number;
  last_progress_date?: string | null;
  attachments_count?: number;
}
