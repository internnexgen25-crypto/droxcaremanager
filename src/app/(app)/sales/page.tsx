import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { SalesClient, type SalesLeadRow } from "@/components/sales/sales-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Sales Pipeline" };

export default async function SalesPage() {
  const ctx = await requireAuthContext();
  const supabase = await createServerSupabaseClient();

  let leads: SalesLeadRow[] = [];
  let teamMembers: Pick<Profile, "id" | "full_name">[] = [];

  if (supabase) {
    const [leadsRes, membersRes] = await Promise.all([
      supabase
        .from("sales_leads")
        .select("*, owner:profiles!sales_leads_owner_id_fkey(id, full_name)")
        .order("updated_at", { ascending: false })
        .limit(200),
      supabase
        .from("profiles")
        .select("id, full_name")
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("full_name", { ascending: true }),
    ]);

    if (leadsRes.data) leads = leadsRes.data as unknown as SalesLeadRow[];
    if (membersRes.data) teamMembers = membersRes.data as Pick<Profile, "id" | "full_name">[];
  }

  return (
    <PageTransition>
      <SalesClient
        leads={leads}
        teamMembers={teamMembers}
        canManageAll={canPerform(ctx.profile.role, "manage_sales")}
      />
    </PageTransition>
  );
}
