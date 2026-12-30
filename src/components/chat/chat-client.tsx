"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  BellOff,
  Bookmark,
  Check,
  CheckCheck,
  CheckSquare,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  FolderKanban,
  Forward,
  Info,
  Loader2,
  MessageCircle,
  Mic,
  MoreVertical,
  Paperclip,
  Pin,
  RefreshCw,
  Reply,
  Search,
  Send,
  Settings,
  Shield,
  Smile,
  Trash2,
  UploadCloud,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  createGroupConversationAction,
  deleteChatMessageAction,
  editChatMessageAction,
  forwardMessageAction,
  getChatAdminOverviewAction,
  getSignedAttachmentUrlsAction,
  loadOlderMessagesAction,
  manageGroupMemberAction,
  markConversationStatusAction,
  searchConversationMessagesAction,
  sendChatMessageAction,
  startDirectChatAction,
  togglePinMessageAction,
  toggleReactionAction,
  toggleSaveMessageAction,
  updateChatPresenceAction,
  updateChatUserSettingsAction,
  updateConversationPrefsAction,
  updateGroupSettingsAction,
} from "@/app/actions/chat";
import { formatIST, toISTIsoDate } from "@/lib/timezone";
import { cn, getInitials, ROLE_META } from "@/lib/utils";
import type {
  ChatAdminOverview,
  ChatAttachment,
  ChatConversation,
  ChatConversationType,
  ChatMember,
  ChatMessage,
  ChatMessageReaction,
  ChatMessageReceipt,
  ChatPinnedMessage,
  ChatUserSettings,
} from "@/types/database";
import {
  CHAT_WALLPAPERS,
  detectAttachmentKind,
  formatBytes,
  playMessageSound,
  QUICK_EMOJIS,
  type ChatConvSummary,
  type ChatProfileLite,
  type ChatProjectLite,
  type ChatTaskLite,
  type ChatTeamLite,
  type LiveActivityKind,
  type UploadQueueItem,
} from "@/components/chat/chat-types";
import { ChatInfoPanel } from "@/components/chat/chat-info-panel";
import {
  ChatAdminOverviewDialog,
  ChatSettingsDialog,
  ForwardMessageDialog,
  MediaLightboxDialog,
  MessageInfoDialog,
  NewDirectChatDialog,
  NewGroupChannelDialog,
} from "@/components/chat/chat-modals";
import {
  VoiceMessagePlayer,
  VoiceMessageRecorder,
} from "@/components/chat/voice-recorder";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

const EMOJI_BANK = [
  "👍", "❤️", "😂", "🎉", "🔥", "👀", "🙏", "✅",
  "🚀", "💡", "👏", "💯", "📌", "⚡", "🤝", "😊",
  "🤔", "😅", "🙌", "📝", "📅", "📈", "✨", "⏰",
];

function getDateBadgeLabel(iso: string): string {
  const msgDay = toISTIsoDate(new Date(iso));
  const today = toISTIsoDate(new Date());
  const yest = toISTIsoDate(new Date(Date.now() - 86_400_000));
  if (msgDay === today) return "Today";
  if (msgDay === yest) return "Yesterday";
  return formatIST(iso, "dd MMM yyyy");
}

