import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerform } from "@/lib/auth/permissions";
import { computeProjectPrediction } from "@/lib/project-intelligence";
import { isAdminOrAbove } from "@/lib/utils";
import type { Department, Profile, Project, Task, Team } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { ProjectsClient, type ProjectSummary } from "@/components/projects/projects-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ team?: string; error?: string }>;
}) {
  const ctx = await requireAuthContext();
  const params = await searchParams;
  const supabase = await createServerSupabaseClient();
  const admin = isAdminOrAbove(ctx.profile.role);

  let summaries: ProjectSummary[] = [];
  let teams: Pick<Team, "id" | "name" | "color">[] = [];

  if (supabase) {
    const [
      projectsRes,
      projectMembersRes,
      tasksRes,
      teamsRes,
      teamRosterRes,
      deptRes,
      membersRes,
    ] = await Promise.all([
      supabase
        .from("projects")
        .select("*")
        .is("deleted_at", null)
        .order("updated_at", { ascending: false }),
      supabase.from("project_members").select("project_id, user_id"),
      supabase
        .from("tasks")
        .select("project_id, status, completed_at, created_at, primary_assignee_id, created_by")
        .is("deleted_at", null)
        .not("project_id", "is", null),
      supabase.from("teams").select("id, name, color").order("name", { ascending: true }),
      supabase.from("team_members").select("team_id, user_id"),
      supabase
        .from("departments")
        .select("id, name")
        .is("deleted_at", null)
        .order("name", { ascending: true }),
      supabase
        .from("profiles")
        .select("id, full_name, email, designation")
        .is("deleted_at", null)
        .order("full_name", { ascending: true }),
    ]);

    if (teamsRes.data) teams = teamsRes.data as typeof teams;
    const teamMap = new Map(teams.map((t) => [t.id, t]));

    const deptMap = new Map(
      ((deptRes.data ?? []) as Pick<Department, "id" | "name">[]).map((d) => [
        d.id,
        d.name,
      ])
    );

    const profileRows = (membersRes.data ?? []) as Pick<
      Profile,
      "id" | "full_name" | "email" | "designation"
    >[];
    const profileMap = new Map(profileRows.map((m) => [m.id, m]));

    // Build project_members map & access sets
    const projectMembersByProject = new Map<
      string,
      { id: string; full_name: string; email?: string; designation?: string | null }[]
    >();
    const myProjectMemberIds = new Set<string>();
    const seenPmPerProject = new Map<string, Set<string>>();

    for (const row of (projectMembersRes.data ?? []) as {
      project_id: string;
      user_id: string;
    }[]) {
      if (row.user_id === ctx.userId) myProjectMemberIds.add(row.project_id);
      const seen = seenPmPerProject.get(row.project_id) ?? new Set<string>();
      if (seen.has(row.user_id)) continue;
      seen.add(row.user_id);
      seenPmPerProject.set(row.project_id, seen);

      const prof = profileMap.get(row.user_id);
      if (!prof) continue;
      const list = projectMembersByProject.get(row.project_id) ?? [];
      list.push({
        id: prof.id,
        full_name: prof.full_name,
        email: prof.email,
        designation: prof.designation,
      });
      projectMembersByProject.set(row.project_id, list);
    }

    const membersByTeam = new Map<
      string,
      { id: string; full_name: string; email?: string; designation?: string | null }[]
    >();
    const myTeamIds = new Set<string>();
    for (const row of (teamRosterRes.data ?? []) as { team_id: string; user_id: string }[]) {
      if (row.user_id === ctx.userId) myTeamIds.add(row.team_id);
      const prof = profileMap.get(row.user_id);
      const list = membersByTeam.get(row.team_id) ?? [];
      list.push({
        id: row.user_id,
        full_name: prof?.full_name ?? "Member",
        email: prof?.email,
        designation: prof?.designation,
      });
      membersByTeam.set(row.team_id, list);
    }

    const tasksByProj = new Map<
      string,
      Pick<Task, "status" | "completed_at" | "created_at">[]
    >();
    const myTaskProjectIds = new Set<string>();
    for (const t of (tasksRes.data ?? []) as {
      project_id: string | null;
      status: string;
      completed_at: string | null;
      created_at: string;
      primary_assignee_id: string | null;
      created_by: string;
    }[]) {
      if (!t.project_id) continue;
      if (t.primary_assignee_id === ctx.userId || t.created_by === ctx.userId) {
        myTaskProjectIds.add(t.project_id);
      }
      const list = tasksByProj.get(t.project_id) ?? [];
      list.push(t as Pick<Task, "status" | "completed_at" | "created_at">);
      tasksByProj.set(t.project_id, list);
    }

    const visibleProjects = ((projectsRes.data ?? []) as Project[]).filter((p) => {
      if (admin) return true;
      return (
        p.created_by === ctx.userId ||
        p.owner_id === ctx.userId ||
        myProjectMemberIds.has(p.id) ||
        (p.team_id ? myTeamIds.has(p.team_id) : false) ||
        myTaskProjectIds.has(p.id)
      );
    });

    summaries = visibleProjects.map((p) => {
      const pTasks = tasksByProj.get(p.id) ?? [];
      const pred = computeProjectPrediction({
        tasks: pTasks,
        startDate: p.start_date,
        dueDate: p.due_date,
        actualCompletedAt: p.actual_completed_at ?? null,
      });
      const team = p.team_id ? teamMap.get(p.team_id) : undefined;
      const creatorId = p.created_by ?? p.owner_id ?? null;
      const creator = creatorId ? profileMap.get(creatorId) : undefined;

      // Combine explicit project_members with legacy team_members (deduplicated)
      const directAssigned = projectMembersByProject.get(p.id) ?? [];
      const teamRoster = p.team_id ? membersByTeam.get(p.team_id) ?? [] : [];
      const mergedMap = new Map<
        string,
        { id: string; full_name: string; email?: string; designation?: string | null }
      >();
      for (const m of directAssigned) mergedMap.set(m.id, m);
      for (const m of teamRoster) {
        if (!mergedMap.has(m.id)) mergedMap.set(m.id, m);
      }
      const assignedList = Array.from(mergedMap.values());

      return {
        ...p,
        owner: creator ? { id: creator.id, full_name: creator.full_name } : null,
        creatorName: creator?.full_name ?? null,
        department: p.department_id
          ? { id: p.department_id, name: deptMap.get(p.department_id) ?? "Department" }
          : null,
        teamName: team?.name ?? null,
        teamColor: team?.color ?? null,
        teamMembersList: assignedList,
        assignedEmployeeCount: directAssigned.length > 0 ? directAssigned.length : assignedList.length,
        totalTasks: pred.totalTasks,
        completedTasks: pred.completedTasks,
        predictedDate: pred.predictedCompletionDate,
        healthLabel: pred.healthLabel,
        scheduleHealth: pred.scheduleHealth,
      };
    });
  }

  return (
    <PageTransition className="space-y-6">
      {params.error === "forbidden" && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            You do not have permission to view that project. You can only access projects assigned to you.
          </p>
        </div>
      )}
      <ProjectsClient
        projects={summaries}
        teams={teams}
        canManageProjects={canPerform(ctx.profile.role, "manage_projects")}
        initialTeamFilter={params.team || "all"}
      />
    </PageTransition>
  );
}
