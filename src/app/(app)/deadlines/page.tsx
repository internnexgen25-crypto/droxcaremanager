import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerform } from "@/lib/auth/permissions";
import { isApproachingDeadline, isTaskOverdue } from "@/lib/timezone";
import type { Task } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { DeadlinesClient, type ExtensionRow } from "@/components/deadlines/deadlines-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Deadlines" };

export default async function DeadlinesPage() {
  const ctx = await requireAuthContext();
  const supabase = await createServerSupabaseClient();

  let tasks: Pick<Task, "id" | "task_code" | "title" | "priority" | "status" | "deadline_at">[] = [];
  let extensions: ExtensionRow[] = [];

  if (supabase) {
    const [tasksRes, extRes] = await Promise.all([
      supabase
        .from("tasks")
        .select("id, task_code, title, priority, status, deadline_at")
        .is("deleted_at", null)
        .not("deadline_at", "is", null)
        .not("status", "in", "(completed,cancelled)")
        .order("deadline_at", { ascending: true })
        .limit(200),
      supabase
        .from("deadline_extension_requests")
        .select(
          "*, task:tasks(id, task_code, title), requester:profiles!deadline_extension_requests_requested_by_fkey(id, full_name)"
        )
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    if (tasksRes.data) tasks = tasksRes.data as typeof tasks;
    if (extRes.data) extensions = extRes.data as unknown as ExtensionRow[];
  }

  const now = new Date();
  const overdueTasks = tasks.filter((t) => isTaskOverdue(t.deadline_at, t.status, now));
  const approachingTasks = tasks.filter((t) =>
    isApproachingDeadline(t.deadline_at, t.status, 48, now)
  );

  return (
    <PageTransition>
      <DeadlinesClient
        overdueTasks={overdueTasks}
        approachingTasks={approachingTasks}
        extensionRequests={extensions}
        canApprove={canPerform(ctx.profile.role, "approve_extensions")}
      />
    </PageTransition>
  );
}
