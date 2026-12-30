import type { createServerSupabaseClient } from "@/lib/supabase/server";

type SupabaseServerClient = NonNullable<
  Awaited<ReturnType<typeof createServerSupabaseClient>>
>;

export async function recordAuditLog(
  supabase: SupabaseServerClient,
  params: {
    actorId: string | null;
    entityType:
      | "profile"
      | "team"
      | "project"
      | "task"
      | "follow_up"
      | "comment"
      | "meeting"
      | "chat"
      | "department"
      | "email"
      | "settings";
    entityId: string;
    action: string;
    details?: Record<string, unknown>;
  }
): Promise<void> {
  try {
    await supabase.from("audit_logs").insert({
      actor_id: params.actorId,
      entity_type: params.entityType,
      entity_id: params.entityId,
      action: params.action,
      details: params.details ?? {},
    });
  } catch {
    // Non-blocking audit insert
  }
}
