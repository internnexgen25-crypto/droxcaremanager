import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerform } from "@/lib/auth/permissions";
import { computeProjectPrediction } from "@/lib/project-intelligence";
import type { Department, Profile, Project, Task, Team } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { ProjectsClient, type ProjectSummary } from "@/components/projects/projects-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ team?: string }>;
}) {
  const ctx = await requireAuthContext();
  const params = await searchParams;
  const supabase = await createServerSupabaseClient();

  let summaries: ProjectSummary[] = [];
  let teams: Pick<Team, "id" | "name" | "color">[] = [];
  let departments: Pick<Department, "id" | "name">[] = [];
  let teamMembers: Pick<Profile, "id" | "full_name">[] = [];

  if (supabase) {
    const [projectsRes, tasksRes, teamsRes, teamRosterRes, projectMembersRes, deptRes, membersRes] =
      await Promise.all([
        supabase
          .from("projects")
          .select(
            "*, owner:profiles!projects_owner_id_fkey(id, full_name), department:departments!projects_department_id_fkey(id, name)"
          )
          .is("deleted_at", null)
          .order("updated_at", { ascending: false }),
        supabase
          .from("tasks")
          .select("project_id, status, completed_at, created_at")
          .is("deleted_at", null)
          .not("project_id", "is", null),
        supabase.from("teams").select("id, name, color").order("name", { ascending: true }),
        supabase.from("team_members").select("team_id, user_id"),
        supabase.from("project_members").select("project_id, user_id"),
        supabase
          .from("departments")
          .select("id, name")
          .is("deleted_at", null)
          .order("name", { ascending: true }),
        supabase
          .from("profiles")
          .select("id, full_name")
          .eq("is_active", true)
          .is("deleted_at", null)
          .order("full_name", { ascending: true }),
      ]);

    if (teamsRes.data) teams = teamsRes.data as typeof teams;
    const teamMap = new Map(teams.map((t) => [t.id, t]));

    if (membersRes.data) teamMembers = membersRes.data as typeof teamMembers;
    const profileNameMap = new Map(teamMembers.map((m) => [m.id, m.full_name]));

    const membersByTeam = new Map<string, { id: string; full_name: string }[]>();
    for (const row of teamRosterRes.data ?? []) {
      const list = membersByTeam.get(row.team_id) ?? [];
      list.push({
        id: row.user_id,
        full_name: profileNameMap.get(row.user_id) ?? "Member",
      });
      membersByTeam.set(row.team_id, list);
    }

    const membersByProject = new Map<string, { id: string; full_name: string }[]>();
    for (const row of projectMembersRes.data ?? []) {
      const list = membersByProject.get(row.project_id) ?? [];
      list.push({
        id: row.user_id,
        full_name: profileNameMap.get(row.user_id) ?? "Member",
      });
      membersByProject.set(row.project_id, list);
    }

    const tasksByProj = new Map<string, Pick<Task, "status" | "completed_at" | "created_at">[]>();
    for (const t of tasksRes.data ?? []) {
      if (!t.project_id) continue;
      const list = tasksByProj.get(t.project_id) ?? [];
      list.push(t as Pick<Task, "status" | "completed_at" | "created_at">);
      tasksByProj.set(t.project_id, list);
    }

    summaries = ((projectsRes.data ?? []) as unknown as (Project & {
      owner?: Pick<Profile, "id" | "full_name"> | null;
      department?: Pick<Department, "id" | "name"> | null;
    })[]).map((p) => {
      const pTasks = tasksByProj.get(p.id) ?? [];
      const pred = computeProjectPrediction({
        tasks: pTasks,
        startDate: p.start_date,
        dueDate: p.due_date,
        actualCompletedAt: p.actual_completed_at ?? null,
      });
      const team = p.team_id ? teamMap.get(p.team_id) : undefined;
      const mergedRoster = new Map<string, { id: string; full_name: string }>();
      for (const m of membersByProject.get(p.id) ?? []) mergedRoster.set(m.id, m);
      if (p.team_id) {
        for (const m of membersByTeam.get(p.team_id) ?? []) {
          if (!mergedRoster.has(m.id)) mergedRoster.set(m.id, m);
        }
      }
      return {
        ...p,
        teamName: team?.name ?? null,
        teamColor: team?.color ?? null,
        teamMembersList: Array.from(mergedRoster.values()),
        totalTasks: pred.totalTasks,
        completedTasks: pred.completedTasks,
        predictedDate: pred.predictedCompletionDate,
        healthLabel: pred.healthLabel,
        scheduleHealth: pred.scheduleHealth,
      };
    });

    if (deptRes.data) departments = deptRes.data as typeof departments;
  }

  return (
    <PageTransition>
      <ProjectsClient
        projects={summaries}
        teams={teams}
        departments={departments}
        teamMembers={teamMembers}
        canManageProjects={canPerform(ctx.profile.role, "manage_projects")}
        initialTeamFilter={params.team || "all"}
      />
    </PageTransition>
  );
}
