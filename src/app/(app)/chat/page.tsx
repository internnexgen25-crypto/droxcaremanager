import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { ChatConversation, ChatMessage, Profile } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { ChatClient, type ChatConvSummary } from "@/components/chat/chat-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Group Chat" };

export default async function ChatPage() {
  const ctx = await requireAuthContext();
  const supabase = await createServerSupabaseClient();

  let conversations: ChatConvSummary[] = [];
  let messages: ChatMessage[] = [];
  let teamMembers: Pick<Profile, "id" | "full_name" | "role" | "designation">[] = [];

  if (supabase) {
    const [convRes, memberRes, msgRes, profilesRes] = await Promise.all([
      supabase
        .from("chat_conversations")
        .select("*")
        .order("last_message_at", { ascending: false }),
      supabase.from("chat_members").select("conversation_id, user_id"),
      supabase
        .from("chat_messages")
        .select("*")
        .order("created_at", { ascending: true })
        .limit(500),
      supabase
        .from("profiles")
        .select("id, full_name, role, designation")
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("full_name", { ascending: true }),
    ]);

    const membersByConv = new Map<string, string[]>();
    for (const row of memberRes.data ?? []) {
      const list = membersByConv.get(row.conversation_id) ?? [];
      list.push(row.user_id);
      membersByConv.set(row.conversation_id, list);
    }

    messages = (msgRes.data ?? []) as ChatMessage[];
    const lastMsgByConv = new Map<string, string>();
    for (const m of messages) {
      lastMsgByConv.set(m.conversation_id, m.body);
    }

    conversations = ((convRes.data ?? []) as ChatConversation[]).map((c) => ({
      ...c,
      memberIds: membersByConv.get(c.id) ?? [],
      lastMessage: lastMsgByConv.get(c.id) ?? null,
    }));

    if (profilesRes.data) teamMembers = profilesRes.data as typeof teamMembers;
  }

  return (
    <PageTransition>
      <ChatClient
        initialConversations={conversations}
        initialMessages={messages}
        teamMembers={teamMembers}
        currentUserId={ctx.userId}
      />
    </PageTransition>
  );
}
