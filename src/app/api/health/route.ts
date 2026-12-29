import { NextResponse } from "next/server";
import { getEmailProvider, isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const emailProvider = getEmailProvider();
  return NextResponse.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    timezone: "Asia/Kolkata",
    supabaseConfigured: isSupabaseConfigured(),
    serviceRoleConfigured: isServiceRoleConfigured(),
    emailConfigured: emailProvider !== "disabled",
    emailProvider,
  });
}
