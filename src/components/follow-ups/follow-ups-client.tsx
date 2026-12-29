"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellRing, Check, Loader2, Plus, Send } from "lucide-react";
import { toast } from "sonner";
import {
  createFollowUpAction,
  respondToFollowUpAction,
  updateFollowUpStatusAction,
} from "@/app/actions/collaboration";
import { formatIST } from "@/lib/timezone";
import { cn, FOLLOW_UP_STATUS_META } from "@/lib/utils";
import type { FollowUp, FollowUpStatus, Profile, Task } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { EmptyState, PageHeader } from "@/components/shared/page-header";

export interface FollowUpRow extends Omit<FollowUp, "task" | "assignee" | "scheduler"> {
  task?: Pick<Task, "id" | "task_code" | "title"> | null;
  assignee?: Pick<Profile, "id" | "full_name"> | null;
  scheduler?: Pick<Profile, "id" | "full_name"> | null;
}

export function FollowUpsClient({
  followUps,
  tasks,
  teamMembers,
  canSchedule,
}: {
  followUps: FollowUpRow[];
  tasks: Pick<Task, "id" | "task_code" | "title">[];
  teamMembers: Pick<Profile, "id" | "full_name">[];
  canSchedule: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [taskId, setTaskId] = React.useState("");
  const [assignedTo, setAssignedTo] = React.useState("");
  const [followUpDate, setFollowUpDate] = React.useState("");
  const [followUpTime, setFollowUpTime] = React.useState("11:00");
  const [instructions, setInstructions] = React.useState("");
  const [responses, setResponses] = React.useState<Record<string, string>>({});
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<"open" | "completed" | "all">("open");

  const visible = React.useMemo(() => {
    if (filter === "open") return followUps.filter((f) => f.status !== "completed");
    if (filter === "completed") return followUps.filter((f) => f.status === "completed");
    return followUps;
  }, [followUps, filter]);

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    const result = await createFollowUpAction({
      taskId,
      assignedTo,
      followUpDate,
      followUpTime,
      instructions,
    });
    setSubmitting(false);
    if (!result.ok) {
      toast.error(result.message || "Unable to schedule follow-up.");
      return;
    }
    toast.success("Follow-up scheduled.");
    setTaskId("");
    setAssignedTo("");
    setFollowUpDate("");
    setInstructions("");
    setOpen(false);
    router.refresh();
  }

  async function handleRespond(followUpId: string, complete = false) {
    const text = responses[followUpId]?.trim();
    if (!text) {
      toast.error("Enter a response first.");
      return;
    }
    setBusyId(followUpId);
    const result = await respondToFollowUpAction(
      followUpId,
      text,
      complete ? "completed" : undefined
    );
    setBusyId(null);
    if (!result.ok) {
      toast.error(result.message || "Unable to record response.");
      return;
    }
    setResponses((prev) => ({ ...prev, [followUpId]: "" }));
    toast.success(complete ? "Follow-up completed." : "Response recorded.");
    router.refresh();
  }

  async function handleStatus(followUpId: string, status: FollowUpStatus) {
    setBusyId(followUpId);
    const result = await updateFollowUpStatusAction(followUpId, status);
    setBusyId(null);
    if (!result.ok) {
      toast.error(result.message || "Unable to update follow-up.");
      return;
    }
    toast.success("Follow-up updated.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Follow-ups"
        description="Scheduled check-ins, employee responses, and persistent follow-up history."
        actions={
          <div className="flex items-center gap-2">
            <SelectField
              value={filter}
              onChange={(e) => setFilter(e.target.value as typeof filter)}
              className="h-9 w-36"
            >
              <option value="open">Open</option>
              <option value="completed">Completed</option>
              <option value="all">All</option>
            </SelectField>
            {canSchedule && (
              <Dialog open={open} onOpenChange={setOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="h-4 w-4" />
                    Schedule
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Schedule Follow-up</DialogTitle>
                    <DialogDescription>
                      Link a timed check-in (IST) to an active task.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleCreate} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="fu-task">Task</Label>
                      <SelectField
                        id="fu-task"
                        value={taskId}
                        onChange={(e) => setTaskId(e.target.value)}
                        required
                      >
                        <option value="">Select task...</option>
                        {tasks.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.task_code} — {t.title}
                          </option>
                        ))}
                      </SelectField>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fu-assignee">Assign to</Label>
                      <SelectField
                        id="fu-assignee"
                        value={assignedTo}
                        onChange={(e) => setAssignedTo(e.target.value)}
                      >
                        <option value="">Select team member (optional)</option>
                        {teamMembers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.full_name}
                          </option>
                        ))}
                      </SelectField>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="fu-date">Date</Label>
                        <Input
                          id="fu-date"
                          type="date"
                          value={followUpDate}
                          onChange={(e) => setFollowUpDate(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="fu-time">Time (IST)</Label>
                        <Input
                          id="fu-time"
                          type="time"
                          value={followUpTime}
                          onChange={(e) => setFollowUpTime(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fu-instructions">Instructions / Check-in prompt</Label>
                      <Textarea
                        id="fu-instructions"
                        value={instructions}
                        onChange={(e) => setInstructions(e.target.value)}
                        placeholder="What progress update or blocker check is needed?"
                        required
                      />
                    </div>
                    <DialogFooter>
                      <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                        Cancel
                      </Button>
                      <Button type="submit" disabled={submitting}>
                        {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                        Schedule Follow-up
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            )}
          </div>
        }
      />

      {visible.length === 0 ? (
        <EmptyState
          icon={<BellRing className="h-5 w-5" />}
          title="No follow-ups in this view"
          description="Scheduled manager check-ins and their response history will appear here."
        />
      ) : (
        <div className="space-y-4">
          {visible.map((fu) => {
            const meta = FOLLOW_UP_STATUS_META[fu.status];
            const busy = busyId === fu.id;
            return (
              <Card key={fu.id}>
                <CardContent className="space-y-4 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {fu.task && (
                          <Link
                            href={`/tasks/${fu.task.id}`}
                            className="font-mono text-xs font-medium text-[#FF5800] hover:underline dark:text-[#FFAC80]"
                          >
                            {fu.task.task_code} · {fu.task.title}
                          </Link>
                        )}
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-medium",
                            meta.badgeClass
                          )}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-foreground">
                        {fu.instructions}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Due {formatIST(fu.follow_up_at)} (IST)
                        {fu.assignee ? ` · Assigned to ${fu.assignee.full_name}` : ""}
                        {fu.scheduler ? ` · Scheduled by ${fu.scheduler.full_name}` : ""}
                      </p>
                    </div>
                    {fu.status !== "completed" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleStatus(fu.id, "completed")}
                      >
                        <Check className="h-3.5 w-3.5" />
                        Mark complete
                      </Button>
                    )}
                  </div>

                  {fu.employee_response && (
                    <div className="rounded-lg border border-border/70 bg-muted/40 p-3 text-xs">
                      <p className="font-semibold text-foreground">Latest response</p>
                      <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                        {fu.employee_response}
                      </p>
                    </div>
                  )}

                  {fu.status !== "completed" && (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        value={responses[fu.id] ?? ""}
                        onChange={(e) =>
                          setResponses((prev) => ({ ...prev, [fu.id]: e.target.value }))
                        }
                        placeholder="Record progress update or response..."
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleRespond(fu.id, false)}
                        >
                          <Send className="h-3.5 w-3.5" />
                          Reply
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleRespond(fu.id, true)}
                        >
                          Reply &amp; Close
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
