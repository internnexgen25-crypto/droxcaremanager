import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { ProjectMemberInput, ProjectMemberRole } from "@/lib/validation/project";
import type { Department, Profile, Project, Team } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import {
  ProjectFormClient,
  type ProjectEmployeeOption,
} from "@/components/projects/project-form-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Edit Project" };

export default async function EditProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireAuthContext({ permission: "manage_projects" });
  const { id } = await params;
  const supabase = await createServerSupabaseClient();
  if (!supabase) notFound();

  const [projectRes, membersRes, teamsRes, deptRes, profilesRes] = await Promise.all([
    supabase
      .from("projects")
      .select("*")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("project_members")
      .select("user_id, role")
      .eq("project_id", id),
    supabase
      .from("teams")
      .select("id, name, color")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("departments")
      .select("id, name")
      .is("deleted_at", null)
      .order("name", { ascending: true }),
    supabase
      .from("profiles")
      .select("id, full_name, email, role, designation, department_id")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("full_name", { ascending: true }),
  ]);

  if (!projectRes.data) notFound();

  const teams = (teamsRes.data ?? []) as Pick<Team, "id" | "name" | "color">[];
  const departments = (deptRes.data ?? []) as Pick<Department, "id" | "name">[];
  const deptMap = new Map(departments.map((d) => [d.id, d.name]));

  const employees: ProjectEmployeeOption[] = ((profilesRes.data ?? []) as Pick<
    Profile,
    "id" | "full_name" | "email" | "role" | "designation" | "department_id"
  >[]).map((p) => ({
    id: p.id,
    full_name: p.full_name,
    email: p.email,
    role: p.role,
    designation: p.designation,
    departmentName: p.department_id ? deptMap.get(p.department_id) ?? null : null,
  }));

  const initialMembers: ProjectMemberInput[] = ((membersRes.data ?? []) as {
    user_id: string;
    role: ProjectMemberRole;
  }[]).map((m) => ({
    userId: m.user_id,
    role: m.role,
  }));

  return (
    <PageTransition>
      <ProjectFormClient
        mode="edit"
        project={projectRes.data as Project}
        initialMembers={initialMembers}
        teams={teams}
        departments={departments}
        employees={employees}
        currentUserId={ctx.userId}
      />
    </PageTransition>
  );
}
