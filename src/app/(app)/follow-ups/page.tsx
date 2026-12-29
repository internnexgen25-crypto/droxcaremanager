import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerform } from "@/lib/auth/permissions";
import type { Profile, Task } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { FollowUpsClient, type FollowUpRow } from "@/components/follow-ups/follow-ups-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Follow-ups" };

export default async function FollowUpsPage() {
  const ctx = await requireAuthContext();
  const supabase = await createServerSupabaseClient();

  let followUps: FollowUpRow[] = [];
  let tasks: Pick<Task, "id" | "task_code" | "title">[] = [];
  let members: Pick<Profile, "id" | "full_name">[] = [];

  if (supabase) {
    const [fuRes, tasksRes, membersRes] = await Promise.all([
      supabase
        .from("follow_ups")
        .select(
          "*, task:tasks(id, task_code, title), assignee:profiles!follow_ups_assigned_to_fkey(id, full_name), scheduler:profiles!follow_ups_scheduled_by_fkey(id, full_name)"
        )
        .order("follow_up_at", { ascending: true })
        .limit(150),
      supabase
        .from("tasks")
        .select("id, task_code, title")
        .is("deleted_at", null)
        .neq("status", "cancelled")
        .order("created_at", { ascending: false })
        .limit(150),
      supabase
        .from("profiles")
        .select("id, full_name")
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("full_name", { ascending: true }),
    ]);

    if (fuRes.data) followUps = fuRes.data as unknown as FollowUpRow[];
    if (tasksRes.data) tasks = tasksRes.data as Pick<Task, "id" | "task_code" | "title">[];
    if (membersRes.data) members = membersRes.data as Pick<Profile, "id" | "full_name">[];
  }

  return (
    <PageTransition>
      <FollowUpsClient
        followUps={followUps}
        tasks={tasks}
        teamMembers={members}
        canSchedule={canPerform(ctx.profile.role, "schedule_follow_ups")}
      />
    </PageTransition>
  );
}
