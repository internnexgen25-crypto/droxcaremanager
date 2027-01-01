import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerform } from "@/lib/auth/permissions";
import type {
  Department,
  Profile,
  Project,
  Task,
  TaskActivityLog,
  TaskAttachment,
  TaskComment,
  TaskDailyProgress,
} from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import {
  TaskDetailClient,
  type TaskAttachmentWithUrl,
} from "@/components/tasks/task-detail-client";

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
    deptsRes,
    assigneesRes,
    attachmentsRes,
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
      .select("id, full_name, avatar_url, designation, department_id")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("full_name", { ascending: true }),
    supabase.from("departments").select("id, name"),
    supabase.from("task_assignees").select("user_id, role").eq("task_id", id),
    supabase
      .from("task_attachments")
      .select("*")
      .eq("task_id", id)
      .order("created_at", { ascending: false }),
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

  type MemberSummary = Pick<
    Profile,
    "id" | "full_name" | "avatar_url" | "designation" | "department_id"
  >;
  const members = (membersRes.data ?? []) as MemberSummary[];
  const memberLookup = new Map(members.map((m) => [m.id, m]));
  const deptLookup = new Map(
    ((deptsRes.data ?? []) as Pick<Department, "id" | "name">[]).map((d) => [d.id, d.name])
  );

  const task = taskRes.data as Task;
  const creatorProfile = task.created_by ? memberLookup.get(task.created_by) ?? null : null;
  const ownerProfile = task.primary_assignee_id
    ? memberLookup.get(task.primary_assignee_id) ?? null
    : null;
  const ownerDepartmentName = ownerProfile?.department_id
    ? deptLookup.get(ownerProfile.department_id) ?? null
    : null;

  const collaborators = ((assigneesRes.data ?? []) as { user_id: string; role: string }[])
    .filter((a) => a.user_id !== task.primary_assignee_id)
    .map((a) => memberLookup.get(a.user_id))
    .filter((m): m is MemberSummary => Boolean(m));

  const rawAttachments = (attachmentsRes.data ?? []) as TaskAttachment[];
  const attachments: TaskAttachmentWithUrl[] = await Promise.all(
    rawAttachments.map(async (att) => {
      const { data } = await supabase.storage
        .from(att.storage_bucket || "task-attachments")
        .createSignedUrl(att.file_path, 3600);
      return {
        ...att,
        signedUrl: data?.signedUrl ?? null,
        uploaderName: memberLookup.get(att.uploaded_by)?.full_name ?? "Team Member",
      };
    })
  );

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
        task={task}
        projects={(projectsRes.data ?? []) as Pick<Project, "id" | "code" | "name">[]}
        teamMembers={members}
        creatorName={creatorProfile?.full_name ?? null}
        ownerDepartmentName={ownerDepartmentName}
        collaborators={collaborators}
        attachments={attachments}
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
