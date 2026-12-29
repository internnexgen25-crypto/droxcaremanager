import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { hasMinRole, isSuperAdminRole } from "@/lib/utils";
import type {
  BiDailyProgressInput,
  BiEmployeeInput,
  BiMeetingInput,
  BiMilestoneInput,
  BiProjectInput,
  BiTaskInput,
  BiTeamInput,
} from "@/lib/reports-engine";
import type {
  MeetingProvider,
  MeetingStatus,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
} from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { ReportsClient } from "@/components/reports/reports-client";
import type { SavedReportRow } from "@/components/reports/bi-tasks-meetings-custom-tabs";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Reports & Business Intelligence" };

export default async function ReportsPage() {
  const ctx = await requireAuthContext();
  const isSuperAdmin = isSuperAdminRole(ctx.profile.role);
  const isAdminOrAbove = hasMinRole(ctx.profile.role, "admin");
  const supabase = await createServerSupabaseClient();

  let projects: BiProjectInput[] = [];
  let teams: BiTeamInput[] = [];
  let employees: BiEmployeeInput[] = [];
  let tasks: BiTaskInput[] = [];
  let dailyProgress: BiDailyProgressInput[] = [];
  let milestones: BiMilestoneInput[] = [];
  let meetings: BiMeetingInput[] = [];
  let savedReports: SavedReportRow[] = [];
  let recentActivities: { id: string; label: string; actor: string; at: string }[] = [];
  let totalOrgMembers = 0;

  if (supabase) {
    const [
      profilesRes,
      departmentsRes,
      teamsRes,
      teamMembersRes,
      projectsRes,
      tasksRes,
      taskAssigneesRes,
      dpRes,
      taskDpRes,
      milestonesRes,
      meetingsRes,
      meetingPartRes,
      logsRes,
      savedRes,
    ] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, email, role, job_title, department_id, weekly_capacity_hours, is_active")
        .is("deleted_at", null)
        .order("full_name"),
      supabase.from("departments").select("id, name").is("deleted_at", null),
      supabase.from("teams").select("id, name, color, is_active, leader_id").order("name"),
      supabase.from("team_members").select("team_id, user_id"),
      supabase
        .from("projects")
        .select(
          "id, code, name, status, priority, color, team_id, owner_id, start_date, due_date, actual_completed_at, completion_percent, created_at"
        )
        .is("deleted_at", null)
        .order("updated_at", { ascending: false }),
      supabase
        .from("tasks")
        .select(
          "id, task_code, title, project_id, primary_assignee_id, created_by, status, priority, progress_percent, estimated_hours, deadline_at, completed_at, created_at"
        )
        .is("deleted_at", null)
        .limit(800),
      supabase.from("task_assignees").select("task_id, user_id"),
      supabase
        .from("project_daily_progress")
        .select("*")
        .order("progress_date", { ascending: false })
        .limit(500),
      supabase
        .from("task_daily_progress")
        .select("*")
        .order("progress_date", { ascending: false })
        .limit(500),
      supabase.from("project_milestones").select("*").order("due_date", { ascending: true }),
      supabase
        .from("meetings")
        .select(
          "id, title, provider, meeting_url, external_meeting_id, start_at, end_at, status, host_id, project_id"
        )
        .is("deleted_at", null)
        .order("start_at", { ascending: false })
        .limit(300),
      supabase.from("meeting_participants").select("meeting_id, user_id"),
      supabase
        .from("project_activity_logs")
        .select("id, project_id, actor_id, action, details, created_at")
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("saved_reports")
        .select("*")
        .eq("user_id", ctx.userId)
        .order("created_at", { ascending: false }),
    ]);

    const profileRows = (profilesRes.data ?? []) as {
      id: string;
      full_name: string;
      email: string;
      role: string;
      job_title: string | null;
      department_id: string | null;
      weekly_capacity_hours: number | null;
      is_active: boolean;
    }[];
    const deptMap = new Map(
      ((departmentsRes.data ?? []) as { id: string; name: string }[]).map((d) => [d.id, d.name])
    );
    totalOrgMembers = profileRows.filter((p) => p.is_active).length;

    const profileMap = new Map(profileRows.map((p) => [p.id, p]));

    // Build team membership lookups
    const membersByTeam = new Map<string, string[]>();
    const myTeamIds = new Set<string>();
    for (const tm of teamMembersRes.data ?? []) {
      const list = membersByTeam.get(tm.team_id) ?? [];
      list.push(tm.user_id);
      membersByTeam.set(tm.team_id, list);
      if (tm.user_id === ctx.userId) myTeamIds.add(tm.team_id);
    }

    const teammateIds = new Set<string>([ctx.userId]);
    for (const tId of myTeamIds) {
      for (const uid of membersByTeam.get(tId) ?? []) {
        teammateIds.add(uid);
      }
    }

    employees = profileRows
      .filter((p) => p.is_active && (isAdminOrAbove || teammateIds.has(p.id)))
      .map((p) => ({
        id: p.id,
        full_name: p.full_name,
        email: p.email,
        role: p.role,
        jobTitle: p.job_title,
        departmentName: p.department_id ? deptMap.get(p.department_id) ?? null : null,
        weeklyCapacityHours: Number(p.weekly_capacity_hours ?? 40),
        isActive: p.is_active,
      }));

    const rawTeams = (teamsRes.data ?? []) as {
      id: string;
      name: string;
      color: string;
      is_active: boolean;
      leader_id: string | null;
    }[];

    for (const t of rawTeams) {
      if (t.leader_id === ctx.userId) myTeamIds.add(t.id);
    }

    const scopedRawTeams = isAdminOrAbove
      ? rawTeams
      : rawTeams.filter((t) => myTeamIds.has(t.id));

    teams = scopedRawTeams.map((t) => {
      const mIds = membersByTeam.get(t.id) ?? [];
      const totalWeeklyCapacity = mIds.reduce(
        (sum, uid) => sum + Number(profileMap.get(uid)?.weekly_capacity_hours ?? 40),
        0
      );
      return {
        ...t,
        leaderName: t.leader_id ? profileMap.get(t.leader_id)?.full_name ?? null : null,
        memberIds: mIds,
        totalWeeklyCapacity: totalWeeklyCapacity || 40,
      };
    });
    const teamLookup = new Map(rawTeams.map((t) => [t.id, t]));

    // Determine task assignees for member scoping
    const assigneesByTask = new Map<string, string[]>();
    const myAssignedTaskIds = new Set<string>();
    for (const ta of taskAssigneesRes.data ?? []) {
      const list = assigneesByTask.get(ta.task_id) ?? [];
      list.push(ta.user_id);
      assigneesByTask.set(ta.task_id, list);
      if (ta.user_id === ctx.userId) myAssignedTaskIds.add(ta.task_id);
    }

    const rawTasks = (tasksRes.data ?? []) as {
      id: string;
      task_code: string;
      title: string;
      project_id: string | null;
      primary_assignee_id: string | null;
      created_by: string;
      status: string;
      priority: string;
      progress_percent: number;
      estimated_hours: number | null;
      deadline_at: string | null;
      completed_at: string | null;
      created_at: string;
    }[];

    const myTaskProjIds = new Set<string>();
    for (const t of rawTasks) {
      if (
        t.primary_assignee_id === ctx.userId ||
        t.created_by === ctx.userId ||
        myAssignedTaskIds.has(t.id)
      ) {
        if (t.project_id) myTaskProjIds.add(t.project_id);
      }
    }

    const rawProjects = (projectsRes.data ?? []) as {
      id: string;
      code: string;
      name: string;
      status: string;
      priority: string;
      color: string;
      team_id: string | null;
      owner_id: string | null;
      start_date: string | null;
      due_date: string | null;
      actual_completed_at: string | null;
      completion_percent: number | null;
      created_at: string;
    }[];

    const scopedRawProjects = isAdminOrAbove
      ? rawProjects
      : rawProjects.filter(
          (p) =>
            p.owner_id === ctx.userId ||
            (p.team_id && myTeamIds.has(p.team_id)) ||
            myTaskProjIds.has(p.id)
        );
    const allowedProjectIds = new Set(scopedRawProjects.map((p) => p.id));

    projects = scopedRawProjects.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      status: p.status as ProjectStatus,
      priority: (p.priority || "medium") as TaskPriority,
      color: p.color,
      team_id: p.team_id,
      teamName: p.team_id ? teamLookup.get(p.team_id)?.name ?? null : null,
      owner_id: p.owner_id,
      ownerName: p.owner_id ? profileMap.get(p.owner_id)?.full_name ?? null : null,
      start_date: p.start_date,
      due_date: p.due_date,
      actual_completed_at: p.actual_completed_at,
      completion_percent: Number(p.completion_percent ?? 0),
      created_at: p.created_at,
    }));

    const projectLookup = new Map(rawProjects.map((p) => [p.id, p]));

    const scopedRawTasks = isAdminOrAbove
      ? rawTasks
      : rawTasks.filter(
          (t) =>
            t.primary_assignee_id === ctx.userId ||
            t.created_by === ctx.userId ||
            myAssignedTaskIds.has(t.id) ||
            (t.project_id && allowedProjectIds.has(t.project_id))
        );

    tasks = scopedRawTasks.map((t) => {
      const proj = t.project_id ? projectLookup.get(t.project_id) : undefined;
      const tTeamId = proj?.team_id ?? null;
      return {
        id: t.id,
        task_code: t.task_code,
        title: t.title,
        project_id: t.project_id,
        projectCode: proj?.code ?? null,
        projectName: proj?.name ?? null,
        teamId: tTeamId,
        teamName: tTeamId ? teamLookup.get(tTeamId)?.name ?? null : null,
        primary_assignee_id: t.primary_assignee_id,
        assigneeIds: assigneesByTask.get(t.id) ?? [],
        assigneeName: t.primary_assignee_id
          ? profileMap.get(t.primary_assignee_id)?.full_name ?? "Assigned"
          : "Unassigned",
        status: t.status as TaskStatus,
        priority: t.priority as TaskPriority,
        progress_percent: Number(t.progress_percent ?? 0),
        estimated_hours: t.estimated_hours !== null ? Number(t.estimated_hours) : null,
        deadline_at: t.deadline_at,
        completed_at: t.completed_at,
        created_at: t.created_at,
      };
    });

    const projDpRows: BiDailyProgressInput[] = ((dpRes.data ?? []) as {
      id: string;
      project_id: string;
      author_id: string;
      progress_date: string;
      work_completed: string;
      tasks_completed_count: number;
      tasks_in_progress_count: number;
      tasks_pending_count: number;
      blockers: string | null;
      next_day_plan: string | null;
      time_spent_hours: number;
      progress_percent: number;
      created_at: string;
    }[])
      .filter((dp) => isAdminOrAbove || allowedProjectIds.has(dp.project_id))
      .map((dp) => {
        const proj = projectLookup.get(dp.project_id);
        return {
          ...dp,
          source: "project" as const,
          projectCode: proj?.code ?? "PROJ",
          projectName: proj?.name ?? "Project",
          teamId: proj?.team_id ?? null,
          authorName: profileMap.get(dp.author_id)?.full_name ?? "Member",
          time_spent_hours: Number(dp.time_spent_hours ?? 0),
        };
      });

    const scopedTaskLookup = new Map(tasks.map((t) => [t.id, t]));
    const taskDpRows: BiDailyProgressInput[] = ((taskDpRes.data ?? []) as {
      id: string;
      task_id: string;
      author_id: string;
      progress_date: string;
      work_done: string;
      progress_percent: number;
      hours_spent: number;
      blockers: string | null;
      next_step: string | null;
      created_at: string;
    }[])
      .filter((tdp) => scopedTaskLookup.has(tdp.task_id))
      .map((tdp) => {
        const tk = scopedTaskLookup.get(tdp.task_id)!;
        return {
          id: `task-${tdp.id}`,
          source: "task" as const,
          project_id: tk.project_id ?? `task:${tk.id}`,
          projectCode: tk.task_code,
          projectName: `${tk.task_code} · ${tk.title}`,
          teamId: tk.teamId,
          author_id: tdp.author_id,
          authorName: profileMap.get(tdp.author_id)?.full_name ?? "Member",
          progress_date: tdp.progress_date,
          work_completed: tdp.work_done,
          tasks_completed_count: tdp.progress_percent === 100 ? 1 : 0,
          tasks_in_progress_count: tdp.progress_percent > 0 && tdp.progress_percent < 100 ? 1 : 0,
          tasks_pending_count: tdp.progress_percent === 0 ? 1 : 0,
          blockers: tdp.blockers,
          next_day_plan: tdp.next_step,
          time_spent_hours: Number(tdp.hours_spent ?? 0),
          progress_percent: Number(tdp.progress_percent ?? 0),
          created_at: tdp.created_at,
        };
      });

    dailyProgress = [...projDpRows, ...taskDpRows].sort((a, b) =>
      b.progress_date === a.progress_date
        ? b.created_at.localeCompare(a.created_at)
        : b.progress_date.localeCompare(a.progress_date)
    );

    milestones = ((milestonesRes.data ?? []) as {
      id: string;
      project_id: string;
      title: string;
      phase: "planning" | "milestone" | "delivery" | "meeting";
      due_date: string;
      completed_at: string | null;
      status: "upcoming" | "ongoing" | "completed" | "delayed";
    }[])
      .filter((m) => isAdminOrAbove || allowedProjectIds.has(m.project_id))
      .map((m) => {
        const proj = projectLookup.get(m.project_id);
        return {
          ...m,
          projectName: proj?.name ?? "Project",
          teamId: proj?.team_id ?? null,
        };
      });

    const partByMeeting = new Map<string, Set<string>>();
    for (const mp of meetingPartRes.data ?? []) {
      const set = partByMeeting.get(mp.meeting_id) ?? new Set<string>();
      set.add(mp.user_id);
      partByMeeting.set(mp.meeting_id, set);
    }

    meetings = ((meetingsRes.data ?? []) as {
      id: string;
      title: string;
      provider: string;
      meeting_url: string | null;
      external_meeting_id: string | null;
      start_at: string;
      end_at: string;
      status: string;
      host_id: string;
      project_id: string | null;
    }[])
      .filter((m) => {
        if (isAdminOrAbove) return true;
        const pSet = partByMeeting.get(m.id);
        return m.host_id === ctx.userId || Boolean(pSet?.has(ctx.userId));
      })
      .map((m) => {
        const proj = m.project_id ? projectLookup.get(m.project_id) : undefined;
        const tId = proj?.team_id ?? null;
        const durMin = Math.max(
          15,
          Math.round((new Date(m.end_at).getTime() - new Date(m.start_at).getTime()) / 60_000)
        );
        return {
          id: m.id,
          title: m.title,
          provider: m.provider as MeetingProvider,
          meeting_url: m.meeting_url,
          external_meeting_id: m.external_meeting_id,
          start_at: m.start_at,
          end_at: m.end_at,
          status: m.status as MeetingStatus,
          host_id: m.host_id,
          hostName: profileMap.get(m.host_id)?.full_name ?? "Admin",
          project_id: m.project_id,
          projectName: proj?.name ?? null,
          teamId: tId,
          teamName: tId ? teamLookup.get(tId)?.name ?? null : null,
          participantIds: Array.from(partByMeeting.get(m.id) ?? []),
          participantCount: partByMeeting.get(m.id)?.size ?? 1,
          durationMinutes: durMin,
        };
      });

    recentActivities = ((logsRes.data ?? []) as {
      id: string;
      project_id: string;
      actor_id: string | null;
      action: string;
      details: Record<string, unknown>;
      created_at: string;
    }[])
      .filter((l) => isAdminOrAbove || allowedProjectIds.has(l.project_id))
      .map((l) => {
        const proj = projectLookup.get(l.project_id);
        return {
          id: l.id,
          label: `${proj?.code ?? "Project"}: ${l.action.replaceAll("_", " ")}`,
          actor: l.actor_id ? profileMap.get(l.actor_id)?.full_name ?? "System" : "System",
          at: l.created_at,
        };
      });

    if (savedRes.data) savedReports = savedRes.data as SavedReportRow[];
  }

  const scopeLabel = isSuperAdmin
    ? "Organization-Wide (Super Admin)"
    : isAdminOrAbove
      ? "Manager Portfolio Scope"
      : "My Permitted Projects & Tasks";

  return (
    <PageTransition>
      <ReportsClient
        projects={projects}
        teams={teams}
        employees={employees}
        tasks={tasks}
        dailyProgress={dailyProgress}
        milestones={milestones}
        meetings={meetings}
        savedReports={savedReports}
        recentActivities={recentActivities}
        totalOrgMembers={totalOrgMembers}
        isSuperAdmin={isSuperAdmin}
        scopeLabel={scopeLabel}
        refreshedAtIso={new Date().toISOString()}
      />
    </PageTransition>
  );
}
