"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  Link2,
  Loader2,
  Plus,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import {
  checkAvailabilityAction,
  createMeetingAction,
  type ConflictItem,
} from "@/app/actions/meetings";
import { MEETING_GENERATORS } from "@/lib/meetings";
import { extractMeetingId } from "@/lib/project-intelligence";
import { toISTIsoDate } from "@/lib/timezone";
import { cn } from "@/lib/utils";
import type { MeetingProvider, Profile, Project } from "@/types/database";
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
import { SelectField } from "@/components/ui/select-field";

interface ScheduleMeetingDialogProps {
  teamMembers: Pick<Profile, "id" | "full_name" | "role">[];
  projects: Pick<Project, "id" | "code" | "name">[];
  currentUserId: string;
  busyNowUserIds?: string[];
  initialDate?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
}

export function ScheduleMeetingDialog({
  teamMembers,
  projects,
  currentUserId,
  busyNowUserIds = [],
  initialDate,
  open: controlledOpen,
  onOpenChange,
  trigger,
}: ScheduleMeetingDialogProps) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = React.useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = (next: boolean) => {
    if (!isControlled) setInternalOpen(next);
    onOpenChange?.(next);
  };

  const [submitting, setSubmitting] = React.useState(false);
  const [checking, setChecking] = React.useState(false);
  const [conflicts, setConflicts] = React.useState<ConflictItem[]>([]);
  const [checkedOnce, setCheckedOnce] = React.useState(false);

  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [provider, setProvider] = React.useState<MeetingProvider>("gmeet");
  const [manualUrl, setManualUrl] = React.useState("");
  const [date, setDate] = React.useState(() => initialDate || toISTIsoDate(new Date()));
  const [startTime, setStartTime] = React.useState("15:00");
  const [endTime, setEndTime] = React.useState("15:30");
  const [projectId, setProjectId] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<string[]>([currentUserId]);

  React.useEffect(() => {
    if (initialDate) {
      setDate(initialDate);
    }
  }, [initialDate]);

  const busySet = React.useMemo(() => new Set(busyNowUserIds), [busyNowUserIds]);
  const genMeta = MEETING_GENERATORS[provider];
  const detectedId = manualUrl ? extractMeetingId(manualUrl, provider) : null;

  function toggleParticipant(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setCheckedOnce(false);
  }

  async function handlePasteClipboard() {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        toast.info("Clipboard is empty.");
        return;
      }
      setManualUrl(clip.trim());
      toast.success("Meeting link pasted!");
    } catch {
      toast.error("Allow clipboard access or press Ctrl+V directly inside the link box.");
    }
  }

  async function handleCheckBusy() {
    setChecking(true);
    const res = await checkAvailabilityAction({
      userIds: selectedIds.length > 0 ? selectedIds : [currentUserId],
      date,
      startTime,
      endTime,
    });
    setChecking(false);
    setCheckedOnce(true);
    if (!res.ok) {
      toast.error(res.message || "Check date & times.");
      return;
    }
    setConflicts(res.conflicts);
    if (res.conflicts.length > 0) {
      toast.warning(`${res.conflicts.length} busy / already-booked conflict(s) found.`);
    } else {
      toast.success("All selected team members are available!");
    }
  }

  async function handleSchedule(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await createMeetingAction({
      title,
      description,
      provider,
      manualUrl,
      date,
      startTime,
      endTime,
      participantIds: selectedIds,
      projectId,
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.message || "Failed to book meeting.");
      return;
    }
    toast.success(res.message || "Meeting scheduled!");
    setTitle("");
    setDescription("");
    setManualUrl("");
    setConflicts([]);
    setCheckedOnce(false);
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger !== null && (
        <DialogTrigger asChild>
          {trigger ?? (
            <Button>
              <Plus className="h-4 w-4" />
              Schedule Meeting
            </Button>
          )}
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Schedule Meeting (Generate &amp; Paste Link)</DialogTitle>
          <DialogDescription>
            Click Generate to open the provider website, copy the meeting link, and paste it below. No API keys required.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSchedule} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="m-title">Meeting Title</Label>
            <Input
              id="m-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Q1 Delivery Review"
              required
            />
          </div>

          {/* Provider Selector */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(["gmeet", "zoom", "teams", "custom"] as MeetingProvider[]).map((p) => {
              const active = provider === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setProvider(p)}
                  className={cn(
                    "rounded-lg border px-2.5 py-2 text-center text-xs font-semibold transition-all",
                    active
                      ? "border-[#FF5800] bg-[#FFF2EA] text-[#C94500] ring-1 ring-[#FF5800] dark:bg-[#FF5800]/20 dark:text-[#FFAC80]"
                      : "border-border bg-card text-muted-foreground hover:border-[#FF5800]/40"
                  )}
                >
                  {MEETING_GENERATORS[p].label}
                </button>
              );
            })}
          </div>

          {/* Generate -> Copy -> Paste Guided Flow */}
          <div className="space-y-2.5 rounded-xl border border-border bg-muted/35 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <Link2 className="h-3.5 w-3.5 text-[#FF5800]" />
                  1. Generate Link &nbsp;→&nbsp; 2. Copy URL &nbsp;→&nbsp; 3. Paste Below
                </p>
                <p className="text-[11px] text-muted-foreground">{genMeta.helperText}</p>
              </div>
              {genMeta.generateUrl && (
                <Button asChild type="button" size="sm" variant="outline" className="shrink-0">
                  <a href={genMeta.generateUrl} target="_blank" rel="noreferrer">
                    <Video className="h-3.5 w-3.5" style={{ color: genMeta.color }} />
                    {genMeta.generateLabel}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </Button>
              )}
            </div>

            <div className="flex gap-2">
              <Input
                id="m-url"
                value={manualUrl}
                onChange={(e) => setManualUrl(e.target.value)}
                placeholder={genMeta.placeholder}
                required
                className="font-mono text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handlePasteClipboard}
                className="shrink-0 gap-1"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                Paste
              </Button>
            </div>

            {detectedId && (
              <p className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                <CheckCircle2 className="h-3 w-3" />
                Extracted Meeting ID: <code className="font-mono">{detectedId}</code>
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="m-date">Date</Label>
              <Input
                id="m-date"
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setCheckedOnce(false);
                }}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="m-start">Start (IST)</Label>
              <Input
                id="m-start"
                type="time"
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value);
                  setCheckedOnce(false);
                }}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="m-end">End (IST)</Label>
              <Input
                id="m-end"
                type="time"
                value={endTime}
                onChange={(e) => {
                  setEndTime(e.target.value);
                  setCheckedOnce(false);
                }}
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="m-proj">Project (optional)</Label>
            <SelectField id="m-proj" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">None</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </SelectField>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Participants ({selectedIds.length})</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={checking}
                onClick={handleCheckBusy}
              >
                {checking ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CalendarClock className="h-3.5 w-3.5 text-[#FF5800]" />
                )}
                Check Busy / Conflicts
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5 rounded-lg border border-border bg-muted/25 p-2.5">
              {teamMembers.map((m) => {
                const chosen = selectedIds.includes(m.id);
                const isBusyNow = busySet.has(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleParticipant(m.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                      chosen
                        ? "border-[#FF5800] bg-[#FF5800] text-white"
                        : "border-border bg-card text-foreground hover:border-[#FF5800]/50"
                    )}
                  >
                    <span>{m.full_name}</span>
                    {isBusyNow && (
                      <span
                        className={cn("h-1.5 w-1.5 rounded-full", chosen ? "bg-white" : "bg-red-500")}
                        title="Currently busy"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {checkedOnce && conflicts.length > 0 && (
            <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900 dark:border-red-800/70 dark:bg-red-950/40 dark:text-red-200">
              <p className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Already Booked / Busy Conflicts Detected
              </p>
              <ul className="list-disc space-y-1 pl-5">
                {conflicts.map((c, idx) => (
                  <li key={`${c.userId}-${idx}`}>
                    <strong>{c.fullName}</strong> is{" "}
                    <span className="font-semibold uppercase">
                      {c.kind === "meeting" ? "Already Booked" : "Busy (Task)"}
                    </span>{" "}
                    — {c.label} ({c.window})
                  </li>
                ))}
              </ul>
            </div>
          )}

          {checkedOnce && conflicts.length === 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-medium text-teal-800 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              All selected members are free during this IST window.
            </div>
          )}

          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Agenda / meeting notes (optional)..."
          />

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm &amp; Book Meeting
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
