"use client";

import * as React from "react";
import Link from "next/link";
import {
  Archive,
  Bell,
  BellOff,
  Bookmark,
  Crown,
  ExternalLink,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  Link2,
  Loader2,
  LogOut,
  Paintbrush,
  Pin,
  Search,
  Shield,
  Star,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { formatIST } from "@/lib/timezone";
import { cn, getInitials, ROLE_META } from "@/lib/utils";
import type { ChatAttachment, ChatMessage, ChatPinnedMessage } from "@/types/database";
import {
  extractUrls,
  formatBytes,
  type ChatConvSummary,
  type ChatProfileLite,
  type ChatProjectLite,
} from "@/components/chat/chat-types";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

export function ChatInfoPanel({
  conv,
  title,
  messages,
  attachments,
  pins,
  savedIds,
  memberMap,
  allUsers,
  projects,
  currentUserId,
  onlineUserIds,
  onClose,
  onJumpToMessage,
  onOpenLightbox,
  onSearchBackend,
  onTogglePref,
  onOpenWallpaperStudio,
  onUpdateGroup,
  onManageMember,
}: {
  conv: ChatConvSummary;
  title: string;
  messages: ChatMessage[];
  attachments: ChatAttachment[];
  pins: ChatPinnedMessage[];
  savedIds: Set<string>;
  memberMap: Map<string, ChatProfileLite>;
  allUsers: ChatProfileLite[];
  projects: ChatProjectLite[];
  currentUserId: string;
  onlineUserIds: Set<string>;
  onClose: () => void;
  onJumpToMessage: (messageId: string) => void;
  onOpenLightbox: (attachmentId: string) => void;
  onSearchBackend: (query: string) => Promise<ChatMessage[]>;
  onTogglePref: (prefs: {
    isPinned?: boolean;
    isArchived?: boolean;
    isMuted?: boolean;
    isFavorite?: boolean;
    customNickname?: string | null;
    clearHistory?: boolean;
    deleteForMe?: boolean;
  }) => Promise<void>;
  onOpenWallpaperStudio?: () => void;
  onUpdateGroup: (payload: {
    name: string;
    description: string;
    onlyAdminsSend: boolean;
  }) => Promise<void>;
  onManageMember: (
    targetUserId: string,
    action: "add" | "remove" | "promote" | "demote" | "leave"
  ) => Promise<void>;
}) {
  const [tab, setTab] = React.useState<"overview" | "media" | "docs" | "links" | "search">("overview");
  const [searchQ, setSearchQ] = React.useState("");
  const [searchResults, setSearchResults] = React.useState<ChatMessage[]>([]);
  const [searching, setSearching] = React.useState(false);

  const [editingGroup, setEditingGroup] = React.useState(false);
  const [gName, setGName] = React.useState(conv.name || "");
  const [gDesc, setGDesc] = React.useState(conv.description || "");
  const [gAdminsOnly, setGAdminsOnly] = React.useState(Boolean(conv.only_admins_send));
  const [addUserId, setAddUserId] = React.useState("");

  React.useEffect(() => {
    setGName(conv.name || "");
    setGDesc(conv.description || "");
    setGAdminsOnly(Boolean(conv.only_admins_send));
    setEditingGroup(false);
    setSearchQ("");
    setSearchResults([]);
  }, [conv.id, conv.name, conv.description, conv.only_admins_send]);

  const myRole = conv.members.find((m) => m.user_id === currentUserId)?.role ?? "member";
  const isAdmin = myRole === "admin" || conv.created_by === currentUserId;
  const otherMember =
    conv.type === "direct"
      ? memberMap.get(conv.memberIds.find((id) => id !== currentUserId) || "")
      : null;

  const linkedProj = conv.project_id ? projects.find((p) => p.id === conv.project_id) : null;

  const mediaAtts = attachments.filter(
    (a) => a.conversation_id === conv.id && (a.attachment_kind === "image" || a.attachment_kind === "video")
  );
  const docAtts = attachments.filter(
    (a) => a.conversation_id === conv.id && a.attachment_kind === "document"
  );
  const linkItems = React.useMemo(() => {
    const out: { msgId: string; url: string; at: string }[] = [];
    for (const m of messages) {
      if (m.conversation_id !== conv.id || m.deleted_for_everyone_at) continue;
      for (const u of extractUrls(m.body)) {
        out.push({ msgId: m.id, url: u, at: m.created_at });
      }
    }
    return out;
  }, [messages, conv.id]);

  const convPins = pins.filter((p) => p.conversation_id === conv.id);
  const savedInConv = messages.filter(
    (m) => m.conversation_id === conv.id && savedIds.has(m.id)
  );

  async function runSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!searchQ.trim()) return;
    setSearching(true);
    const res = await onSearchBackend(searchQ);
    setSearchResults(res);
    setSearching(false);
  }

  return (
    <aside className="flex h-full w-full flex-col border-l border-border bg-card lg:w-[340px] lg:shrink-0">
      <div className="flex h-16 items-center justify-between border-b border-border px-4">
        <p className="text-sm font-bold text-foreground">
          {conv.type === "direct" ? "Contact Info" : "Channel & Group Info"}
        </p>
        <Button type="button" size="icon" variant="ghost" className="h-8 w-8" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Info Navigation Tabs */}
      <div className="grid grid-cols-5 border-b border-border bg-muted/30 p-1 text-[11px] font-semibold">
        {(
          [
            ["overview", "Info"],
            ["media", "Media"],
            ["docs", "Docs"],
            ["links", "Links"],
            ["search", "Search"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={cn(
              "rounded-md py-1.5 transition-colors",
              tab === k
                ? "bg-card text-[#FF5800] shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {tab === "overview" && (
          <>
            {/* Identity Header */}
            <div className="flex flex-col items-center rounded-2xl border border-border/80 bg-muted/20 p-4 text-center">
              <span
                className="flex h-16 w-16 items-center justify-center rounded-full text-lg font-bold text-white shadow-sm"
                style={{ backgroundColor: conv.avatar_color || "#FF5800" }}
              >
                {conv.type === "direct" ? getInitials(title) : <Users className="h-7 w-7" />}
              </span>
              <h3 className="mt-2.5 text-base font-bold text-foreground">{title}</h3>
              {otherMember ? (
                <>
                  <p className="text-xs text-muted-foreground">
                    {ROLE_META[otherMember.role]?.label ?? otherMember.role}
                    {otherMember.designation ? ` · ${otherMember.designation}` : ""}
                  </p>
                  {otherMember.departmentName && (
                    <Badge variant="outline" className="mt-1.5 text-[10px]">
                      {otherMember.departmentName}
                    </Badge>
                  )}
                  <p className="mt-2 text-xs italic text-muted-foreground">
                    &ldquo;{otherMember.status_message || "Available"}&rdquo;
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground">
                    {conv.type.toUpperCase()} · {conv.memberIds.length} member{conv.memberIds.length === 1 ? "" : "s"}
                  </p>
                  {conv.description && (
                    <p className="mt-2 text-xs text-muted-foreground">{conv.description}</p>
                  )}
                </>
              )}

              {linkedProj && (
                <Link
                  href={`/projects/${linkedProj.id}`}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#FFF2EA] px-3 py-1 text-[11px] font-semibold text-[#C94500] hover:underline dark:bg-[#FF5800]/20 dark:text-[#FFAC80]"
                >
                  <FolderKanban className="h-3 w-3" />
                  Open {linkedProj.code}
                  <ExternalLink className="h-3 w-3" />
                </Link>
              )}
            </div>

            {/* Quick Organization Actions */}
            <div className="grid grid-cols-4 gap-1.5 text-center">
              <button
                type="button"
                onClick={() => void onTogglePref({ isPinned: !conv.myMembership?.is_pinned })}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-medium transition-colors",
                  conv.myMembership?.is_pinned ? "border-[#FF5800] text-[#FF5800]" : "border-border hover:bg-muted/50"
                )}
              >
                <Pin className="h-3.5 w-3.5" />
                {conv.myMembership?.is_pinned ? "Unpin" : "Pin"}
              </button>
              <button
                type="button"
                onClick={() => void onTogglePref({ isFavorite: !conv.myMembership?.is_favorite })}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-medium transition-colors",
                  conv.myMembership?.is_favorite ? "border-amber-500 text-amber-600" : "border-border hover:bg-muted/50"
                )}
              >
                <Star className={cn("h-3.5 w-3.5", conv.myMembership?.is_favorite && "fill-current")} />
                {conv.myMembership?.is_favorite ? "Starred" : "Favorite"}
              </button>
              <button
                type="button"
                onClick={() => void onTogglePref({ isMuted: !conv.myMembership?.is_muted })}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-medium transition-colors",
                  conv.myMembership?.is_muted ? "border-amber-500 text-amber-600" : "border-border hover:bg-muted/50"
                )}
              >
                {conv.myMembership?.is_muted ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
                {conv.myMembership?.is_muted ? "Unmute" : "Mute"}
              </button>
              <button
                type="button"
                onClick={() => void onTogglePref({ isArchived: !conv.myMembership?.is_archived })}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-medium transition-colors",
                  conv.myMembership?.is_archived ? "border-blue-500 text-blue-600" : "border-border hover:bg-muted/50"
                )}
              >
                <Archive className="h-3.5 w-3.5" />
                {conv.myMembership?.is_archived ? "Restore" : "Archive"}
              </button>
            </div>

            {onOpenWallpaperStudio && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full justify-start gap-2 text-xs"
                onClick={onOpenWallpaperStudio}
              >
                <Paintbrush className="h-3.5 w-3.5 text-[#FF5800]" />
                Customize Chat Wallpaper
              </Button>
            )}

            {/* Group Admin Settings */}
            {conv.type !== "direct" && isAdmin && (
              <div className="space-y-2.5 rounded-xl border border-border p-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold">
                    <Shield className="h-3.5 w-3.5 text-[#FF5800]" />
                    Group Controls
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 text-[11px]"
                    onClick={() => setEditingGroup((v) => !v)}
                  >
                    {editingGroup ? "Cancel" : "Edit Info"}
                  </Button>
                </div>

                {editingGroup && (
                  <div className="space-y-2">
                    <Input
                      value={gName}
                      onChange={(e) => setGName(e.target.value)}
                      placeholder="Group name"
                      className="h-8 text-xs"
                    />
                    <Textarea
                      rows={2}
                      value={gDesc}
                      onChange={(e) => setGDesc(e.target.value)}
                      placeholder="Group description..."
                      className="text-xs"
                    />
                    <div className="flex items-center justify-between py-1">
                      <span className="text-[11px] text-muted-foreground">Only admins can send</span>
                      <Switch checked={gAdminsOnly} onCheckedChange={setGAdminsOnly} />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      className="w-full h-8 text-xs"
                      onClick={async () => {
                        await onUpdateGroup({
                          name: gName,
                          description: gDesc,
                          onlyAdminsSend: gAdminsOnly,
                        });
                        setEditingGroup(false);
                      }}
                    >
                      Save Group Details
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Pinned & Saved Highlights */}
            {(convPins.length > 0 || savedInConv.length > 0) && (
              <div className="space-y-2 rounded-xl border border-border p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold">
                  <Pin className="h-3.5 w-3.5 text-[#FF5800]" />
                  Pinned ({convPins.length}) &amp; Saved ({savedInConv.length})
                </p>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {convPins.map((p) => {
                    const m = messages.find((msg) => msg.id === p.message_id);
                    if (!m) return null;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onJumpToMessage(m.id)}
                        className="flex w-full items-start gap-2 rounded-lg bg-muted/40 p-2 text-left text-[11px] hover:bg-muted"
                      >
                        <Pin className="mt-0.5 h-3 w-3 shrink-0 text-[#FF5800]" />
                        <span className="line-clamp-2">{m.body}</span>
                      </button>
                    );
                  })}
                  {savedInConv.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onJumpToMessage(m.id)}
                      className="flex w-full items-start gap-2 rounded-lg bg-muted/40 p-2 text-left text-[11px] hover:bg-muted"
                    >
                      <Bookmark className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                      <span className="line-clamp-2">{m.body}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Group Member Roster */}
            {conv.type !== "direct" && (
              <div className="space-y-2 rounded-xl border border-border p-3">
                <p className="text-xs font-bold">Members ({conv.members.length})</p>
                {isAdmin && (
                  <div className="flex gap-1.5">
                    <select
                      value={addUserId}
                      onChange={(e) => setAddUserId(e.target.value)}
                      className="h-8 flex-1 rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">Add teammate...</option>
                      {allUsers
                        .filter((u) => !conv.memberIds.includes(u.id))
                        .map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.full_name}
                          </option>
                        ))}
                    </select>
                    <Button
                      type="button"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      disabled={!addUserId}
                      onClick={async () => {
                        if (!addUserId) return;
                        await onManageMember(addUserId, "add");
                        setAddUserId("");
                      }}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}

                <div className="space-y-1.5 max-h-52 overflow-y-auto">
                  {conv.members.map((cm) => {
                    const prof = memberMap.get(cm.user_id);
                    const online = onlineUserIds.has(cm.user_id);
                    return (
                      <div key={cm.id} className="flex items-center justify-between gap-2 py-1 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="relative">
                            <Avatar className="h-7 w-7">
                              <AvatarFallback className="text-[10px]">
                                {getInitials(prof?.full_name || "M")}
                              </AvatarFallback>
                            </Avatar>
                            {online && (
                              <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full border border-card bg-emerald-500" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {prof?.full_name || "Member"}
                              {cm.user_id === currentUserId && " (You)"}
                            </p>
                            {cm.role === "admin" && (
                              <span className="text-[10px] font-semibold text-[#FF5800]">
                                Group Admin
                              </span>
                            )}
                          </div>
                        </div>

                        {isAdmin && cm.user_id !== currentUserId && (
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              title={cm.role === "admin" ? "Demote admin" : "Make admin"}
                              className="h-6 w-6"
                              onClick={() =>
                                void onManageMember(
                                  cm.user_id,
                                  cm.role === "admin" ? "demote" : "promote"
                                )
                              }
                            >
                              <Crown className={cn("h-3 w-3", cm.role === "admin" ? "text-[#FF5800]" : "text-muted-foreground")} />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              title="Remove from group"
                              className="h-6 w-6 text-rose-500"
                              onClick={() => void onManageMember(cm.user_id, "remove")}
                            >
                              <UserMinus className="h-3 w-3" />
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Danger / History Actions */}
            <div className="space-y-1.5 pt-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full justify-start gap-2 text-xs"
                onClick={() => void onTogglePref({ clearHistory: true })}
              >
                <Trash2 className="h-3.5 w-3.5 text-amber-600" />
                Clear Messages for Me
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full justify-start gap-2 text-xs text-rose-600 hover:text-rose-600"
                onClick={() => void onTogglePref({ deleteForMe: true })}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Chat for Me
              </Button>
              {conv.type !== "direct" && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="w-full justify-start gap-2 text-xs"
                  onClick={() => void onManageMember(currentUserId, "leave")}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Leave Group
                </Button>
              )}
            </div>
          </>
        )}

        {tab === "media" && (
          <div className="space-y-2">
            <p className="text-xs font-bold">Shared Photos &amp; Videos ({mediaAtts.length})</p>
            {mediaAtts.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                <ImageIcon className="mx-auto mb-2 h-6 w-6 opacity-40" />
                No shared media yet.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {mediaAtts.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onOpenLightbox(a.id)}
                    className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-muted"
                  >
                    {a.signed_url && a.attachment_kind === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={a.signed_url} alt={a.file_name} className="h-full w-full object-cover group-hover:scale-105 transition-transform" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[10px] font-bold text-muted-foreground">
                        VIDEO
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "docs" && (
          <div className="space-y-2">
            <p className="text-xs font-bold">Shared Documents ({docAtts.length})</p>
            {docAtts.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">No shared documents yet.</p>
            ) : (
              docAtts.map((d) => (
                <a
                  key={d.id}
                  href={d.signed_url || "#"}
                  download={d.file_name}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2.5 rounded-xl border border-border p-2.5 text-xs hover:bg-muted/50"
                >
                  <FileText className="h-4 w-4 shrink-0 text-[#FF5800]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-foreground">{d.file_name}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {formatBytes(d.file_size)} · {formatIST(d.created_at, "dd MMM")}
                    </p>
                  </div>
                </a>
              ))
            )}
          </div>
        )}

        {tab === "links" && (
          <div className="space-y-2">
            <p className="text-xs font-bold">Shared Links ({linkItems.length})</p>
            {linkItems.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">No links shared yet.</p>
            ) : (
              linkItems.map((item, idx) => (
                <div key={`${item.msgId}-${idx}`} className="rounded-xl border border-border p-2.5 text-xs">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 font-medium text-[#FF5800] hover:underline break-all"
                  >
                    <Link2 className="h-3.5 w-3.5 shrink-0" />
                    {item.url}
                  </a>
                  <button
                    type="button"
                    onClick={() => onJumpToMessage(item.msgId)}
                    className="mt-1 text-[10px] text-muted-foreground hover:underline"
                  >
                    Jump to message · {formatIST(item.at, "dd MMM, hh:mm a")}
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "search" && (
          <div className="space-y-3">
            <form onSubmit={runSearch} className="flex gap-1.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Search messages..."
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <Button type="submit" size="sm" className="h-8 text-xs" disabled={searching}>
                {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Find"}
              </Button>
            </form>
            <div className="space-y-1.5">
              {searchResults.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onJumpToMessage(m.id)}
                  className="w-full rounded-xl border border-border p-2.5 text-left text-xs hover:bg-muted/50"
                >
                  <div className="flex justify-between text-[10px] text-muted-foreground">
                    <span>{memberMap.get(m.sender_id)?.full_name || "Member"}</span>
                    <span>{formatIST(m.created_at, "dd MMM, hh:mm a")}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-foreground">{m.body}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
