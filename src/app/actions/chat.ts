"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import { recordAuditLog } from "@/lib/audit";
import type { ActionResult } from "@/app/actions/auth";
import type {
  ChatAdminOverview,
  ChatAttachment,
  ChatConversationType,
  ChatMessage,
  ChatMessageEffect,
  ChatMessageType,
  ChatPoll,
  ChatScheduledMessage,
  ChatUserSettings,
  WallpaperConfig,
} from "@/types/database";

const ALLOWED_WALLPAPERS = new Set([
  "default",
  "ember",
  "ocean",
  "midnight",
  "sage",
  "minimal",
]);

const MAX_ATTACHMENT_BYTES = 52_428_800; // 50 MB
const ALLOWED_MIME_PREFIXES = ["image/", "video/", "audio/"];
const ALLOWED_DOC_MIMES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv",
  "application/zip",
]);

function validateAttachmentMeta(a: {
  storagePath: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
}, conversationId: string): string | null {
  if (!a.storagePath.startsWith(`${conversationId}/`)) {
    return "Invalid attachment storage path.";
  }
  if (a.fileSize < 0 || a.fileSize > MAX_ATTACHMENT_BYTES) {
    return `Attachment "${a.fileName}" exceeds the 50 MB size limit.`;
  }
  const mime = a.mimeType.toLowerCase();
  const allowed =
    ALLOWED_MIME_PREFIXES.some((p) => mime.startsWith(p)) ||
    ALLOWED_DOC_MIMES.has(mime);
  if (!allowed) {
    return `File type "${a.mimeType || "unknown"}" is not permitted.`;
  }
  return null;
}

function sanitizeText(text: string, maxLen = 4000): string {
  return text.replace(/\u0000/g, "").trim().slice(0, maxLen);
}

async function assertChatMember(
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>,
  conversationId: string,
  userId: string
) {
  const { data } = await supabase
    .from("chat_members")
    .select("id, role")
    .eq("conversation_id", conversationId)
    .eq("user_id", userId)
    .maybeSingle();
  return data as { id: string; role: "admin" | "member" } | null;
}

export async function createGroupConversationAction(input: {
  name: string;
  description?: string;
  avatarColor?: string;
  type?: ChatConversationType;
  projectId?: string | null;
  teamId?: string | null;
  memberIds: string[];
}): Promise<ActionResult & { conversationId?: string }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) return { ok: false, message: "Authentication required." };

  const name = sanitizeText(input.name, 120);
  if (name.length < 2) return { ok: false, message: "Channel name must be at least 2 characters." };

  const convType: ChatConversationType =
    input.type === "project" || input.type === "team" ? input.type : "group";

  const { data: conv, error } = await supabase
    .from("chat_conversations")
    .insert({
      name,
      description: input.description ? sanitizeText(input.description, 400) : null,
      type: convType,
      project_id: input.projectId || null,
      team_id: input.teamId || null,
      avatar_color: input.avatarColor || "#FF5800",
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (error || !conv) return { ok: false, message: error?.message || "Failed to create conversation." };

  const unique = new Set<string>(input.memberIds);
  unique.add(ctx.userId);

  const { error: memberError } = await supabase.from("chat_members").insert(
    Array.from(unique).map((uid) => ({
      conversation_id: conv.id,
      user_id: uid,
      role: uid === ctx.userId ? "admin" : "member",
    }))
  );

  if (memberError) {
    return { ok: false, message: memberError.message };
  }

  await supabase.from("chat_messages").insert({
    conversation_id: conv.id,
    sender_id: ctx.userId,
    message_type: "system",
    body: `${ctx.profile.full_name} created this ${convType} channel`,
  });

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "chat",
    entityId: conv.id,
    action: "chat_group_created",
    details: { name, type: convType, member_count: unique.size },
  });

  revalidatePath("/chat");
  return { ok: true, conversationId: conv.id, message: `"${name}" created.` };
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
      await supabase
        .from("chat_members")
        .update({ deleted_at: null, is_archived: false })
        .eq("conversation_id", existingDirect.id)
        .eq("user_id", ctx.userId);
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

