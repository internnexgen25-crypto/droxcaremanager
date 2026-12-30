"use client";

import * as React from "react";
import {
  Activity,
  BarChart3,
  Bell,
  CalendarClock,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FolderKanban,
  Forward,
  HardDrive,
  Keyboard,
  Loader2,
  MessageCircle,
  Paintbrush,
  Plus,
  Search,
  Shield,
  Trash2,
  Users,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import { formatIST } from "@/lib/timezone";
import { cn, getInitials, ROLE_META } from "@/lib/utils";
import type {
  ChatAdminOverview,
  ChatAttachment,
  ChatConversationType,
  ChatMessage,
  ChatMessageReceipt,
  ChatScheduledMessage,
  ChatUserSettings,
} from "@/types/database";
import {
  CHAT_WALLPAPERS,
  formatBytes,
  GROUP_COLORS,
  type ChatConvSummary,
  type ChatProfileLite,
  type ChatProjectLite,
  type ChatTeamLite,
} from "@/components/chat/chat-types";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";
import { Switch } from "@/components/ui/switch";

export function NewDirectChatDialog({
  open,
  onOpenChange,
  teamMembers,
  currentUserId,
  onlineUserIds,
  onSelectUser,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  teamMembers: ChatProfileLite[];
  currentUserId: string;
  onlineUserIds: Set<string>;
  onSelectUser: (userId: string) => Promise<void>;
}) {
  const [q, setQ] = React.useState("");
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const filtered = teamMembers.filter((m) => {
    if (m.id === currentUserId) return false;
    if (!q.trim()) return true;
    return `${m.full_name} ${m.designation ?? ""} ${m.departmentName ?? ""}`
      .toLowerCase()
      .includes(q.trim().toLowerCase());
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>New Direct Message</DialogTitle>
          <DialogDescription>
            Start an encrypted 1-on-1 conversation with a teammate.
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, role, or department..."
            className="h-9 pl-8 text-xs"
          />
        </div>
        <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
          {filtered.map((m) => {
            const online = onlineUserIds.has(m.id);
            return (
              <button
                key={m.id}
                type="button"
                disabled={busyId === m.id}
                onClick={async () => {
                  setBusyId(m.id);
                  await onSelectUser(m.id);
                  setBusyId(null);
                }}
                className="flex w-full items-center justify-between rounded-xl border border-border/80 p-2.5 text-left transition-colors hover:border-[#FF5800] hover:bg-[#FFF2EA]/40 dark:hover:bg-[#FF5800]/10"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative">
                    <Avatar className="h-9 w-9">
                      <AvatarFallback className="text-xs">
                        {getInitials(m.full_name)}
                      </AvatarFallback>
                    </Avatar>
                    {online && (
                      <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card bg-emerald-500" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {m.full_name}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {ROLE_META[m.role]?.label ?? m.role}
                      {m.departmentName ? ` · ${m.departmentName}` : ""}
                    </p>
                  </div>
                </div>
                {busyId === m.id ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#FF5800]" />
                ) : (
                  <Plus className="h-4 w-4 text-[#FF5800]" />
                )}
              </button>
            );
          })}
          {filtered.length === 0 && (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No matching colleagues found.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function NewGroupChannelDialog({
  open,
  onOpenChange,
  teamMembers,
  projects,
  teams,
  currentUserId,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  teamMembers: ChatProfileLite[];
  projects: ChatProjectLite[];
  teams: ChatTeamLite[];
  currentUserId: string;
  onCreate: (payload: {
    name: string;
    description: string;
    avatarColor: string;
    type: ChatConversationType;
    projectId: string | null;
    teamId: string | null;
    memberIds: string[];
  }) => Promise<boolean>;
}) {
  const [type, setType] = React.useState<ChatConversationType>("group");
  const [projectId, setProjectId] = React.useState("");
  const [teamId, setTeamId] = React.useState("");
  const [name, setName] = React.useState("");
  const [desc, setDesc] = React.useState("");
  const [color, setColor] = React.useState("#FF5800");
  const [members, setMembers] = React.useState<string[]>([]);
  const [creating, setCreating] = React.useState(false);

  function handleSelectProject(pid: string) {
    setProjectId(pid);
    const proj = projects.find((p) => p.id === pid);
    if (proj && !name.trim()) {
      setName(`${proj.code} — ${proj.name}`);
      setColor(proj.color || "#FF5800");
    }
    if (proj?.team_id) {
      const tm = teams.find((t) => t.id === proj.team_id);
      if (tm) setMembers(tm.memberIds.filter((id) => id !== currentUserId));
    }
  }

  function handleSelectTeam(tid: string) {
    setTeamId(tid);
    const tm = teams.find((t) => t.id === tid);
    if (tm) {
      if (!name.trim()) setName(`${tm.name} Channel`);
      setColor(tm.color || "#2563EB");
      setMembers(tm.memberIds.filter((id) => id !== currentUserId));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    const ok = await onCreate({
      name,
      description: desc,
      avatarColor: color,
      type,
      projectId: type === "project" ? projectId || null : null,
      teamId: type === "team" ? teamId || null : null,
      memberIds: members,
    });
    setCreating(false);
    if (ok) {
      setName("");
      setDesc("");
      setProjectId("");
      setTeamId("");
      setMembers([]);
      setType("group");
      onOpenChange(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Create Group or Workspace Channel</DialogTitle>
          <DialogDescription>
            Launch a custom group, project war room, or team channel.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-muted p-1">
            {(
              [
                ["group", "Group"],
                ["project", "Project Chat"],
                ["team", "Team Chat"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setType(k)}
                className={cn(
                  "rounded-lg py-1.5 text-xs font-semibold transition-colors",
                  type === k
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {type === "project" && (
            <div className="space-y-1">
              <Label>Link Authorized Project</Label>
              <SelectField
                value={projectId}
                onChange={(e) => handleSelectProject(e.target.value)}
              >
                <option value="">Select project...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </SelectField>
            </div>
          )}

          {type === "team" && (
            <div className="space-y-1">
              <Label>Link Team</Label>
              <SelectField
                value={teamId}
                onChange={(e) => handleSelectTeam(e.target.value)}
              >
                <option value="">Select team...</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.memberIds.length} members)
                  </option>
                ))}
              </SelectField>
            </div>
          )}

          <div className="space-y-1">
            <Label htmlFor="nc-name">Channel Name</Label>
            <Input
              id="nc-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Q1 Product Release"
              required
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="nc-desc">Description</Label>
            <Textarea
              id="nc-desc"
              rows={2}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Channel guidelines or topic..."
            />
          </div>

          <div className="space-y-1.5">
            <Label>Channel Color</Label>
            <div className="flex gap-2">
              {GROUP_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={cn(
                    "h-7 w-7 rounded-full border-2 transition-transform",
                    color === c ? "scale-110 border-foreground" : "border-transparent"
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Members ({members.length} selected)</Label>
            <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
              {teamMembers
                .filter((m) => m.id !== currentUserId)
                .map((m) => {
                  const selected = members.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setMembers((prev) =>
                          prev.includes(m.id)
                            ? prev.filter((id) => id !== m.id)
                            : [...prev, m.id]
                        )
                      }
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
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
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              {creating && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Channel
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ForwardMessageDialog({
  open,
  onOpenChange,
  conversations,
  getConvTitle,
  onForward,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  conversations: ChatConvSummary[];
  getConvTitle: (c: ChatConvSummary) => string;
  onForward: (targetIds: string[]) => Promise<void>;
}) {
  const [selected, setSelected] = React.useState<string[]>([]);
  const [q, setQ] = React.useState("");
  const [sending, setSending] = React.useState(false);

  const filtered = conversations.filter((c) => {
    if (!q.trim()) return true;
    return getConvTitle(c).toLowerCase().includes(q.trim().toLowerCase());
  });

  async function handleConfirm() {
    if (selected.length === 0) return;
    setSending(true);
    await onForward(selected);
    setSending(false);
    setSelected([]);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Forward className="h-4 w-4 text-[#FF5800]" />
            Forward Message
          </DialogTitle>
          <DialogDescription>
            Choose one or more conversations to forward this message to.
          </DialogDescription>
        </DialogHeader>
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search conversations..."
          className="h-9 text-xs"
        />
        <div className="max-h-64 space-y-1.5 overflow-y-auto">
          {filtered.map((c) => {
            const title = getConvTitle(c);
            const checked = selected.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() =>
                  setSelected((prev) =>
                    prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                  )
                }
                className={cn(
                  "flex w-full items-center justify-between rounded-xl border p-2.5 text-left transition-colors",
                  checked ? "border-[#FF5800] bg-[#FFF2EA]/60 dark:bg-[#FF5800]/15" : "border-border"
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: c.avatar_color }}
                  >
                    {c.type === "direct" ? getInitials(title) : <Users className="h-3.5 w-3.5" />}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{title}</p>
                    <p className="text-[10px] uppercase text-muted-foreground">{c.type}</p>
                  </div>
                </div>
                {checked && <Check className="h-4 w-4 text-[#FF5800]" />}
              </button>
            );
          })}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={selected.length === 0 || sending}
            onClick={() => void handleConfirm()}
          >
            {sending && <Loader2 className="h-4 w-4 animate-spin" />}
            Forward ({selected.length})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function MessageInfoDialog({
  message,
  receipts,
  memberMap,
  conv,
  onClose,
}: {
  message: ChatMessage | null;
  receipts: ChatMessageReceipt[];
  memberMap: Map<string, ChatProfileLite>;
  conv: ChatConvSummary | null;
  onClose: () => void;
}) {
  if (!message || !conv) return null;
  const msgReceipts = receipts.filter((r) => r.message_id === message.id);
  const recipients = conv.memberIds.filter((id) => id !== message.sender_id);

  return (
    <Dialog open={Boolean(message)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Message Info</DialogTitle>
          <DialogDescription>
            Sent {formatIST(message.created_at, "dd MMM yyyy, hh:mm a")} IST
            {message.edited_at ? ` · Edited ${formatIST(message.edited_at, "hh:mm a")}` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-xl border border-border bg-muted/30 p-3 text-sm">
          <p className="line-clamp-3 text-foreground">{message.body}</p>
        </div>
        <div className="space-y-2 max-h-60 overflow-y-auto">
          {recipients.map((uid) => {
            const p = memberMap.get(uid);
            const rec = msgReceipts.find((r) => r.user_id === uid);
            return (
              <div key={uid} className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-xs">
                <span className="font-medium text-foreground">{p?.full_name || "Member"}</span>
                {rec?.read_at ? (
                  <span className="inline-flex items-center gap-1 text-sky-500 font-medium">
                    <CheckCheck className="h-3.5 w-3.5" />
                    Read {formatIST(rec.read_at, "dd MMM, hh:mm a")}
                  </span>
                ) : rec?.delivered_at ? (
                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                    <CheckCheck className="h-3.5 w-3.5" />
                    Delivered {formatIST(rec.delivered_at, "dd MMM, hh:mm a")}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                    <Check className="h-3.5 w-3.5" />
                    Sent
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function MediaLightboxDialog({
  items,
  activeIndex,
  memberMap,
  onIndexChange,
  onClose,
}: {
  items: ChatAttachment[];
  activeIndex: number;
  memberMap: Map<string, ChatProfileLite>;
  onIndexChange: (idx: number) => void;
  onClose: () => void;
}) {
  const [zoom, setZoom] = React.useState(1);
  const current = activeIndex >= 0 ? items[activeIndex] : null;
  if (!current) return null;

  const sender = memberMap.get(current.uploader_id);

  return (
    <Dialog open={Boolean(current)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl border-border/40 bg-zinc-950/95 p-0 text-white">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div>
            <p className="text-sm font-semibold">{sender?.full_name || "Member"}</p>
            <p className="text-[11px] text-zinc-400">
              {current.file_name} · {formatIST(current.created_at, "dd MMM yyyy, hh:mm a")} IST
            </p>
          </div>
          <div className="flex items-center gap-1.5 pr-6">
            {current.attachment_kind === "image" && (
              <>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-zinc-300 hover:bg-white/10 hover:text-white"
                  onClick={() => setZoom((z) => Math.max(0.75, z - 0.25))}
                >
                  <ZoomOut className="h-4 w-4" />
                </Button>
                <span className="w-10 text-center text-xs tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-zinc-300 hover:bg-white/10 hover:text-white"
                  onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}
                >
                  <ZoomIn className="h-4 w-4" />
                </Button>
              </>
            )}
            {current.signed_url && (
              <Button
                asChild
                size="sm"
                variant="secondary"
                className="h-8 gap-1.5 bg-white/10 text-white hover:bg-white/20"
              >
                <a href={current.signed_url} download={current.file_name} target="_blank" rel="noreferrer">
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
              </Button>
            )}
          </div>
        </div>

        <div className="relative flex h-[65vh] items-center justify-center overflow-auto p-4">
          {items.length > 1 && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={activeIndex <= 0}
              onClick={() => {
                setZoom(1);
                onIndexChange(Math.max(0, activeIndex - 1));
              }}
              className="absolute left-3 z-10 h-10 w-10 rounded-full bg-black/50 text-white hover:bg-black/80"
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
          )}

          {current.attachment_kind === "video" && current.signed_url ? (
            <video src={current.signed_url} controls autoPlay className="max-h-full max-w-full rounded-lg" />
          ) : current.signed_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={current.signed_url}
              alt={current.file_name}
              style={{ transform: `scale(${zoom})` }}
              className="max-h-full max-w-full rounded-lg object-contain transition-transform duration-150"
            />
          ) : (
            <p className="text-xs text-zinc-400">Preview unavailable</p>
          )}

          {items.length > 1 && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={activeIndex >= items.length - 1}
              onClick={() => {
                setZoom(1);
                onIndexChange(Math.min(items.length - 1, activeIndex + 1));
              }}
              className="absolute right-3 z-10 h-10 w-10 rounded-full bg-black/50 text-white hover:bg-black/80"
            >
              <ChevronRight className="h-5 w-5" />
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ChatSettingsDialog({
  open,
  onOpenChange,
  settings,
  statusMessage,
  presenceState = "available",
  onOpenWallpaperStudio,
  onSave,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  settings: ChatUserSettings;
  statusMessage: string;
  presenceState?: "available" | "in_meeting" | "dnd";
  onOpenWallpaperStudio?: () => void;
  onSave: (next: {
    soundEnabled: boolean;
    desktopNotifications: boolean;
    readReceiptsEnabled: boolean;
    showLastSeen: boolean;
    showOnlineStatus: boolean;
    enterToSend: boolean;
    autoDownloadMedia: boolean;
    wallpaper: string;
    statusMessage: string;
    presenceState: "available" | "in_meeting" | "dnd";
  }) => Promise<void>;
}) {
  const [form, setForm] = React.useState({
    soundEnabled: settings.sound_enabled,
    desktopNotifications: settings.desktop_notifications,
    readReceiptsEnabled: settings.read_receipts_enabled,
    showLastSeen: settings.show_last_seen,
    showOnlineStatus: settings.show_online_status,
    enterToSend: settings.enter_to_send,
    autoDownloadMedia: settings.auto_download_media,
    wallpaper: settings.wallpaper,
    statusMessage,
    presenceState,
  });
  const [saving, setSaving] = React.useState(false);

  async function requestBrowserPermission(checked: boolean) {
    if (!checked) {
      setForm((f) => ({ ...f, desktopNotifications: false }));
      return;
    }
    if (typeof Notification !== "undefined") {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        toast.error("Browser notification permission was denied.");
        return;
      }
    }
    setForm((f) => ({ ...f, desktopNotifications: true }));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Chat &amp; Privacy Settings</DialogTitle>
          <DialogDescription>
            Customize notifications, read receipts, visibility, and wallpaper.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cs-about">About / Status Message</Label>
              <Input
                id="cs-about"
                value={form.statusMessage}
                onChange={(e) => setForm((f) => ({ ...f, statusMessage: e.target.value }))}
                placeholder="e.g., In deep work until 4 PM IST"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cs-pres">Availability Status</Label>
              <SelectField
                id="cs-pres"
                value={form.presenceState}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    presenceState: e.target.value as "available" | "in_meeting" | "dnd",
                  }))
                }
              >
                <option value="available">Available (Online)</option>
                <option value="in_meeting">In a Meeting</option>
                <option value="dnd">Do Not Disturb</option>
              </SelectField>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>Chat Wallpaper</Label>
              {onOpenWallpaperStudio && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1.5 text-[11px]"
                  onClick={() => {
                    onOpenChange(false);
                    onOpenWallpaperStudio();
                  }}
                >
                  <Paintbrush className="h-3 w-3 text-[#FF5800]" />
                  Open Wallpaper Studio
                </Button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {CHAT_WALLPAPERS.map((wp) => (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, wallpaper: wp.id }))}
                  className={cn(
                    "overflow-hidden rounded-xl border p-2 text-left text-[11px] font-semibold transition-all",
                    form.wallpaper === wp.id
                      ? "border-[#FF5800] ring-2 ring-[#FF5800]/30"
                      : "border-border"
                  )}
                >
                  <div className={cn("mb-1.5 h-8 w-full rounded-md border border-border/40", wp.className)} />
                  {wp.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-border/70 rounded-xl border border-border/80 px-3">
            {[
              {
                key: "soundEnabled" as const,
                label: "Notification Sounds",
                desc: "Play subtle chime for incoming unmuted messages",
                onChange: (v: boolean) => setForm((f) => ({ ...f, soundEnabled: v })),
              },
              {
                key: "desktopNotifications" as const,
                label: "Desktop Browser Alerts",
                desc: "Show OS notifications when tab is inactive",
                onChange: (v: boolean) => void requestBrowserPermission(v),
              },
              {
                key: "readReceiptsEnabled" as const,
                label: "Read Receipts (Blue Ticks)",
                desc: "Let senders know when you read their messages",
                onChange: (v: boolean) => setForm((f) => ({ ...f, readReceiptsEnabled: v })),
              },
              {
                key: "showOnlineStatus" as const,
                label: "Show Online Status",
                desc: "Display green online dot to teammates",
                onChange: (v: boolean) => setForm((f) => ({ ...f, showOnlineStatus: v })),
              },
              {
                key: "showLastSeen" as const,
                label: "Show Last Seen Timestamp",
                desc: "Share your latest active IST timestamp",
                onChange: (v: boolean) => setForm((f) => ({ ...f, showLastSeen: v })),
              },
              {
                key: "enterToSend" as const,
                label: "Enter Key Sends Message",
                desc: "Turn off to use Enter for new lines",
                onChange: (v: boolean) => setForm((f) => ({ ...f, enterToSend: v })),
              },
              {
                key: "autoDownloadMedia" as const,
                label: "Auto-Load Images & Voice Previews",
                desc: "Automatically fetch signed media thumbnails",
                onChange: (v: boolean) => setForm((f) => ({ ...f, autoDownloadMedia: v })),
              },
            ].map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-foreground">{item.label}</p>
                  <p className="text-[11px] text-muted-foreground">{item.desc}</p>
                </div>
                <Switch checked={form[item.key]} onCheckedChange={item.onChange} />
              </div>
            ))}
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              await onSave(form);
              setSaving(false);
              onOpenChange(false);
            }}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Settings
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ChatAdminOverviewDialog({
  open,
  onOpenChange,
  overview,
  loading,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  overview: ChatAdminOverview | null;
  loading: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#FF5800]" />
            Admin Chat Governance &amp; Usage
          </DialogTitle>
          <DialogDescription>
            Aggregate organization messaging metrics. Private direct chat contents remain strictly confidential.
          </DialogDescription>
        </DialogHeader>

        {loading || !overview ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-[#FF5800]" />
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border p-3.5">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <MessageCircle className="h-3.5 w-3.5 text-[#FF5800]" />
                Conversations
              </div>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">
                {overview.total_conversations}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1 text-[10px]">
                <Badge variant="outline">Direct: {overview.direct_count}</Badge>
                <Badge variant="outline">Groups: {overview.group_count}</Badge>
                <Badge variant="outline">Projects: {overview.project_count}</Badge>
                <Badge variant="outline">Teams: {overview.team_count}</Badge>
              </div>
            </div>

            <div className="rounded-xl border border-border p-3.5">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Activity className="h-3.5 w-3.5 text-emerald-500" />
                Active in Last 24h
              </div>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">
                {overview.active_conversations_24h}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Channels with recent activity
              </p>
            </div>

            <div className="rounded-xl border border-border p-3.5">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <BarChart3 className="h-3.5 w-3.5 text-blue-500" />
                Message Volume
              </div>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">
                {overview.messages_today} <span className="text-xs font-medium text-muted-foreground">today</span>
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                7d: {overview.messages_7d} · All time: {overview.total_messages}
              </p>
            </div>

            <div className="rounded-xl border border-border p-3.5">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <HardDrive className="h-3.5 w-3.5 text-violet-500" />
                Media &amp; Voice Storage
              </div>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">
                {formatBytes(overview.storage_bytes)}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {overview.attachments_count} stored attachment{overview.attachments_count === 1 ? "" : "s"}
              </p>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function CreatePollDialog({
  open,
  onOpenChange,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreate: (payload: {
    question: string;
    options: string[];
    allowMultiple: boolean;
  }) => Promise<boolean>;
}) {
  const [question, setQuestion] = React.useState("");
  const [options, setOptions] = React.useState(["", ""]);
  const [allowMultiple, setAllowMultiple] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const ok = await onCreate({ question, options, allowMultiple });
    setSubmitting(false);
    if (ok) {
      setQuestion("");
      setOptions(["", ""]);
      setAllowMultiple(false);
      onOpenChange(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#2563EB]" />
            Create Group Poll
          </DialogTitle>
          <DialogDescription>
            Collect live votes from conversation participants.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <Label htmlFor="poll-q">Question</Label>
            <Input
              id="poll-q"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g., Best time for sprint review?"
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Options</Label>
            {options.map((opt, idx) => (
              <div key={idx} className="flex gap-1.5">
                <Input
                  value={opt}
                  onChange={(e) =>
                    setOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                  }
                  placeholder={`Option ${idx + 1}`}
                  required={idx < 2}
                />
                {options.length > 2 && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-4 w-4 text-rose-500" />
                  </Button>
                )}
              </div>
            ))}
            {options.length < 6 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setOptions((prev) => [...prev, ""])}
              >
                <Plus className="h-3.5 w-3.5" />
                Add Option
              </Button>
            )}
          </div>
          <div className="flex items-center justify-between rounded-xl border border-border p-3">
            <span className="text-xs font-medium">Allow multiple answers</span>
            <Switch checked={allowMultiple} onCheckedChange={setAllowMultiple} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Post Poll
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ScheduleMessageDialog({
  open,
  onOpenChange,
  initialBody,
  scheduledList,
  onSchedule,
  onCancelScheduled,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initialBody: string;
  scheduledList: ChatScheduledMessage[];
  onSchedule: (body: string, scheduledForIso: string) => Promise<boolean>;
  onCancelScheduled: (id: string) => Promise<void>;
}) {
  const [body, setBody] = React.useState(initialBody);
  const [dateTime, setDateTime] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setBody(initialBody);
      const d = new Date(Date.now() + 3600_000);
      const pad = (n: number) => String(n).padStart(2, "0");
      setDateTime(
        `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
      );
    }
  }, [open, initialBody]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-[#FF5800]" />
            Schedule Message
          </DialogTitle>
          <DialogDescription>
            Send a message automatically at a chosen date and time.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!dateTime || !body.trim()) return;
            setSaving(true);
            const ok = await onSchedule(body, new Date(dateTime).toISOString());
            setSaving(false);
            if (ok) onOpenChange(false);
          }}
          className="space-y-3"
        >
          <div className="space-y-1">
            <Label htmlFor="sched-body">Message</Label>
            <Textarea
              id="sched-body"
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your scheduled update..."
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="sched-dt">Send At (Local / IST)</Label>
            <Input
              id="sched-dt"
              type="datetime-local"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              required
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Schedule Message
            </Button>
          </DialogFooter>
        </form>

        {scheduledList.length > 0 && (
          <div className="space-y-2 border-t border-border pt-3">
            <p className="text-xs font-bold text-foreground">
              Pending Scheduled Messages ({scheduledList.length})
            </p>
            <div className="max-h-40 space-y-1.5 overflow-y-auto">
              {scheduledList.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{item.body}</p>
                    <p className="text-[10px] text-muted-foreground">
                      <Clock className="mr-1 inline h-3 w-3" />
                      {formatIST(item.scheduled_for, "dd MMM yyyy, hh:mm a")} IST
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 text-rose-500"
                    onClick={() => void onCancelScheduled(item.id)}
                  >
                    Cancel
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function MessageReminderDialog({
  message,
  onClose,
  onSave,
}: {
  message: ChatMessage | null;
  onClose: () => void;
  onSave: (remindAtIso: string, note: string) => Promise<void>;
}) {
  const [dateTime, setDateTime] = React.useState("");
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (message) {
      const d = new Date(Date.now() + 3600_000);
      const pad = (n: number) => String(n).padStart(2, "0");
      setDateTime(
        `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
      );
      setNote(message.body.slice(0, 120));
    }
  }, [message]);

  if (!message) return null;

  return (
    <Dialog open={Boolean(message)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#FF5800]" />
            Set Message Reminder
          </DialogTitle>
          <DialogDescription>
            Receive an alert to revisit this important message later.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!dateTime) return;
            setSaving(true);
            await onSave(new Date(dateTime).toISOString(), note);
            setSaving(false);
            onClose();
          }}
          className="space-y-3"
        >
          <div className="space-y-1">
            <Label htmlFor="rem-dt">Remind At</Label>
            <Input
              id="rem-dt"
              type="datetime-local"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="rem-note">Reminder Note</Label>
            <Input
              id="rem-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Follow up on..."
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Set Reminder
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ShortcutsReferenceDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const shortcuts = [
    { keys: "Ctrl / Cmd + K", desc: "Focus conversation search" },
    { keys: "Ctrl / Cmd + N", desc: "Start new direct message" },
    { keys: "Ctrl / Cmd + Shift + M", desc: "Toggle mute on active chat" },
    { keys: "Arrow Up / Down", desc: "Navigate conversation list" },
    { keys: "Enter", desc: "Send message (when enabled)" },
    { keys: "Shift + Enter", desc: "Insert newline in message" },
    { keys: "Double-Click / Tap", desc: "Quick heart reaction on message" },
    { keys: "Esc", desc: "Close info panel or active popup" },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[#2563EB]" />
            MChat Keyboard Shortcuts
          </DialogTitle>
          <DialogDescription>
            Speed through conversations with power-user shortcuts.
          </DialogDescription>
        </DialogHeader>
        <div className="divide-y divide-border/70 rounded-xl border border-border">
          {shortcuts.map((s) => (
            <div key={s.keys} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="text-muted-foreground">{s.desc}</span>
              <kbd className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-[10px] font-bold text-foreground">
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
