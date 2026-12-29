"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { recordAuditLog } from "@/lib/audit";
import type { ActionResult } from "@/app/actions/auth";

const saveReportSchema = z.object({
  name: z.string().trim().min(2, "Report name must be at least 2 characters.").max(100),
  category: z.enum(["projects", "teams", "tasks", "daily_progress", "meetings"]),
  config: z.record(z.unknown()),
});

export async function saveReportPresetAction(
  input: z.infer<typeof saveReportSchema>
): Promise<ActionResult & { reportId?: string }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) {
    return { ok: false, message: "Authentication required." };
  }

  const parsed = saveReportSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message || "Invalid report configuration." };
  }

  const { data: created, error } = await supabase
    .from("saved_reports")
    .insert({
      user_id: ctx.userId,
      name: parsed.data.name,
      category: parsed.data.category,
      config: parsed.data.config,
    })
    .select("id")
    .single();

  if (error || !created) {
    return { ok: false, message: error?.message || "Unable to save report configuration." };
  }

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "settings",
    entityId: created.id,
    action: "saved_report_created",
    details: { name: parsed.data.name, category: parsed.data.category },
  });

  revalidatePath("/reports");
  return { ok: true, reportId: created.id, message: `Saved report "${parsed.data.name}".` };
}

export async function deleteReportPresetAction(reportId: string): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) {
    return { ok: false, message: "Authentication required." };
  }

  const { error } = await supabase
    .from("saved_reports")
    .delete()
    .eq("id", reportId)
    .eq("user_id", ctx.userId);

  if (error) return { ok: false, message: error.message };

  revalidatePath("/reports");
  return { ok: true, message: "Saved report deleted." };
}