export function ChatClient({
  initialConversations,
  initialMessages,
  initialAttachments,
  initialReactions,
  initialReceipts,
  initialPins,
  initialSavedIds,
  initialSettings,
  teamMembers,
  projects,
  tasks,
  teams,
  currentUserId,
  isPortalAdmin,
  initialActiveId = "",
}: {
  initialConversations: ChatConvSummary[];
  initialMessages: ChatMessage[];
  initialAttachments: ChatAttachment[];
  initialReactions: ChatMessageReaction[];
  initialReceipts: ChatMessageReceipt[];
  initialPins: ChatPinnedMessage[];
  initialSavedIds: string[];
  initialSettings: ChatUserSettings;
  teamMembers: ChatProfileLite[];
  projects: ChatProjectLite[];
  tasks: ChatTaskLite[];
  teams: ChatTeamLite[];
  currentUserId: string;
  isPortalAdmin: boolean;
  initialActiveId?: string;
}) {
  const router = useRouter();
  const [conversations, setConversations] = React.useState<ChatConvSummary[]>(initialConversations);
  const [messages, setMessages] = React.useState<ChatMessage[]>(initialMessages);
  const [attachments, setAttachments] = React.useState<ChatAttachment[]>(initialAttachments);
  const [reactions, setReactions] = React.useState<ChatMessageReaction[]>(initialReactions);
  const [receipts, setReceipts] = React.useState<ChatMessageReceipt[]>(initialReceipts);
  const [pins, setPins] = React.useState<ChatPinnedMessage[]>(initialPins);
  const [savedIds, setSavedIds] = React.useState<Set<string>>(() => new Set(initialSavedIds));
  const [settings, setSettings] = React.useState<ChatUserSettings>(initialSettings);

  const [activeId, setActiveId] = React.useState<string>(() => {
    if (initialActiveId && initialConversations.some((c) => c.id === initialActiveId)) {
      return initialActiveId;
    }
    return initialConversations[0]?.id ?? "";
  });
  const [mobileShowThread, setMobileShowThread] = React.useState<boolean>(Boolean(initialActiveId));
  const [filter, setFilter] = React.useState<"all" | "unread" | "group" | "direct" | "project" | "archived">("all");
  const [search, setSearch] = React.useState("");

  // Composer & draft state
  const draftsRef = React.useRef<Record<string, string>>({});
  const [draft, setDraft] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [replyTo, setReplyTo] = React.useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = React.useState<ChatMessage | null>(null);
  const [linkedTask, setLinkedTask] = React.useState<ChatTaskLite | null>(null);
  const [linkedProject, setLinkedProject] = React.useState<ChatProjectLite | null>(null);
  const [mentions, setMentions] = React.useState<string[]>([]);
  const [mentionQuery, setMentionQuery] = React.useState<string | null>(null);
  const [recordingVoice, setRecordingVoice] = React.useState(false);
  const [uploadQueue, setUploadQueue] = React.useState<UploadQueueItem[]>([]);
  const [uploadCaption, setUploadCaption] = React.useState("");
  const [isDraggingOver, setIsDraggingOver] = React.useState(false);

  // Live Presence & Typing Indicators
  const [onlineUserIds, setOnlineUserIds] = React.useState<Set<string>>(() => new Set([currentUserId]));
  const [liveActivity, setLiveActivity] = React.useState<
    Record<string, Record<string, { kind: LiveActivityKind; expiresAt: number }>>
  >({});
  const [realtimeStatus, setRealtimeStatus] = React.useState<"connected" | "reconnecting">("connected");

  // Panels & Modals
  const [infoOpen, setInfoOpen] = React.useState(false);
  const [dmOpen, setDmOpen] = React.useState(false);
  const [groupOpen, setGroupOpen] = React.useState(false);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [forwardMsg, setForwardMsg] = React.useState<ChatMessage | null>(null);
  const [infoMsg, setInfoMsg] = React.useState<ChatMessage | null>(null);
  const [lightboxAttId, setLightboxAttId] = React.useState<string | null>(null);
  const [adminOpen, setAdminOpen] = React.useState(false);
  const [adminOverview, setAdminOverview] = React.useState<ChatAdminOverview | null>(null);
  const [loadingAdmin, setLoadingAdmin] = React.useState(false);

  // Pagination & Scroll
  const [loadingOlder, setLoadingOlder] = React.useState(false);
  const [noMoreOlderMap, setNoMoreOlderMap] = React.useState<Record<string, boolean>>({});
  const [showJumpLatest, setShowJumpLatest] = React.useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = React.useState<string | null>(null);

  const threadScrollRef = React.useRef<HTMLDivElement>(null);
  const endRef = React.useRef<HTMLDivElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const docInputRef = React.useRef<HTMLInputElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const realtimeChannelRef = React.useRef<ReturnType<NonNullable<ReturnType<typeof createClient>>["channel"]> | null>(null);
  const activeIdRef = React.useRef(activeId);
  activeIdRef.current = activeId;
  const settingsRef = React.useRef(settings);
  settingsRef.current = settings;

  const memberMap = React.useMemo(() => {
    const map = new Map<string, ChatProfileLite>();
    for (const m of teamMembers) map.set(m.id, m);
    return map;
  }, [teamMembers]);

  const myProfile = memberMap.get(currentUserId);

  const getConversationTitle = React.useCallback(
    (conv: ChatConvSummary): string => {
      if (conv.type !== "direct") return conv.name || "Workspace Channel";
      const otherId = conv.memberIds.find((id) => id !== currentUserId);
      return (otherId && memberMap.get(otherId)?.full_name) || "Direct Message";
    },
    [currentUserId, memberMap]
  );

  const activeConv = conversations.find((c) => c.id === activeId) ?? null;

  // Messages visible in active conversation (respecting cleared_at and delete_for_me)
  const activeMessages = React.useMemo(() => {
    if (!activeConv) return [];
    const clearedAtMs = activeConv.myMembership?.cleared_at
      ? new Date(activeConv.myMembership.cleared_at).getTime()
      : 0;
    return messages.filter((m) => {
      if (m.conversation_id !== activeConv.id) return false;
      if (m.deleted_for_user_ids?.includes(currentUserId)) return false;
      if (clearedAtMs && new Date(m.created_at).getTime() <= clearedAtMs) return false;
      return true;
    });
  }, [activeConv, messages, currentUserId]);

  const attachmentsByMsg = React.useMemo(() => {
    const map = new Map<string, ChatAttachment[]>();
    for (const a of attachments) {
      const list = map.get(a.message_id) ?? [];
      list.push(a);
      map.set(a.message_id, list);
    }
    return map;
  }, [attachments]);

  const activeMediaForLightbox = React.useMemo(
    () =>
      attachments.filter(
        (a) =>
          a.conversation_id === activeId &&
          (a.attachment_kind === "image" || a.attachment_kind === "video")
      ),
    [attachments, activeId]
  );

  const totalUnreadChats = React.useMemo(
    () =>
      conversations.filter(
        (c) => !c.myMembership?.is_archived && c.unreadCount > 0
      ).length,
    [conversations]
  );

  // Clean up expired typing indicators every second
  React.useEffect(() => {
    const t = setInterval(() => {
      const now = Date.now();
      setLiveActivity((prev) => {
        let changed = false;
        const next: typeof prev = {};
        for (const [cid, users] of Object.entries(prev)) {
          const kept: Record<string, { kind: LiveActivityKind; expiresAt: number }> = {};
          for (const [uid, state] of Object.entries(users)) {
            if (state.expiresAt > now) kept[uid] = state;
            else changed = true;
          }
          if (Object.keys(kept).length > 0) next[cid] = kept;
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // Presence heartbeat & reconnection sync
  React.useEffect(() => {
    void updateChatPresenceAction();
    const hb = setInterval(() => {
      if (document.visibilityState === "visible") {
        void updateChatPresenceAction();
      }
    }, 45_000);

    const onOnline = () => {
      setRealtimeStatus("connected");
      router.refresh();
      if (activeIdRef.current) {
        void markConversationStatusAction(activeIdRef.current, "read");
      }
    };
    const onOffline = () => setRealtimeStatus("reconnecting");

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      clearInterval(hb);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [router]);

  // Unified Supabase Realtime Subscription: DB Changes + Presence + Typing Broadcast
  React.useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;

    const channel = supabase
      .channel("droxcare-enterprise-chat", {
        config: {
          presence: { key: currentUserId },
          broadcast: { self: false },
        },
      })
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<{ user_id?: string; show_online?: boolean }>();
        const online = new Set<string>();
        for (const [key, presences] of Object.entries(state)) {
          const latest = presences[0];
          if (latest?.show_online !== false) online.add(key);
        }
        setOnlineUserIds(online);
      })
      .on("broadcast", { event: "typing_state" }, ({ payload }) => {
        const data = payload as {
          conversationId: string;
          userId: string;
          kind: LiveActivityKind | "idle";
        };
        if (!data?.conversationId || !data?.userId || data.userId === currentUserId) return;
        setLiveActivity((prev) => {
          const convEntry = { ...(prev[data.conversationId] ?? {}) };
          if (data.kind === "idle") {
            delete convEntry[data.userId];
          } else {
            convEntry[data.userId] = { kind: data.kind, expiresAt: Date.now() + 3800 };
          }
          return { ...prev, [data.conversationId]: convEntry };
        });
      })
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_messages" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const incoming = payload.new as ChatMessage;
            setMessages((prev) =>
              prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
            );
            const isViewingNow =
              activeIdRef.current === incoming.conversation_id &&
              document.visibilityState === "visible";

            setConversations((prev) =>
              prev
                .map((c) => {
                  if (c.id !== incoming.conversation_id) return c;
                  const incUnread =
                    incoming.sender_id !== currentUserId && !isViewingNow
                      ? c.unreadCount + 1
                      : c.unreadCount;
                  return {
                    ...c,
                    last_message_at: incoming.created_at,
                    lastMessage: incoming.body,
                    lastMessageSenderId: incoming.sender_id,
                    unreadCount: incUnread,
                    myMembership: c.myMembership ? { ...c.myMembership, deleted_at: null } : c.myMembership,
                  };
                })
                .sort(
                  (a, b) =>
                    new Date(b.last_message_at).getTime() -
                    new Date(a.last_message_at).getTime()
                )
            );

            if (incoming.sender_id !== currentUserId) {
              if (isViewingNow) {
                void markConversationStatusAction(incoming.conversation_id, "read");
              } else {
                void markConversationStatusAction(incoming.conversation_id, "delivered");
                if (settingsRef.current.sound_enabled) {
                  playMessageSound();
                }
                if (
                  settingsRef.current.desktop_notifications &&
                  typeof Notification !== "undefined" &&
                  Notification.permission === "granted" &&
                  document.visibilityState !== "visible"
                ) {
                  const senderName = memberMap.get(incoming.sender_id)?.full_name || "Droxcare Chat";
                  new Notification(senderName, { body: incoming.body.slice(0, 120) });
                }
              }
            }
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as ChatMessage;
            setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_attachments" },
        async (payload) => {
          const att = payload.new as ChatAttachment;
          const urls = await getSignedAttachmentUrlsAction([att.storage_path]);
          const enriched: ChatAttachment = { ...att, signed_url: urls[att.storage_path] ?? null };
          setAttachments((prev) =>
            prev.some((a) => a.id === enriched.id) ? prev : [...prev, enriched]
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_message_reactions" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const r = payload.new as ChatMessageReaction;
            setReactions((prev) => (prev.some((x) => x.id === r.id) ? prev : [...prev, r]));
          } else if (payload.eventType === "DELETE") {
            const old = payload.old as { id?: string };
            if (old.id) setReactions((prev) => prev.filter((x) => x.id !== old.id));
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_message_receipts" },
        (payload) => {
          const r = payload.new as ChatMessageReceipt;
          if (!r?.id) return;
          setReceipts((prev) => {
            const idx = prev.findIndex((x) => x.id === r.id);
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = r;
              return copy;
            }
            return [...prev, r];
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_pinned_messages" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const p = payload.new as ChatPinnedMessage;
            setPins((prev) => (prev.some((x) => x.id === p.id) ? prev : [p, ...prev]));
          } else if (payload.eventType === "DELETE") {
            const old = payload.old as { id?: string };
            if (old.id) setPins((prev) => prev.filter((x) => x.id !== old.id));
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_conversations" },
        (payload) => {
          if (payload.eventType === "UPDATE") {
            const c = payload.new as ChatConversation;
            setConversations((prev) =>
              prev.map((old) => (old.id === c.id ? { ...old, ...c } : old))
            );
          } else if (payload.eventType === "INSERT") {
            router.refresh();
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_members" },
        (payload) => {
          if (payload.eventType === "UPDATE") {
            const cm = payload.new as ChatMember;
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id !== cm.conversation_id) return c;
                const nextMembers = c.members.map((m) => (m.id === cm.id ? cm : m));
                return {
                  ...c,
                  members: nextMembers,
                  myMembership: cm.user_id === currentUserId ? cm : c.myMembership,
                };
              })
            );
          }
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setRealtimeStatus("connected");
          void channel.track({
            user_id: currentUserId,
            show_online: settingsRef.current.show_online_status,
          });
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setRealtimeStatus("reconnecting");
        }
      });

    realtimeChannelRef.current = channel;

    return () => {
      realtimeChannelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [currentUserId, memberMap, router]);

  // Mark active conversation read whenever switched or tab becomes visible
  React.useEffect(() => {
    if (!activeId) return;
    setConversations((prev) =>
      prev.map((c) => (c.id === activeId ? { ...c, unreadCount: 0 } : c))
    );
    void markConversationStatusAction(activeId, "read");
  }, [activeId]);

  // Auto-scroll to bottom when opening conversation or receiving own message
  React.useEffect(() => {
    if (!showJumpLatest) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeId, activeMessages.length, showJumpLatest]);

  function selectConversation(nextId: string) {
    if (activeId) draftsRef.current[activeId] = draft;
    setActiveId(nextId);
    setDraft(draftsRef.current[nextId] ?? "");
    setReplyTo(null);
    setEditingMsg(null);
    setUploadQueue([]);
    setMobileShowThread(true);
    setShowJumpLatest(false);
  }

  function broadcastActivity(kind: LiveActivityKind | "idle") {
    if (!activeId || !realtimeChannelRef.current) return;
    void realtimeChannelRef.current.send({
      type: "broadcast",
      event: "typing_state",
      payload: { conversationId: activeId, userId: currentUserId, kind },
    });
  }

  // Visible sorted conversation list (Pinned first, then recent; supports search across messages too!)
  const visibleConvs = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const msgMatchedConvIds = q
      ? new Set(
          messages
            .filter(
              (m) =>
                !m.deleted_for_everyone_at &&
                !m.deleted_for_user_ids?.includes(currentUserId) &&
                m.body.toLowerCase().includes(q)
            )
            .map((m) => m.conversation_id)
        )
      : null;

    return conversations
      .filter((c) => {
        if (c.myMembership?.deleted_at) return false;
        const archived = Boolean(c.myMembership?.is_archived);
        if (filter === "archived") return archived;
        if (archived) return false;
        if (filter === "unread" && c.unreadCount === 0) return false;
        if (filter === "group" && c.type !== "group" && c.type !== "team") return false;
        if (filter === "direct" && c.type !== "direct") return false;
        if (filter === "project" && c.type !== "project") return false;
        if (!q) return true;
        return (
          getConversationTitle(c).toLowerCase().includes(q) ||
          (c.lastMessage?.toLowerCase().includes(q) ?? false) ||
          Boolean(msgMatchedConvIds?.has(c.id))
        );
      })
      .sort((a, b) => {
        const pinA = a.myMembership?.is_pinned ? 1 : 0;
        const pinB = b.myMembership?.is_pinned ? 1 : 0;
        if (pinA !== pinB) return pinB - pinA;
        return new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime();
      });
  }, [conversations, messages, filter, search, currentUserId, getConversationTitle]);

  async function uploadSingleFile(item: UploadQueueItem): Promise<UploadQueueItem> {
    const supabase = createClient();
    if (!supabase || !activeId) {
      return { ...item, status: "error", error: "Supabase unavailable" };
    }
    setUploadQueue((prev) =>
      prev.map((q) => (q.localId === item.localId ? { ...q, status: "uploading", progress: 35 } : q))
    );
    broadcastActivity("uploading_attachment");

    const safeName = item.file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${activeId}/${currentUserId}/${crypto.randomUUID()}-${safeName}`;
    const { error } = await supabase.storage.from("chat-media").upload(path, item.file, {
      contentType: item.file.type || "application/octet-stream",
      upsert: false,
    });

    if (error) {
      const failed: UploadQueueItem = {
        ...item,
        status: "error",
        progress: 0,
        error: error.message,
      };
      setUploadQueue((prev) => prev.map((q) => (q.localId === item.localId ? failed : q)));
      return failed;
    }

    const done: UploadQueueItem = { ...item, status: "done", progress: 100, storagePath: path };
    setUploadQueue((prev) => prev.map((q) => (q.localId === item.localId ? done : q)));
    return done;
  }

  function enqueueFiles(files: FileList | File[]) {
    const nextItems: UploadQueueItem[] = [];
    for (const file of Array.from(files)) {
      if (file.size > 52_428_800) {
        toast.error(`"${file.name}" exceeds the 50 MB upload limit.`);
        continue;
      }
      const kind = detectAttachmentKind(file);
      const previewUrl =
        kind === "image" || kind === "video" ? URL.createObjectURL(file) : undefined;
      nextItems.push({
        localId: crypto.randomUUID(),
        file,
        kind,
        previewUrl,
        progress: 0,
        status: "queued",
      });
    }
    if (nextItems.length > 0) {
      setUploadQueue((prev) => [...prev, ...nextItems]);
      for (const item of nextItems) {
        void uploadSingleFile(item);
      }
    }
  }

  async function handleSendComposer(e?: React.FormEvent) {
    e?.preventDefault();
    if (!activeId || sending) return;

    if (editingMsg) {
      const res = await editChatMessageAction(editingMsg.id, draft);
      if (!res.ok) {
        toast.error(res.message || "Could not edit message.");
        return;
      }
      if (res.messageRecord) {
        setMessages((prev) => prev.map((m) => (m.id === editingMsg.id ? res.messageRecord! : m)));
      }
      setEditingMsg(null);
      setDraft("");
      draftsRef.current[activeId] = "";
      return;
    }

    const readyAttachments = uploadQueue.filter((q) => q.status === "done" && q.storagePath);
    const hasUploading = uploadQueue.some((q) => q.status === "uploading" || q.status === "queued");
    if (hasUploading) {
      toast.info("Wait for file uploads to complete before sending.");
      return;
    }

    const text = draft.trim() || uploadCaption.trim();
    if (!text && readyAttachments.length === 0 && !linkedTask && !linkedProject) return;

    // Optimistic bubble
    const tempId = `temp-${crypto.randomUUID()}`;
    const optimisticMsg: ChatMessage = {
      id: tempId,
      conversation_id: activeId,
      sender_id: currentUserId,
      body:
        text ||
        (readyAttachments[0]?.file.name ??
          (linkedTask ? `${linkedTask.task_code} — ${linkedTask.title}` : `${linkedProject?.code} — ${linkedProject?.name}`)),
      message_type:
        readyAttachments.length > 0
          ? readyAttachments[0].kind
          : linkedTask
            ? "task_ref"
            : linkedProject
              ? "project_ref"
              : "text",
      reply_to_id: replyTo?.id ?? null,
      linked_task_id: linkedTask?.id ?? null,
      linked_project_id: linkedProject?.id ?? null,
      mentions,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticMsg]);
    setDraft("");
    setUploadCaption("");
    draftsRef.current[activeId] = "";
    const replySnapshot = replyTo;
    const taskSnapshot = linkedTask;
    const projSnapshot = linkedProject;
    const mentionSnapshot = [...mentions];
    const attSnapshot = [...readyAttachments];
    setReplyTo(null);
    setLinkedTask(null);
    setLinkedProject(null);
    setMentions([]);
    setUploadQueue([]);
    broadcastActivity("idle");

    setSending(true);
    const res = await sendChatMessageAction({
      conversationId: activeId,
      body: text,
      messageType: optimisticMsg.message_type,
      replyToId: replySnapshot?.id ?? null,
      linkedTaskId: taskSnapshot?.id ?? null,
      linkedProjectId: projSnapshot?.id ?? null,
      mentions: mentionSnapshot,
      attachments: attSnapshot.map((a) => ({
        storagePath: a.storagePath!,
        fileName: a.file.name,
        mimeType: a.file.type || "application/octet-stream",
        fileSize: a.file.size,
        attachmentKind: a.kind,
        durationSeconds: a.durationSeconds ?? null,
        caption: uploadCaption.trim() || null,
      })),
    });
    setSending(false);

    if (!res.ok || !res.messageRecord) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setDraft(text);
      toast.error(res.message || "Failed to send message.");
      return;
    }

    const savedMsg = res.messageRecord;
    setMessages((prev) => {
      const withoutTemp = prev.filter((m) => m.id !== tempId);
      return withoutTemp.some((m) => m.id === savedMsg.id)
        ? withoutTemp
        : [...withoutTemp, savedMsg];
    });

    if (res.attachmentRecords && res.attachmentRecords.length > 0) {
      const urls = await getSignedAttachmentUrlsAction(
        res.attachmentRecords.map((a) => a.storage_path)
      );
      const signedAtts = res.attachmentRecords.map((a) => ({
        ...a,
        signed_url: urls[a.storage_path] ?? null,
      }));
      setAttachments((prev) => [
        ...prev,
        ...signedAtts.filter((sa) => !prev.some((p) => p.id === sa.id)),
      ]);
    }
  }

  async function handleSendVoiceNote(file: File, durationSeconds: number) {
    const supabase = createClient();
    if (!supabase || !activeId) return;
    const path = `${activeId}/${currentUserId}/${crypto.randomUUID()}-${file.name}`;
    const { error } = await supabase.storage.from("chat-media").upload(path, file, {
      contentType: file.type || "audio/webm",
    });
    if (error) {
      toast.error(error.message || "Voice upload failed.");
      return;
    }

    const res = await sendChatMessageAction({
      conversationId: activeId,
      body: `Voice message (${durationSeconds}s)`,
      messageType: "audio",
      replyToId: replyTo?.id ?? null,
      attachments: [
        {
          storagePath: path,
          fileName: file.name,
          mimeType: file.type || "audio/webm",
          fileSize: file.size,
          attachmentKind: "audio",
          durationSeconds,
        },
      ],
    });

    if (!res.ok || !res.messageRecord) {
      toast.error(res.message || "Failed to save voice message.");
      return;
    }

    setMessages((prev) =>
      prev.some((m) => m.id === res.messageRecord!.id)
        ? prev
        : [...prev, res.messageRecord!]
    );
    if (res.attachmentRecords?.length) {
      const urls = await getSignedAttachmentUrlsAction(
        res.attachmentRecords.map((a) => a.storage_path)
      );
      setAttachments((prev) => [
        ...prev,
        ...res.attachmentRecords!.map((a) => ({ ...a, signed_url: urls[a.storage_path] ?? null })),
      ]);
    }
    setReplyTo(null);
    setRecordingVoice(false);
  }

  async function handleLoadOlder() {
    if (!activeConv || loadingOlder || activeMessages.length === 0) return;
    const el = threadScrollRef.current;
    const prevScrollHeight = el?.scrollHeight ?? 0;
    setLoadingOlder(true);
    const res = await loadOlderMessagesAction({
      conversationId: activeConv.id,
      beforeCreatedAt: activeMessages[0].created_at,
      limit: 35,
    });
    setLoadingOlder(false);
    if (!res.ok) return;
    if (!res.hasMore) {
      setNoMoreOlderMap((m) => ({ ...m, [activeConv.id]: true }));
    }
    if (res.messages.length > 0) {
      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const added = res.messages.filter((m) => !existingIds.has(m.id));
        return [...added, ...prev].sort(
          (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );
      });
      setAttachments((prev) => {
        const existingIds = new Set(prev.map((a) => a.id));
        return [...prev, ...res.attachments.filter((a) => !existingIds.has(a.id))];
      });
      requestAnimationFrame(() => {
        if (el) el.scrollTop = el.scrollHeight - prevScrollHeight;
      });
    }
  }

  function jumpToMessage(messageId: string) {
    const el = document.getElementById(`chat-msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedMsgId(messageId);
      setTimeout(() => setHighlightedMsgId(null), 1800);
    } else {
      toast.info("Message is in older history — click 'Load older messages' at top.");
    }
  }

  function getTicksState(msg: ChatMessage): "sending" | "sent" | "delivered" | "read" {
    if (msg.id.startsWith("temp-")) return "sending";
    const msgReceipts = receipts.filter((r) => r.message_id === msg.id);
    if (msgReceipts.some((r) => Boolean(r.read_at))) return "read";
    if (msgReceipts.some((r) => Boolean(r.delivered_at))) return "delivered";
    return "sent";
  }

  function handleDraftChange(val: string) {
    setDraft(val);
    if (activeId) draftsRef.current[activeId] = val;
    broadcastActivity("typing");
    const match = val.match(/(?:^|\s)@([a-zA-Z0-9_ ]{0,20})$/);
    setMentionQuery(match ? match[1].toLowerCase() : null);
  }

  const wallpaperClass =
    CHAT_WALLPAPERS.find((w) => w.id === settings.wallpaper)?.className ||
    CHAT_WALLPAPERS[0].className;

  const activeOtherMember =
    activeConv?.type === "direct"
      ? memberMap.get(activeConv.memberIds.find((id) => id !== currentUserId) || "")
      : null;

  const activeLiveActivities = activeConv ? liveActivity[activeConv.id] ?? {} : {};
  const activeTypingText = React.useMemo(() => {
    const entries = Object.entries(activeLiveActivities);
    if (entries.length === 0) return null;
    const [uid, info] = entries[0];
    const name = memberMap.get(uid)?.full_name.split(" ")[0] || "Someone";
    if (info.kind === "recording_audio") return `${name} is recording audio...`;
    if (info.kind === "uploading_attachment") return `${name} is uploading a file...`;
    return entries.length > 1 ? `${entries.length} people typing...` : `${name} is typing...`;
  }, [activeLiveActivities, memberMap]);

  const activePinned = pins.filter((p) => p.conversation_id === activeId);
  const canSendInActive =
    activeConv &&
    (!activeConv.only_admins_send ||
      activeConv.members.find((m) => m.user_id === currentUserId)?.role === "admin" ||
      activeConv.created_by === currentUserId);

  return (
    <div className="relative flex h-[calc(100vh-7.5rem)] min-h-[580px] overflow-hidden rounded-2xl border border-border bg-card shadow-elevated">
      {/* ===================================================================== */}
      {/* 1. LEFT CONVERSATION SIDEBAR (WhatsApp Web Style)                     */}
      {/* ===================================================================== */}
      <aside
        className={cn(
          "flex w-full flex-col border-r border-border bg-card md:w-[340px] md:shrink-0",
          mobileShowThread ? "hidden md:flex" : "flex"
        )}
      >
        {/* Top User & Action Header */}
        <div className="flex items-center justify-between border-b border-border bg-[#121214] px-4 py-3 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative">
              <Avatar className="h-9 w-9 border border-white/15">
                <AvatarFallback className="bg-[#FF5800] text-xs font-bold text-white">
                  {getInitials(myProfile?.full_name || "Me")}
                </AvatarFallback>
              </Avatar>
              <span
                className={cn(
                  "absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[#121214]",
                  realtimeStatus === "connected" ? "bg-emerald-500" : "bg-amber-400"
                )}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate text-sm font-bold tracking-tight">Droxcare Chat</h1>
                {totalUnreadChats > 0 && (
                  <Badge className="h-4 rounded-full bg-[#FF5800] px-1.5 text-[10px] font-bold text-white">
                    {totalUnreadChats}
                  </Badge>
                )}
              </div>
              <p className="truncate text-[10px] text-zinc-400">
                {realtimeStatus === "connected"
                  ? myProfile?.status_message || "Real-time connected"
                  : "Reconnecting..."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {isPortalAdmin && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disableMotion
                title="Admin chat overview"
                onClick={async () => {
                  setAdminOpen(true);
                  setLoadingAdmin(true);
                  const res = await getChatAdminOverviewAction();
                  if (res.ok && res.overview) setAdminOverview(res.overview);
                  setLoadingAdmin(false);
                }}
                className="h-8 w-8 text-zinc-300 hover:bg-white/10 hover:text-white"
              >
                <Shield className="h-4 w-4" />
              </Button>
            )}
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disableMotion
              title="Chat & privacy settings"
              onClick={() => setSettingsOpen(true)}
              className="h-8 w-8 text-zinc-300 hover:bg-white/10 hover:text-white"
            >
              <Settings className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disableMotion
              title="New direct chat"
              onClick={() => setDmOpen(true)}
              className="h-8 w-8 text-zinc-300 hover:bg-white/10 hover:text-white"
            >
              <MessageCircle className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              disableMotion
              title="New group or project channel"
              onClick={() => setGroupOpen(true)}
              className="h-8 w-8 bg-[#FF5800] text-white hover:bg-[#E04D00]"
            >
              <Users className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Search & Filter Pills */}
        <div className="space-y-2 border-b border-border p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chats or message text..."
              className="h-8 pl-8 text-xs"
            />
          </div>
          <div className="flex gap-1 overflow-x-auto pb-0.5">
            {(
              [
                ["all", "All"],
                ["unread", "Unread"],
                ["direct", "Direct"],
                ["group", "Groups"],
                ["project", "Projects"],
                ["archived", "Archived"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={cn(
                  "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
                  filter === k
                    ? "bg-[#FF5800] text-white"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Conversation List */}
        <div className="flex-1 overflow-y-auto divide-y divide-border/50">
          {visibleConvs.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              No conversations in this view. Start a direct message or group above!
            </div>
          ) : (
            visibleConvs.map((conv) => {
              const active = conv.id === activeId;
              const title = getConversationTitle(conv);
              const otherId =
                conv.type === "direct"
                  ? conv.memberIds.find((id) => id !== currentUserId)
                  : null;
              const otherOnline = Boolean(otherId && onlineUserIds.has(otherId));
              const typingHere = Object.keys(liveActivity[conv.id] ?? {}).length > 0;

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => selectConversation(conv.id)}
                  className={cn(
                    "flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors",
                    active ? "bg-[#FFF2EA] dark:bg-[#FF5800]/20" : "hover:bg-muted/50"
                  )}
                >
                  <div className="relative shrink-0">
                    <span
                      className="flex h-11 w-11 items-center justify-center rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: conv.avatar_color || "#FF5800" }}
                    >
                      {conv.type === "direct" ? (
                        getInitials(title)
                      ) : conv.type === "project" ? (
                        <FolderKanban className="h-4 w-4" />
                      ) : (
                        <Users className="h-4 w-4" />
                      )}
                    </span>
                    {otherOnline && (
                      <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-card bg-emerald-500" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-foreground">{title}</p>
                      <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                        {formatIST(conv.last_message_at, "hh:mm a")}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p
                        className={cn(
                          "truncate text-xs",
                          typingHere ? "font-semibold text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
                        )}
                      >
                        {typingHere
                          ? "typing..."
                          : conv.lastMessage || `${conv.memberIds.length} member${conv.memberIds.length === 1 ? "" : "s"}`}
                      </p>
                      <div className="flex shrink-0 items-center gap-1">
                        {conv.myMembership?.is_pinned && (
                          <Pin className="h-3 w-3 text-[#FF5800]" />
                        )}
                        {conv.myMembership?.is_muted && (
                          <BellOff className="h-3 w-3 text-muted-foreground" />
                        )}
                        {conv.unreadCount > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#FF5800] px-1.5 text-[10px] font-bold text-white">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* ===================================================================== */}
      {/* 2. CENTER MESSAGE THREAD & COMPOSER                                   */}
      {/* ===================================================================== */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          if (activeConv) setIsDraggingOver(true);
        }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingOver(false);
          if (activeConv && e.dataTransfer.files?.length) {
            enqueueFiles(e.dataTransfer.files);
          }
        }}
        className={cn(
          "relative flex min-w-0 flex-1 flex-col",
          !mobileShowThread ? "hidden md:flex" : "flex"
        )}
      >
        {isDraggingOver && (
          <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#FF5800]/15 backdrop-blur-sm border-2 border-dashed border-[#FF5800]">
            <UploadCloud className="h-12 w-12 text-[#FF5800]" />
            <p className="mt-2 text-sm font-bold text-foreground">Drop files to attach to this chat</p>
          </div>
        )}

        {!activeConv ? (
          <div className="flex flex-1 flex-col items-center justify-center bg-muted/20 p-8 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FFF2EA] text-[#FF5800] dark:bg-[#FF5800]/20">
              <MessageCircle className="h-8 w-8" />
            </span>
            <h2 className="mt-4 text-lg font-bold text-foreground">Droxcare Enterprise Chat</h2>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Real-time messaging with voice notes, media sharing, read receipts, replies, project/task links, and group governance.
            </p>
            <div className="mt-4 flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setDmOpen(true)}>
                <MessageCircle className="h-3.5 w-3.5" />
                Direct Message
              </Button>
              <Button type="button" size="sm" onClick={() => setGroupOpen(true)}>
                <Users className="h-3.5 w-3.5" />
                Create Channel
              </Button>
            </div>
          </div>
        ) : (
          <>
            {/* Conversation Header */}
            <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-4">
              <div className="flex items-center gap-3 min-w-0">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 md:hidden"
                  onClick={() => setMobileShowThread(false)}
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <button
                  type="button"
                  onClick={() => setInfoOpen((v) => !v)}
                  className="flex items-center gap-3 min-w-0 text-left"
                >
                  <div className="relative shrink-0">
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: activeConv.avatar_color || "#FF5800" }}
                    >
                      {activeConv.type === "direct" ? (
                        getInitials(getConversationTitle(activeConv))
                      ) : activeConv.type === "project" ? (
                        <FolderKanban className="h-4 w-4" />
                      ) : (
                        <Users className="h-4 w-4" />
                      )}
                    </span>
                    {activeOtherMember &&
                      onlineUserIds.has(activeOtherMember.id) &&
                      activeOtherMember.chatSettings?.show_online_status !== false && (
                        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card bg-emerald-500" />
                      )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground">
                      {getConversationTitle(activeConv)}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {activeTypingText ? (
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {activeTypingText}
                        </span>
                      ) : activeOtherMember ? (
                        onlineUserIds.has(activeOtherMember.id) &&
                        activeOtherMember.chatSettings?.show_online_status !== false
                          ? "Online"
                          : activeOtherMember.chatSettings?.show_last_seen !== false &&
                              activeOtherMember.last_seen_at
                            ? `Last seen ${formatIST(activeOtherMember.last_seen_at, "dd MMM, hh:mm a")} IST`
                            : "Offline"
                      ) : (
                        `${activeConv.memberIds.length} members · ${activeConv.memberIds.filter((id) => onlineUserIds.has(id)).length} online`
                      )}
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant={infoOpen ? "secondary" : "ghost"}
                  title="Search & Conversation Info"
                  onClick={() => setInfoOpen((v) => !v)}
                  className="h-8 w-8"
                >
                  <Info className="h-4 w-4" />
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" size="icon" variant="ghost" className="h-8 w-8">
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setInfoOpen(true)}>
                      <Search />
                      Search / Info Panel
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={async () => {
                        await updateConversationPrefsAction(activeConv.id, {
                          isPinned: !activeConv.myMembership?.is_pinned,
                        });
                        setConversations((prev) =>
                          prev.map((c) =>
                            c.id === activeConv.id && c.myMembership
                              ? { ...c, myMembership: { ...c.myMembership, is_pinned: !c.myMembership.is_pinned } }
                              : c
                          )
                        );
                      }}
                    >
                      <Pin />
                      {activeConv.myMembership?.is_pinned ? "Unpin Chat" : "Pin Chat"}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={async () => {
                        await updateConversationPrefsAction(activeConv.id, {
                          isMuted: !activeConv.myMembership?.is_muted,
                        });
                        setConversations((prev) =>
                          prev.map((c) =>
                            c.id === activeConv.id && c.myMembership
                              ? { ...c, myMembership: { ...c.myMembership, is_muted: !c.myMembership.is_muted } }
                              : c
                          )
                        );
                      }}
                    >
                      <BellOff />
                      {activeConv.myMembership?.is_muted ? "Unmute" : "Mute Notifications"}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={async () => {
                        await updateConversationPrefsAction(activeConv.id, { isMarkedUnread: true });
                        setConversations((prev) =>
                          prev.map((c) =>
                            c.id === activeConv.id ? { ...c, unreadCount: Math.max(1, c.unreadCount) } : c
                          )
                        );
                        setMobileShowThread(false);
                      }}
                    >
                      <MessageCircle />
                      Mark as Unread
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={async () => {
                        await updateConversationPrefsAction(activeConv.id, {
                          isArchived: !activeConv.myMembership?.is_archived,
                        });
                        setConversations((prev) =>
                          prev.map((c) =>
                            c.id === activeConv.id && c.myMembership
                              ? { ...c, myMembership: { ...c.myMembership, is_archived: !c.myMembership.is_archived } }
                              : c
                          )
                        );
                      }}
                    >
                      <Archive />
                      {activeConv.myMembership?.is_archived ? "Unarchive" : "Archive Chat"}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </header>

            {/* Pinned Message Banner */}
            {activePinned.length > 0 && (() => {
              const latestPinMsg = activeMessages.find((m) => m.id === activePinned[0].message_id);
              if (!latestPinMsg) return null;
              return (
                <button
                  type="button"
                  onClick={() => jumpToMessage(latestPinMsg.id)}
                  className="flex items-center justify-between gap-2 border-b border-border bg-card/90 px-4 py-2 text-left text-xs hover:bg-muted/40"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Pin className="h-3.5 w-3.5 shrink-0 text-[#FF5800]" />
                    <span className="truncate font-medium text-foreground">
                      {latestPinMsg.body}
                    </span>
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[10px]">
                    {activePinned.length} pinned
                  </Badge>
                </button>
              );
            })()}

            {/* Message Thread Canvas */}
            <div
              ref={threadScrollRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                setShowJumpLatest(distFromBottom > 240);
              }}
              className={cn("relative flex-1 overflow-y-auto px-4 py-4 space-y-2", wallpaperClass)}
            >
              {activeMessages.length >= 25 && !noMoreOlderMap[activeConv.id] && (
                <div className="flex justify-center pb-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={loadingOlder}
                    onClick={() => void handleLoadOlder()}
                    className="h-7 rounded-full text-[11px] shadow-sm"
                  >
                    {loadingOlder && <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />}
                    Load older messages
                  </Button>
                </div>
              )}

              {activeMessages.map((msg, idx) => {
                const prevMsg = idx > 0 ? activeMessages[idx - 1] : null;
                const showDateSep =
                  !prevMsg ||
                  toISTIsoDate(new Date(prevMsg.created_at)) !==
                    toISTIsoDate(new Date(msg.created_at));

                if (msg.message_type === "system") {
                  return (
                    <React.Fragment key={msg.id}>
                      {showDateSep && (
                        <div className="flex justify-center py-2">
                          <span className="rounded-full bg-card/90 px-3 py-1 text-[10px] font-semibold text-muted-foreground shadow-sm border border-border/50">
                            {getDateBadgeLabel(msg.created_at)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-center py-1">
                        <span className="rounded-lg bg-card/85 px-3 py-1 text-[11px] text-muted-foreground shadow-sm">
                          {msg.body}
                        </span>
                      </div>
                    </React.Fragment>
                  );
                }

                const mine = msg.sender_id === currentUserId;
                const sender = memberMap.get(msg.sender_id);
                const msgAtts = attachmentsByMsg.get(msg.id) ?? [];
                const replySrc = msg.reply_to_id
                  ? activeMessages.find((m) => m.id === msg.reply_to_id)
                  : null;
                const msgReacts = reactions.filter((r) => r.message_id === msg.id);
                const reactGroups = Array.from(
                  msgReacts.reduce((map, r) => {
                    const g = map.get(r.emoji) ?? { count: 0, mine: false };
                    g.count += 1;
                    if (r.user_id === currentUserId) g.mine = true;
                    map.set(r.emoji, g);
                    return map;
                  }, new Map<string, { count: number; mine: boolean }>())
                );
                const linkedProjObj = msg.linked_project_id
                  ? projects.find((p) => p.id === msg.linked_project_id)
                  : null;
                const linkedTaskObj = msg.linked_task_id
                  ? tasks.find((t) => t.id === msg.linked_task_id)
                  : null;
                const tickState = mine ? getTicksState(msg) : null;
                const isSaved = savedIds.has(msg.id);
                const isPinned = activePinned.some((p) => p.message_id === msg.id);
                const canEdit =
                  mine &&
                  !msg.deleted_for_everyone_at &&
                  Date.now() - new Date(msg.created_at).getTime() < 24 * 3600_000;

                return (
                  <React.Fragment key={msg.id}>
                    {showDateSep && (
                      <div className="flex justify-center py-2">
                        <span className="rounded-full bg-card/90 px-3 py-1 text-[10px] font-semibold text-muted-foreground shadow-sm border border-border/50">
                          {getDateBadgeLabel(msg.created_at)}
                        </span>
                      </div>
                    )}

                    <div
                      id={`chat-msg-${msg.id}`}
                      className={cn(
                        "group flex items-end gap-1.5",
                        mine ? "justify-end" : "justify-start",
                        highlightedMsgId === msg.id && "rounded-xl bg-[#FF5800]/15 p-1 transition-colors"
                      )}
                    >
                      {/* Hover Contextual Trigger (for own messages, appears on left) */}
                      {mine && !msg.deleted_for_everyone_at && (
                        <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button type="button" size="icon" variant="ghost" className="h-7 w-7 rounded-full bg-card/80 shadow-sm">
                                <MoreVertical className="h-3.5 w-3.5" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <div className="flex items-center gap-1 px-2 py-1.5">
                                {QUICK_EMOJIS.slice(0, 6).map((em) => (
                                  <button
                                    key={em}
                                    type="button"
                                    onClick={() => void toggleReactionAction(msg.id, activeConv.id, em)}
                                    className="rounded p-1 text-base hover:bg-muted"
                                  >
                                    {em}
                                  </button>
                                ))}
                              </div>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onSelect={() => setReplyTo(msg)}>
                                <Reply /> Reply
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => setForwardMsg(msg)}>
                                <Forward /> Forward
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onSelect={() => {
                                  void navigator.clipboard.writeText(msg.body);
                                  toast.success("Copied to clipboard.");
                                }}
                              >
                                <Copy /> Copy Text
                              </DropdownMenuItem>
                              {canEdit && (
                                <DropdownMenuItem
                                  onSelect={() => {
                                    setEditingMsg(msg);
                                    setDraft(msg.body);
                                    textareaRef.current?.focus();
                                  }}
                                >
                                  <Edit3 /> Edit
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                onSelect={async () => {
                                  const r = await togglePinMessageAction(activeConv.id, msg.id);
                                  if (r.ok) toast.success(r.message);
                                }}
                              >
                                <Pin /> {isPinned ? "Unpin" : "Pin Message"}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onSelect={async () => {
                                  const r = await toggleSaveMessageAction(activeConv.id, msg.id);
                                  if (r.ok) {
                                    setSavedIds((prev) => {
                                      const n = new Set(prev);
                                      if (r.saved) n.add(msg.id);
                                      else n.delete(msg.id);
                                      return n;
                                    });
                                    toast.success(r.message);
                                  }
                                }}
                              >
                                <Bookmark /> {isSaved ? "Unsave" : "Save Message"}
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => setInfoMsg(msg)}>
                                <Info /> Message Info
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onSelect={async () => {
                                  await deleteChatMessageAction(msg.id, "me");
                                  setMessages((prev) =>
                                    prev.map((m) =>
                                      m.id === msg.id
                                        ? {
                                            ...m,
                                            deleted_for_user_ids: [
                                              ...(m.deleted_for_user_ids ?? []),
                                              currentUserId,
                                            ],
                                          }
                                        : m
                                    )
                                  );
                                }}
                              >
                                <Trash2 /> Delete for Me
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="text-rose-600 focus:text-rose-600"
                                onSelect={() => void deleteChatMessageAction(msg.id, "everyone")}
                              >
                                <Trash2 /> Delete for Everyone
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      )}

                      {/* Message Bubble */}
                      <div
                        className={cn(
                          "relative max-w-[82%] sm:max-w-[70%] rounded-2xl px-3.5 py-2 shadow-sm",
                          mine
                            ? "rounded-br-sm bg-[#FF5800] text-white"
                            : "rounded-bl-sm border border-border/70 bg-white text-[#121214] dark:bg-[#1E2428] dark:text-slate-100",
                          msg.deleted_for_everyone_at && "italic opacity-75"
                        )}
                      >
                        {!mine && activeConv.type !== "direct" && (
                          <p className="mb-0.5 text-[11px] font-bold text-[#FF5800] dark:text-[#FFAC80]">
                            {sender?.full_name || "Teammate"}{" "}
                            {sender && (
                              <span className="font-normal text-muted-foreground">
                                · {ROLE_META[sender.role]?.label ?? sender.role}
                              </span>
                            )}
                          </p>
                        )}

                        {msg.forwarded_from_name && (
                          <p
                            className={cn(
                              "mb-1 flex items-center gap-1 text-[10px] italic",
                              mine ? "text-white/80" : "text-muted-foreground"
                            )}
                          >
                            <Forward className="h-3 w-3" />
                            Forwarded from {msg.forwarded_from_name}
                          </p>
                        )}

                        {replySrc && (
                          <button
                            type="button"
                            onClick={() => jumpToMessage(replySrc.id)}
                            className={cn(
                              "mb-1.5 block w-full rounded-lg border-l-4 px-2.5 py-1.5 text-left text-[11px]",
                              mine
                                ? "border-white/80 bg-black/15 text-white"
                                : "border-[#FF5800] bg-muted/60 text-foreground"
                            )}
                          >
                            <p className="font-bold">
                              {memberMap.get(replySrc.sender_id)?.full_name || "Teammate"}
                            </p>
                            <p className="line-clamp-1 opacity-90">{replySrc.body}</p>
                          </button>
                        )}

                        {!msg.deleted_for_everyone_at && msgAtts.length > 0 && (
                          <div className="mb-1.5 space-y-1.5">
                            {msgAtts.map((att) => {
                              if (att.attachment_kind === "audio") {
                                return (
                                  <VoiceMessagePlayer
                                    key={att.id}
                                    src={att.signed_url}
                                    fileName={att.file_name}
                                    durationSeconds={att.duration_seconds}
                                    mine={mine}
                                  />
                                );
                              }
                              if (att.attachment_kind === "image" && att.signed_url) {
                                return (
                                  <button
                                    key={att.id}
                                    type="button"
                                    onClick={() => setLightboxAttId(att.id)}
                                    className="block overflow-hidden rounded-xl border border-black/10"
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={att.signed_url}
                                      alt={att.file_name}
                                      className="max-h-64 w-full max-w-xs object-cover hover:opacity-95"
                                    />
                                  </button>
                                );
                              }
                              if (att.attachment_kind === "video" && att.signed_url) {
                                return (
                                  <video
                                    key={att.id}
                                    src={att.signed_url}
                                    controls
                                    className="max-h-64 max-w-xs rounded-xl"
                                  />
                                );
                              }
                              return (
                                <a
                                  key={att.id}
                                  href={att.signed_url || "#"}
                                  download={att.file_name}
                                  target="_blank"
                                  rel="noreferrer"
                                  className={cn(
                                    "flex items-center gap-2.5 rounded-xl p-2.5 text-xs",
                                    mine
                                      ? "bg-black/15 text-white hover:bg-black/25"
                                      : "border border-border bg-muted/40 text-foreground hover:bg-muted"
                                  )}
                                >
                                  <FileText className="h-5 w-5 shrink-0" />
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate font-semibold">{att.file_name}</p>
                                    <p className="text-[10px] opacity-80">
                                      {formatBytes(att.file_size)}
                                    </p>
                                  </div>
                                  <Download className="h-4 w-4 shrink-0" />
                                </a>
                              );
                            })}
                          </div>
                        )}

                        {linkedProjObj && !msg.deleted_for_everyone_at && (
                          <Link
                            href={`/projects/${linkedProjObj.id}`}
                            className={cn(
                              "mb-1.5 flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium",
                              mine
                                ? "bg-black/15 text-white hover:bg-black/25"
                                : "border border-border bg-[#FFF2EA]/60 text-foreground hover:bg-[#FFF2EA] dark:bg-[#FF5800]/15"
                            )}
                          >
                            <span className="flex items-center gap-1.5 truncate">
                              <FolderKanban className="h-3.5 w-3.5 shrink-0" />
                              {linkedProjObj.code} — {linkedProjObj.name}
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </Link>
                        )}

                        {linkedTaskObj && !msg.deleted_for_everyone_at && (
                          <Link
                            href={`/tasks/${linkedTaskObj.id}`}
                            className={cn(
                              "mb-1.5 flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium",
                              mine
                                ? "bg-black/15 text-white hover:bg-black/25"
                                : "border border-border bg-blue-50/70 text-foreground hover:bg-blue-50 dark:bg-blue-950/30"
                            )}
                          >
                            <span className="flex items-center gap-1.5 truncate">
                              <CheckSquare className="h-3.5 w-3.5 shrink-0" />
                              {linkedTaskObj.task_code} — {linkedTaskObj.title}
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </Link>
                        )}

                        {!(msgAtts.length === 1 && msgAtts[0].attachment_kind === "audio" && msg.body.startsWith("Voice message")) && (
                          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                            {msg.body}
                          </p>
                        )}

                        <div
                          className={cn(
                            "mt-1 flex items-center justify-end gap-1 text-[10px]",
                            mine ? "text-white/80" : "text-muted-foreground"
                          )}
                        >
                          {isPinned && <Pin className="h-2.5 w-2.5" />}
                          {isSaved && <Bookmark className="h-2.5 w-2.5" />}
                          {msg.edited_at && <span>Edited</span>}
                          <span className="tabular-nums">{formatIST(msg.created_at, "hh:mm a")}</span>
                          {mine && tickState === "sending" && <Clock className="h-3 w-3" />}
                          {mine && tickState === "sent" && <Check className="h-3 w-3" />}
                          {mine && tickState === "delivered" && <CheckCheck className="h-3.5 w-3.5" />}
                          {mine && tickState === "read" && (
                            <CheckCheck className="h-3.5 w-3.5 text-sky-200 dark:text-sky-400" />
                          )}
                        </div>

                        {reactGroups.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {reactGroups.map(([emoji, info]) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => void toggleReactionAction(msg.id, activeConv.id, emoji)}
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] shadow-sm transition-transform hover:scale-105",
                                  info.mine
                                    ? "bg-white text-[#121214] ring-1 ring-[#FF5800]"
                                    : "bg-black/15 text-inherit dark:bg-white/10"
                                )}
                              >
                                <span>{emoji}</span>
                                <span className="font-bold tabular-nums">{info.count}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Hover Contextual Trigger (for incoming messages, appears on right) */}
                      {!mine && !msg.deleted_for_everyone_at && (
                        <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button type="button" size="icon" variant="ghost" className="h-7 w-7 rounded-full bg-card/80 shadow-sm">
                                <MoreVertical className="h-3.5 w-3.5" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start">
                              <div className="flex items-center gap-1 px-2 py-1.5">
                                {QUICK_EMOJIS.slice(0, 6).map((em) => (
                                  <button
                                    key={em}
                                    type="button"
                                    onClick={() => void toggleReactionAction(msg.id, activeConv.id, em)}
                                    className="rounded p-1 text-base hover:bg-muted"
                                  >
                                    {em}
                                  </button>
                                ))}
                              </div>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onSelect={() => setReplyTo(msg)}>
                                <Reply /> Reply
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => setForwardMsg(msg)}>
                                <Forward /> Forward
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onSelect={() => {
                                  void navigator.clipboard.writeText(msg.body);
                                  toast.success("Copied.");
                                }}
                              >
                                <Copy /> Copy Text
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onSelect={async () => {
                                  const r = await togglePinMessageAction(activeConv.id, msg.id);
                                  if (r.ok) toast.success(r.message);
                                }}
                              >
                                <Pin /> {isPinned ? "Unpin" : "Pin Message"}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onSelect={async () => {
                                  const r = await toggleSaveMessageAction(activeConv.id, msg.id);
                                  if (r.ok) {
                                    setSavedIds((prev) => {
                                      const n = new Set(prev);
                                      if (r.saved) n.add(msg.id);
                                      else n.delete(msg.id);
                                      return n;
                                    });
                                    toast.success(r.message);
                                  }
                                }}
                              >
                                <Bookmark /> {isSaved ? "Unsave" : "Save Message"}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onSelect={async () => {
                                  await deleteChatMessageAction(msg.id, "me");
                                  setMessages((prev) =>
                                    prev.map((m) =>
                                      m.id === msg.id
                                        ? {
                                            ...m,
                                            deleted_for_user_ids: [
                                              ...(m.deleted_for_user_ids ?? []),
                                              currentUserId,
                                            ],
                                          }
                                        : m
                                    )
                                  );
                                }}
                              >
                                <Trash2 /> Delete for Me
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      )}
                    </div>
                  </React.Fragment>
                );
              })}

              <div ref={endRef} />

              {showJumpLatest && (
                <button
                  type="button"
                  onClick={() => endRef.current?.scrollIntoView({ behavior: "smooth" })}
                  className="sticky bottom-2 ml-auto flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-md hover:bg-muted"
                  title="Jump to latest"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Reply / Edit / Upload Queue / Linked Item Previews */}
            {(replyTo || editingMsg || linkedTask || linkedProject || uploadQueue.length > 0) && (
              <div className="space-y-2 border-t border-border bg-muted/40 px-4 py-2.5 text-xs">
                {replyTo && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border-l-4 border-[#FF5800] bg-card px-3 py-1.5">
                    <div className="min-w-0">
                      <p className="font-bold text-[#FF5800]">
                        Replying to {memberMap.get(replyTo.sender_id)?.full_name || "Teammate"}
                      </p>
                      <p className="truncate text-muted-foreground">{replyTo.body}</p>
                    </div>
                    <Button type="button" size="icon" variant="ghost" className="h-6 w-6" onClick={() => setReplyTo(null)}>
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}

                {editingMsg && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border-l-4 border-blue-500 bg-card px-3 py-1.5">
                    <div className="min-w-0">
                      <p className="font-bold text-blue-600">Editing Message</p>
                      <p className="truncate text-muted-foreground">{editingMsg.body}</p>
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      onClick={() => {
                        setEditingMsg(null);
                        setDraft("");
                      }}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}

                {(linkedTask || linkedProject) && (
                  <div className="flex flex-wrap gap-2">
                    {linkedProject && (
                      <Badge variant="outline" className="gap-1.5 py-1">
                        <FolderKanban className="h-3 w-3 text-[#FF5800]" />
                        {linkedProject.code} — {linkedProject.name}
                        <button type="button" onClick={() => setLinkedProject(null)}>
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    )}
                    {linkedTask && (
                      <Badge variant="outline" className="gap-1.5 py-1">
                        <CheckSquare className="h-3 w-3 text-blue-500" />
                        {linkedTask.task_code} — {linkedTask.title}
                        <button type="button" onClick={() => setLinkedTask(null)}>
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    )}
                  </div>
                )}

                {uploadQueue.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {uploadQueue.map((item) => (
                      <div
                        key={item.localId}
                        className="flex items-center gap-2 rounded-xl border border-border bg-card px-2.5 py-1.5"
                      >
                        {item.previewUrl && item.kind === "image" ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={item.previewUrl} alt="" className="h-8 w-8 rounded object-cover" />
                        ) : (
                          <FileText className="h-4 w-4 text-[#FF5800]" />
                        )}
                        <div className="max-w-[130px]">
                          <p className="truncate font-medium">{item.file.name}</p>
                          <p className="text-[10px] text-muted-foreground">
                            {item.status === "uploading"
                              ? "Uploading..."
                              : item.status === "error"
                                ? item.error || "Failed"
                                : formatBytes(item.file.size)}
                          </p>
                        </div>
                        {item.status === "error" && (
                          <button
                            type="button"
                            onClick={() => void uploadSingleFile(item)}
                            title="Retry upload"
                            className="text-blue-600"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setUploadQueue((prev) => prev.filter((q) => q.localId !== item.localId))
                          }
                          title="Remove attachment"
                        >
                          <X className="h-3.5 w-3.5 text-muted-foreground" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* @Mention Autocomplete Bar */}
            {mentionQuery !== null && activeConv.type !== "direct" && (
              <div className="flex gap-1.5 overflow-x-auto border-t border-border bg-card px-4 py-2">
                {activeConv.memberIds
                  .filter((id) => id !== currentUserId)
                  .map((id) => memberMap.get(id))
                  .filter(
                    (m): m is ChatProfileLite =>
                      Boolean(m) &&
                      (!mentionQuery || m!.full_name.toLowerCase().includes(mentionQuery))
                  )
                  .slice(0, 6)
                  .map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setDraft((d) => d.replace(/@([a-zA-Z0-9_ ]{0,20})$/, `@${m.full_name} `));
                        setMentions((prev) => Array.from(new Set([...prev, m.id])));
                        setMentionQuery(null);
                        textareaRef.current?.focus();
                      }}
                      className="shrink-0 rounded-full border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium hover:border-[#FF5800]"
                    >
                      @{m.full_name}
                    </button>
                  ))}
              </div>
            )}

            {/* Hidden File Inputs */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*,audio/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) enqueueFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <input
              ref={docInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) enqueueFiles(e.target.files);
                e.target.value = "";
              }}
            />

            {/* Message Composer */}
            {!canSendInActive ? (
              <div className="border-t border-border bg-muted/40 px-4 py-3 text-center text-xs text-muted-foreground">
                Only group administrators can send messages in this channel.
              </div>
            ) : (
              <form
                onSubmit={handleSendComposer}
                className="flex items-end gap-2 border-t border-border bg-card p-3"
              >
                {recordingVoice ? (
                  <VoiceMessageRecorder
                    onRecordingStateChange={(rec) =>
                      broadcastActivity(rec ? "recording_audio" : "idle")
                    }
                    onSendVoice={handleSendVoiceNote}
                    onCancel={() => {
                      setRecordingVoice(false);
                      broadcastActivity("idle");
                    }}
                  />
                ) : (
                  <>
                    {/* Emoji Picker */}
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-9 w-9 shrink-0 rounded-full text-muted-foreground"
                        >
                          <Smile className="h-5 w-5" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-64 p-2">
                        <div className="grid grid-cols-8 gap-1">
                          {EMOJI_BANK.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => {
                                setDraft((d) => `${d}${em}`);
                                textareaRef.current?.focus();
                              }}
                              className="rounded p-1 text-lg hover:bg-muted"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>

                    {/* Attachments & Project/Task Quick Picker */}
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-9 w-9 shrink-0 rounded-full text-muted-foreground"
                        >
                          <Paperclip className="h-5 w-5" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-64 space-y-2 p-2.5 text-xs">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="flex w-full items-center gap-2 rounded-lg p-2 hover:bg-muted font-medium"
                        >
                          <UploadCloud className="h-4 w-4 text-[#FF5800]" />
                          Photos &amp; Videos
                        </button>
                        <button
                          type="button"
                          onClick={() => docInputRef.current?.click()}
                          className="flex w-full items-center gap-2 rounded-lg p-2 hover:bg-muted font-medium"
                        >
                          <FileText className="h-4 w-4 text-blue-500" />
                          Documents (PDF, Word, Excel, PPT)
                        </button>
                        {projects.length > 0 && (
                          <div className="border-t border-border pt-2">
                            <p className="mb-1 px-1 text-[10px] font-bold uppercase text-muted-foreground">
                              Attach Project Link
                            </p>
                            <select
                              value={linkedProject?.id ?? ""}
                              onChange={(e) => {
                                const p = projects.find((x) => x.id === e.target.value) ?? null;
                                setLinkedProject(p);
                              }}
                              className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                            >
                              <option value="">Select project...</option>
                              {projects.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.code} — {p.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        {tasks.length > 0 && (
                          <div className="pt-1">
                            <p className="mb-1 px-1 text-[10px] font-bold uppercase text-muted-foreground">
                              Attach Task Link
                            </p>
                            <select
                              value={linkedTask?.id ?? ""}
                              onChange={(e) => {
                                const t = tasks.find((x) => x.id === e.target.value) ?? null;
                                setLinkedTask(t);
                              }}
                              className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                            >
                              <option value="">Select task...</option>
                              {tasks.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.task_code} — {t.title}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </PopoverContent>
                    </Popover>

                    <textarea
                      ref={textareaRef}
                      rows={1}
                      value={draft}
                      onChange={(e) => handleDraftChange(e.target.value)}
                      onPaste={(e) => {
                        if (e.clipboardData.files?.length) {
                          enqueueFiles(e.clipboardData.files);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (
                          e.key === "Enter" &&
                          !e.shiftKey &&
                          settings.enter_to_send
                        ) {
                          e.preventDefault();
                          void handleSendComposer();
                        }
                      }}
                      placeholder="Type a message, @mention, or drop files..."
                      className="max-h-28 min-h-[38px] flex-1 resize-none rounded-2xl border border-input bg-background px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF5800]/30"
                    />

                    {!draft.trim() && uploadQueue.length === 0 && !linkedTask && !linkedProject && !editingMsg ? (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => setRecordingVoice(true)}
                        title="Record voice message"
                        className="h-10 w-10 shrink-0 rounded-full text-muted-foreground hover:text-[#FF5800]"
                      >
                        <Mic className="h-5 w-5" />
                      </Button>
                    ) : (
                      <Button
                        type="submit"
                        size="icon"
                        disabled={sending}
                        className="h-10 w-10 shrink-0 rounded-full"
                      >
                        {sending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )}
                      </Button>
                    )}
                  </>
                )}
              </form>
            )}
          </>
        )}
      </section>

      {/* ===================================================================== */}
      {/* 3. RIGHT INFORMATION PANEL (Contact/Group, Media, Docs, Links, Search) */}
      {/* ===================================================================== */}
      {infoOpen && activeConv && (
        <ChatInfoPanel
          conv={activeConv}
          title={getConversationTitle(activeConv)}
          messages={activeMessages}
          attachments={attachments}
          pins={pins}
          savedIds={savedIds}
          memberMap={memberMap}
          allUsers={teamMembers}
          projects={projects}
          currentUserId={currentUserId}
          onlineUserIds={onlineUserIds}
          onClose={() => setInfoOpen(false)}
          onJumpToMessage={jumpToMessage}
          onOpenLightbox={(attId) => setLightboxAttId(attId)}
          onSearchBackend={async (q) => {
            const res = await searchConversationMessagesAction(activeConv.id, q);
            return res.messages;
          }}
          onTogglePref={async (prefs) => {
            const res = await updateConversationPrefsAction(activeConv.id, prefs);
            if (!res.ok) {
              toast.error(res.message || "Update failed.");
              return;
            }
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id !== activeConv.id || !c.myMembership) return c;
                return {
                  ...c,
                  myMembership: {
                    ...c.myMembership,
                    ...(prefs.isPinned !== undefined ? { is_pinned: prefs.isPinned } : {}),
                    ...(prefs.isMuted !== undefined ? { is_muted: prefs.isMuted } : {}),
                    ...(prefs.isArchived !== undefined ? { is_archived: prefs.isArchived } : {}),
                    ...(prefs.clearHistory ? { cleared_at: new Date().toISOString() } : {}),
                    ...(prefs.deleteForMe ? { deleted_at: new Date().toISOString() } : {}),
                  },
                };
              })
            );
            if (prefs.deleteForMe) {
              setInfoOpen(false);
              setActiveId("");
              setMobileShowThread(false);
            }
          }}
          onUpdateGroup={async (payload) => {
            const res = await updateGroupSettingsAction({
              conversationId: activeConv.id,
              name: payload.name,
              description: payload.description,
              onlyAdminsSend: payload.onlyAdminsSend,
            });
            if (!res.ok) {
              toast.error(res.message || "Failed to update group.");
              return;
            }
            setConversations((prev) =>
              prev.map((c) =>
                c.id === activeConv.id
                  ? {
                      ...c,
                      name: payload.name,
                      description: payload.description,
                      only_admins_send: payload.onlyAdminsSend,
                    }
                  : c
              )
            );
            toast.success("Group details updated.");
          }}
          onManageMember={async (targetUserId, action) => {
            const res = await manageGroupMemberAction({
              conversationId: activeConv.id,
              targetUserId,
              action,
            });
            if (!res.ok) {
              toast.error(res.message || "Member update failed.");
              return;
            }
            toast.success(res.message);
            if (action === "leave") {
              setConversations((prev) => prev.filter((c) => c.id !== activeConv.id));
              setActiveId("");
              setInfoOpen(false);
            } else {
              router.refresh();
            }
          }}
        />
      )}

      {/* ===================================================================== */}
      {/* MODALS & VIEWERS                                                      */}
      {/* ===================================================================== */}
      <NewDirectChatDialog
        open={dmOpen}
        onOpenChange={setDmOpen}
        teamMembers={teamMembers}
        currentUserId={currentUserId}
        onlineUserIds={onlineUserIds}
        onSelectUser={async (targetId) => {
          const res = await startDirectChatAction(targetId);
          if (!res.ok || !res.conversationId) {
            toast.error(res.message || "Could not start chat.");
            return;
          }
          if (!conversations.some((c) => c.id === res.conversationId)) {
            const nowIso = new Date().toISOString();
            setConversations((prev) => [
              {
                id: res.conversationId!,
                name: null,
                description: null,
                type: "direct",
                avatar_color: "#121214",
                created_by: currentUserId,
                last_message_at: nowIso,
                created_at: nowIso,
                updated_at: nowIso,
                members: [
                  {
                    id: crypto.randomUUID(),
                    conversation_id: res.conversationId!,
                    user_id: currentUserId,
                    role: "admin",
                    joined_at: nowIso,
                    last_read_at: nowIso,
                  },
                  {
                    id: crypto.randomUUID(),
                    conversation_id: res.conversationId!,
                    user_id: targetId,
                    role: "member",
                    joined_at: nowIso,
                    last_read_at: nowIso,
                  },
                ],
                memberIds: [currentUserId, targetId],
                lastMessage: null,
                unreadCount: 0,
              },
              ...prev,
            ]);
          }
          setDmOpen(false);
          selectConversation(res.conversationId);
        }}
      />

      <NewGroupChannelDialog
        open={groupOpen}
        onOpenChange={setGroupOpen}
        teamMembers={teamMembers}
        projects={projects}
        teams={teams}
        currentUserId={currentUserId}
        onCreate={async (payload) => {
          const res = await createGroupConversationAction(payload);
          if (!res.ok || !res.conversationId) {
            toast.error(res.message || "Failed to create channel.");
            return false;
          }
          const nowIso = new Date().toISOString();
          const allMemberIds = Array.from(new Set([...payload.memberIds, currentUserId]));
          setConversations((prev) => [
            {
              id: res.conversationId!,
              name: payload.name.trim(),
              description: payload.description.trim() || null,
              type: payload.type,
              project_id: payload.projectId,
              team_id: payload.teamId,
              avatar_color: payload.avatarColor,
              created_by: currentUserId,
              last_message_at: nowIso,
              created_at: nowIso,
              updated_at: nowIso,
              members: allMemberIds.map((uid) => ({
                id: crypto.randomUUID(),
                conversation_id: res.conversationId!,
                user_id: uid,
                role: uid === currentUserId ? "admin" : "member",
                joined_at: nowIso,
                last_read_at: nowIso,
              })),
              memberIds: allMemberIds,
              lastMessage: "Channel created",
              unreadCount: 0,
            },
            ...prev,
          ]);
          toast.success(res.message);
          selectConversation(res.conversationId);
          return true;
        }}
      />

      <ForwardMessageDialog
        open={Boolean(forwardMsg)}
        onOpenChange={(o) => !o && setForwardMsg(null)}
        conversations={conversations}
        getConvTitle={getConversationTitle}
        onForward={async (targetIds) => {
          if (!forwardMsg) return;
          const res = await forwardMessageAction({
            sourceMessageId: forwardMsg.id,
            targetConversationIds: targetIds,
          });
          if (!res.ok) toast.error(res.message || "Forwarding failed.");
          else toast.success(res.message);
        }}
      />

      <MessageInfoDialog
        message={infoMsg}
        receipts={receipts}
        memberMap={memberMap}
        conv={activeConv}
        onClose={() => setInfoMsg(null)}
      />

      <MediaLightboxDialog
        items={activeMediaForLightbox}
        activeIndex={
          lightboxAttId
            ? activeMediaForLightbox.findIndex((a) => a.id === lightboxAttId)
            : -1
        }
        memberMap={memberMap}
        onIndexChange={(idx) => {
          const item = activeMediaForLightbox[idx];
          if (item) setLightboxAttId(item.id);
        }}
        onClose={() => setLightboxAttId(null)}
      />

      <ChatSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        settings={settings}
        statusMessage={myProfile?.status_message || ""}
        onSave={async (next) => {
          const res = await updateChatUserSettingsAction(next);
          if (!res.ok) {
            toast.error(res.message || "Failed to save settings.");
            return;
          }
          if (res.settings) setSettings(res.settings);
          toast.success("Chat settings saved.");
        }}
      />

      <ChatAdminOverviewDialog
        open={adminOpen}
        onOpenChange={setAdminOpen}
        overview={adminOverview}
        loading={loadingAdmin}
      />
    </div>
  );
}
