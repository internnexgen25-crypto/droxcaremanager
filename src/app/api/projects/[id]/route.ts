import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import {
  getProjectDetailsForUser,
  updateProjectWithEmployees,
} from "@/lib/projects-service";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid("Invalid project ID.");

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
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

    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json(
        { ok: false, message: "Invalid project ID." },
        { status: 400 }
      );
    }

    const result = await getProjectDetailsForUser(supabase, ctx, id);
    if (!result.ok || !result.data) {
      return NextResponse.json(
        { ok: false, message: result.message },
        { status: result.status }
      );
    }

    return NextResponse.json({
      ok: true,
      project: result.data.project,
    });
  } catch (error) {
    console.error("[GET /api/projects/[id]] Unexpected error:", error);
    return NextResponse.json(
      { ok: false, message: "Unable to fetch project details." },
      { status: 500 }
    );
  }
}

async function handleUpdate(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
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
        { ok: false, message: "Only authorized Admins and Super Admins can edit projects." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json(
        { ok: false, message: "Invalid project ID." },
        { status: 400 }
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

    const result = await updateProjectWithEmployees(supabase, ctx, id, body);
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

    return NextResponse.json({
      ok: true,
      message: result.message,
      projectId: result.data.projectId,
      project: result.data.project,
    });
  } catch (error) {
    console.error("[PATCH /api/projects/[id]] Unexpected error:", error);
    return NextResponse.json(
      { ok: false, message: "Unable to update project." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handleUpdate(request, context);
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handleUpdate(request, context);
}