export async function sendChatMessageAction(input: {
  conversationId: string;
  body: string;
  messageType?: ChatMessageType;
  effect?: ChatMessageEffect | null;
  replyToId?: string | null;
  forwardedFromId?: string | null;
  forwardedFromName?: string | null;
  linkedTaskId?: string | null;
  linkedProjectId?: string | null;
  mentions?: string[];
  metadata?: Record<string, unknown>;
  attachments?: {
    storagePath: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    attachmentKind: "image" | "video" | "document" | "audio";
    durationSeconds?: number | null;
    caption?: string | null;
  }[];
}): Promise<ActionResult & { messageRecord?: ChatMessage; attachmentRecords?: ChatAttachment[] }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !ctx.profile.is_active) return { ok: false, message: "Authentication required." };

  const member = await assertChatMember(supabase, input.conversationId, ctx.userId);
  if (!member) return { ok: false, message: "You are not a member of this conversation." };

  const { data: conv } = await supabase
    .from("chat_conversations")
    .select("id, name, type, only_admins_send")
    .eq("id", input.conversationId)
    .maybeSingle();

  if (!conv) return { ok: false, message: "Conversation not found." };
  if (conv.only_admins_send && member.role !== "admin") {
    return { ok: false, message: "Only group admins can send messages in this channel." };
  }

  const trimmed = sanitizeText(input.body, 4000);
  const hasAttachments = Boolean(input.attachments && input.attachments.length > 0);
  if (!trimmed && !hasAttachments && !input.linkedTaskId && !input.linkedProjectId) {
    return { ok: false, message: "Message cannot be empty." };
  }

  if (hasAttachments && input.attachments) {
    for (const att of input.attachments) {
      const errMsg = validateAttachmentMeta(att, input.conversationId);
      if (errMsg) return { ok: false, message: errMsg };
    }
  }

  const msgType: ChatMessageType = input.messageType || "text";
  if (msgType === "announcement" && member.role !== "admin") {
    return { ok: false, message: "Only group administrators can send official announcements." };
  }
  const bodyFallback =
    trimmed ||
    (hasAttachments
      ? input.attachments![0].attachmentKind === "audio"
        ? "Voice message"
        : input.attachments![0].fileName
      : input.linkedTaskId
        ? "Shared task reference"
        : "Shared project reference");

  const { data: inserted, error } = await supabase
    .from("chat_messages")
    .insert({
      conversation_id: input.conversationId,
      sender_id: ctx.userId,
      body: bodyFallback,
      message_type: msgType,
      effect: input.effect ?? null,
      reply_to_id: input.replyToId || null,
      forwarded_from_id: input.forwardedFromId || null,
      forwarded_from_name: input.forwardedFromName || null,
      linked_task_id: input.linkedTaskId || null,
      linked_project_id: input.linkedProjectId || null,
      mentions: input.mentions ?? [],
      metadata: input.metadata ?? {},
    })
    .select("*")
    .single();

  if (error || !inserted) {
    return { ok: false, message: error?.message || "Failed to send message." };
  }

  let savedAttachments: ChatAttachment[] = [];
  if (hasAttachments && input.attachments) {
    const { data: attRows, error: attErr } = await supabase
      .from("chat_attachments")
      .insert(
        input.attachments.map((a) => ({
          message_id: inserted.id,
          conversation_id: input.conversationId,
          uploader_id: ctx.userId,
          storage_path: a.storagePath,
          file_name: sanitizeText(a.fileName, 240),
          mime_type: a.mimeType,
          file_size: a.fileSize,
          attachment_kind: a.attachmentKind,
          duration_seconds: a.durationSeconds ?? null,
          caption: a.caption ? sanitizeText(a.caption, 500) : null,
        }))
      )
      .select("*");

    if (!attErr && attRows) {
      savedAttachments = attRows as ChatAttachment[];
    }
  }

  // Mark sender's own read timestamp up to this message
  await supabase
    .from("chat_members")
    .update({
      last_read_at: inserted.created_at,
      last_delivered_at: inserted.created_at,
      is_marked_unread: false,
    })
    .eq("conversation_id", input.conversationId)
    .eq("user_id", ctx.userId);

  // Send in-app mention notifications (without leaking private muted chatter)
  if (input.mentions && input.mentions.length > 0) {
    const { data: members } = await supabase
      .from("chat_members")
      .select("user_id, is_muted")
      .eq("conversation_id", input.conversationId)
      .in("user_id", input.mentions);

    const targets = (members ?? []).filter(
      (m) => m.user_id !== ctx.userId && !m.is_muted
    );
    if (targets.length > 0) {
      await supabase.from("notifications").insert(
        targets.map((m) => ({
          recipient_id: m.user_id,
          actor_id: ctx.userId,
          type: "mention",
          title: `${ctx.profile.full_name} mentioned you in ${conv.name || "Chat"}`,
          message: bodyFallback.slice(0, 140),
          action_url: `/chat?c=${input.conversationId}`,
        }))
      );
    }
  }

  return {
    ok: true,
    messageRecord: inserted as ChatMessage,
    attachmentRecords: savedAttachments,
  };
}

