"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Copy,
  ExternalLink,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import {
  cancelMeetingAction,
  deleteMeetingAction,
  updateMeetingStatusAction,
} from "@/app/actions/meetings";
import { MEETING_GENERATORS } from "@/lib/meetings";
import { extractMeetingId } from "@/lib/project-intelligence";
import { formatIST } from "@/lib/timezone";
import { cn, getInitials } from "@/lib/utils";
import type { Meeting, Profile, Project } from "@/types/database";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label, Textarea } from "@/components/ui/input";
import { EASE_STANDARD } from "@/components/motion/motion-primitives";
import { EmptyState, PageHeader } from "@/components/shared/page-header";
import { ScheduleMeetingDialog } from "@/components/meetings/schedule-meeting-dialog";

export interface MeetingRow extends Meeting {
  host?: Pick<Profile, "id" | "full_name"> | null;
  participantIds: string[];
}

type MeetingFilter = "upcoming" | "ongoing" | "completed" | "cancelled";
type ViewMode = "card" | "list";

export function MeetingsClient({
  meetings,
  teamMembers,
  projects,
  currentUserId,
  busyNowUserIds,
  canManageMeetings,
}: {
  meetings: MeetingRow[];
  teamMembers: Pick<Profile, "id" | "full_name" | "role">[];
  projects: Pick<Project, "id" | "code" | "name">[];
  currentUserId: string;
  busyNowUserIds: string[];
  canManageMeetings: boolean;
}) {
  const router = useRouter();
  const [meetingFilter, setMeetingFilter] = React.useState<MeetingFilter>("upcoming");
  const [viewMode, setViewMode] = React.useState<ViewMode>("card");

  // Details modal + confirmation dialogs
  const [detailTarget, setDetailTarget] = React.useState<MeetingRow | null>(null);
  const [cancelTarget, setCancelTarget] = React.useState<MeetingRow | null>(null);
  const [cancelReason, setCancelReason] = React.useState("");
  const [deleteTarget, setDeleteTarget] = React.useState<MeetingRow | null>(null);
  const [actionBusy, setActionBusy] = React.useState(false);

  const busySet = React.useMemo(() => new Set(busyNowUserIds), [busyNowUserIds]);
  const memberMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const m of teamMembers) map.set(m.id, m.full_name);
    return map;
  }, [teamMembers]);

  const nowMs = Date.now();

  const categorized = React.useMemo(() => {
    const upcoming: MeetingRow[] = [];
    const ongoing: MeetingRow[] = [];
    const completed: MeetingRow[] = [];
    const cancelled: MeetingRow[] = [];

    for (const m of meetings) {
      if (m.status === "cancelled") {
        cancelled.push(m);
      } else if (m.status === "completed") {
        completed.push(m);
      } else {
        const s = new Date(m.start_at).getTime();
        const e = new Date(m.end_at).getTime();
        if (m.status === "live" || (s <= nowMs && e >= nowMs)) {
          ongoing.push(m);
        } else {
          upcoming.push(m);
        }
      }
    }
    return { upcoming, ongoing, completed, cancelled };
  }, [meetings, nowMs]);

  const visibleMeetings = categorized[meetingFilter];

  async function handleCopy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied!`);
    } catch {
      toast.error("Unable to copy to clipboard.");
    }
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    setActionBusy(true);
    const res = await cancelMeetingAction(cancelTarget.id, cancelReason);
    setActionBusy(false);
    if (!res.ok) {
      toast.error(res.message || "Unable to cancel meeting.");
      return;
    }
    toast.success("Meeting cancelled & moved to Cancelled History. You can delete it from there if needed.");
    setCancelTarget(null);
    setCancelReason("");
    router.refresh();
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setActionBusy(true);
    const res = await deleteMeetingAction(deleteTarget.id);
    setActionBusy(false);
    if (!res.ok) {
      toast.error(res.message || "Unable to delete meeting.");
      return;
    }
    toast.success("Cancelled meeting removed.");
    setDeleteTarget(null);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Meetings & Availability"
        description="Generate Google Meet, Zoom, or Teams links directly from their websites, copy & paste once, track Meeting IDs, and manage schedules cleanly."
        actions={
          canManageMeetings ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <a href="https://meet.google.com/new" target="_blank" rel="noreferrer">
                  <Video className="h-4 w-4 text-teal-600" />
                  Generate GMeet
                </a>
              </Button>
              <ScheduleMeetingDialog
                teamMembers={teamMembers}
                projects={projects}
                currentUserId={currentUserId}
                busyNowUserIds={busyNowUserIds}
              />
            </div>
          ) : (
            <Badge variant="secondary" className="gap-1.5 py-1.5">
              <Lock className="h-3.5 w-3.5" />
              Admin / Super Admin Only to Schedule
            </Badge>
          )
        }
      />

      {!canManageMeetings && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            Only <strong>Admin</strong> and <strong>Super Admin</strong> accounts can schedule, cancel, or delete meetings. View and join your invited calls below.
          </span>
        </div>
      )}

      {/* Quick Generator Launchers (No API Needed) */}
      {canManageMeetings && (
        <div className="grid gap-4 sm:grid-cols-3">
          {(["gmeet", "zoom", "teams"] as const).map((key, idx) => {
            const meta = MEETING_GENERATORS[key];
            return (
              <motion.div
                key={key}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: idx * 0.05, ease: EASE_STANDARD }}
              >
                <Card className="relative overflow-hidden transition-shadow hover:shadow-card">
                  <span className="absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: meta.color }} />
                  <CardContent className="flex items-center justify-between gap-3 p-4 pt-5">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-foreground">{meta.label}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        Open site → copy link → paste in Schedule
                      </p>
                    </div>
                    {meta.generateUrl && (
                      <Button asChild size="sm" variant="outline" className="shrink-0">
                        <a href={meta.generateUrl} target="_blank" rel="noreferrer">
                          Generate <ExternalLink className="h-3 w-3" />
                        </a>
                      </Button>
                    )}
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Filter Pills + Card/List View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 shadow-sm">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "upcoming", label: "Upcoming", count: categorized.upcoming.length },
              { id: "ongoing", label: "Ongoing", count: categorized.ongoing.length },
              { id: "completed", label: "Completed", count: categorized.completed.length },
              { id: "cancelled", label: "Cancelled History", count: categorized.cancelled.length },
            ] as { id: MeetingFilter; label: string; count: number }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMeetingFilter(tab.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all",
                meetingFilter === tab.id
                  ? "border-[#FF5800] bg-[#FF5800] text-white shadow-sm"
                  : "border-border bg-background text-muted-foreground hover:border-[#FF5800]/45 hover:text-foreground"
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                  meetingFilter === tab.id ? "bg-white/25 text-white" : "bg-muted text-foreground"
                )}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* 2 Views Toggle: Card View & List View */}
        <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-1">
          <button
            type="button"
            onClick={() => setViewMode("card")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all",
              viewMode === "card"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Card View
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all",
              viewMode === "list"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <List className="h-3.5 w-3.5" />
            List View
          </button>
        </div>
      </div>

      {/* Meetings Content */}
      {visibleMeetings.length === 0 ? (
        <EmptyState
          icon={<Video className="h-5 w-5" />}
          title={`No ${meetingFilter} meetings`}
          description={
            meetingFilter === "cancelled"
              ? "Cancelled meetings appear here. Only cancelled meetings can be permanently deleted."
              : "Click 'Schedule Meeting', generate a meeting link from Google Meet / Zoom / Teams, and paste it in."
          }
        />
      ) : viewMode === "card" ? (
        <div className="grid gap-5 md:grid-cols-2">
          {visibleMeetings.map((meeting, idx) => {
            const pMeta = MEETING_GENERATORS[meeting.provider];
            const meetingId = extractMeetingId(
              meeting.meeting_url,
              meeting.provider,
              meeting.external_meeting_id
            );
            const isCancelled = meeting.status === "cancelled";
            const isCompleted = meeting.status === "completed";

            return (
              <motion.div
                key={meeting.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(idx * 0.04, 0.25), ease: EASE_STANDARD }}
              >
                <Card
                  className={cn(
                    "group relative flex h-full flex-col overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-elevated",
                    isCancelled && "opacity-85"
                  )}
                >
                  <span
                    className="h-1.5 w-full"
                    style={{ backgroundColor: isCancelled ? "#DC2626" : pMeta.color }}
                  />
                  <CardContent className="flex flex-1 flex-col gap-4 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                          pMeta.badgeClass
                        )}
                      >
                        <Video className="h-3 w-3" />
                        {pMeta.label}
                      </span>
                      <Badge
                        variant={
                          isCancelled
                            ? "destructive"
                            : isCompleted
                              ? "success"
                              : meetingFilter === "ongoing"
                                ? "orange"
                                : "default"
                        }
                        className="capitalize"
                      >
                        {meetingFilter === "ongoing" ? "● Ongoing" : meeting.status}
                      </Badge>
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => setDetailTarget(meeting)}
                        className={cn(
                          "text-left text-base font-bold leading-snug text-foreground transition-colors hover:text-blue-600 dark:hover:text-sky-400",
                          isCancelled && "line-through text-muted-foreground"
                        )}
                      >
                        {meeting.title}
                      </button>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <CalendarClock className="h-3.5 w-3.5 text-[#FF5800]" />
                        {formatIST(meeting.start_at, "dd MMM yyyy, hh:mm a")} –{" "}
                        {formatIST(meeting.end_at, "hh:mm a")} IST
                      </p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Organizer:{" "}
                        <strong className="text-foreground">
                          {meeting.host?.full_name || "Admin"}
                        </strong>{" "}
                        · {meeting.participantIds.length} participant
                        {meeting.participantIds.length === 1 ? "" : "s"}
                      </p>
                    </div>

                    {/* Participant chips preview */}
                    {meeting.participantIds.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {meeting.participantIds.slice(0, 4).map((uid) => {
                          const pName = memberMap.get(uid) ?? "Member";
                          return (
                            <span
                              key={uid}
                              className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-foreground"
                            >
                              {pName}
                            </span>
                          );
                        })}
                        {meeting.participantIds.length > 4 && (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                            +{meeting.participantIds.length - 4} more
                          </span>
                        )}
                      </div>
                    )}

                    {/* Prominent Meeting ID + Full Link */}
                    <div className="space-y-2 rounded-xl border border-border bg-muted/40 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            Meeting ID
                          </p>
                          <p className="font-mono text-sm font-bold tracking-wide text-foreground">
                            {meetingId || "Custom Link"}
                          </p>
                        </div>
                        {meetingId && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disableMotion
                            onClick={() => void handleCopy(meetingId, "Meeting ID")}
                            className="h-7 px-2.5 text-[11px]"
                          >
                            <Copy className="h-3 w-3" />
                            Copy ID
                          </Button>
                        )}
                      </div>
                      {meeting.meeting_url && (
                        <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-2">
                          <span className="truncate font-mono text-[11px] text-[#FF5800] dark:text-[#FFAC80]">
                            {meeting.meeting_url}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopy(meeting.meeting_url!, "Meeting link")}
                            className="shrink-0 rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
                            title="Copy full meeting link"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {isCancelled && meeting.cancellation_reason && (
                      <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                        <strong>Cancelled:</strong> {meeting.cancellation_reason}
                        {meeting.cancelled_at && ` (${formatIST(meeting.cancelled_at)})`}
                      </p>
                    )}

                    {/* Actions Footer — Enforce Cancel First, Delete Only After Cancel */}
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                      <div className="flex items-center gap-1.5">
                        {meeting.meeting_url && !isCancelled && (
                          <Button asChild size="sm">
                            <a href={meeting.meeting_url} target="_blank" rel="noreferrer">
                              Join Meeting <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </Button>
                        )}
                        {canManageMeetings && !isCancelled && !isCompleted && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              await updateMeetingStatusAction(meeting.id, "completed");
                              router.refresh();
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            Complete
                          </Button>
                        )}
                      </div>

                      {canManageMeetings && (
                        <div className="flex items-center gap-1">
                          {!isCancelled ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disableMotion
                              onClick={() => setCancelTarget(meeting)}
                              className="h-8 px-2.5 text-xs text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              Cancel
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              disableMotion
                              onClick={() => setDeleteTarget(meeting)}
                              className="h-8 px-2.5 text-xs"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      ) : (
        /* LIST VIEW */
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Meeting</th>
                  <th className="px-4 py-3">Platform</th>
                  <th className="px-4 py-3">Meeting ID &amp; Link</th>
                  <th className="px-4 py-3">Schedule (IST)</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {visibleMeetings.map((meeting) => {
                  const pMeta = MEETING_GENERATORS[meeting.provider];
                  const meetingId = extractMeetingId(
                    meeting.meeting_url,
                    meeting.provider,
                    meeting.external_meeting_id
                  );
                  const isCancelled = meeting.status === "cancelled";
                  const isCompleted = meeting.status === "completed";

                  return (
                    <tr
                      key={meeting.id}
                      className={cn(
                        "transition-colors hover:bg-muted/30",
                        isCancelled && "opacity-75"
                      )}
                    >
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => setDetailTarget(meeting)}
                          className={cn(
                            "text-left font-semibold text-foreground transition-colors hover:text-blue-600 dark:hover:text-sky-400",
                            isCancelled && "line-through"
                          )}
                        >
                          {meeting.title}
                        </button>
                        <p className="text-xs text-muted-foreground">
                          Host: {meeting.host?.full_name || "Admin"} · {meeting.participantIds.length} member
                          {meeting.participantIds.length === 1 ? "" : "s"}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap",
                            pMeta.badgeClass
                          )}
                        >
                          {pMeta.shortLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-foreground">
                            {meetingId || "External URL"}
                          </span>
                          {meetingId && (
                            <button
                              type="button"
                              onClick={() => void handleCopy(meetingId, "Meeting ID")}
                              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                              title="Copy Meeting ID"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                          )}
                          {meeting.meeting_url && (
                            <button
                              type="button"
                              onClick={() => void handleCopy(meeting.meeting_url!, "Meeting link")}
                              className="rounded px-1.5 py-0.5 text-[10px] font-medium text-[#FF5800] hover:bg-[#FFF2EA] dark:hover:bg-[#FF5800]/20"
                            >
                              Copy URL
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs tabular-nums text-muted-foreground whitespace-nowrap">
                        {formatIST(meeting.start_at, "dd MMM, hh:mm a")} –{" "}
                        {formatIST(meeting.end_at, "hh:mm a")}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge
                          variant={
                            isCancelled
                              ? "destructive"
                              : isCompleted
                                ? "success"
                                : meetingFilter === "ongoing"
                                  ? "orange"
                                  : "default"
                          }
                          className="capitalize"
                        >
                          {meetingFilter === "ongoing" ? "Ongoing" : meeting.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {meeting.meeting_url && !isCancelled && (
                            <Button asChild size="sm" className="h-7 px-2.5 text-xs">
                              <a href={meeting.meeting_url} target="_blank" rel="noreferrer">
                                Join <ExternalLink className="h-3 w-3" />
                              </a>
                            </Button>
                          )}
                          {canManageMeetings && !isCancelled && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disableMotion
                              onClick={() => setCancelTarget(meeting)}
                              className="h-7 px-2 text-xs text-amber-700 hover:bg-amber-50 dark:text-amber-300"
                            >
                              <Ban className="h-3 w-3" />
                              Cancel
                            </Button>
                          )}
                          {canManageMeetings && isCancelled && (
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              disableMotion
                              onClick={() => setDeleteTarget(meeting)}
                              className="h-7 px-2 text-xs"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Live Availability Footer Strip */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-[#FF5800]" />
            Team Availability Right Now
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {teamMembers.map((member) => {
            const busy = busySet.has(member.id);
            return (
              <div
                key={member.id}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl border px-3 py-1.5",
                  busy
                    ? "border-red-200 bg-red-50/70 dark:border-red-800/60 dark:bg-red-950/30"
                    : "border-teal-200 bg-teal-50/60 dark:border-teal-800/60 dark:bg-teal-950/30"
                )}
              >
                <Avatar className="h-6 w-6">
                  <AvatarFallback className="text-[10px]">{getInitials(member.full_name)}</AvatarFallback>
                </Avatar>
                <span className="text-xs font-semibold">{member.full_name}</span>
                <span className={cn("text-[10px] font-bold uppercase", busy ? "text-red-600" : "text-teal-700")}>
                  {busy ? "Busy" : "Free"}
                </span>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Meeting Details Modal */}
      <Dialog open={Boolean(detailTarget)} onOpenChange={(o) => !o && setDetailTarget(null)}>
        <DialogContent className="sm:max-w-lg">
          {detailTarget && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                      MEETING_GENERATORS[detailTarget.provider].badgeClass
                    )}
                  >
                    <Video className="h-3 w-3" />
                    {MEETING_GENERATORS[detailTarget.provider].label}
                  </span>
                  <Badge
                    variant={detailTarget.status === "cancelled" ? "destructive" : "secondary"}
                    className="capitalize"
                  >
                    {detailTarget.status}
                  </Badge>
                </div>
                <DialogTitle className="pt-1 text-lg">{detailTarget.title}</DialogTitle>
                <DialogDescription>
                  {formatIST(detailTarget.start_at, "EEEE, dd MMM yyyy · hh:mm a")} –{" "}
                  {formatIST(detailTarget.end_at, "hh:mm a")} IST
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-xs">
                {detailTarget.description && (
                  <div className="rounded-xl border border-border bg-muted/35 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Agenda / Notes
                    </p>
                    <p className="mt-1 whitespace-pre-line text-sm text-foreground">
                      {detailTarget.description}
                    </p>
                  </div>
                )}

                <div className="space-y-2 rounded-xl border border-border bg-muted/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Meeting ID
                      </p>
                      <p className="font-mono text-sm font-bold text-foreground">
                        {extractMeetingId(
                          detailTarget.meeting_url,
                          detailTarget.provider,
                          detailTarget.external_meeting_id
                        ) || "Custom Link"}
                      </p>
                    </div>
                    {extractMeetingId(
                      detailTarget.meeting_url,
                      detailTarget.provider,
                      detailTarget.external_meeting_id
                    ) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void handleCopy(
                            extractMeetingId(
                              detailTarget.meeting_url,
                              detailTarget.provider,
                              detailTarget.external_meeting_id
                            )!,
                            "Meeting ID"
                          )
                        }
                      >
                        <Copy className="h-3 w-3" /> Copy ID
                      </Button>
                    )}
                  </div>
                  {detailTarget.meeting_url && (
                    <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                      <span className="truncate font-mono text-[11px] text-blue-600 dark:text-sky-400">
                        {detailTarget.meeting_url}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleCopy(detailTarget.meeting_url!, "Meeting link")}
                        className="h-7 px-2"
                      >
                        <Copy className="h-3 w-3" /> Copy Link
                      </Button>
                    </div>
                  )}
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Organizer &amp; Participants ({detailTarget.participantIds.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {detailTarget.participantIds.map((uid) => (
                      <span
                        key={uid}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium"
                      >
                        {memberMap.get(uid) ?? "Member"}
                        {uid === detailTarget.host_id && (
                          <span className="text-[10px] font-bold text-[#FF5800]">Host</span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <DialogFooter>
                {detailTarget.meeting_url && detailTarget.status !== "cancelled" && (
                  <Button asChild>
                    <a href={detailTarget.meeting_url} target="_blank" rel="noreferrer">
                      Join Meeting <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                )}
                <Button type="button" variant="outline" onClick={() => setDetailTarget(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Cancel Confirmation Dialog */}
      <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel Meeting?</DialogTitle>
            <DialogDescription>
              &ldquo;{cancelTarget?.title}&rdquo; will be removed from active cards and moved to Cancelled History. Only cancelled meetings can be deleted.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="cancel-reason">Cancellation Reason (optional)</Label>
            <Textarea
              id="cancel-reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g., Rescheduled to next week..."
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCancelTarget(null)}>
              Keep Meeting
            </Button>
            <Button type="button" variant="destructive" disabled={actionBusy} onClick={handleConfirmCancel}>
              {actionBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog (only available after cancellation) */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Cancelled Meeting?</DialogTitle>
            <DialogDescription>
              &ldquo;{deleteTarget?.title}&rdquo; will be permanently removed from meeting cards and lists.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Keep in History
            </Button>
            <Button type="button" variant="destructive" disabled={actionBusy} onClick={handleConfirmDelete}>
              {actionBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete Meeting
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
