import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireAuthContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { computeProjectPrediction } from "@/lib/project-intelligence";
import { formatEmployeeShortId } from "@/lib/validation/projects";
import { isAdminOrAbove } from "@/lib/utils";
import type {
  Department,
  Profile,
  Project,
  ProjectDailyProgress,
  ProjectMilestone,
  Task,
  Team,
} from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import {
  ProjectDetailClient,
  type DailyProgressWithAuthor,
  type ProjectActivityRow,
  type ProjectFileRow,
  type ProjectMeetingRow,
  type ProjectRosterMember,
  type ProjectTaskRow,
} from "@/components/projects/project-detail-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Project Intelligence" };

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireAuthContext();
  const { id } = await params;
  const supabase = await createServerSupabaseClient();
  if (!supabase) notFound();

  const { data: projectRow } = await supabase
    .from("projects")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!projectRow) notFound();

  const project = projectRow as Project;

  const [
    projectMembersRes,
    teamRes,
    teamMembersRes,
    tasksRes,
    progressRes,
    milestonesRes,
    meetingsRes,
    logsRes,
    profilesRes,
    departmentsRes,
  ] = await Promise.all([
    supabase
      .from("project_members")
      .select("*")
      .eq("project_id", id)
      .order("created_at", { ascending: true }),
    project.team_id
      ? supabase
          .from("teams")
          .select("id, name, color")
          .eq("id", project.team_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    project.team_id
      ? supabase
          .from("team_members")
          .select("user_id, role, added_at")
          .eq("team_id", project.team_id)
      : Promise.resolve({ data: [] }),
    supabase
      .from("tasks")
      .select(
        "id, task_code, title, status, priority, progress_percent, deadline_at, completed_at, created_at, primary_assignee_id, created_by"
      )
      .eq("project_id", id)
      .is("deleted_at", null)
      .order("deadline_at", { ascending: true, nullsFirst: false }),
    supabase
      .from("project_daily_progress")
      .select("*")
      .eq("project_id", id)
      .order("progress_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("project_milestones")
      .select("*")
      .eq("project_id", id)
      .order("due_date", { ascending: true }),
    supabase
      .from("meetings")
      .select(
        "id, title, provider, meeting_url, external_meeting_id, start_at, end_at, status"
      )
      .eq("project_id", id)
      .is("deleted_at", null)
      .order("start_at", { ascending: true }),
    supabase
      .from("project_activity_logs")
      .select("id, actor_id, action, details, created_at")
      .eq("project_id", id)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("profiles")
      .select("id, full_name, email, designation, department_id, role")
      .is("deleted_at", null),
    supabase.from("departments").select("id, name").is("deleted_at", null),
  ]);

  const pmRows = (projectMembersRes.data ?? []) as {
    id: string;
    project_id: string;
    user_id: string;
    role: "manager" | "member" | "viewer";
    created_at: string;
    assigned_at?: string;
  }[];
  const tmRows = (teamMembersRes.data ?? []) as {
    user_id: string;
    role: string;
    added_at?: string;
  }[];
  const tasksRaw = (tasksRes.data ?? []) as (Pick<
    Task,
    | "id"
    | "task_code"
    | "title"
    | "status"
    | "priority"
    | "progress_percent"
    | "deadline_at"
    | "completed_at"
    | "created_at"
    | "primary_assignee_id"
  > & { created_by?: string })[];

  // Prevent unauthorized access to project details
  const hasAccess =
    isAdminOrAbove(ctx.profile.role) ||
    project.created_by === ctx.userId ||
    project.owner_id === ctx.userId ||
    pmRows.some((pm) => pm.user_id === ctx.userId) ||
    tmRows.some((tm) => tm.user_id === ctx.userId) ||
    tasksRaw.some(
      (t) => t.primary_assignee_id === ctx.userId || t.created_by === ctx.userId
    );

  if (!hasAccess) {
    redirect("/projects?error=forbidden");
  }

  const deptMap = new Map(
    ((departmentsRes.data ?? []) as Pick<Department, "id" | "name">[]).map((d) => [
      d.id,
      d.name,
    ])
  );

  const profileMap = new Map<
    string,
    {
      full_name: string;
      email: string;
      designation: string | null;
      department_name: string | null;
      role: string;
    }
  >();
  for (const p of (profilesRes.data ?? []) as Pick<
    Profile,
    "id" | "full_name" | "email" | "designation" | "department_id" | "role"
  >[]) {
    profileMap.set(p.id, {
      full_name: p.full_name,
      email: p.email,
      designation: p.designation,
      department_name: p.department_id
        ? deptMap.get(p.department_id) ?? null
        : null,
      role: p.role,
    });
  }

  const taskIds = tasksRaw.map((t) => t.id);
  let files: ProjectFileRow[] = [];
  if (taskIds.length > 0) {
    const { data: attData } = await supabase
      .from("task_attachments")
      .select("id, task_id, uploaded_by, file_name, file_size, mime_type, created_at")
      .in("task_id", taskIds)
      .order("created_at", { ascending: false });

    const taskCodeMap = new Map(tasksRaw.map((t) => [t.id, t.task_code]));
    files = (
      (attData ?? []) as {
        id: string;
        task_id: string;
        uploaded_by: string;
        file_name: string;
        file_size: number;
        mime_type: string | null;
        created_at: string;
      }[]
    ).map((f) => ({
      id: f.id,
      taskId: f.task_id,
      taskCode: taskCodeMap.get(f.task_id) ?? "TASK",
      fileName: f.file_name,
      fileSize: f.file_size,
      mimeType: f.mime_type,
      uploadedBy: profileMap.get(f.uploaded_by)?.full_name ?? "Member",
      createdAt: f.created_at,
    }));
  }

  const tasks: ProjectTaskRow[] = tasksRaw.map((t) => ({
    id: t.id,
    task_code: t.task_code,
    title: t.title,
    status: t.status,
    priority: t.priority,
    progress_percent: t.progress_percent,
    deadline_at: t.deadline_at,
    completed_at: t.completed_at,
    created_at: t.created_at,
    assignee_name: t.primary_assignee_id
      ? profileMap.get(t.primary_assignee_id)?.full_name ?? null
      : null,
  }));

  const dailyProgress: DailyProgressWithAuthor[] = (
    (progressRes.data ?? []) as ProjectDailyProgress[]
  ).map((dp) => ({
    ...dp,
    author_name: profileMap.get(dp.author_id)?.full_name ?? "Team Member",
  }));

  let dailyProgressVelocity: number | undefined;
  const ascDates = new Map<string, number>();
  for (const dp of [...dailyProgress].sort((a, b) =>
    a.created_at.localeCompare(b.created_at)
  )) {
    ascDates.set(dp.progress_date, dp.tasks_completed_count);
  }
  const dateVals = Array.from(ascDates.values());
  if (dateVals.length >= 2) {
    const delta = Math.max(0, dateVals[dateVals.length - 1] - dateVals[0]);
    dailyProgressVelocity = delta / (dateVals.length - 1);
  }

  const prediction = computeProjectPrediction({
    tasks,
    startDate: project.start_date,
    dueDate: project.due_date,
    actualCompletedAt: project.actual_completed_at ?? null,
    dailyProgressVelocity,
  });

  // Build deduplicated roster: project_members first, merged with legacy team_members if present
  const rosterByUser = new Map<string, ProjectRosterMember>();
  const addRosterEntry = (
    userId: string,
    roleLabel: string,
    assignedAt?: string
  ) => {
    if (rosterByUser.has(userId)) return;
    const prof = profileMap.get(userId);
    const openTaskCount = tasksRaw.filter(
      (t) =>
        t.primary_assignee_id === userId &&
        t.status !== "completed" &&
        t.status !== "cancelled"
    ).length;
    rosterByUser.set(userId, {
      id: userId,
      employee_code: formatEmployeeShortId(userId),
      full_name: prof?.full_name ?? "Employee",
      email: prof?.email ?? "",
      designation: prof?.designation ?? null,
      departmentName: prof?.department_name ?? null,
      teamRole: roleLabel,
      assignedAt: assignedAt ?? null,
      openTaskCount,
    });
  };

  for (const pm of pmRows) {
    addRosterEntry(pm.user_id, pm.role, pm.assigned_at ?? pm.created_at);
  }
  for (const tm of tmRows) {
    addRosterEntry(tm.user_id, tm.role, tm.added_at);
  }

  const roster = Array.from(rosterByUser.values());
  const creatorId = project.created_by ?? project.owner_id ?? null;
  const creatorProf = creatorId ? profileMap.get(creatorId) : undefined;

  const milestones = (milestonesRes.data ?? []) as ProjectMilestone[];
  const meetings = (meetingsRes.data ?? []) as ProjectMeetingRow[];
  const activities: ProjectActivityRow[] = (
    (logsRes.data ?? []) as {
      id: string;
      actor_id: string | null;
      action: string;
      details: Record<string, unknown>;
      created_at: string;
    }[]
  ).map((log) => ({
    id: log.id,
    action: log.action,
    details: log.details ?? {},
    created_at: log.created_at,
    actor_name: log.actor_id
      ? profileMap.get(log.actor_id)?.full_name ?? "System"
      : "System",
  }));

  return (
    <PageTransition>
      <ProjectDetailClient
        project={project}
        team={(teamRes.data as Pick<Team, "id" | "name" | "color"> | null) ?? null}
        roster={roster}
        ownerName={creatorProf?.full_name ?? null}
        creatorEmail={creatorProf?.email ?? null}
        departmentName={
          project.department_id
            ? deptMap.get(project.department_id) ?? null
            : null
        }
        tasks={tasks}
        dailyProgress={dailyProgress}
        milestones={milestones}
        meetings={meetings}
        files={files}
        activities={activities}
        prediction={prediction}
        canManageProjects={canPerform(ctx.profile.role, "manage_projects")}
      />
    </PageTransition>
  );
}
