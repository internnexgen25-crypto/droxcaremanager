"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { istDateAndTimeToUtcIso } from "@/lib/timezone";
import type { ActionResult } from "@/app/actions/auth";

const createPersonalSchema = z.object({
  title: z.string().trim().min(2, "Title is required.").max(180),
  notes: z.string().trim().max(1500).optional().or(z.literal("")),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  dueDate: z.string().optional().or(z.literal("")),
  startTime: z.string().optional().or(z.literal("")),
  endTime: z.string().optional().or(z.literal("")),
  enableReminder: z.boolean().default(false),
});

export async function createPersonalTaskAction(
  input: z.infer<typeof createPersonalSchema>
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const parsed = createPersonalSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Check task fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  let remindAt: string | null = null;
  if (parsed.data.enableReminder && parsed.data.dueDate) {
    remindAt = istDateAndTimeToUtcIso(parsed.data.dueDate, parsed.data.startTime || "09:30");
  }

  const { error } = await supabase.from("personal_tasks").insert({
    user_id: ctx.userId,
    title: parsed.data.title,
    notes: parsed.data.notes || null,
    priority: parsed.data.priority,
    status: "todo",
    due_date: parsed.data.dueDate || null,
    start_time: parsed.data.startTime || null,
    end_time: parsed.data.endTime || null,
    remind_at: remindAt,
  });

  if (error) return { ok: false, message: error.message };

  revalidatePath("/my-workspace");
  revalidatePath("/calendar");
  return { ok: true, message: "Personal task added." };
}

export async function updatePersonalTaskStatusAction(
  taskId: string,
  status: "todo" | "in_progress" | "done"
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const { error } = await supabase
    .from("personal_tasks")
    .update({ status })
    .eq("id", taskId)
    .eq("user_id", ctx.userId);

  if (error) return { ok: false, message: error.message };

  revalidatePath("/my-workspace");
  revalidatePath("/calendar");
  return { ok: true };
}

export async function deletePersonalTaskAction(taskId: string): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const { error } = await supabase
    .from("personal_tasks")
    .delete()
    .eq("id", taskId)
    .eq("user_id", ctx.userId);

  if (error) return { ok: false, message: error.message };

  revalidatePath("/my-workspace");
  revalidatePath("/calendar");
  return { ok: true, message: "Personal task deleted." };
}
