import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Department } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { MyWorkspaceClient, type PersonalTaskRow } from "@/components/workspace/my-workspace-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "My Workspace" };

export default async function MyWorkspacePage() {
  const ctx = await requireAuthContext();
  const supabase = await createServerSupabaseClient();

  let departments: Pick<Department, "id" | "name">[] = [];
  let personalTasks: PersonalTaskRow[] = [];

  if (supabase) {
    const [deptRes, tasksRes] = await Promise.all([
      supabase
        .from("departments")
        .select("id, name")
        .is("deleted_at", null)
        .order("name", { ascending: true }),
      supabase
        .from("personal_tasks")
        .select("*")
        .eq("user_id", ctx.userId)
        .order("due_date", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: false }),
    ]);

    if (deptRes.data) departments = deptRes.data as Pick<Department, "id" | "name">[];
    if (tasksRes.data) personalTasks = tasksRes.data as PersonalTaskRow[];
  }

  return (
    <PageTransition>
      <MyWorkspaceClient
        profile={ctx.profile}
        email={ctx.email}
        departments={departments}
        personalTasks={personalTasks}
      />
    </PageTransition>
  );
}