export async function editChatMessageAction(
  messageId: string,
  nextBody: string
): Promise<ActionResult & { messageRecord?: ChatMessage }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const trimmed = sanitizeText(nextBody, 4000);
  if (!trimmed) return { ok: false, message: "Message cannot be empty." };

  const { data: existing } = await supabase
    .from("chat_messages")
    .select("*")
    .eq("id", messageId)
    .maybeSingle();

  if (!existing) return { ok: false, message: "Message not found." };
  if (existing.sender_id !== ctx.userId) {
    return { ok: false, message: "You can only edit your own messages." };
  }
  if (existing.deleted_for_everyone_at) {
    return { ok: false, message: "Cannot edit a deleted message." };
  }
  if (Date.now() - new Date(existing.created_at).getTime() > 24 * 3600_000) {
    return { ok: false, message: "Messages can only be edited within 24 hours." };
  }

  const history = Array.isArray(existing.edit_history) ? existing.edit_history : [];
  const nextHistory = [...history, { body: existing.body, edited_at: new Date().toISOString() }];

  const { data: updated, error } = await supabase
    .from("chat_messages")
    .update({
      body: trimmed,
      edited_at: new Date().toISOString(),
      edit_history: nextHistory,
    })
    .eq("id", messageId)
    .select("*")
    .single();

  if (error || !updated) return { ok: false, message: error?.message || "Failed to edit message." };
  return { ok: true, messageRecord: updated as ChatMessage };
}

export async function deleteChatMessageAction(
  messageId: string,
  mode: "me" | "everyone"
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const { data: msg } = await supabase
    .from("chat_messages")
    .select("*")
    .eq("id", messageId)
    .maybeSingle();

  if (!msg) return { ok: false, message: "Message not found." };
  const member = await assertChatMember(supabase, msg.conversation_id, ctx.userId);
  if (!member) return { ok: false, message: "Access denied." };

  if (mode === "me") {
    const existingList: string[] = Array.isArray(msg.deleted_for_user_ids)
      ? msg.deleted_for_user_ids
      : [];
    const nextList = Array.from(new Set([...existingList, ctx.userId]));
    const { error } = await supabase
      .from("chat_messages")
      .update({ deleted_for_user_ids: nextList })
      .eq("id", messageId);
    if (error) return { ok: false, message: error.message };
    return { ok: true, message: "Message removed from your view." };
  }

  const isOwner = msg.sender_id === ctx.userId;
  const isGroupAdmin = member.role === "admin";
  if (!isOwner && !isGroupAdmin) {
    return { ok: false, message: "Only the sender or group admin can delete for everyone." };
  }
  if (isOwner && !isGroupAdmin && Date.now() - new Date(msg.created_at).getTime() > 48 * 3600_000) {
    return { ok: false, message: "Messages can only be deleted for everyone within 48 hours." };
  }

  const { error } = await supabase
    .from("chat_messages")
    .update({
      deleted_for_everyone_at: new Date().toISOString(),
      body: "This message was deleted",
    })
    .eq("id", messageId);

  if (error) return { ok: false, message: error.message };

  await recordAuditLog(supabase, {
    actorId: ctx.userId,
    entityType: "chat",
    entityId: msg.conversation_id,
    action: "chat_message_deleted_for_everyone",
    details: { message_id: messageId },
  });

  return { ok: true, message: "Message deleted for everyone." };
}

export async function toggleReactionAction(
  messageId: string,
  conversationId: string,
  emoji: string
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const cleanEmoji = sanitizeText(emoji, 16);
  if (!cleanEmoji) return { ok: false, message: "Invalid reaction." };

  const { data: existing } = await supabase
    .from("chat_message_reactions")
    .select("id")
    .eq("message_id", messageId)
    .eq("user_id", ctx.userId)
    .eq("emoji", cleanEmoji)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("chat_message_reactions")
      .delete()
      .eq("id", existing.id);
    if (error) return { ok: false, message: error.message };
    return { ok: true };
  }

  const { error } = await supabase.from("chat_message_reactions").insert({
    message_id: messageId,
    conversation_id: conversationId,
    user_id: ctx.userId,
    emoji: cleanEmoji,
  });

  if (error) return { ok: false, message: error.message };
  return { ok: true };
}

export async function togglePinMessageAction(
  conversationId: string,
  messageId: string
): Promise<ActionResult & { pinned?: boolean }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const { data: existing } = await supabase
    .from("chat_pinned_messages")
    .select("id")
    .eq("conversation_id", conversationId)
    .eq("message_id", messageId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("chat_pinned_messages")
      .delete()
      .eq("id", existing.id);
    if (error) return { ok: false, message: error.message };
    return { ok: true, pinned: false, message: "Message unpinned." };
  }

  const { error } = await supabase.from("chat_pinned_messages").insert({
    conversation_id: conversationId,
    message_id: messageId,
    pinned_by: ctx.userId,
  });

  if (error) return { ok: false, message: error.message };
  return { ok: true, pinned: true, message: "Message pinned to conversation." };
}

