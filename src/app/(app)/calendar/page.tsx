import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isApproachingDeadline, isTaskOverdue } from "@/lib/timezone";
import type { FollowUp, Meeting, Profile, Project, Task } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { CalendarClient } from "@/components/calendar/calendar-client";
import type { ExtensionRow } from "@/components/deadlines/deadlines-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Calendar & Deadlines" };

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; tab?: string }>;
}) {
  const ctx = await requireAuthContext();
  const params = await searchParams;
  const canManageMeetings = canPerform(ctx.profile.role, "manage_meetings");
  const canApproveExtensions = canPerform(ctx.profile.role, "approve_extensions");
  const supabase = await createServerSupabaseClient();

  let tasks: Pick<
    Task,
    "id" | "task_code" | "title" | "deadline_at" | "priority" | "status" | "progress_percent"
  >[] = [];
  let followUps: Pick<FollowUp, "id" | "follow_up_at" | "instructions" | "status">[] = [];
  let meetings: Pick<
    Meeting,
    | "id"
    | "title"
    | "provider"
    | "meeting_url"
    | "external_meeting_id"
    | "start_at"
    | "end_at"
    | "status"
    | "host_id"
  >[] = [];
  let extensionRequests: ExtensionRow[] = [];
  let teamMembers: Pick<Profile, "id" | "full_name" | "role">[] = [];
  let projects: Pick<Project, "id" | "code" | "name">[] = [];
  const busyNowSet = new Set<string>();

  if (supabase) {
    const nowIso = new Date().toISOString();
    const [tasksRes, fuRes, meetRes, extRes, membersRes, projRes] = await Promise.all([
      supabase
        .from("tasks")
        .select("id, task_code, title, deadline_at, priority, status, progress_percent")
        .is("deleted_at", null)
        .not("deadline_at", "is", null)
        .order("deadline_at", { ascending: true })
        .limit(300),
      supabase
        .from("follow_ups")
        .select("id, follow_up_at, instructions, status")
        .neq("status", "completed")
        .limit(200),
      supabase
        .from("meetings")
        .select(
          "id, title, provider, meeting_url, external_meeting_id, start_at, end_at, status, host_id"
        )
        .is("deleted_at", null)
        .neq("status", "cancelled")
        .limit(150),
      supabase
        .from("deadline_extension_requests")
        .select(
          "*, task:tasks(id, task_code, title), requester:profiles!deadline_extension_requests_requested_by_fkey(id, full_name)"
        )
        .order("created_at", { ascending: false })
        .limit(100),
      canManageMeetings
        ? supabase
            .from("profiles")
            .select("id, full_name, role")
            .eq("is_active", true)
            .is("deleted_at", null)
            .order("full_name", { ascending: true })
        : Promise.resolve({ data: null }),
      canManageMeetings
        ? supabase
            .from("projects")
            .select("id, code, name")
            .is("deleted_at", null)
            .order("name", { ascending: true })
        : Promise.resolve({ data: null }),
    ]);

    if (tasksRes.data) tasks = tasksRes.data as typeof tasks;
    if (fuRes.data) followUps = fuRes.data as typeof followUps;
    if (meetRes.data) {
      meetings = meetRes.data as typeof meetings;
      for (const m of meetings) {
        if (m.start_at <= nowIso && m.end_at >= nowIso) {
          busyNowSet.add(m.host_id);
        }
      }
    }
    if (extRes.data) extensionRequests = extRes.data as unknown as ExtensionRow[];
    if (membersRes.data) teamMembers = membersRes.data as typeof teamMembers;
    if (projRes.data) projects = projRes.data as typeof projects;
  }

  const now = new Date();
  const activeDeadlineTasks = tasks.filter(
    (t) => t.status !== "completed" && t.status !== "cancelled"
  );
  const overdueTasks = activeDeadlineTasks.filter((t) =>
    isTaskOverdue(t.deadline_at, t.status, now)
  );
  const approachingTasks = activeDeadlineTasks.filter((t) =>
    isApproachingDeadline(t.deadline_at, t.status, 48, now)
  );

  const requestedTab = params.view || params.tab;
  const initialTab =
    requestedTab === "deadlines" || requestedTab === "week" || requestedTab === "timeline"
      ? requestedTab
      : "month";

  return (
    <PageTransition>
      <CalendarClient
        tasks={tasks}
        followUps={followUps}
        meetings={meetings}
        overdueTasks={overdueTasks}
        approachingTasks={approachingTasks}
        extensionRequests={extensionRequests}
        canApproveExtensions={canApproveExtensions}
        initialTab={initialTab}
        teamMembers={teamMembers}
        projects={projects}
        currentUserId={ctx.userId}
        canManageMeetings={canManageMeetings}
        busyNowUserIds={Array.from(busyNowSet)}
      />
    </PageTransition>
  );
}
