import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import {
  createProjectWithEmployees,
  listProjectsForUser,
} from "@/lib/projects-service";

export const dynamic = "force-dynamic";

export async function GET() {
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

    const result = await listProjectsForUser(supabase, ctx);
    if (!result.ok || !result.data) {
      return NextResponse.json(
        { ok: false, message: result.message },
        { status: result.status }
      );
    }

    return NextResponse.json({
      ok: true,
      projects: result.data.projects,
      total: result.data.projects.length,
    });
  } catch (error) {
    console.error("[GET /api/projects] Unexpected error:", error);
    return NextResponse.json(
      { ok: false, message: "Unable to load projects." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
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
        { ok: false, message: "Only authorized Admins and Super Admins can create projects." },
        { status: 403 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { ok: false, message: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const result = await createProjectWithEmployees(supabase, ctx, body);
    if (!result.ok || !result.data) {
      return NextResponse.json(
        {
          ok: false,
          message: result.message,
          fieldErrors: result.fieldErrors,
        },
        { status: result.status }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        message: result.message,
        projectId: result.data.projectId,
        project: result.data.project,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[POST /api/projects] Unexpected error:", error);
    return NextResponse.json(
      { ok: false, message: "An unexpected error occurred while creating the project." },
      { status: 500 }
    );
  }
}