export async function toggleSaveMessageAction(
  conversationId: string,
  messageId: string
): Promise<ActionResult & { saved?: boolean }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const { data: existing } = await supabase
    .from("chat_saved_messages")
    .select("id")
    .eq("user_id", ctx.userId)
    .eq("message_id", messageId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("chat_saved_messages")
      .delete()
      .eq("id", existing.id);
    if (error) return { ok: false, message: error.message };
    return { ok: true, saved: false, message: "Removed from saved messages." };
  }

  const { error } = await supabase.from("chat_saved_messages").insert({
    user_id: ctx.userId,
    conversation_id: conversationId,
    message_id: messageId,
  });

  if (error) return { ok: false, message: error.message };
  return { ok: true, saved: true, message: "Saved to bookmarks." };
}

export async function forwardMessageAction(input: {
  sourceMessageId: string;
  targetConversationIds: string[];
}): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  if (input.targetConversationIds.length === 0) {
    return { ok: false, message: "Select at least one destination chat." };
  }

  const { data: src } = await supabase
    .from("chat_messages")
    .select("*")
    .eq("id", input.sourceMessageId)
    .maybeSingle();

  if (!src || src.deleted_for_everyone_at) {
    return { ok: false, message: "Source message unavailable for forwarding." };
  }

  const { data: senderProfile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", src.sender_id)
    .maybeSingle();

  const { data: srcAtts } = await supabase
    .from("chat_attachments")
    .select("*")
    .eq("message_id", src.id);

  let forwardedCount = 0;
  for (const targetConvId of input.targetConversationIds) {
    const res = await sendChatMessageAction({
      conversationId: targetConvId,
      body: src.body,
      messageType: (src.message_type as ChatMessageType) || "text",
      forwardedFromId: src.id,
      forwardedFromName: senderProfile?.full_name || "Colleague",
      linkedTaskId: src.linked_task_id,
      linkedProjectId: src.linked_project_id,
      attachments: (srcAtts ?? []).map((a) => ({
        storagePath: a.storage_path,
        fileName: a.file_name,
        mimeType: a.mime_type,
        fileSize: Number(a.file_size),
        attachmentKind: a.attachment_kind as "image" | "video" | "document" | "audio",
        durationSeconds: a.duration_seconds,
        caption: a.caption,
      })),
    });
    if (res.ok) forwardedCount += 1;
  }

  return forwardedCount > 0
    ? { ok: true, message: `Forwarded to ${forwardedCount} conversation${forwardedCount === 1 ? "" : "s"}.` }
    : { ok: false, message: "Could not forward message to selected chats." };
}

export async function markConversationStatusAction(
  conversationId: string,
  mode: "delivered" | "read"
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const nowIso = new Date().toISOString();

  // Check user's read receipt privacy setting
  let sendReadReceipt = true;
  if (mode === "read") {
    const { data: prefs } = await supabase
      .from("chat_user_settings")
      .select("read_receipts_enabled")
      .eq("user_id", ctx.userId)
      .maybeSingle();
    if (prefs && prefs.read_receipts_enabled === false) {
      sendReadReceipt = false;
    }
  }

  const memberUpdate: Record<string, unknown> = {
    last_delivered_at: nowIso,
  };
  if (mode === "read") {
    memberUpdate.last_read_at = nowIso;
    memberUpdate.is_marked_unread = false;
  }

  await supabase
    .from("chat_members")
    .update(memberUpdate)
    .eq("conversation_id", conversationId)
    .eq("user_id", ctx.userId);

  // Upsert per-message receipts for recent incoming messages in this conversation
  const { data: recentIncoming } = await supabase
    .from("chat_messages")
    .select("id")
    .eq("conversation_id", conversationId)
    .neq("sender_id", ctx.userId)
    .order("created_at", { ascending: false })
    .limit(60);

  if (recentIncoming && recentIncoming.length > 0) {
    const rows = recentIncoming.map((m) => ({
      message_id: m.id,
      conversation_id: conversationId,
      user_id: ctx.userId,
      delivered_at: nowIso,
      ...(mode === "read" && sendReadReceipt ? { read_at: nowIso } : {}),
    }));

    await supabase
      .from("chat_message_receipts")
      .upsert(rows, { onConflict: "message_id,user_id" });
  }

  return { ok: true };
}

