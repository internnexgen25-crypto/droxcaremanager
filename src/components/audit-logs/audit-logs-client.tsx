"use client";

import * as React from "react";
import { motion } from "framer-motion";
import {
  Activity,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Download,
  Filter,
  FolderKanban,
  Mail,
  MessageSquare,
  ScrollText,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  Video,
} from "lucide-react";
import { formatIST } from "@/lib/timezone";
import { cn, getInitials } from "@/lib/utils";
import type { AuditLog } from "@/types/database";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EASE_STANDARD } from "@/components/motion/motion-primitives";
import { EmptyState, PageHeader } from "@/components/shared/page-header";

export interface AuditLogRow extends Omit<AuditLog, "actor"> {
  actor_name: string;
  actor_email: string | null;
  actor_role: string | null;
}

export interface ActivityTrailRow {
  id: string;
  source: "project" | "task";
  entityLabel: string;
  action: string;
  actorName: string;
  summary: string;
  createdAt: string;
}

const ENTITY_META: Record<
  string,
  { label: string; icon: React.ReactNode; badge: string }
> = {
  profile: {
    label: "User & RBAC",
    icon: <ShieldCheck className="h-3.5 w-3.5" />,
    badge: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300",
  },
  team: {
    label: "Team",
    icon: <Users className="h-3.5 w-3.5" />,
    badge: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  },
  project: {
    label: "Project",
    icon: <FolderKanban className="h-3.5 w-3.5" />,
    badge: "bg-[#FFF2EA] text-[#C94500] dark:bg-[#FF5800]/20 dark:text-[#FFAC80]",
  },
  task: {
    label: "Task",
    icon: <CheckSquare className="h-3.5 w-3.5" />,
    badge: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
  },
  follow_up: {
    label: "Follow-up",
    icon: <Calendar className="h-3.5 w-3.5" />,
    badge: "bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300",
  },
  comment: {
    label: "Comment",
    icon: <MessageSquare className="h-3.5 w-3.5" />,
    badge: "bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300",
  },
  meeting: {
    label: "Meeting",
    icon: <Video className="h-3.5 w-3.5" />,
    badge: "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
  },
  chat: {
    label: "Chat",
    icon: <MessageSquare className="h-3.5 w-3.5" />,
    badge: "bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300",
  },
  department: {
    label: "Department",
    icon: <Filter className="h-3.5 w-3.5" />,
    badge: "bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300",
  },
  email: {
    label: "Email",
    icon: <Mail className="h-3.5 w-3.5" />,
    badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  settings: {
    label: "Settings",
    icon: <Settings className="h-3.5 w-3.5" />,
    badge: "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300",
  },
};

function getActionBadgeClass(action: string): string {
  const lower = action.toLowerCase();
  if (
    lower.includes("delete") ||
    lower.includes("deactivate") ||
    lower.includes("cancel") ||
    lower.includes("remove")
  ) {
    return "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60";
  }
  if (lower.includes("role") || lower.includes("priority") || lower.includes("status")) {
    return "bg-[#FFF2EA] text-[#C94500] border-[#FFAC80] dark:bg-[#FF5800]/20 dark:text-[#FFAC80] dark:border-[#FF5800]/40";
  }
  if (lower.includes("create") || lower.includes("schedule") || lower.includes("assign") || lower.includes("activate") || lower.includes("sent")) {
    return "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60";
  }
  return "bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
}

function formatActionLabel(action: string): string {
  return action.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function AuditLogsClient({
  auditLogs,
  trailRows,
}: {
  auditLogs: AuditLogRow[];
  trailRows: ActivityTrailRow[];
}) {
  const [search, setSearch] = React.useState("");
  const [entityFilter, setEntityFilter] = React.useState("all");
  const [expandedIds, setExpandedIds] = React.useState<Set<string>>(() => new Set());

  const filteredAudits = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (entityFilter !== "all" && log.entity_type !== entityFilter) return false;
      if (!q) return true;
      const hay = `${log.actor_name} ${log.actor_email ?? ""} ${log.entity_type} ${log.entity_id} ${log.action} ${JSON.stringify(log.details)}`.toLowerCase();
      return hay.includes(q);
    });
  }, [auditLogs, entityFilter, search]);

  const filteredTrail = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return trailRows;
    return trailRows.filter((row) =>
      `${row.actorName} ${row.entityLabel} ${row.action} ${row.summary}`.toLowerCase().includes(q)
    );
  }, [trailRows, search]);

  const uniqueActorsCount = React.useMemo(() => {
    const set = new Set<string>();
    for (const row of auditLogs) {
      if (row.actor_id) set.add(row.actor_id);
    }
    return set.size;
  }, [auditLogs]);

  const securitySensitiveCount = React.useMemo(
    () =>
      auditLogs.filter((l) => {
        const a = l.action.toLowerCase();
        return (
          l.entity_type === "profile" ||
          a.includes("delete") ||
          a.includes("cancel") ||
          a.includes("role") ||
          a.includes("deactivate")
        );
      }).length,
    [auditLogs]
  );

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleExportCsv() {
    const headers = ["Timestamp (IST)", "Actor", "Actor Email", "Entity Type", "Entity ID", "Action", "Details JSON"];
    const rows = filteredAudits.map((row) => [
      formatIST(row.created_at, "yyyy-MM-dd HH:mm:ss"),
      row.actor_name,
      row.actor_email ?? "",
      row.entity_type,
      row.entity_id,
      row.action,
      JSON.stringify(row.details ?? {}),
    ]);
    const csv = [headers, ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `droxcare-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security & Audit Logs"
        description="Immutable Super Admin compliance ledger tracking RBAC modifications, team workspaces, project lifecycle transitions, meeting governance, and email dispatches."
        actions={
          <Button type="button" variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        }
      />

      {/* Executive Telemetry KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: EASE_STANDARD }}>
          <Card className="relative overflow-hidden">
            <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#FF5800] to-[#FFAC80]" />
            <CardContent className="flex items-center justify-between p-4 pt-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Governance Events
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-foreground">
                  {auditLogs.length}
                </p>
                <p className="text-[11px] text-muted-foreground">Recorded in audit_logs</p>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF2EA] text-[#FF5800] dark:bg-[#FF5800]/20">
                <ScrollText className="h-5 w-5" />
              </span>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: 0.05, ease: EASE_STANDARD }}>
          <Card className="relative overflow-hidden">
            <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-rose-600 to-amber-500" />
            <CardContent className="flex items-center justify-between p-4 pt-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Security &amp; Destructive
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
                  {securitySensitiveCount}
                </p>
                <p className="text-[11px] text-muted-foreground">RBAC, cancellations, deletes</p>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300">
                <ShieldAlert className="h-5 w-5" />
              </span>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: 0.1, ease: EASE_STANDARD }}>
          <Card className="relative overflow-hidden">
            <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-teal-600 to-emerald-400" />
            <CardContent className="flex items-center justify-between p-4 pt-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Unique Actors
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-foreground">
                  {uniqueActorsCount}
                </p>
                <p className="text-[11px] text-muted-foreground">Audited admin &amp; staff accounts</p>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950/50 dark:text-teal-300">
                <Users className="h-5 w-5" />
              </span>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: 0.15, ease: EASE_STANDARD }}>
          <Card className="relative overflow-hidden">
            <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-600 to-blue-400" />
            <CardContent className="flex items-center justify-between p-4 pt-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Operational Trail
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-foreground">
                  {trailRows.length}
                </p>
                <p className="text-[11px] text-muted-foreground">Task &amp; project activity events</p>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300">
                <Activity className="h-5 w-5" />
              </span>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Filter Toolbar */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search actor, action, entity ID, or payload details..."
              className="pl-9"
            />
          </div>
          <div className="w-full sm:w-52">
            <SelectField value={entityFilter} onChange={(e) => setEntityFilter(e.target.value)}>
              <option value="all">All Entity Types</option>
              <option value="profile">User &amp; RBAC (profile)</option>
              <option value="team">Teams (team)</option>
              <option value="project">Projects (project)</option>
              <option value="task">Tasks &amp; Daily Progress (task)</option>
              <option value="follow_up">Follow-ups (follow_up)</option>
              <option value="comment">Comments (comment)</option>
              <option value="meeting">Meetings (meeting)</option>
              <option value="chat">Enterprise Chat (chat)</option>
              <option value="department">Departments</option>
              <option value="email">Emails (SMTP)</option>
              <option value="settings">Settings &amp; Reports</option>
            </SelectField>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="governance" className="space-y-4">
        <TabsList>
          <TabsTrigger value="governance" className="gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            Security &amp; Governance ({filteredAudits.length})
          </TabsTrigger>
          <TabsTrigger value="trail" className="gap-1.5">
            <Activity className="h-3.5 w-3.5" />
            Project &amp; Task Trail ({filteredTrail.length})
          </TabsTrigger>
        </TabsList>

        {/* GOVERNANCE TAB */}
        <TabsContent value="governance">
          <Card className="overflow-hidden shadow-card">
            <CardHeader className="border-b border-border/70 bg-muted/20 pb-3">
              <CardTitle className="text-base">Immutable Security &amp; Governance Ledger</CardTitle>
              <CardDescription>
                Click any row&apos;s Details button to inspect the raw JSON payload recorded on the server.
              </CardDescription>
            </CardHeader>
            {filteredAudits.length === 0 ? (
              <CardContent className="py-10">
                <EmptyState
                  icon={<ScrollText className="h-5 w-5" />}
                  title="No matching audit events"
                  description="System governance logs appear automatically as roles, teams, projects, and meetings are created or modified."
                />
              </CardContent>
            ) : (
              <div className="divide-y divide-border/70">
                {filteredAudits.map((row) => {
                  const meta = ENTITY_META[row.entity_type] ?? {
                    label: row.entity_type,
                    icon: <Activity className="h-3.5 w-3.5" />,
                    badge: "bg-muted text-foreground",
                  };
                  const expanded = expandedIds.has(row.id);

                  return (
                    <div
                      key={row.id}
                      className="px-4 py-3.5 transition-colors hover:bg-muted/25 sm:px-5"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 items-start gap-3">
                          <Avatar className="mt-0.5 h-8 w-8 shrink-0">
                            <AvatarFallback className="text-[11px]">
                              {getInitials(row.actor_name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                                  meta.badge
                                )}
                              >
                                {meta.icon}
                                {meta.label}
                              </span>
                              <span
                                className={cn(
                                  "inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                                  getActionBadgeClass(row.action)
                                )}
                              >
                                {formatActionLabel(row.action)}
                              </span>
                              <span className="font-mono text-[11px] text-muted-foreground">
                                ID: {row.entity_id.slice(0, 14)}
                                {row.entity_id.length > 14 ? "…" : ""}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              Triggered by{" "}
                              <strong className="text-foreground">{row.actor_name}</strong>
                              {row.actor_email ? ` (${row.actor_email})` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                          <span className="text-xs tabular-nums text-muted-foreground">
                            {formatIST(row.created_at, "dd MMM yyyy, hh:mm a")} IST
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disableMotion
                            onClick={() => toggleExpand(row.id)}
                            className="h-7 gap-1 px-2 text-[11px]"
                          >
                            {expanded ? (
                              <ChevronDown className="h-3 w-3" />
                            ) : (
                              <ChevronRight className="h-3 w-3" />
                            )}
                            Payload
                          </Button>
                        </div>
                      </div>

                      {expanded && (
                        <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-[#121214] p-3 font-mono text-[11px] leading-relaxed text-[#FFAC80]">
                          {JSON.stringify(
                            {
                              id: row.id,
                              entity_type: row.entity_type,
                              entity_id: row.entity_id,
                              action: row.action,
                              details: row.details,
                            },
                            null,
                            2
                          )}
                        </pre>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </TabsContent>

        {/* OPERATIONAL TRAIL TAB */}
        <TabsContent value="trail">
          <Card className="overflow-hidden shadow-card">
            <CardHeader className="border-b border-border/70 bg-muted/20 pb-3">
              <CardTitle className="text-base">Combined Project &amp; Task Activity Trail</CardTitle>
              <CardDescription>
                Chronological feed from <code className="font-mono">project_activity_logs</code> and{" "}
                <code className="font-mono">task_activity_logs</code>.
              </CardDescription>
            </CardHeader>
            {filteredTrail.length === 0 ? (
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No operational trail events recorded yet.
              </CardContent>
            ) : (
              <div className="divide-y divide-border/70">
                {filteredTrail.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm hover:bg-muted/25 sm:px-5"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={item.source === "project" ? "orange" : "secondary"} className="text-[10px] uppercase">
                          {item.source}
                        </Badge>
                        <span className="font-semibold text-foreground">{item.entityLabel}</span>
                        <span className="text-xs text-muted-foreground">· {item.summary}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">by {item.actorName}</p>
                    </div>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {formatIST(item.createdAt, "dd MMM yyyy, hh:mm a")} IST
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
