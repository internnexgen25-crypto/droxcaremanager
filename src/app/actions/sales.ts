"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import type { ActionResult } from "@/app/actions/auth";
import type { SalesStage } from "@/types/database";

const createLeadSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required.").max(120),
  contactName: z.string().trim().min(2, "Contact name is required.").max(120),
  email: z.string().trim().email("Enter a valid email.").optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  dealValue: z.coerce.number().min(0).max(999999999),
  stage: z.enum(["new", "contacted", "qualified", "proposal", "won", "lost"]).default("new"),
  source: z.string().trim().min(1).max(60).default("Inbound"),
  ownerId: z.string().uuid().optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
});

export async function createSalesLeadAction(
  input: z.infer<typeof createLeadSchema>
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) return { ok: false, message: "Authentication required." };

  const parsed = createLeadSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Please check lead fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const canAssignOthers = canPerform(ctx.profile.role, "manage_sales");
  const ownerId = canAssignOthers ? parsed.data.ownerId || ctx.userId : ctx.userId;

  const { error } = await supabase.from("sales_leads").insert({
    company_name: parsed.data.companyName,
    contact_name: parsed.data.contactName,
    email: parsed.data.email || null,
    phone: parsed.data.phone || null,
    deal_value: parsed.data.dealValue,
    stage: parsed.data.stage,
    source: parsed.data.source,
    owner_id: ownerId,
    notes: parsed.data.notes || null,
    created_by: ctx.userId,
  });

  if (error) return { ok: false, message: error.message };

  revalidatePath("/sales");
  revalidatePath("/workspace");
  return { ok: true, message: "Sales lead created." };
}

export async function updateSalesLeadStageAction(
  leadId: string,
  stage: SalesStage
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) return { ok: false, message: "Authentication required." };

  const { error } = await supabase.from("sales_leads").update({ stage }).eq("id", leadId);
  if (error) return { ok: false, message: error.message };

  revalidatePath("/sales");
  return { ok: true, message: "Lead stage updated." };
}

export async function deleteSalesLeadAction(leadId: string): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_sales")) {
    return { ok: false, message: "Only Admins or Super Admins can delete leads." };
  }

  const { error } = await supabase.from("sales_leads").delete().eq("id", leadId);
  if (error) return { ok: false, message: error.message };

  revalidatePath("/sales");
  return { ok: true, message: "Lead removed." };
}