export async function updateConversationPrefsAction(
  conversationId: string,
  prefs: {
    isPinned?: boolean;
    isArchived?: boolean;
    isMuted?: boolean;
    isFavorite?: boolean;
    isMarkedUnread?: boolean;
    customNickname?: string | null;
    wallpaperOverride?: WallpaperConfig | null;
    clearHistory?: boolean;
    deleteForMe?: boolean;
  }
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const nowIso = new Date().toISOString();
  const payload: Record<string, unknown> = {};
  if (prefs.isPinned !== undefined) payload.is_pinned = prefs.isPinned;
  if (prefs.isArchived !== undefined) payload.is_archived = prefs.isArchived;
  if (prefs.isMuted !== undefined) payload.is_muted = prefs.isMuted;
  if (prefs.isFavorite !== undefined) payload.is_favorite = prefs.isFavorite;
  if (prefs.isMarkedUnread !== undefined) payload.is_marked_unread = prefs.isMarkedUnread;
  if (prefs.customNickname !== undefined) {
    payload.custom_nickname = prefs.customNickname ? sanitizeText(prefs.customNickname, 80) : null;
  }
  if (prefs.wallpaperOverride !== undefined) payload.wallpaper_override = prefs.wallpaperOverride;
  if (prefs.clearHistory) payload.cleared_at = nowIso;
  if (prefs.deleteForMe) {
    payload.cleared_at = nowIso;
    payload.deleted_at = nowIso;
  }

  const { error } = await supabase
    .from("chat_members")
    .update(payload)
    .eq("conversation_id", conversationId)
    .eq("user_id", ctx.userId);

  if (error) return { ok: false, message: error.message };
  revalidatePath("/chat");
  return { ok: true };
}

export async function updateGroupSettingsAction(input: {
  conversationId: string;
  name: string;
  description?: string;
  avatarColor?: string;
  onlyAdminsSend?: boolean;
  onlyAdminsEdit?: boolean;
}): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const member = await assertChatMember(supabase, input.conversationId, ctx.userId);
  if (!member) return { ok: false, message: "Membership required." };

  const { data: conv } = await supabase
    .from("chat_conversations")
    .select("name, only_admins_edit")
    .eq("id", input.conversationId)
    .maybeSingle();

  if (!conv) return { ok: false, message: "Group not found." };
  if ((conv.only_admins_edit ?? true) && member.role !== "admin") {
    return { ok: false, message: "Only group admins can update group info." };
  }

  const cleanName = sanitizeText(input.name, 120);
  if (cleanName.length < 2) return { ok: false, message: "Group name must be at least 2 characters." };

  const updates: Record<string, unknown> = {
    name: cleanName,
    description: input.description ? sanitizeText(input.description, 400) : null,
  };
  if (input.avatarColor) updates.avatar_color = input.avatarColor;
  if (member.role === "admin") {
    if (input.onlyAdminsSend !== undefined) updates.only_admins_send = input.onlyAdminsSend;
    if (input.onlyAdminsEdit !== undefined) updates.only_admins_edit = input.onlyAdminsEdit;
  }

  const { error } = await supabase
    .from("chat_conversations")
    .update(updates)
    .eq("id", input.conversationId);

  if (error) return { ok: false, message: error.message };

  if (cleanName !== conv.name) {
    await supabase.from("chat_messages").insert({
      conversation_id: input.conversationId,
      sender_id: ctx.userId,
      message_type: "system",
      body: `${ctx.profile.full_name} renamed the group to "${cleanName}"`,
    });
  }

  revalidatePath("/chat");
  return { ok: true, message: "Group updated." };
}

export async function manageGroupMemberAction(input: {
  conversationId: string;
  targetUserId: string;
  action: "add" | "remove" | "promote" | "demote" | "leave";
}): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const actor = await assertChatMember(supabase, input.conversationId, ctx.userId);
  if (!actor) return { ok: false, message: "Membership required." };

  if (input.action === "leave") {
    const { error } = await supabase
      .from("chat_members")
      .delete()
      .eq("conversation_id", input.conversationId)
      .eq("user_id", ctx.userId);
    if (error) return { ok: false, message: error.message };

    await supabase.from("chat_messages").insert({
      conversation_id: input.conversationId,
      sender_id: ctx.userId,
      message_type: "system",
      body: `${ctx.profile.full_name} left the group`,
    });
    revalidatePath("/chat");
    return { ok: true, message: "Left group." };
  }

  if (actor.role !== "admin") {
    return { ok: false, message: "Only group admins can manage members." };
  }

  const { data: targetProfile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", input.targetUserId)
    .maybeSingle();
  const targetName = targetProfile?.full_name || "Member";

  if (input.action === "add") {
    const { error } = await supabase.from("chat_members").insert({
      conversation_id: input.conversationId,
      user_id: input.targetUserId,
      role: "member",
    });
    if (error) return { ok: false, message: error.message };
    await supabase.from("chat_messages").insert({
      conversation_id: input.conversationId,
      sender_id: ctx.userId,
      message_type: "system",
      body: `${ctx.profile.full_name} added ${targetName}`,
    });
    return { ok: true, message: `${targetName} added.` };
  }

  if (input.action === "remove") {
    const { error } = await supabase
      .from("chat_members")
      .delete()
      .eq("conversation_id", input.conversationId)
      .eq("user_id", input.targetUserId);
    if (error) return { ok: false, message: error.message };
    await supabase.from("chat_messages").insert({
      conversation_id: input.conversationId,
      sender_id: ctx.userId,
      message_type: "system",
      body: `${ctx.profile.full_name} removed ${targetName}`,
    });
    return { ok: true, message: `${targetName} removed.` };
  }

  const nextRole = input.action === "promote" ? "admin" : "member";
  const { error } = await supabase
    .from("chat_members")
    .update({ role: nextRole })
    .eq("conversation_id", input.conversationId)
    .eq("user_id", input.targetUserId);
  if (error) return { ok: false, message: error.message };

  await supabase.from("chat_messages").insert({
    conversation_id: input.conversationId,
    sender_id: ctx.userId,
    message_type: "system",
    body: `${targetName} is ${nextRole === "admin" ? "now a group admin" : "no longer a group admin"}`,
  });

  return { ok: true, message: `${targetName} updated to ${nextRole}.` };
}

