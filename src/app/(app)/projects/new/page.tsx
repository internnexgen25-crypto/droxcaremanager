import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Department } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { ProjectForm } from "@/components/projects/project-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Create Project" };

export default async function CreateProjectPage() {
  const ctx = await requireAuthContext({ permission: "manage_projects" });
  const supabase = await createServerSupabaseClient();

  let departments: Pick<Department, "id" | "name">[] = [];
  if (supabase) {
    const { data } = await supabase
      .from("departments")
      .select("id, name")
      .is("deleted_at", null)
      .order("name", { ascending: true });
    if (data) departments = data as Pick<Department, "id" | "name">[];
  }

  return (
    <PageTransition>
      <div className="mx-auto max-w-5xl space-y-6">
        <PageHeader
          title="Create New Project"
          description="Define the project scope, schedule dates, and select the employees who will form the project team."
          actions={
            <Button asChild variant="outline" size="sm">
              <Link href="/projects">
                <ArrowLeft className="h-4 w-4" />
                Back to Projects
              </Link>
            </Button>
          }
        />

        <ProjectForm
          mode="create"
          currentAdminName={ctx.profile.full_name}
          departments={departments}
          cancelHref="/projects"
        />
      </div>
    </PageTransition>
  );
}
