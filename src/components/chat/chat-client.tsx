"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CheckCheck,
  Loader2,
  MessageCircle,
  Plus,
  Search,
  Send,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  addGroupMemberAction,
  createGroupConversationAction,
  sendChatMessageAction,
  startDirectChatAction,
} from "@/app/actions/chat";
import { formatIST } from "@/lib/timezone";
import { cn, getInitials, ROLE_META } from "@/lib/utils";
import type { ChatConversation, ChatMessage, Profile } from "@/types/database";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";

export interface ChatConvSummary extends ChatConversation {
  memberIds: string[];
  lastMessage?: string | null;
}

const GROUP_COLORS = ["#FF5800", "#121214", "#0D9488", "#2563EB", "#D97706", "#DC2626"];

export function ChatClient({
  initialConversations,
  initialMessages,
  teamMembers,
  currentUserId,
}: {
  initialConversations: ChatConvSummary[];
  initialMessages: ChatMessage[];
  teamMembers: Pick<Profile, "id" | "full_name" | "role" | "designation">[];
  currentUserId: string;
}) {
  const [conversations, setConversations] = React.useState(initialConversations);
  const [messages, setMessages] = React.useState(initialMessages);
  const [activeId, setActiveId] = React.useState<string>(initialConversations[0]?.id ?? "");
  const [filter, setFilter] = React.useState<"all" | "group" | "direct">("all");
  const [search, setSearch] = React.useState("");
  const [draft, setDraft] = React.useState("");
  const [sending, setSending] = React.useState(false);

  const [groupOpen, setGroupOpen] = React.useState(false);
  const [groupName, setGroupName] = React.useState("");
  const [groupDesc, setGroupDesc] = React.useState("");
  const [groupColor, setGroupColor] = React.useState("#FF5800");
  const [groupMembers, setGroupMembers] = React.useState<string[]>([]);
  const [creatingGroup, setCreatingGroup] = React.useState(false);

  const [dmOpen, setDmOpen] = React.useState(false);
  const [addMemberOpen, setAddMemberOpen] = React.useState(false);
  const endRef = React.useRef<HTMLDivElement>(null);

  const memberMap = React.useMemo(() => {
    const map = new Map<string, Pick<Profile, "id" | "full_name" | "role" | "designation">>();
    for (const m of teamMembers) map.set(m.id, m);
    return map;
  }, [teamMembers]);

  // Subscribe to live Supabase Realtime messages
  React.useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;

    const channel = supabase
      .channel("droxcare-chat-realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages" },
        (payload) => {
          const incoming = payload.new as ChatMessage;
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
          );
          setConversations((prev) =>
            prev
              .map((c) =>
                c.id === incoming.conversation_id
                  ? { ...c, last_message_at: incoming.created_at, lastMessage: incoming.body }
                  : c
              )
              .sort(
                (a, b) =>
                  new Date(b.last_message_at).getTime() -
                  new Date(a.last_message_at).getTime()
              )
          );
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeId, messages.length]);

  function getConversationTitle(conv: ChatConvSummary): string {
    if (conv.type === "group") return conv.name || "Team Group";
    const otherId = conv.memberIds.find((id) => id !== currentUserId);
    return (otherId && memberMap.get(otherId)?.full_name) || "Direct Message";
  }

  const activeConv = conversations.find((c) => c.id === activeId) ?? null;
  const activeMessages = messages.filter((m) => m.conversation_id === activeId);

  const visibleConvs = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      if (filter !== "all" && c.type !== filter) return false;
      if (!q) return true;
      return getConversationTitle(c).toLowerCase().includes(q);
    });
  }, [conversations, filter, search, memberMap]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!activeId || !draft.trim()) return;
    const text = draft;
    setDraft("");
    setSending(true);
    const res = await sendChatMessageAction(activeId, text);
    setSending(false);
    if (!res.ok) {
      setDraft(text);
      toast.error(res.message || "Message failed to send.");
    }
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    setCreatingGroup(true);
    const res = await createGroupConversationAction({
      name: groupName,
      description: groupDesc,
      avatarColor: groupColor,
      memberIds: groupMembers,
    });
    setCreatingGroup(false);
    if (!res.ok || !res.conversationId) {
      toast.error(res.message || "Unable to create group.");
      return;
    }
    const created: ChatConvSummary = {
      id: res.conversationId,
      name: groupName.trim(),
      description: groupDesc.trim() || null,
      type: "group",
      avatar_color: groupColor,
      created_by: currentUserId,
      last_message_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      memberIds: Array.from(new Set([...groupMembers, currentUserId])),
      lastMessage: "Group created",
    };
    setConversations((prev) => [created, ...prev]);
    setActiveId(created.id);
    setGroupName("");
    setGroupDesc("");
    setGroupMembers([]);
    setGroupOpen(false);
    toast.success(res.message || "Group created!");
  }

  async function handleStartDm(targetId: string) {
    const res = await startDirectChatAction(targetId);
    if (!res.ok || !res.conversationId) {
      toast.error(res.message || "Could not start chat.");
      return;
    }
    if (!conversations.some((c) => c.id === res.conversationId)) {
      const dm: ChatConvSummary = {
        id: res.conversationId,
        name: null,
        description: null,
        type: "direct",
        avatar_color: "#121214",
        created_by: currentUserId,
        last_message_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        memberIds: [currentUserId, targetId],
        lastMessage: null,
      };
      setConversations((prev) => [dm, ...prev]);
    }
    setActiveId(res.conversationId);
    setDmOpen(false);
  }

  async function handleAddMember(userId: string) {
    if (!activeConv) return;
    const res = await addGroupMemberAction(activeConv.id, userId);
    if (!res.ok) {
      toast.error(res.message || "Unable to add member.");
      return;
    }
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConv.id
          ? { ...c, memberIds: Array.from(new Set([...c.memberIds, userId])) }
          : c
      )
    );
    toast.success("Member added.");
  }

  return (
    <div className="flex h-[calc(100vh-8rem)] min-h-[560px] overflow-hidden rounded-2xl border border-border bg-card shadow-elevated">
      {/* Left Pane — WhatsApp-style Conversation List */}
      <aside className="flex w-full max-w-[330px] shrink-0 flex-col border-r border-border bg-card">
        <div className="border-b border-border bg-[#121214] p-4 text-white">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-base font-bold tracking-tight">Droxcare Chat</h1>
              <p className="text-[11px] text-[#FFAC80]">Real-time · Direct &amp; Groups</p>
            </div>
            <div className="flex items-center gap-1">
              <Dialog open={dmOpen} onOpenChange={setDmOpen}>
                <DialogTrigger asChild>
                  <Button type="button" size="icon" variant="ghost" disableMotion title="New direct chat" className="h-8 w-8 text-slate-300 hover:bg-white/10 hover:text-white">
                    <MessageCircle className="h-4 w-4" />
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Start Direct Chat</DialogTitle>
                    <DialogDescription>Select a colleague to start messaging privately.</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-2">
                    {teamMembers
                      .filter((m) => m.id !== currentUserId)
                      .map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => void handleStartDm(m.id)}
                          className="flex w-full items-center justify-between rounded-lg border border-border p-2.5 text-left transition-colors hover:border-[#FF5800] hover:bg-[#FFF2EA]/50 dark:hover:bg-[#FF5800]/10"
                        >
                          <div className="flex items-center gap-2.5">
                            <Avatar className="h-8 w-8">
                              <AvatarFallback className="text-xs">{getInitials(m.full_name)}</AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="text-sm font-semibold text-foreground">{m.full_name}</p>
                              <p className="text-xs text-muted-foreground">{ROLE_META[m.role].label}</p>
                            </div>
                          </div>
                          <Plus className="h-4 w-4 text-[#FF5800]" />
                        </button>
                      ))}
                  </div>
                </DialogContent>
              </Dialog>

              <Dialog open={groupOpen} onOpenChange={setGroupOpen}>
                <DialogTrigger asChild>
                  <Button type="button" size="icon" disableMotion title="Create group" className="h-8 w-8 bg-[#FF5800] text-white hover:bg-[#E04D00]">
                    <Users className="h-4 w-4" />
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create Group Chat</DialogTitle>
                    <DialogDescription>Collaborate with a project, department, or leadership team.</DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleCreateGroup} className="space-y-3.5">
                    <div className="space-y-1">
                      <Label htmlFor="gc-name">Group Name</Label>
                      <Input id="gc-name" value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="e.g., Sales Launch War Room" required />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="gc-desc">Description</Label>
                      <Textarea id="gc-desc" value={groupDesc} onChange={(e) => setGroupDesc(e.target.value)} placeholder="Purpose of this group..." />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Group Color</Label>
                      <div className="flex gap-2">
                        {GROUP_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setGroupColor(c)}
                            className={cn("h-7 w-7 rounded-full border-2 transition-transform", groupColor === c ? "scale-110 border-foreground" : "border-transparent")}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Add Members</Label>
                      <div className="flex flex-wrap gap-1.5">
                        {teamMembers
                          .filter((m) => m.id !== currentUserId)
                          .map((m) => {
                            const selected = groupMembers.includes(m.id);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() =>
                                  setGroupMembers((prev) =>
                                    prev.includes(m.id) ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                                  )
                                }
                                className={cn(
                                  "rounded-full border px-2.5 py-1 text-xs font-medium",
                                  selected
                                    ? "border-[#FF5800] bg-[#FF5800] text-white"
                                    : "border-border bg-card text-foreground"
                                )}
                              >
                                {m.full_name}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                    <DialogFooter>
                      <Button type="button" variant="outline" onClick={() => setGroupOpen(false)}>Cancel</Button>
                      <Button type="submit" disabled={creatingGroup}>
                        {creatingGroup && <Loader2 className="h-4 w-4 animate-spin" />}
                        Create Group
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </div>

        <div className="space-y-2 border-b border-border p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chats..." className="h-8 pl-8 text-xs" />
          </div>
          <div className="flex gap-1">
            {(["all", "group", "direct"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={cn(
                  "flex-1 rounded-md py-1 text-[11px] font-semibold capitalize transition-colors",
                  filter === tab
                    ? "bg-[#FF5800] text-white"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                {tab === "all" ? "All" : tab === "group" ? "Groups" : "Direct"}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-border/60">
          {visibleConvs.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              No chats yet. Click the buttons above to create a group or message a teammate!
            </div>
          ) : (
            visibleConvs.map((conv) => {
              const active = conv.id === activeId;
              const title = getConversationTitle(conv);
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setActiveId(conv.id)}
                  className={cn(
                    "flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors",
                    active ? "bg-[#FFF2EA] dark:bg-[#FF5800]/20" : "hover:bg-muted/50"
                  )}
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: conv.avatar_color || "#FF5800" }}
                  >
                    {conv.type === "group" ? <Users className="h-4 w-4" /> : getInitials(title)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-foreground">{title}</p>
                      <span className="shrink-0 text-[10px] text-muted-foreground">
                        {formatIST(conv.last_message_at, "hh:mm a")}
                      </span>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {conv.lastMessage || `${conv.memberIds.length} member${conv.memberIds.length === 1 ? "" : "s"}`}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Pane — Active Chat Thread */}
      <section className="flex min-w-0 flex-1 flex-col bg-[#F4F5F7] dark:bg-[#1B1319]/60">
        {!activeConv ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFF2EA] text-[#FF5800] dark:bg-[#FF5800]/20">
              <MessageCircle className="h-7 w-7" />
            </span>
            <p className="mt-4 text-base font-bold text-foreground">Droxcare Team Chat</p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Select a conversation, start a direct chat, or create a group channel for instant real-time updates.
            </p>
          </div>
        ) : (
          <>
            <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-5">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                  style={{ backgroundColor: activeConv.avatar_color || "#FF5800" }}
                >
                  {activeConv.type === "group" ? <Users className="h-4 w-4" /> : getInitials(getConversationTitle(activeConv))}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground">{getConversationTitle(activeConv)}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {activeConv.type === "group"
                      ? `${activeConv.memberIds.length} members · ${activeConv.description || "Group conversation"}`
                      : "Direct message · Encrypted via Supabase"}
                  </p>
                </div>
              </div>

              {activeConv.type === "group" && (
                <Dialog open={addMemberOpen} onOpenChange={setAddMemberOpen}>
                  <DialogTrigger asChild>
                    <Button type="button" size="sm" variant="outline">
                      <UserPlus className="h-3.5 w-3.5" />
                      Add Member
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Add Members to {activeConv.name}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-2">
                      {teamMembers
                        .filter((m) => !activeConv.memberIds.includes(m.id))
                        .map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => void handleAddMember(m.id)}
                            className="flex w-full items-center justify-between rounded-lg border border-border p-2.5 text-left hover:border-[#FF5800]"
                          >
                            <span className="text-sm font-medium">{m.full_name}</span>
                            <Plus className="h-4 w-4 text-[#FF5800]" />
                          </button>
                        ))}
                    </div>
                  </DialogContent>
                </Dialog>
              )}
            </header>

            {/* Message Thread */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              <AnimatePresence initial={false}>
                {activeMessages.map((msg) => {
                  const mine = msg.sender_id === currentUserId;
                  const sender = memberMap.get(msg.sender_id);
                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 10, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.2 }}
                      className={cn("flex", mine ? "justify-end" : "justify-start")}
                    >
                      <div
                        className={cn(
                          "max-w-[78%] rounded-2xl px-4 py-2.5 shadow-sm",
                          mine
                            ? "rounded-br-sm bg-[#FF5800] text-white"
                            : "rounded-bl-sm border border-border bg-white text-[#121214] dark:bg-[#121214] dark:text-slate-100"
                        )}
                      >
                        {!mine && activeConv.type === "group" && (
                          <p className="mb-0.5 text-[10px] font-bold text-[#FF5800]">
                            {sender?.full_name || "Teammate"}{" "}
                            {sender && (
                              <span className="font-medium text-muted-foreground">
                                · {ROLE_META[sender.role].label}
                              </span>
                            )}
                          </p>
                        )}
                        <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.body}</p>
                        <div className={cn("mt-1 flex items-center justify-end gap-1 text-[10px]", mine ? "text-white/80" : "text-muted-foreground")}>
                          <span>{formatIST(msg.created_at, "hh:mm a")}</span>
                          {mine && <CheckCheck className="h-3 w-3" />}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
              <div ref={endRef} />
            </div>

            {/* Composer */}
            <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-border bg-card p-3.5">
              <Input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Type a message..."
                className="flex-1 rounded-full"
              />
              <Button type="submit" size="icon" disabled={sending || !draft.trim()} className="h-10 w-10 rounded-full">
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