export async function addGroupMemberAction(
  conversationId: string,
  userId: string
): Promise<ActionResult> {
  return manageGroupMemberAction({
    conversationId,
    targetUserId: userId,
    action: "add",
  });
}

export async function loadOlderMessagesAction(input: {
  conversationId: string;
  beforeCreatedAt: string;
  limit?: number;
}): Promise<{
  ok: boolean;
  messages: ChatMessage[];
  attachments: ChatAttachment[];
  hasMore: boolean;
}> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, messages: [], attachments: [], hasMore: false };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, messages: [], attachments: [], hasMore: false };

  const limit = Math.min(80, Math.max(10, input.limit ?? 35));
  const { data: rows } = await supabase
    .from("chat_messages")
    .select("*")
    .eq("conversation_id", input.conversationId)
    .lt("created_at", input.beforeCreatedAt)
    .order("created_at", { ascending: false })
    .limit(limit + 1);

  const list = (rows ?? []) as ChatMessage[];
  const hasMore = list.length > limit;
  const trimmed = list.slice(0, limit).reverse();

  let attachments: ChatAttachment[] = [];
  if (trimmed.length > 0) {
    const msgIds = trimmed.map((m) => m.id);
    const { data: atts } = await supabase
      .from("chat_attachments")
      .select("*")
      .in("message_id", msgIds);

    if (atts && atts.length > 0) {
      const signed = await Promise.all(
        (atts as ChatAttachment[]).map(async (att) => {
          const { data } = await supabase.storage
            .from("chat-media")
            .createSignedUrl(att.storage_path, 3600);
          return { ...att, signed_url: data?.signedUrl ?? null };
        })
      );
      attachments = signed;
    }
  }

  return { ok: true, messages: trimmed, attachments, hasMore };
}

export async function searchConversationMessagesAction(
  conversationId: string,
  query: string
): Promise<{ ok: boolean; messages: ChatMessage[] }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, messages: [] };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, messages: [] };

  const q = sanitizeText(query, 100);
  if (!q) return { ok: true, messages: [] };

  const { data } = await supabase
    .from("chat_messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .ilike("body", `%${q}%`)
    .is("deleted_for_everyone_at", null)
    .order("created_at", { ascending: false })
    .limit(40);

  return { ok: true, messages: (data ?? []) as ChatMessage[] };
}

export async function getSignedAttachmentUrlsAction(
  paths: string[]
): Promise<Record<string, string>> {
  const supabase = await createServerSupabaseClient();
  if (!supabase || paths.length === 0) return {};

  const ctx = await getSessionContext();
  if (!ctx) return {};

  const result: Record<string, string> = {};
  await Promise.all(
    paths.slice(0, 40).map(async (p) => {
      const { data } = await supabase.storage.from("chat-media").createSignedUrl(p, 3600);
      if (data?.signedUrl) result[p] = data.signedUrl;
    })
  );
  return result;
}

export async function updateChatUserSettingsAction(input: {
  soundEnabled: boolean;
  desktopNotifications: boolean;
  readReceiptsEnabled: boolean;
  showLastSeen: boolean;
  showOnlineStatus: boolean;
  enterToSend: boolean;
  autoDownloadMedia: boolean;
  wallpaper: string;
  wallpaperConfig?: WallpaperConfig | null;
  statusMessage?: string;
  presenceState?: "available" | "in_meeting" | "dnd";
}): Promise<ActionResult & { settings?: ChatUserSettings }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const wallpaper = ALLOWED_WALLPAPERS.has(input.wallpaper) ? input.wallpaper : "default";
  const { data, error } = await supabase
    .from("chat_user_settings")
    .upsert(
      {
        user_id: ctx.userId,
        sound_enabled: input.soundEnabled,
        desktop_notifications: input.desktopNotifications,
        read_receipts_enabled: input.readReceiptsEnabled,
        show_last_seen: input.showLastSeen,
        show_online_status: input.showOnlineStatus,
        enter_to_send: input.enterToSend,
        auto_download_media: input.autoDownloadMedia,
        wallpaper,
        ...(input.wallpaperConfig !== undefined ? { wallpaper_config: input.wallpaperConfig ?? {} } : {}),
      },
      { onConflict: "user_id" }
    )
    .select("*")
    .single();

  if (error) return { ok: false, message: error.message };

  const profileUpdates: Record<string, unknown> = {};
  if (input.statusMessage !== undefined) {
    profileUpdates.status_message = sanitizeText(input.statusMessage, 160) || "Available";
  }
  if (input.presenceState !== undefined) {
    profileUpdates.presence_state = input.presenceState;
  }
  if (Object.keys(profileUpdates).length > 0) {
    await supabase.from("profiles").update(profileUpdates).eq("id", ctx.userId);
  }

  return { ok: true, settings: data as ChatUserSettings, message: "MChat settings saved." };
}

