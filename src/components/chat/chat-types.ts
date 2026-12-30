import type {
  ChatAttachment,
  ChatConversation,
  ChatMember,
  ChatMessage,
  ChatMessageReaction,
  ChatMessageReceipt,
  ChatPinnedMessage,
  ChatUserSettings,
  Profile,
} from "@/types/database";

export type ChatProfileLite = Pick<
  Profile,
  | "id"
  | "full_name"
  | "role"
  | "designation"
  | "avatar_url"
  | "department_id"
  | "status_message"
  | "last_seen_at"
  | "presence_state"
> & {
  departmentName?: string | null;
  teamNames?: string[];
  chatSettings?: Partial<ChatUserSettings> | null;
};

export interface ChatConvSummary extends ChatConversation {
  members: ChatMember[];
  memberIds: string[];
  myMembership?: ChatMember | null;
  lastMessage?: string | null;
  lastMessageSenderId?: string | null;
  unreadCount: number;
}

export interface ChatProjectLite {
  id: string;
  code: string;
  name: string;
  status: string;
  color: string;
  team_id: string | null;
}

export interface ChatTaskLite {
  id: string;
  task_code: string;
  title: string;
  status: string;
  priority: string;
  project_id: string | null;
}

export interface ChatTeamLite {
  id: string;
  name: string;
  color: string;
  memberIds: string[];
}

export interface UploadQueueItem {
  localId: string;
  file: File;
  kind: "image" | "video" | "document" | "audio";
  previewUrl?: string;
  progress: number;
  status: "queued" | "uploading" | "done" | "error";
  error?: string;
  storagePath?: string;
  durationSeconds?: number;
}

export type LiveActivityKind = "typing" | "recording_audio" | "uploading_attachment";

export interface ChatBundle {
  conversations: ChatConvSummary[];
  messages: ChatMessage[];
  attachments: ChatAttachment[];
  reactions: ChatMessageReaction[];
  receipts: ChatMessageReceipt[];
  pins: ChatPinnedMessage[];
  savedMessageIds: string[];
}

export const QUICK_EMOJIS = ["👍", "❤️", "😂", "🎉", "🔥", "👀", "🙏", "✅"];

export const GROUP_COLORS = ["#FF5800", "#121214", "#0D9488", "#2563EB", "#D97706", "#7C3AED"];

export const CHAT_WALLPAPERS: {
  id: string;
  label: string;
  className: string;
}[] = [
  {
    id: "default",
    label: "WhatsApp Classic",
    className:
      "bg-[#EFEAE2] dark:bg-[#0B141A] bg-[radial-gradient(#d8d0c5_1px,transparent_1px)] dark:bg-[radial-gradient(#1f2c34_1px,transparent_1px)] [background-size:20px_20px]",
  },
  {
    id: "ember",
    label: "Droxcare Ember",
    className:
      "bg-gradient-to-br from-[#FFF6F0] via-[#FAF7F5] to-[#FFEFE5] dark:from-[#1B1319] dark:via-[#141115] dark:to-[#241612]",
  },
  {
    id: "ocean",
    label: "Ocean Slate",
    className:
      "bg-gradient-to-br from-sky-50 via-slate-50 to-indigo-50 dark:from-slate-950 dark:via-[#0F172A] dark:to-indigo-950/60",
  },
  {
    id: "midnight",
    label: "Midnight Obsidian",
    className:
      "bg-gradient-to-br from-zinc-100 to-slate-200 dark:from-[#09090B] dark:via-[#111116] dark:to-[#18181B]",
  },
  {
    id: "sage",
    label: "Forest Sage",
    className:
      "bg-gradient-to-br from-emerald-50/70 via-teal-50/50 to-stone-50 dark:from-[#081C15] dark:via-[#0D1B18] dark:to-[#0B141A]",
  },
  {
    id: "minimal",
    label: "Clean Minimal",
    className: "bg-muted/30 dark:bg-background",
  },
];

export const DEFAULT_CHAT_SETTINGS: ChatUserSettings = {
  user_id: "",
  sound_enabled: true,
  desktop_notifications: false,
  read_receipts_enabled: true,
  show_last_seen: true,
  show_online_status: true,
  enter_to_send: true,
  auto_download_media: true,
  wallpaper: "default",
  updated_at: "",
};

/**
 * Synthesizes a subtle WhatsApp-like pop chime via Web Audio API without external sound files.
 */
export function playMessageSound(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
    setTimeout(() => {
      void ctx.close();
    }, 220);
  } catch {
    // Ignore autoplay blocks gracefully
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds?: number | null): string {
  const total = Math.max(0, Math.round(seconds ?? 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function extractUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>()]+/gi);
  return matches ? Array.from(new Set(matches)) : [];
}

export function detectAttachmentKind(
  file: File
): "image" | "video" | "document" | "audio" {
  const mime = file.type.toLowerCase();
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  return "document";
}
