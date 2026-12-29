import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerform } from "@/lib/auth/permissions";
import type {
  Profile,
  Project,
  Task,
  TaskActivityLog,
  TaskComment,
  TaskDailyProgress,
} from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { TaskDetailClient } from "@/components/tasks/task-detail-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Task Detail" };

export default async function TaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireAuthContext();
  const supabase = await createServerSupabaseClient();

  if (!supabase) notFound();

  const canViewInternalNotes = canPerform(ctx.profile.role, "view_internal_notes");

  const [
    taskRes,
    projectsRes,
    membersRes,
    commentsRes,
    activityRes,
    internalNoteRes,
    dailyProgressRes,
  ] = await Promise.all([
    supabase.from("tasks").select("*").eq("id", id).is("deleted_at", null).maybeSingle(),
    supabase
      .from("projects")
      .select("id, code, name")
      .is("deleted_at", null)
      .order("name", { ascending: true }),
    supabase
      .from("profiles")
      .select("id, full_name")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("full_name", { ascending: true }),
    supabase
      .from("task_comments")
      .select("*, author:profiles!task_comments_author_id_fkey(id, full_name)")
      .eq("task_id", id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
    supabase
      .from("task_activity_logs")
      .select("*, actor:profiles!task_activity_logs_actor_id_fkey(id, full_name)")
      .eq("task_id", id)
      .order("created_at", { ascending: false })
      .limit(40),
    canViewInternalNotes
      ? supabase
          .from("task_internal_notes")
          .select("content")
          .eq("task_id", id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("task_daily_progress")
      .select("*")
      .eq("task_id", id)
      .order("progress_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(90),
  ]);

  if (!taskRes.data) {
    notFound();
  }

  const members = (membersRes.data ?? []) as Pick<Profile, "id" | "full_name">[];
  const memberLookup = new Map(members.map((m) => [m.id, m]));
  const dailyProgress = ((dailyProgressRes.data ?? []) as Omit<TaskDailyProgress, "author">[]).map(
    (dp) => ({
      ...dp,
      hours_spent: Number(dp.hours_spent ?? 0),
      author: memberLookup.get(dp.author_id) ?? null,
    })
  );

  return (
    <PageTransition>
      <TaskDetailClient
        task={taskRes.data as Task}
        projects={(projectsRes.data ?? []) as Pick<Project, "id" | "code" | "name">[]}
        teamMembers={members}
        comments={
          (commentsRes.data ?? []) as unknown as (TaskComment & {
            author?: Pick<Profile, "id" | "full_name"> | null;
          })[]
        }
        activityLogs={
          (activityRes.data ?? []) as unknown as (TaskActivityLog & {
            actor?: Pick<Profile, "id" | "full_name"> | null;
          })[]
        }
        dailyProgress={dailyProgress}
        internalNote={internalNoteRes.data?.content ?? ""}
        canAssignOthers={canPerform(ctx.profile.role, "assign_tasks")}
        canViewInternalNotes={canViewInternalNotes}
      />
    </PageTransition>
  );
}
