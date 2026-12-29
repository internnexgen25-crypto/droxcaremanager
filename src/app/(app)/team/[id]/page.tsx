import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Profile, Project, Team } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import {
  TeamDetailClient,
  type TeamDetailActivity,
  type TeamDetailMember,
  type TeamDetailProject,
} from "@/components/team/team-detail-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Team Workspace" };

export default async function TeamDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAuthContext();
  const { id } = await params;
  const supabase = await createServerSupabaseClient();
  if (!supabase) notFound();

  const { data: teamRow } = await supabase
    .from("teams")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!teamRow) notFound();
  const team = teamRow as Team;

  const [tmRes, profilesRes, projectsRes, tasksRes] = await Promise.all([
    supabase.from("team_members").select("user_id, role").eq("team_id", id),
    supabase
      .from("profiles")
      .select("id, full_name, email, designation, weekly_capacity_hours")
      .is("deleted_at", null),
    supabase
      .from("projects")
      .select("id, code, name, status, priority, due_date, completion_percent")
      .eq("team_id", id)
      .is("deleted_at", null)
      .order("updated_at", { ascending: false }),
    supabase
      .from("tasks")
      .select("id, project_id, primary_assignee_id, estimated_hours, status")
      .is("deleted_at", null),
  ]);

  const profileMap = new Map<
    string,
    Pick<Profile, "id" | "full_name" | "email" | "designation" | "weekly_capacity_hours">
  >();
  for (const p of (profilesRes.data ?? []) as Pick<
    Profile,
    "id" | "full_name" | "email" | "designation" | "weekly_capacity_hours"
  >[]) {
    profileMap.set(p.id, p);
  }

  const allTasks = (tasksRes.data ?? []) as {
    id: string;
    project_id: string | null;
    primary_assignee_id: string | null;
    estimated_hours: number | null;
    status: string;
  }[];

  const members: TeamDetailMember[] = ((tmRes.data ?? []) as {
    user_id: string;
    role: "leader" | "member";
  }[]).map((row) => {
    const p = profileMap.get(row.user_id);
    const mine = allTasks.filter((t) => t.primary_assignee_id === row.user_id);
    const openMine = mine.filter((t) => t.status !== "completed" && t.status !== "cancelled");
    const doneMine = mine.filter((t) => t.status === "completed");
    const estHours = openMine.reduce((sum, t) => sum + Number(t.estimated_hours ?? 0), 0);
    return {
      id: row.user_id,
      full_name: p?.full_name ?? "Team Member",
      email: p?.email ?? "",
      designation: p?.designation ?? null,
      teamRole: row.role,
      openTasks: openMine.length,
      completedTasks: doneMine.length,
      estHours,
      weeklyCapacity: Number(p?.weekly_capacity_hours ?? 40),
    };
  });

  const rawProjects = (projectsRes.data ?? []) as Pick<
    Project,
    "id" | "code" | "name" | "status" | "priority" | "due_date" | "completion_percent"
  >[];

  const projects: TeamDetailProject[] = rawProjects.map((pr) => {
    const pTasks = allTasks.filter((t) => t.project_id === pr.id && t.status !== "cancelled");
    return {
      ...pr,
      totalTasks: pTasks.length,
      completedTasks: pTasks.filter((t) => t.status === "completed").length,
    };
  });

  let activities: TeamDetailActivity[] = [];
  if (rawProjects.length > 0) {
    const pIds = rawProjects.map((p) => p.id);
    const pNameMap = new Map(rawProjects.map((p) => [p.id, p.name]));
    const { data: logs } = await supabase
      .from("project_activity_logs")
      .select("id, project_id, actor_id, action, created_at")
      .in("project_id", pIds)
      .order("created_at", { ascending: false })
      .limit(20);

    activities = ((logs ?? []) as {
      id: string;
      project_id: string;
      actor_id: string | null;
      action: string;
      created_at: string;
    }[]).map((l) => ({
      id: l.id,
      projectName: pNameMap.get(l.project_id) ?? "Project",
      actorName: l.actor_id ? profileMap.get(l.actor_id)?.full_name ?? "System" : "System",
      action: l.action,
      createdAt: l.created_at,
    }));
  }

  return (
    <PageTransition>
      <TeamDetailClient
        team={team}
        leaderName={team.leader_id ? profileMap.get(team.leader_id)?.full_name ?? null : null}
        members={members}
        projects={projects}
        activities={activities}
      />
    </PageTransition>
  );
}
