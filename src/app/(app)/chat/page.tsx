import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { loadMChatServerState } from "@/lib/chat-loader";
import { PageTransition } from "@/components/motion/motion-primitives";
import { ChatClient } from "@/components/chat/chat-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "MChat" };

export default async function ChatPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const ctx = await requireAuthContext();
  const params = await searchParams;
  const state = await loadMChatServerState(ctx);

  return (
    <PageTransition>
      <ChatClient
        initialConversations={state.conversations}
        initialMessages={state.messages}
        initialAttachments={state.attachments}
        initialReactions={state.reactions}
        initialReceipts={state.receipts}
        initialPins={state.pins}
        initialPolls={state.polls}
        initialPollVotes={state.pollVotes}
        initialScheduledMessages={state.scheduledMessages}
        initialSavedIds={state.savedMessageIds}
        initialSettings={state.mySettings}
        teamMembers={state.teamMembers}
        projects={state.projects}
        tasks={state.tasks}
        teams={state.teams}
        currentUserId={state.currentUserId}
        isPortalAdmin={state.isPortalAdmin}
        initialActiveId={params.c || ""}
      />
    </PageTransition>
  );
}
