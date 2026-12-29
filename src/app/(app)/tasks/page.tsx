import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerform } from "@/lib/auth/permissions";
import { toISTIsoDate } from "@/lib/timezone";
import type { Category, Profile, Project } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { TasksClient, type TaskRow } from "@/components/tasks/tasks-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Tasks" };

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const ctx = await requireAuthContext();
  const params = await searchParams;
  const supabase = await createServerSupabaseClient();

  let tasks: TaskRow[] = [];
  let projects: Pick<Project, "id" | "code" | "name" | "color">[] = [];
  let categories: Pick<Category, "id" | "name">[] = [];
  let teamMembers: Pick<Profile, "id" | "full_name" | "email">[] = [];
  let todayLoggedTaskIds: string[] = [];
  const todayIST = toISTIsoDate(new Date());

  if (supabase) {
    const [tasksRes, projectsRes, categoriesRes, membersRes, todayDpRes, allDpCountsRes] = await Promise.all([
      supabase
        .from("tasks")
        .select(
          "*, project:projects(id, code, name, color), primary_assignee:profiles!tasks_primary_assignee_id_fkey(id, full_name, email)"
        )
        .is("deleted_at", null)
        .order("deadline_at", { ascending: true, nullsFirst: false })
        .limit(200),
      supabase
        .from("projects")
        .select("id, code, name, color")
        .is("deleted_at", null)
        .order("name", { ascending: true }),
      supabase.from("categories").select("id, name").order("name", { ascending: true }),
      supabase
        .from("profiles")
        .select("id, full_name, email")
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("full_name", { ascending: true }),
      supabase
        .from("task_daily_progress")
        .select("task_id")
        .eq("progress_date", todayIST),
      supabase
        .from("task_daily_progress")
        .select("task_id, progress_date")
        .order("progress_date", { ascending: false })
        .limit(600),
    ]);

    const dpCountMap = new Map<string, { count: number; lastDate: string }>();
    for (const row of (allDpCountsRes.data ?? []) as { task_id: string; progress_date: string }[]) {
      const prev = dpCountMap.get(row.task_id);
      if (!prev) {
        dpCountMap.set(row.task_id, { count: 1, lastDate: row.progress_date });
      } else {
        prev.count += 1;
      }
    }

    if (todayDpRes.data) {
      todayLoggedTaskIds = Array.from(
        new Set((todayDpRes.data as { task_id: string }[]).map((r) => r.task_id))
      );
    }

    if (tasksRes.data) {
      tasks = (tasksRes.data as unknown as TaskRow[]).map((t) => {
        const meta = dpCountMap.get(t.id);
        return {
          ...t,
          daily_logs_count: meta?.count ?? 0,
          last_progress_date: meta?.lastDate ?? null,
        };
      });
    }
    if (projectsRes.data) projects = projectsRes.data as Pick<Project, "id" | "code" | "name" | "color">[];
    if (categoriesRes.data) categories = categoriesRes.data as Pick<Category, "id" | "name">[];
    if (membersRes.data) teamMembers = membersRes.data as Pick<Profile, "id" | "full_name" | "email">[];
  }

  return (
    <PageTransition>
      <TasksClient
        tasks={tasks}
        projects={projects}
        categories={categories}
        teamMembers={teamMembers}
        currentUserId={ctx.userId}
        todayIST={todayIST}
        todayLoggedTaskIds={todayLoggedTaskIds}
        canAssignOthers={canPerform(ctx.profile.role, "assign_tasks")}
        canDelete={canPerform(ctx.profile.role, "delete_tasks")}
        initialQuery={params.q ?? ""}
      />
    </PageTransition>
  );
}
