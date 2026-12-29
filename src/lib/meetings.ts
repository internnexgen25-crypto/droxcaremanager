import type { MeetingProvider } from "@/types/database";
import { extractMeetingId } from "@/lib/project-intelligence";

export interface MeetingGeneratorMeta {
  label: string;
  shortLabel: string;
  generateUrl: string | null;
  generateLabel: string;
  placeholder: string;
  helperText: string;
  color: string;
  badgeClass: string;
}

export const MEETING_GENERATORS: Record<MeetingProvider, MeetingGeneratorMeta> = {
  gmeet: {
    label: "Google Meet",
    shortLabel: "GMeet",
    generateUrl: "https://meet.google.com/new",
    generateLabel: "Generate on Google Meet",
    placeholder: "https://meet.google.com/abc-defg-hij",
    helperText: "Opens meet.google.com/new in a new tab. Copy the room URL and paste it below.",
    color: "#0D9488",
    badgeClass:
      "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800/60",
  },
  zoom: {
    label: "Zoom",
    shortLabel: "Zoom",
    generateUrl: "https://zoom.us/meeting/schedule",
    generateLabel: "Generate on Zoom",
    placeholder: "https://zoom.us/j/12345678901",
    helperText: "Opens zoom.us/meeting/schedule in a new tab. Copy your invite link and paste it below.",
    color: "#2563EB",
    badgeClass:
      "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/60",
  },
  teams: {
    label: "Microsoft Teams",
    shortLabel: "Teams",
    generateUrl: "https://teams.microsoft.com/v2/",
    generateLabel: "Generate on MS Teams",
    placeholder: "https://teams.microsoft.com/l/meetup-join/...",
    helperText: "Opens Microsoft Teams in a new tab. Create a meeting, copy its join link, and paste below.",
    color: "#6D28D9",
    badgeClass:
      "bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800/60",
  },
  custom: {
    label: "Custom Link",
    shortLabel: "Custom",
    generateUrl: null,
    generateLabel: "External Call Link",
    placeholder: "https://...",
    helperText: "Paste any video conferencing or huddle link (e.g., Whereby, Jitsi, Huddle).",
    color: "#424242",
    badgeClass:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
};

export function resolvePastedMeetingLink(
  provider: MeetingProvider,
  rawUrl: string | null | undefined
): { url: string | null; externalId: string | null } {
  const trimmed = rawUrl?.trim() ?? "";
  if (!trimmed) {
    return { url: null, externalId: null };
  }
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const externalId = extractMeetingId(normalized, provider);
  return { url: normalized, externalId };
}
