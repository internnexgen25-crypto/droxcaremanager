import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isTaskOverdue } from "@/lib/timezone";
import { isSuperAdminRole } from "@/lib/utils";
import type { Department, Profile, TaskStatus, Team } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { TeamClient, type DirectoryMember, type TeamCardData } from "@/components/team/team-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Teams & Workload" };

export default async function TeamPage() {
  const ctx = await requireAuthContext();
  const supabase = await createServerSupabaseClient();

  let teams: TeamCardData[] = [];
  let directory: DirectoryMember[] = [];

  if (supabase) {
    const [teamsRes, tmRes, profilesRes, projectsRes, tasksRes] = await Promise.all([
      supabase.from("teams").select("*").order("name", { ascending: true }),
      supabase.from("team_members").select("team_id, user_id, role"),
      supabase
        .from("profiles")
        .select("*, department:departments!profiles_department_id_fkey(id, name)")
        .is("deleted_at", null)
        .eq("is_active", true)
        .order("full_name", { ascending: true }),
      supabase
        .from("projects")
        .select("id, team_id, status, completion_percent")
        .is("deleted_at", null),
      supabase
        .from("tasks")
        .select("primary_assignee_id, estimated_hours, status, deadline_at")
        .is("deleted_at", null)
        .not("primary_assignee_id", "is", null)
        .limit(1000),
    ]);

    const now = new Date();
    const loadMap = new Map<
      string,
      { openCount: number; completedCount: number; overdueCount: number; hours: number }
    >();

    for (const t of (tasksRes.data ?? []) as {
      primary_assignee_id: string | null;
      estimated_hours: number | null;
      status: TaskStatus;
      deadline_at: string | null;
    }[]) {
      if (!t.primary_assignee_id) continue;
      const prev = loadMap.get(t.primary_assignee_id) ?? {
        openCount: 0,
        completedCount: 0,
        overdueCount: 0,
        hours: 0,
      };
      if (t.status === "completed") {
        prev.completedCount += 1;
      } else if (t.status !== "cancelled") {
        prev.openCount += 1;
        prev.hours += Number(t.estimated_hours ?? 0);
        if (isTaskOverdue(t.deadline_at, t.status, now)) {
          prev.overdueCount += 1;
        }
      }
      loadMap.set(t.primary_assignee_id, prev);
    }

    const profileMap = new Map<string, Profile>();
    directory = ((profilesRes.data ?? []) as unknown as (Profile & { department?: Pick<Department, "id" | "name"> | null })[]).map((p) => {
      profileMap.set(p.id, p);
      const load = loadMap.get(p.id) ?? {
        openCount: 0,
        completedCount: 0,
        overdueCount: 0,
        hours: 0,
      };
      return {
        ...p,
        departmentName: p.department?.name ?? null,
        openTasks: load.openCount,
        completedTasks: load.completedCount,
        overdueTasks: load.overdueCount,
        estHours: load.hours,
      };
    });

    teams = ((teamsRes.data ?? []) as Team[]).map((team) => {
      const members = (tmRes.data ?? [])
        .filter((m) => m.team_id === team.id)
        .map((m) => ({
          id: m.user_id,
          full_name: profileMap.get(m.user_id)?.full_name ?? "Employee",
          role: m.role as "leader" | "member",
        }));
      const teamProjects = (projectsRes.data ?? []).filter((p) => p.team_id === team.id);
      const activeProjects = teamProjects.filter(
        (p) => p.status !== "completed" && p.status !== "cancelled" && p.status !== "archived"
      ).length;
      const completedProjects = teamProjects.filter((p) => p.status === "completed").length;
      const avgPct =
        teamProjects.length > 0
          ? Math.round(
              teamProjects.reduce((sum, p) => sum + Number(p.completion_percent ?? 0), 0) /
                teamProjects.length
            )
          : 0;

      return {
        ...team,
        leader: team.leader_id ? profileMap.get(team.leader_id) ?? null : null,
        members,
        activeProjects,
        completedProjects,
        progressPercent: avgPct,
      };
    });
  }

  return (
    <PageTransition>
      <TeamClient
        teams={teams}
        directory={directory}
        isSuperAdmin={isSuperAdminRole(ctx.profile.role)}
        canManageUsers={canPerform(ctx.profile.role, "manage_users")}
      />
    </PageTransition>
  );
}
