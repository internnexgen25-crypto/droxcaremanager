"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import type { ActionResult } from "@/app/actions/auth";

export async function createGroupConversationAction(input: {
  name: string;
  description?: string;
  avatarColor?: string;
  memberIds: string[];
}): Promise<ActionResult & { conversationId?: string }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) return { ok: false, message: "Authentication required." };

  const name = input.name.trim();
  if (name.length < 2) return { ok: false, message: "Group name must be at least 2 characters." };

  const { data: conv, error } = await supabase
    .from("chat_conversations")
    .insert({
      name,
      description: input.description?.trim() || null,
      type: "group",
      avatar_color: input.avatarColor || "#FF5800",
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (error || !conv) return { ok: false, message: error?.message || "Failed to create group." };

  const unique = new Set<string>(input.memberIds);
  unique.add(ctx.userId);

  await supabase.from("chat_members").insert(
    Array.from(unique).map((uid) => ({
      conversation_id: conv.id,
      user_id: uid,
      role: uid === ctx.userId ? "admin" : "member",
    }))
  );

  revalidatePath("/chat");
  return { ok: true, conversationId: conv.id, message: `Group "${name}" created.` };
}

export async function startDirectChatAction(
  targetUserId: string
): Promise<ActionResult & { conversationId?: string }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) return { ok: false, message: "Authentication required." };

  if (targetUserId === ctx.userId) {
    return { ok: false, message: "Select a different colleague to message." };
  }

  // Check if direct conversation already exists between these two users
  const [mineRes, theirsRes] = await Promise.all([
    supabase.from("chat_members").select("conversation_id").eq("user_id", ctx.userId),
    supabase.from("chat_members").select("conversation_id").eq("user_id", targetUserId),
  ]);

  const myIds = new Set((mineRes.data ?? []).map((r) => r.conversation_id));
  const shared = (theirsRes.data ?? [])
    .map((r) => r.conversation_id)
    .filter((id) => myIds.has(id));

  if (shared.length > 0) {
    const { data: existingDirect } = await supabase
      .from("chat_conversations")
      .select("id")
      .in("id", shared)
      .eq("type", "direct")
      .limit(1)
      .maybeSingle();

    if (existingDirect) {
      return { ok: true, conversationId: existingDirect.id };
    }
  }

  const { data: conv, error } = await supabase
    .from("chat_conversations")
    .insert({
      type: "direct",
      avatar_color: "#121214",
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (error || !conv) return { ok: false, message: error?.message || "Failed to start chat." };

  await supabase.from("chat_members").insert([
    { conversation_id: conv.id, user_id: ctx.userId, role: "admin" },
    { conversation_id: conv.id, user_id: targetUserId, role: "member" },
  ]);

  revalidatePath("/chat");
  return { ok: true, conversationId: conv.id };
}

export async function sendChatMessageAction(
  conversationId: string,
  body: string
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) return { ok: false, message: "Authentication required." };

  const trimmed = body.trim();
  if (!trimmed) return { ok: false, message: "Message cannot be empty." };

  const { error } = await supabase.from("chat_messages").insert({
    conversation_id: conversationId,
    sender_id: ctx.userId,
    body: trimmed,
  });

  if (error) return { ok: false, message: error.message };
  return { ok: true };
}

export async function addGroupMemberAction(
  conversationId: string,
  userId: string
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const { error } = await supabase.from("chat_members").insert({
    conversation_id: conversationId,
    user_id: userId,
    role: "member",
  });

  if (error) return { ok: false, message: error.message };
  revalidatePath("/chat");
  return { ok: true, message: "Member added to group." };
}
