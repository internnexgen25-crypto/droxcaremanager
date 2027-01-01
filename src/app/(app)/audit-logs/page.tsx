import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAuthContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { AuditLog } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import {
  AuditLogsClient,
  type ActivityTrailRow,
  type AuditLogRow,
} from "@/components/audit-logs/audit-logs-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Audit Logs" };

export default async function AuditLogsPage() {
  const ctx = await requireAuthContext();
  if (!canPerform(ctx.profile.role, "view_audit_logs")) {
    redirect("/workspace?error=forbidden");
  }

  const supabase = await createServerSupabaseClient();
  let auditLogs: AuditLogRow[] = [];
  let trailRows: ActivityTrailRow[] = [];

  if (supabase) {
    const [auditsRes, projLogsRes, taskLogsRes, profilesRes, projectsRes, tasksRes] =
      await Promise.all([
        supabase
          .from("audit_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(200),
        supabase
          .from("project_activity_logs")
          .select("id, project_id, actor_id, action, details, created_at")
          .order("created_at", { ascending: false })
          .limit(100),
        supabase
          .from("task_activity_logs")
          .select("id, task_id, actor_id, action, field_name, old_value, new_value, created_at")
          .order("created_at", { ascending: false })
          .limit(150),
        supabase.from("profiles").select("id, full_name, email, role").is("deleted_at", null),
        supabase.from("projects").select("id, code, name").is("deleted_at", null),
        supabase.from("tasks").select("id, task_code, title").is("deleted_at", null),
      ]);

    const profileMap = new Map<string, { full_name: string; email: string; role: string }>();
    for (const p of (profilesRes.data ?? []) as { id: string; full_name: string; email: string; role: string }[]) {
      profileMap.set(p.id, p);
    }

    const projectMap = new Map<string, string>();
    for (const pr of (projectsRes.data ?? []) as { id: string; code: string; name: string }[]) {
      projectMap.set(pr.id, `${pr.code} — ${pr.name}`);
    }

    const taskMap = new Map<string, string>();
    for (const t of (tasksRes.data ?? []) as { id: string; task_code: string; title: string }[]) {
      taskMap.set(t.id, `${t.task_code} — ${t.title}`);
    }

    auditLogs = ((auditsRes.data ?? []) as AuditLog[]).map((log) => {
      const actor = log.actor_id ? profileMap.get(log.actor_id) : undefined;
      return {
        ...log,
        actor_name: actor?.full_name ?? "System",
        actor_email: actor?.email ?? null,
        actor_role: actor?.role ?? null,
      };
    });

    const combined: ActivityTrailRow[] = [];

    for (const p of (projLogsRes.data ?? []) as {
      id: string;
      project_id: string;
      actor_id: string | null;
      action: string;
      details: Record<string, unknown>;
      created_at: string;
    }[]) {
      const actor = p.actor_id ? profileMap.get(p.actor_id)?.full_name ?? "System" : "System";
      combined.push({
        id: `p-${p.id}`,
        source: "project",
        entityLabel: projectMap.get(p.project_id) ?? "Project",
        action: p.action,
        actorName: actor,
        summary: `${p.action.replaceAll("_", " ")}${p.details?.status ? ` (${String(p.details.status)})` : ""}`,
        createdAt: p.created_at,
      });
    }

    for (const t of (taskLogsRes.data ?? []) as {
      id: string;
      task_id: string;
      actor_id: string | null;
      action: string;
      field_name: string | null;
      old_value: string | null;
      new_value: string | null;
      created_at: string;
    }[]) {
      const actor = t.actor_id ? profileMap.get(t.actor_id)?.full_name ?? "System" : "System";
      const change =
        t.field_name && (t.old_value || t.new_value)
          ? `${t.field_name}: ${t.old_value ?? "—"} → ${t.new_value ?? "—"}`
          : t.action.replaceAll("_", " ");
      combined.push({
        id: `t-${t.id}`,
        source: "task",
        entityLabel: taskMap.get(t.task_id) ?? "Task",
        action: t.action,
        actorName: actor,
        summary: change,
        createdAt: t.created_at,
      });
    }

    trailRows = combined.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  return (
    <PageTransition>
      <AuditLogsClient auditLogs={auditLogs} trailRows={trailRows} />
    </PageTransition>
  );
}