export async function updatePresenceStateAction(
  presenceState: "available" | "in_meeting" | "dnd"
): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase unavailable." };
  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const { error } = await supabase
    .from("profiles")
    .update({ presence_state: presenceState, last_seen_at: new Date().toISOString() })
    .eq("id", ctx.userId);
  if (error) return { ok: false, message: error.message };
  return { ok: true };
}

export async function createPollAction(input: {
  conversationId: string;
  question: string;
  options: string[];
  allowMultiple: boolean;
}): Promise<ActionResult & { messageRecord?: ChatMessage; pollRecord?: ChatPoll }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase unavailable." };
  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const member = await assertChatMember(supabase, input.conversationId, ctx.userId);
  if (!member) return { ok: false, message: "You are not a member of this chat." };

  const cleanQ = sanitizeText(input.question, 240);
  const cleanOpts = input.options.map((o) => sanitizeText(o, 100)).filter(Boolean).slice(0, 8);
  if (cleanQ.length < 2 || cleanOpts.length < 2) {
    return { ok: false, message: "Provide a question and at least 2 options." };
  }

  const { data: msg, error: msgErr } = await supabase
    .from("chat_messages")
    .insert({
      conversation_id: input.conversationId,
      sender_id: ctx.userId,
      message_type: "poll",
      body: `Poll: ${cleanQ}`,
    })
    .select("*")
    .single();

  if (msgErr || !msg) return { ok: false, message: msgErr?.message || "Failed to create poll." };

  const { data: poll, error: pollErr } = await supabase
    .from("chat_polls")
    .insert({
      conversation_id: input.conversationId,
      message_id: msg.id,
      creator_id: ctx.userId,
      question: cleanQ,
      options: cleanOpts,
      allow_multiple: input.allowMultiple,
    })
    .select("*")
    .single();

  if (pollErr || !poll) return { ok: false, message: pollErr?.message || "Failed to store poll." };
  return { ok: true, messageRecord: msg as ChatMessage, pollRecord: poll as ChatPoll };
}

export async function votePollAction(input: {
  pollId: string;
  conversationId: string;
  optionIndex: number;
  allowMultiple: boolean;
}): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase unavailable." };
  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const { data: poll } = await supabase
    .from("chat_polls")
    .select("is_closed")
    .eq("id", input.pollId)
    .maybeSingle();
  if (!poll || poll.is_closed) return { ok: false, message: "This poll is closed." };

  const { data: existing } = await supabase
    .from("chat_poll_votes")
    .select("id")
    .eq("poll_id", input.pollId)
    .eq("user_id", ctx.userId)
    .eq("option_index", input.optionIndex)
    .maybeSingle();

  if (existing) {
    await supabase.from("chat_poll_votes").delete().eq("id", existing.id);
    return { ok: true };
  }

  if (!input.allowMultiple) {
    await supabase
      .from("chat_poll_votes")
      .delete()
      .eq("poll_id", input.pollId)
      .eq("user_id", ctx.userId);
  }

  const { error } = await supabase.from("chat_poll_votes").insert({
    poll_id: input.pollId,
    conversation_id: input.conversationId,
    user_id: ctx.userId,
    option_index: input.optionIndex,
  });

  if (error) return { ok: false, message: error.message };
  return { ok: true };
}

export async function scheduleChatMessageAction(input: {
  conversationId: string;
  body: string;
  scheduledForIso: string;
  effect?: ChatMessageEffect | null;
}): Promise<ActionResult & { scheduledRecord?: ChatScheduledMessage }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase unavailable." };
  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const member = await assertChatMember(supabase, input.conversationId, ctx.userId);
  if (!member) return { ok: false, message: "Membership required." };

  const cleanBody = sanitizeText(input.body, 4000);
  if (!cleanBody) return { ok: false, message: "Message cannot be empty." };
  const targetMs = new Date(input.scheduledForIso).getTime();
  if (!Number.isFinite(targetMs) || targetMs <= Date.now()) {
    return { ok: false, message: "Select a future date and time." };
  }

  const { data, error } = await supabase
    .from("chat_scheduled_messages")
    .insert({
      conversation_id: input.conversationId,
      sender_id: ctx.userId,
      body: cleanBody,
      message_type: "text",
      effect: input.effect ?? null,
      scheduled_for: new Date(targetMs).toISOString(),
    })
    .select("*")
    .single();

  if (error || !data) return { ok: false, message: error?.message || "Scheduling failed." };
  return { ok: true, scheduledRecord: data as ChatScheduledMessage, message: "Message scheduled." };
}

