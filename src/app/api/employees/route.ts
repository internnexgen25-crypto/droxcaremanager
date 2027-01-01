import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import { fetchEligibleEmployees } from "@/lib/projects-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { ok: false, message: "Supabase is not configured." },
        { status: 503 }
      );
    }

    const ctx = await getSessionContext();
    if (!ctx || !ctx.profile.is_active) {
      return NextResponse.json(
        { ok: false, message: "Authentication required." },
        { status: 401 }
      );
    }

    if (!canPerform(ctx.profile.role, "manage_projects")) {
      return NextResponse.json(
        { ok: false, message: "Only authorized Admins can access employee selection." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q") ?? undefined;
    const result = await fetchEligibleEmployees(supabase, query);

    if (!result.ok || !result.data) {
      return NextResponse.json(
        { ok: false, message: result.message },
        { status: result.status }
      );
    }

    return NextResponse.json({
      ok: true,
      employees: result.data.employees,
      total: result.data.employees.length,
    });
  } catch (error) {
    console.error("[GET /api/employees] Unexpected error:", error);
    return NextResponse.json(
      { ok: false, message: "Unable to fetch employees." },
      { status: 500 }
    );
  }
}
