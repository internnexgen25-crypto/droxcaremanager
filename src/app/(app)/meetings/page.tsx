import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Profile, Project } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { MeetingsClient, type MeetingRow } from "@/components/meetings/meetings-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Meetings & Availability" };

export default async function MeetingsPage() {
  const ctx = await requireAuthContext();
  const canManageMeetings = canPerform(ctx.profile.role, "manage_meetings");
  const supabase = await createServerSupabaseClient();

  let meetings: MeetingRow[] = [];
  let teamMembers: Pick<Profile, "id" | "full_name" | "role">[] = [];
  let projects: Pick<Project, "id" | "code" | "name">[] = [];
  const busyNowSet = new Set<string>();

  if (supabase) {
    const nowIso = new Date().toISOString();
    const soonIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

    const [meetRes, partRes, membersRes, projRes, busyTasksRes] = await Promise.all([
      supabase
        .from("meetings")
        .select("*, host:profiles!meetings_host_id_fkey(id, full_name)")
        .is("deleted_at", null)
        .order("start_at", { ascending: true })
        .limit(100),
      supabase.from("meeting_participants").select("meeting_id, user_id"),
      supabase
        .from("profiles")
        .select("id, full_name, role")
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("full_name", { ascending: true }),
      supabase
        .from("projects")
        .select("id, code, name")
        .is("deleted_at", null)
        .order("name", { ascending: true }),
      supabase
        .from("tasks")
        .select("primary_assignee_id")
        .is("deleted_at", null)
        .eq("priority", "urgent")
        .not("status", "in", "(completed,cancelled)")
        .lte("deadline_at", soonIso)
        .not("primary_assignee_id", "is", null),
    ]);

    const partByMeeting = new Map<string, string[]>();
    for (const row of partRes.data ?? []) {
      const list = partByMeeting.get(row.meeting_id) ?? [];
      list.push(row.user_id);
      partByMeeting.set(row.meeting_id, list);
    }

    meetings = ((meetRes.data ?? []) as unknown as Omit<MeetingRow, "participantIds">[]).map((m) => {
      const pIds = partByMeeting.get(m.id) ?? [];
      if (m.status !== "cancelled" && m.start_at <= nowIso && m.end_at >= nowIso) {
        busyNowSet.add(m.host_id);
        for (const uid of pIds) busyNowSet.add(uid);
      }
      return { ...m, participantIds: pIds };
    });

    for (const t of busyTasksRes.data ?? []) {
      if (t.primary_assignee_id) busyNowSet.add(t.primary_assignee_id);
    }

    if (membersRes.data) teamMembers = membersRes.data as typeof teamMembers;
    if (projRes.data) projects = projRes.data as typeof projects;
  }

  return (
    <PageTransition>
      <MeetingsClient
        meetings={meetings}
        teamMembers={teamMembers}
        projects={projects}
        currentUserId={ctx.userId}
        busyNowUserIds={Array.from(busyNowSet)}
        canManageMeetings={canManageMeetings}
      />
    </PageTransition>
  );
}
