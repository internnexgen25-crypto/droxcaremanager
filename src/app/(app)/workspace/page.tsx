import type { Metadata } from "next";
import { AlertTriangle } from "lucide-react";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerform } from "@/lib/auth/permissions";
import { getWorkspaceSectionsForRole } from "@/lib/navigation";
import { loadWorkspaceTaskContext } from "@/lib/task-loader";
import { isTaskDueTodayIST, isTaskOverdue } from "@/lib/timezone";
import { ROLE_META } from "@/lib/utils";
import type { NotificationItem, TaskActivityLog } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { WorkspaceHub } from "@/components/workspace/workspace-hub";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Workspace" };

export default async function WorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const ctx = await requireAuthContext();
  const params = await searchParams;
  const supabase = await createServerSupabaseClient();
  const sections = getWorkspaceSectionsForRole(ctx.profile.role);
  const firstName = ctx.profile.full_name.split(" ")[0] || ctx.profile.full_name;
  const roleLabel = ROLE_META[ctx.profile.role].label;

  const [taskContext, activityRes, notificationsRes] = await Promise.all([
    loadWorkspaceTaskContext(supabase, { limit: 300 }),
    supabase
      ? supabase
          .from("task_activity_logs")
          .select(
            "*, actor:profiles!task_activity_logs_actor_id_fkey(id, full_name, avatar_url), task:tasks(id, task_code, title)"
          )
          .order("created_at", { ascending: false })
          .limit(8)
      : Promise.resolve({ data: null }),
    supabase
      ? supabase
          .from("notifications")
          .select("*")
          .eq("recipient_id", ctx.userId)
          .order("created_at", { ascending: false })
          .limit(6)
      : Promise.resolve({ data: null }),
  ]);

  const now = new Date();
  const allTasks = taskContext.tasks;
  const totalTasks = allTasks.length;
  const assignedToMeCount = allTasks.filter(
    (t) =>
      t.primary_assignee_id === ctx.userId ||
      Boolean(t.collaboratorIds?.includes(ctx.userId))
  ).length;
  const inProgressCount = allTasks.filter((t) => t.status === "in_progress").length;
  const underReviewCount = allTasks.filter((t) => t.status === "under_review").length;
  const completedCount = allTasks.filter((t) => t.status === "completed").length;
  const completionRate =
    totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;
  const overdueCount = allTasks.filter((t) => isTaskOverdue(t.deadline_at, t.status, now)).length;
  const dueTodayCount = allTasks.filter((t) =>
    isTaskDueTodayIST(t.deadline_at, t.status, now)
  ).length;

  const recentTasks = [...allTasks]
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .slice(0, 8);

  const upcomingDeadlines = allTasks
    .filter(
      (t) =>
        Boolean(t.deadline_at) &&
        t.status !== "completed" &&
        t.status !== "cancelled"
    )
    .sort(
      (a, b) =>
        new Date(a.deadline_at as string).getTime() -
        new Date(b.deadline_at as string).getTime()
    )
    .slice(0, 6);

  const recentActivity = ((activityRes.data ?? []) as unknown as TaskActivityLog[]);
  const notifications = ((notificationsRes.data ?? []) as unknown as NotificationItem[]);

  return (
    <PageTransition className="space-y-4">
      {(params.error === "forbidden" || params.error === "unauthorized") && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <p>
            You were redirected because that section requires elevated permissions beyond{" "}
            <strong className="font-semibold">{roleLabel}</strong>.
          </p>
        </div>
      )}

      <WorkspaceHub
        firstName={firstName}
        roleLabel={roleLabel}
        currentUserId={ctx.userId}
        canCreateTasks={canPerform(ctx.profile.role, "create_tasks")}
        canAssignOthers={canPerform(ctx.profile.role, "assign_tasks")}
        sections={sections}
        stats={{
          totalTasks,
          assignedToMeCount,
          inProgressCount,
          underReviewCount,
          completedCount,
          completionRate,
          overdueCount,
          dueTodayCount,
        }}
        recentTasks={recentTasks}
        upcomingDeadlines={upcomingDeadlines}
        recentActivity={recentActivity}
        notifications={notifications}
        projects={taskContext.projects}
        categories={taskContext.categories}
        departments={taskContext.departments}
        teamMembers={taskContext.teamMembers}
      />
    </PageTransition>
  );
}
