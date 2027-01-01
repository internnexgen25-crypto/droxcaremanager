"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Palette,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  createPersonalTaskAction,
  deletePersonalTaskAction,
  updatePersonalTaskStatusAction,
} from "@/app/actions/personal";
import { ACCENT_THEMES, useAccentTheme } from "@/components/providers/accent-theme-provider";
import { cn, getInitials, PRIORITY_META, ROLE_META } from "@/lib/utils";
import type { Department, Profile, TaskPriority } from "@/types/database";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ProfileEditor } from "@/components/settings/profile-editor";
import { PageHeader } from "@/components/shared/page-header";

export interface PersonalTaskRow {
  id: string;
  user_id: string;
  title: string;
  notes: string | null;
  priority: TaskPriority;
  status: "todo" | "in_progress" | "done";
  due_date: string | null;
  start_time: string | null;
  end_time: string | null;
  remind_at: string | null;
  created_at: string;
}

export function MyWorkspaceClient({
  profile,
  email,
  departments,
  personalTasks,
}: {
  profile: Profile;
  email: string;
  departments: Pick<Department, "id" | "name">[];
  personalTasks: PersonalTaskRow[];
}) {
  const router = useRouter();
  const { accent, setAccent, preset } = useAccentTheme();
  const roleMeta = ROLE_META[profile.role];

  const [title, setTitle] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [priority, setPriority] = React.useState<TaskPriority>("high");
  const [dueDate, setDueDate] = React.useState("");
  const [startTime, setStartTime] = React.useState("10:00");
  const [endTime, setEndTime] = React.useState("11:00");
  const [enableReminder, setEnableReminder] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await createPersonalTaskAction({
      title,
      notes,
      priority,
      dueDate,
      startTime,
      endTime,
      enableReminder,
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.message || "Unable to add task.");
      return;
    }
    setTitle("");
    setNotes("");
    toast.success("Personal task scheduled.");
    router.refresh();
  }

  async function handleStatus(id: string, next: "todo" | "in_progress" | "done") {
    await updatePersonalTaskStatusAction(id, next);
    router.refresh();
  }

  async function handleDelete(id: string) {
    await deletePersonalTaskAction(id);
    toast.success("Removed.");
    router.refresh();
  }

  const doneCount = personalTasks.filter((t) => t.status === "done").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Workspace"
        description="Manage your private personal task scheduler, profile details, and personalized dashboard colors."
      />

      {/* Profile Overview Header Card */}
      <div className="relative overflow-hidden rounded-xl border border-border bg-card p-5">
        <span
          className="absolute inset-x-0 top-0 h-1"
          style={{ backgroundColor: preset.primary }}
        />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Avatar className="h-12 w-12 border border-border">
              {profile.avatar_url && (
                <AvatarImage src={profile.avatar_url} alt={profile.full_name} />
              )}
              <AvatarFallback className="text-sm font-semibold">
                {getInitials(profile.full_name)}
              </AvatarFallback>
            </Avatar>
            <div>
              <h2 className="text-base font-semibold tracking-tight text-foreground">{profile.full_name}</h2>
              <p className="text-xs text-muted-foreground">
                {profile.designation || roleMeta.label} · {email}
              </p>
              <span
                className={cn(
                  "mt-1 inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-medium",
                  roleMeta.badgeClass
                )}
              >
                {roleMeta.label}
              </span>
            </div>
          </div>
          <div className="rounded-lg border border-border bg-muted/40 px-4 py-2 text-center">
            <p className="text-xl font-semibold leading-none tabular-nums text-foreground">
              {doneCount}/{personalTasks.length}
            </p>
            <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Personal Done
            </p>
          </div>
        </div>
      </div>

      <Tabs defaultValue="tasks">
        <TabsList>
          <TabsTrigger value="tasks">Personal Tasks ({personalTasks.length})</TabsTrigger>
          <TabsTrigger value="profile">Profile Details</TabsTrigger>
          <TabsTrigger value="theme">Dashboard Colors</TabsTrigger>
        </TabsList>

        <TabsContent value="tasks" className="grid gap-6 xl:grid-cols-3">
          {/* Private Task Scheduler Form */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-[#FF5800]" />
                Schedule Personal Task
              </CardTitle>
              <CardDescription>Strictly private — visible only to your account via RLS.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreate} className="space-y-3.5">
                <div className="space-y-1">
                  <Label htmlFor="pt-title">Task Title</Label>
                  <Input id="pt-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Prepare 1:1 talking points" required />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pt-priority">Priority</Label>
                  <SelectField id="pt-priority" value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
                    {(["urgent", "high", "medium", "low"] as TaskPriority[]).map((p) => (
                      <option key={p} value={p}>{PRIORITY_META[p].label}</option>
                    ))}
                  </SelectField>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pt-date">Date</Label>
                  <Input id="pt-date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label htmlFor="pt-start">Start (IST)</Label>
                    <Input id="pt-start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="pt-end">End (IST)</Label>
                    <Input id="pt-end" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pt-notes">Private Notes</Label>
                  <Textarea id="pt-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Checklist or context..." />
                </div>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
                  <input type="checkbox" checked={enableReminder} onChange={(e) => setEnableReminder(e.target.checked)} className="h-4 w-4 accent-[#FF5800]" />
                  <Bell className="h-3.5 w-3.5 text-[#FF5800]" />
                  <span>Set reminder at start time</span>
                </label>
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Add Personal Task
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Personal Task Timeline List */}
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Personal Timeline &amp; Queue</CardTitle>
              <CardDescription>Click a status button to progress or mark complete.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {personalTasks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border py-12 text-center">
                  <CheckCircle2 className="mx-auto h-7 w-7 text-muted-foreground/60" />
                  <p className="mt-2 text-sm font-medium">No personal tasks yet</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Schedule your focused work blocks on the left.</p>
                </div>
              ) : (
                personalTasks.map((task) => {
                  const pMeta = PRIORITY_META[task.priority];
                  return (
                    <div
                      key={task.id}
                      className={cn(
                        "flex flex-col gap-3 rounded-xl border border-border bg-card p-4 transition-all hover:shadow-card sm:flex-row sm:items-center sm:justify-between",
                        pMeta.stripeClass,
                        task.status === "done" && "opacity-70"
                      )}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold", pMeta.badgeClass)}>
                            {pMeta.label}
                          </span>
                          {task.due_date && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                              <Clock className="h-3 w-3" />
                              {task.due_date}
                              {task.start_time ? ` · ${task.start_time.slice(0, 5)}` : ""}
                              {task.end_time ? `–${task.end_time.slice(0, 5)}` : ""} IST
                            </span>
                          )}
                          {task.remind_at && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                              <Bell className="h-2.5 w-2.5" />
                              Reminder
                            </span>
                          )}
                        </div>
                        <p className={cn("text-sm font-semibold text-foreground", task.status === "done" && "line-through")}>
                          {task.title}
                        </p>
                        {task.notes && <p className="text-xs text-muted-foreground">{task.notes}</p>}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <SelectField
                          value={task.status}
                          onChange={(e) => void handleStatus(task.id, e.target.value as PersonalTaskRow["status"])}
                          className="h-8 w-32 text-xs"
                        >
                          <option value="todo">To Do</option>
                          <option value="in_progress">In Progress</option>
                          <option value="done">Done</option>
                        </SelectField>
                        <Button type="button" variant="ghost" size="icon" disableMotion onClick={() => void handleDelete(task.id)} className="h-8 w-8 text-muted-foreground hover:text-red-600">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="profile">
          <Card className="max-w-3xl">
            <CardHeader>
              <CardTitle>Maintain Your Profile</CardTitle>
              <CardDescription>
                Update your photo, name, designation, department, phone, timezone, and weekly capacity.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ProfileEditor profile={profile} email={email} departments={departments} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="theme">
          <Card className="max-w-3xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Palette className="h-4 w-4" style={{ color: preset.primary }} />
                Customize Dashboard Color Look
              </CardTitle>
              <CardDescription>Choose an animated gradient preset saved automatically to your browser.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {ACCENT_THEMES.map((item) => {
                const active = accent === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setAccent(item.id);
                      toast.success(`Applied ${item.name}`);
                    }}
                    className={cn(
                      "group relative overflow-hidden rounded-2xl border p-4 text-left transition-all hover:-translate-y-1 hover:shadow-elevated",
                      active ? "border-foreground ring-2 ring-foreground/15" : "border-border"
                    )}
                  >
                    <div
                      className="mb-3 h-16 w-full rounded-xl shadow-sm"
                      style={{ background: item.gradient }}
                    />
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-foreground">{item.name}</span>
                      {active && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-foreground text-background">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
