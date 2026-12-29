import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { PageTransition } from "@/components/motion/motion-primitives";
import { KanbanClient, type KanbanTask } from "@/components/kanban/kanban-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Kanban Board" };

export default async function KanbanPage() {
  await requireAuthContext();
  const supabase = await createServerSupabaseClient();

  let tasks: KanbanTask[] = [];
  if (supabase) {
    const { data } = await supabase
      .from("tasks")
      .select(
        "*, project:projects(id, code, color), primary_assignee:profiles!tasks_primary_assignee_id_fkey(id, full_name)"
      )
      .is("deleted_at", null)
      .neq("status", "cancelled")
      .order("position", { ascending: true })
      .order("deadline_at", { ascending: true, nullsFirst: false })
      .limit(200);
    if (data) tasks = data as unknown as KanbanTask[];
  }

  return (
    <PageTransition>
      <KanbanClient initialTasks={tasks} />
    </PageTransition>
  );
}
