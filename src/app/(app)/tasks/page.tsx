import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerform } from "@/lib/auth/permissions";
import { loadWorkspaceTaskContext } from "@/lib/task-loader";
import type { TaskScope } from "@/lib/task-filters";
import { PageTransition } from "@/components/motion/motion-primitives";
import { TasksClient } from "@/components/tasks/tasks-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Tasks" };

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    scope?: string;
    status?: string;
    new?: string;
    view?: string;
    date?: string;
  }>;
}) {
  const ctx = await requireAuthContext();
  const params = await searchParams;
  const supabase = await createServerSupabaseClient();
  const taskContext = await loadWorkspaceTaskContext(supabase);

  const initialScope: TaskScope =
    params.scope === "assigned_by_me" || params.scope === "assigned_to_me"
      ? params.scope
      : "all";

  const initialView =
    params.view === "kanban" || params.view === "calendar" ? params.view : "list";

  return (
    <PageTransition>
      <TasksClient
        tasks={taskContext.tasks}
        projects={taskContext.projects}
        categories={taskContext.categories}
        departments={taskContext.departments}
        teamMembers={taskContext.teamMembers}
        currentUserId={ctx.userId}
        todayIST={taskContext.todayIST}
        todayLoggedTaskIds={taskContext.todayLoggedTaskIds}
        canAssignOthers={canPerform(ctx.profile.role, "assign_tasks")}
        canDelete={canPerform(ctx.profile.role, "delete_tasks")}
        initialQuery={params.q ?? ""}
        initialScope={initialScope}
        initialStatus={params.status ?? "all"}
        initialDateFilter={
          params.date === "overdue" ||
          params.date === "due_today" ||
          params.date === "next_7_days" ||
          params.date === "no_deadline"
            ? params.date
            : "all"
        }
        initialOpenCreate={params.new === "1"}
        initialView={initialView}
      />
    </PageTransition>
  );
}
