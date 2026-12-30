import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerform } from "@/lib/auth/permissions";
import type { AuthenticatedContext } from "@/lib/auth/session";
import type {
  ChatAttachment,
  ChatConversation,
  ChatMember,
  ChatMessage,
  ChatMessageReaction,
  ChatMessageReceipt,
  ChatPinnedMessage,
  ChatPoll,
  ChatPollVote,
  ChatScheduledMessage,
  ChatUserSettings,
} from "@/types/database";
import {
  DEFAULT_CHAT_SETTINGS,
  type ChatConvSummary,
  type ChatProfileLite,
  type ChatProjectLite,
  type ChatTaskLite,
  type ChatTeamLite,
} from "@/components/chat/chat-types";

export async function loadMChatServerState(ctx: AuthenticatedContext) {
  const supabase = await createServerSupabaseClient();

  let conversations: ChatConvSummary[] = [];
  let messages: ChatMessage[] = [];
  let attachments: ChatAttachment[] = [];
  let reactions: ChatMessageReaction[] = [];
  let receipts: ChatMessageReceipt[] = [];
  let pins: ChatPinnedMessage[] = [];
  let polls: ChatPoll[] = [];
  let pollVotes: ChatPollVote[] = [];
  let scheduledMessages: ChatScheduledMessage[] = [];
  let savedMessageIds: string[] = [];
  let teamMembers: ChatProfileLite[] = [];
  let projects: ChatProjectLite[] = [];
  let tasks: ChatTaskLite[] = [];
  let teams: ChatTeamLite[] = [];
  let mySettings: ChatUserSettings = { ...DEFAULT_CHAT_SETTINGS, user_id: ctx.userId };

  if (supabase) {
    const [
      convRes,
      memberRes,
      msgRes,
      attRes,
      reactRes,
      receiptRes,
      pinRes,
      savedRes,
      pollsRes,
      pollVotesRes,
      schedRes,
      profilesRes,
      deptsRes,
      teamsRes,
      teamMembersRes,
      projectsRes,
      tasksRes,
      chatSettingsRes,
    ] = await Promise.all([
      supabase
        .from("chat_conversations")
        .select("*")
        .order("last_message_at", { ascending: false }),
      supabase.from("chat_members").select("*"),
      supabase
        .from("chat_messages")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(450),
      supabase
        .from("chat_attachments")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(300),
      supabase.from("chat_message_reactions").select("*").limit(1000),
      supabase.from("chat_message_receipts").select("*").limit(1500),
      supabase.from("chat_pinned_messages").select("*").order("created_at", { ascending: false }),
      supabase.from("chat_saved_messages").select("message_id").eq("user_id", ctx.userId),
      supabase.from("chat_polls").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.from("chat_poll_votes").select("*").limit(1000),
      supabase
        .from("chat_scheduled_messages")
        .select("*")
        .eq("sender_id", ctx.userId)
        .eq("status", "pending")
        .order("scheduled_for", { ascending: true }),
      supabase
        .from("profiles")
        .select(
          "id, full_name, role, designation, avatar_url, department_id, status_message, last_seen_at, presence_state"
        )
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("full_name", { ascending: true }),
      supabase.from("departments").select("id, name").is("deleted_at", null),
      supabase.from("teams").select("id, name, color").eq("is_active", true).order("name"),
      supabase.from("team_members").select("team_id, user_id"),
      supabase
        .from("projects")
        .select("id, code, name, status, color, team_id")
        .is("deleted_at", null)
        .order("name")
        .limit(100),
      supabase
        .from("tasks")
        .select("id, task_code, title, status, priority, project_id")
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .limit(120),
      supabase.from("chat_user_settings").select("*"),
    ]);

    const deptMap = new Map(
      ((deptsRes.data ?? []) as { id: string; name: string }[]).map((d) => [d.id, d.name])
    );

    const teamMemberRows = (teamMembersRes.data ?? []) as { team_id: string; user_id: string }[];
    const membersByTeam = new Map<string, string[]>();
    for (const tm of teamMemberRows) {
      const arr = membersByTeam.get(tm.team_id) ?? [];
      arr.push(tm.user_id);
      membersByTeam.set(tm.team_id, arr);
    }

    teams = ((teamsRes.data ?? []) as { id: string; name: string; color: string }[]).map((t) => ({
      ...t,
      memberIds: membersByTeam.get(t.id) ?? [],
    }));

    const teamNamesByUser = new Map<string, string[]>();
    for (const t of teams) {
      for (const uid of t.memberIds) {
        const arr = teamNamesByUser.get(uid) ?? [];
        arr.push(t.name);
        teamNamesByUser.set(uid, arr);
      }
    }

    const settingsByUser = new Map<string, ChatUserSettings>();
    for (const s of (chatSettingsRes.data ?? []) as ChatUserSettings[]) {
      settingsByUser.set(s.user_id, s);
      if (s.user_id === ctx.userId) mySettings = s;
    }

    teamMembers = ((profilesRes.data ?? []) as ChatProfileLite[]).map((p) => ({
      ...p,
      departmentName: p.department_id ? deptMap.get(p.department_id) ?? null : null,
      teamNames: teamNamesByUser.get(p.id) ?? [],
      chatSettings: settingsByUser.get(p.id) ?? null,
    }));

    const allMembers = (memberRes.data ?? []) as ChatMember[];
    const membersByConv = new Map<string, ChatMember[]>();
    for (const m of allMembers) {
      const arr = membersByConv.get(m.conversation_id) ?? [];
      arr.push(m);
      membersByConv.set(m.conversation_id, arr);
    }

    messages = ((msgRes.data ?? []) as ChatMessage[]).reverse();

    const lastMsgByConv = new Map<string, ChatMessage>();
    for (const m of messages) {
      if (!m.deleted_for_user_ids?.includes(ctx.userId)) {
        lastMsgByConv.set(m.conversation_id, m);
      }
    }

    conversations = ((convRes.data ?? []) as ChatConversation[])
      .map((c) => {
        const cMembers = membersByConv.get(c.id) ?? [];
        const myM = cMembers.find((m) => m.user_id === ctx.userId) ?? null;
        if (myM?.deleted_at) return null;

        const lastReadMs = myM?.last_read_at ? new Date(myM.last_read_at).getTime() : 0;
        const clearedMs = myM?.cleared_at ? new Date(myM.cleared_at).getTime() : 0;
        const unread = messages.filter((m) => {
          if (m.conversation_id !== c.id) return false;
          if (m.sender_id === ctx.userId) return false;
          if (m.deleted_for_user_ids?.includes(ctx.userId)) return false;
          const ts = new Date(m.created_at).getTime();
          return ts > Math.max(lastReadMs, clearedMs);
        }).length;

        const lastM = lastMsgByConv.get(c.id);
        return {
          ...c,
          members: cMembers,
          memberIds: cMembers.map((m) => m.user_id),
          myMembership: myM,
          lastMessage: lastM?.body ?? null,
          lastMessageSenderId: lastM?.sender_id ?? null,
          unreadCount: myM?.is_marked_unread ? Math.max(1, unread) : unread,
        };
      })
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    const rawAtts = (attRes.data ?? []) as ChatAttachment[];
    attachments = await Promise.all(
      rawAtts.map(async (a) => {
        const { data } = await supabase.storage
          .from("chat-media")
          .createSignedUrl(a.storage_path, 3600);
        return { ...a, signed_url: data?.signedUrl ?? null };
      })
    );

    reactions = (reactRes.data ?? []) as ChatMessageReaction[];
    receipts = (receiptRes.data ?? []) as ChatMessageReceipt[];
    pins = (pinRes.data ?? []) as ChatPinnedMessage[];
    polls = (pollsRes.data ?? []) as ChatPoll[];
    pollVotes = (pollVotesRes.data ?? []) as ChatPollVote[];
    scheduledMessages = (schedRes.data ?? []) as ChatScheduledMessage[];
    savedMessageIds = ((savedRes.data ?? []) as { message_id: string }[]).map((r) => r.message_id);
    if (projectsRes.data) projects = projectsRes.data as ChatProjectLite[];
    if (tasksRes.data) tasks = tasksRes.data as ChatTaskLite[];
  }

  return {
    conversations,
    messages,
    attachments,
    reactions,
    receipts,
    pins,
    polls,
    pollVotes,
    scheduledMessages,
    savedMessageIds,
    mySettings,
    teamMembers,
    projects,
    tasks,
    teams,
    currentUserId: ctx.userId,
    isPortalAdmin: canPerform(ctx.profile.role, "manage_users"),
  };
}
