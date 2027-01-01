import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { formatEmployeeShortId, isEligibleProjectEmployeeRole } from "@/lib/validation/projects";
import type {
  Department,
  Profile,
  Project,
  ProjectStatus,
  TaskPriority,
  UserRole,
} from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { ProjectForm } from "@/components/projects/project-form";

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

  const [projectRes, membersRes, departmentsRes, profilesRes] = await Promise.all([
    supabase
      .from("projects")
      .select("*")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("project_members")
      .select("user_id")
      .eq("project_id", id),
    supabase
      .from("departments")
      .select("id, name")
      .is("deleted_at", null)
      .order("name", { ascending: true }),
    supabase
      .from("profiles")
      .select("id, full_name, email, designation, department_id, role, weekly_capacity_hours, avatar_url")
      .is("deleted_at", null),
  ]);

  if (!projectRes.data) notFound();
  const project = projectRes.data as Project;

  const departments = (departmentsRes.data ?? []) as Pick<Department, "id" | "name">[];
  const deptMap = new Map(departments.map((d) => [d.id, d.name]));

  const profiles = (profilesRes.data ?? []) as Pick<
    Profile,
    | "id"
    | "full_name"
    | "email"
    | "designation"
    | "department_id"
    | "role"
    | "weekly_capacity_hours"
    | "avatar_url"
  >[];
  const profileMap = new Map(profiles.map((p) => [p.id, p]));

  const memberIds = Array.from(
    new Set(((membersRes.data ?? []) as { user_id: string }[]).map((m) => m.user_id))
  ).filter((uid) => {
    const prof = profileMap.get(uid);
    return prof ? isEligibleProjectEmployeeRole(prof.role) : false;
  });

  const selectedEmployeeDetails = memberIds
    .map((uid) => profileMap.get(uid))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .map((p) => ({
      id: p.id,
      employee_code: formatEmployeeShortId(p.id),
      full_name: p.full_name,
      email: p.email,
      designation: p.designation,
      department_id: p.department_id,
      department_name: p.department_id ? deptMap.get(p.department_id) ?? null : null,
      role: p.role as UserRole,
      weekly_capacity_hours: Number(p.weekly_capacity_hours ?? 40),
      avatar_url: p.avatar_url,
    }));

  const creatorId = project.created_by ?? project.owner_id ?? null;
  const creatorName = creatorId ? profileMap.get(creatorId)?.full_name ?? null : null;

  return (
    <PageTransition>
      <div className="mx-auto max-w-5xl space-y-6">
        <PageHeader
          title={`Edit Project: ${project.name}`}
          description="Update project details, schedule dates, or add and remove assigned employees."
          actions={
            <Button asChild variant="outline" size="sm">
              <Link href={`/projects/${project.id}`}>
                <ArrowLeft className="h-4 w-4" />
                Back to Project Details
              </Link>
            </Button>
          }
        />

        <ProjectForm
          mode="edit"
          currentAdminName={ctx.profile.full_name}
          departments={departments}
          cancelHref={`/projects/${project.id}`}
          initialData={{
            id: project.id,
            code: project.code,
            name: project.name,
            description: project.description ?? "",
            startDate: project.start_date ?? "",
            endDate: project.due_date ?? "",
            priority: (project.priority ?? "medium") as TaskPriority,
            status: (project.status === "active"
              ? "in_progress"
              : project.status) as ProjectStatus,
            departmentId: project.department_id ?? "",
            color: project.color || "#2563EB",
            employeeIds: memberIds,
            selectedEmployeeDetails,
            creatorName,
          }}
        />
      </div>
    </PageTransition>
  );
}
