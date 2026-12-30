import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { loadMChatServerState } from "@/lib/chat-loader";
import { ChatClient } from "@/components/chat/chat-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "MChat — Detached Window" };

export default async function DetachedMChatPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const ctx = await requireAuthContext();
  const params = await searchParams;
  const state = await loadMChatServerState(ctx);

  return (
    <div className="enterprise-canvas-bg h-screen w-screen overflow-hidden bg-background p-2 sm:p-3">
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
        isDetachedWindow
      />
    </div>
  );
}