export async function updateScheduledMessageAction(input: {
  id: string;
  body?: string;
  scheduledForIso?: string;
  cancel?: boolean;
}): Promise<ActionResult & { scheduledRecord?: ChatScheduledMessage }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase unavailable." };
  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const updates: Record<string, unknown> = {};
  if (input.cancel) updates.status = "cancelled";
  if (input.body !== undefined) updates.body = sanitizeText(input.body, 4000);
  if (input.scheduledForIso) updates.scheduled_for = new Date(input.scheduledForIso).toISOString();

  const { data, error } = await supabase
    .from("chat_scheduled_messages")
    .update(updates)
    .eq("id", input.id)
    .eq("sender_id", ctx.userId)
    .select("*")
    .single();

  if (error) return { ok: false, message: error.message };
  return { ok: true, scheduledRecord: data as ChatScheduledMessage };
}

export async function dispatchDueScheduledMessagesAction(): Promise<{ dispatched: number }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { dispatched: 0 };
  const ctx = await getSessionContext();
  if (!ctx) return { dispatched: 0 };

  const nowIso = new Date().toISOString();
  const { data: due } = await supabase
    .from("chat_scheduled_messages")
    .select("*")
    .eq("sender_id", ctx.userId)
    .eq("status", "pending")
    .lte("scheduled_for", nowIso)
    .limit(20);

  let count = 0;
  for (const row of due ?? []) {
    const res = await sendChatMessageAction({
      conversationId: row.conversation_id,
      body: row.body,
      messageType: (row.message_type as ChatMessageType) || "text",
      effect: (row.effect as ChatMessageEffect) || null,
    });
    if (res.ok && res.messageRecord) {
      await supabase
        .from("chat_scheduled_messages")
        .update({ status: "sent", sent_message_id: res.messageRecord.id })
        .eq("id", row.id);
      count += 1;
    }
  }
  return { dispatched: count };
}

export async function createMessageReminderAction(input: {
  conversationId: string;
  messageId: string;
  remindAtIso: string;
  note?: string;
}): Promise<ActionResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase unavailable." };
  const ctx = await getSessionContext();
  if (!ctx) return { ok: false, message: "Authentication required." };

  const targetMs = new Date(input.remindAtIso).getTime();
  if (!Number.isFinite(targetMs) || targetMs <= Date.now()) {
    return { ok: false, message: "Choose a future reminder time." };
  }

  const { error } = await supabase.from("chat_message_reminders").insert({
    user_id: ctx.userId,
    conversation_id: input.conversationId,
    message_id: input.messageId,
    remind_at: new Date(targetMs).toISOString(),
    note: input.note ? sanitizeText(input.note, 200) : null,
  });

  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Reminder set for this message." };
}

export async function translateMessageAction(
  text: string,
  targetLang: string
): Promise<{ ok: boolean; translatedText?: string; message?: string }> {
  const clean = sanitizeText(text, 500);
  if (!clean) return { ok: false, message: "Nothing to translate." };
  try {
    const langPair = `en|${targetLang}`;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=${encodeURIComponent(langPair)}`;
    const res = await fetch(url, { next: { revalidate: 3600 } });
    if (!res.ok) throw new Error("Translation service unreachable");
    const json = (await res.json()) as {
      responseData?: { translatedText?: string };
      responseStatus?: number;
    };
    const out = json.responseData?.translatedText;
    if (!out) throw new Error("Translation unavailable");
    return { ok: true, translatedText: out };
  } catch {
    return { ok: false, message: "Translation service temporarily unavailable." };
  }
}

export async function updateChatPresenceAction(): Promise<void> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return;

  const ctx = await getSessionContext();
  if (!ctx) return;

  await supabase
    .from("profiles")
    .update({ last_seen_at: new Date().toISOString() })
    .eq("id", ctx.userId);
}

export async function getChatAdminOverviewAction(): Promise<{
  ok: boolean;
  overview?: ChatAdminOverview;
  message?: string;
}> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const ctx = await getSessionContext();
  if (!ctx || !canPerform(ctx.profile.role, "manage_users")) {
    return { ok: false, message: "Administrator access required." };
  }

  const { data, error } = await supabase.rpc("get_chat_admin_overview");
  if (error) return { ok: false, message: error.message };

  return { ok: true, overview: data as ChatAdminOverview };
}
