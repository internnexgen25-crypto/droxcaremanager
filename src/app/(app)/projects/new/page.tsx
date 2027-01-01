import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Department, Profile, Team } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import {
  ProjectFormClient,
  type ProjectEmployeeOption,
} from "@/components/projects/project-form-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Create Project" };

export default async function NewProjectPage() {
  const ctx = await requireAuthContext({ permission: "manage_projects" });
  const supabase = await createServerSupabaseClient();

  let teams: Pick<Team, "id" | "name" | "color">[] = [];
  let departments: Pick<Department, "id" | "name">[] = [];
  let employees: ProjectEmployeeOption[] = [];

  if (supabase) {
    const [teamsRes, deptRes, profilesRes] = await Promise.all([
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

    if (teamsRes.data) teams = teamsRes.data as typeof teams;
    if (deptRes.data) departments = deptRes.data as typeof departments;
    const deptMap = new Map(departments.map((d) => [d.id, d.name]));

    employees = ((profilesRes.data ?? []) as Pick<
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
  }

  return (
    <PageTransition>
      <ProjectFormClient
        mode="create"
        teams={teams}
        departments={departments}
        employees={employees}
        currentUserId={ctx.userId}
      />
    </PageTransition>
  );
}
