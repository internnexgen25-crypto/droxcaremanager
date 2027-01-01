"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { notifyUserWithEmail } from "@/lib/notify";
import { recordAuditLog } from "@/lib/audit";
import { isSuperAdminRole } from "@/lib/utils";
import type { ActionResult } from "@/app/actions/auth";

const createTeamSchema = z.object({
  name: z.string().trim().min(2, "Team name is required.").max(80),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#FF5800"),
  leaderId: z.string().uuid().optional().or(z.literal("")),
  memberIds: z.array(z.string().uuid()).default([]),
});

export async function createTeamAction(
  input: z.infer<typeof createTeamSchema>
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !isSuperAdminRole(ctx.profile.role)) {
    return { ok: false, message: "Only the Super Admin can create teams." };
  }

  const parsed = createTeamSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Check team fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { data: team, error } = await supabase
    .from("teams")
    .insert({
      name: parsed.data.name,
      description: parsed.data.description || null,
      color: parsed.data.color,
      leader_id: parsed.data.leaderId || null,
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (error || !team) {
    return {
      ok: false,
      message: error?.message?.includes("duplicate")
        ? "A team with that name already exists."
        : error?.message || "Unable to create team.",
    };
  }

  const members = new Set<string>(parsed.data.memberIds);
  if (parsed.data.leaderId) members.add(parsed.data.leaderId);

  if (members.size > 0) {
    await supabase.from("team_members").insert(
      Array.from(members).map((uid) => ({
        team_id: team.id,
        user_id: uid,
        role: uid === parsed.data.leaderId ? "leader" : "member",
      }))
    );

    for (const uid of members) {
      if (uid === ctx.userId) continue;
      const teamRole = uid === parsed.data.leaderId ? "leader" : "member";
      await notifyUserWithEmail(supabase, {
        recipientId: uid,
        actorId: ctx.userId,
        type: "task_assigned",
        prefKey: "task_assigned",
        title: `Added to new team ${parsed.data.name}`,
        message: `${ctx.profile.full_name} added you to team "${parsed.data.name}" (${teamRole}).`,
        actionUrl: `/team/${team.id}`,
        emailPayload: {
          subject: `New Team Workspace: ${parsed.data.name}`,
          eyebrow: "TEAM WORKSPACE",
          title: `Welcome to ${parsed.data.name}`,
          message: `${ctx.profile.full_name} created a team workspace and assigned you as ${teamRole}.`,
          meta: [
            { label: "Team", value: parsed.data.name },
            { label: "Team Role", value: teamRole.toUpperCase() },
          ],
          ctaLabel: "Open Team Workspace",
          actionPath: `/team/${team.id}`,
        },
      });
    }
  }

  revalidatePath("/team");
  revalidatePath("/projects");
  revalidatePath("/workspace");
  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "team",
    entityId: team.id,
    action: "team_created",
    details: { name: parsed.data.name, member_count: members.size },
  });
  revalidatePath("/audit-logs");
  return { ok: true, message: `Team "${parsed.data.name}" created.` };
}

export async function updateTeamAction(input: {
  id: string;
  name: string;
  description?: string;
  color: string;
  leaderId?: string;
  isActive?: boolean;
}): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !isSuperAdminRole(ctx.profile.role)) {
    return { ok: false, message: "Only the Super Admin can edit teams." };
  }

  const { error } = await supabase
    .from("teams")
    .update({
      name: input.name.trim(),
      description: input.description?.trim() || null,
      color: input.color,
      leader_id: input.leaderId || null,
      is_active: input.isActive ?? true,
    })
    .eq("id", input.id);

  if (error) return { ok: false, message: error.message };

  revalidatePath("/team");
  revalidatePath(`/team/${input.id}`);
  revalidatePath("/projects");
  revalidatePath("/workspace");
  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "team",
    entityId: input.id,
    action: "team_updated",
    details: { name: input.name.trim(), is_active: input.isActive ?? true },
  });
  revalidatePath("/audit-logs");
  return { ok: true, message: "Team updated." };
}

export async function addTeamMemberAction(
  teamId: string,
  userId: string,
  role: "leader" | "member" = "member"
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !isSuperAdminRole(ctx.profile.role)) {
    return { ok: false, message: "Only the Super Admin can assign team members." };
  }

  const { error } = await supabase.from("team_members").upsert(
    { team_id: teamId, user_id: userId, role },
    { onConflict: "team_id,user_id" }
  );

  if (error) return { ok: false, message: error.message };

  if (userId !== ctx.userId) {
    const { data: teamRow } = await supabase
      .from("teams")
      .select("name")
      .eq("id", teamId)
      .maybeSingle();

    await notifyUserWithEmail(supabase, {
      recipientId: userId,
      actorId: ctx.userId,
      type: "task_assigned",
      prefKey: "task_assigned",
      title: `Added to team ${teamRow?.name ?? "workspace"}`,
      message: `${ctx.profile.full_name} added you to team "${teamRow?.name ?? "Team"}" (${role}).`,
      actionUrl: `/team/${teamId}`,
      emailPayload: {
        subject: `Team Assignment: ${teamRow?.name ?? "Team Workspace"}`,
        eyebrow: "TEAM WORKSPACE",
        title: `Welcome to ${teamRow?.name ?? "Team Workspace"}`,
        message: `${ctx.profile.full_name} assigned you as a ${role} in this team workspace.`,
        meta: [
          { label: "Team", value: teamRow?.name ?? teamId },
          { label: "Team Role", value: role.toUpperCase() },
        ],
        ctaLabel: "Open Team Workspace",
        actionPath: `/team/${teamId}`,
      },
    });
  }

  revalidatePath("/team");
  revalidatePath(`/team/${teamId}`);
  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "team",
    entityId: teamId,
    action: "team_member_assigned",
    details: { user_id: userId, role },
  });
  revalidatePath("/audit-logs");
  return { ok: true, message: "Team member assigned." };
}

export async function removeTeamMemberAction(
  teamId: string,
  userId: string
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !isSuperAdminRole(ctx.profile.role)) {
    return { ok: false, message: "Only the Super Admin can remove team members." };
  }

  const { error } = await supabase
    .from("team_members")
    .delete()
    .eq("team_id", teamId)
    .eq("user_id", userId);

  if (error) return { ok: false, message: error.message };

  revalidatePath("/team");
  revalidatePath(`/team/${teamId}`);
  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "team",
    entityId: teamId,
    action: "team_member_removed",
    details: { user_id: userId },
  });
  revalidatePath("/audit-logs");
  return { ok: true, message: "Team member removed." };
}
