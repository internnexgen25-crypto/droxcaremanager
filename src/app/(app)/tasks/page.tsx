import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerform } from "@/lib/auth/permissions";
import type { TaskScope } from "@/lib/task-filters";
import { toISTIsoDate } from "@/lib/timezone";
import type { Category, Department, Profile, Project } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { TasksClient } from "@/components/tasks/tasks-client";
import type { TaskMemberOption } from "@/components/tasks/create-task-modal";
import type { TaskRow } from "@/components/tasks/types";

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
  }>;
}) {
  const ctx = await requireAuthContext();
  const params = await searchParams;
  const supabase = await createServerSupabaseClient();

  let tasks: TaskRow[] = [];
  let projects: Pick<Project, "id" | "code" | "name" | "color">[] = [];
  let categories: Pick<Category, "id" | "name">[] = [];
  let departments: Pick<Department, "id" | "name">[] = [];
  let teamMembers: TaskMemberOption[] = [];
  let todayLoggedTaskIds: string[] = [];
  const todayIST = toISTIsoDate(new Date());

  if (supabase) {
    const [
      tasksRes,
      projectsRes,
      categoriesRes,
      deptsRes,
      membersRes,
      assigneesRes,
      attachmentsRes,
      todayDpRes,
      allDpCountsRes,
    ] = await Promise.all([
      supabase
        .from("tasks")
        .select("*")
        .is("deleted_at", null)
        .order("deadline_at", { ascending: true, nullsFirst: false })
        .limit(500),
      supabase
        .from("projects")
        .select("id, code, name, color")
        .is("deleted_at", null)
        .order("name", { ascending: true }),
      supabase.from("categories").select("id, name").order("name", { ascending: true }),
      supabase.from("departments").select("id, name").order("name", { ascending: true }),
      supabase
        .from("profiles")
        .select("id, full_name, email, avatar_url, designation, department_id")
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("full_name", { ascending: true }),
      supabase.from("task_assignees").select("task_id, user_id"),
      supabase.from("task_attachments").select("task_id"),
      supabase
        .from("task_daily_progress")
        .select("task_id")
        .eq("progress_date", todayIST),
      supabase
        .from("task_daily_progress")
        .select("task_id, progress_date")
        .order("progress_date", { ascending: false })
        .limit(800),
    ]);

    if (projectsRes.data) {
      projects = projectsRes.data as Pick<Project, "id" | "code" | "name" | "color">[];
    }
    if (categoriesRes.data) {
      categories = categoriesRes.data as Pick<Category, "id" | "name">[];
    }
    if (deptsRes.data) {
      departments = deptsRes.data as Pick<Department, "id" | "name">[];
    }

    const deptMap = new Map(departments.map((d) => [d.id, d.name]));
    const projectMap = new Map(projects.map((p) => [p.id, p]));
    const categoryMap = new Map(categories.map((c) => [c.id, c]));

    type RawMember = Pick<
      Profile,
      "id" | "full_name" | "email" | "avatar_url" | "designation" | "department_id"
    >;
    const rawMembers = (membersRes.data ?? []) as RawMember[];
    teamMembers = rawMembers.map((m) => ({
      ...m,
      departmentName: m.department_id ? deptMap.get(m.department_id) ?? null : null,
    }));
    const memberMap = new Map(teamMembers.map((m) => [m.id, m]));

    const assigneeMap = new Map<string, string[]>();
    for (const row of (assigneesRes.data ?? []) as { task_id: string; user_id: string }[]) {
      const list = assigneeMap.get(row.task_id) ?? [];
      list.push(row.user_id);
      assigneeMap.set(row.task_id, list);
    }

    const attCountMap = new Map<string, number>();
    for (const row of (attachmentsRes.data ?? []) as { task_id: string }[]) {
      attCountMap.set(row.task_id, (attCountMap.get(row.task_id) ?? 0) + 1);
    }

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
        const owner = t.primary_assignee_id ? memberMap.get(t.primary_assignee_id) ?? null : null;
        const creator = t.created_by ? memberMap.get(t.created_by) ?? null : null;
        const project = t.project_id ? projectMap.get(t.project_id) ?? null : null;
        const category = t.category_id ? categoryMap.get(t.category_id) ?? null : null;
        const collaboratorIds = assigneeMap.get(t.id) ?? [];

        return {
          ...t,
          project,
          category,
          primary_assignee: owner,
          creator: creator
            ? { id: creator.id, full_name: creator.full_name, avatar_url: creator.avatar_url }
            : null,
          assigneeName: owner?.full_name ?? null,
          assigneeEmail: owner?.email ?? null,
          assigneeDepartmentId: owner?.department_id ?? null,
          assigneeDepartmentName: owner?.departmentName ?? null,
          creatorName: creator?.full_name ?? null,
          projectName: project?.name ?? null,
          projectCode: project?.code ?? null,
          categoryName: category?.name ?? null,
          collaboratorIds,
          daily_logs_count: meta?.count ?? 0,
          last_progress_date: meta?.lastDate ?? null,
          attachments_count: attCountMap.get(t.id) ?? 0,
        };
      });
    }
  }

  const initialScope: TaskScope =
    params.scope === "assigned_by_me" || params.scope === "assigned_to_me"
      ? params.scope
      : "all";

  return (
    <PageTransition>
      <TasksClient
        tasks={tasks}
        projects={projects}
        categories={categories}
        departments={departments}
        teamMembers={teamMembers}
        currentUserId={ctx.userId}
        todayIST={todayIST}
        todayLoggedTaskIds={todayLoggedTaskIds}
        canAssignOthers={canPerform(ctx.profile.role, "assign_tasks")}
        canDelete={canPerform(ctx.profile.role, "delete_tasks")}
        initialQuery={params.q ?? ""}
        initialScope={initialScope}
        initialStatus={params.status ?? "all"}
        initialOpenCreate={params.new === "1"}
      />
    </PageTransition>
  );
}
