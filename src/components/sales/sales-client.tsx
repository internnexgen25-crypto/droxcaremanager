"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { motion } from "framer-motion";
import {
  Building2,
  Loader2,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import {
  createSalesLeadAction,
  deleteSalesLeadAction,
  updateSalesLeadStageAction,
} from "@/app/actions/sales";
import { cn, getInitials } from "@/lib/utils";
import type { Profile, SalesLead, SalesStage } from "@/types/database";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { AnimatedCounter, EASE_STANDARD } from "@/components/motion/motion-primitives";
import { EmptyState, PageHeader } from "@/components/shared/page-header";

export interface SalesLeadRow extends SalesLead {
  owner?: Pick<Profile, "id" | "full_name"> | null;
}

const STAGE_META: Record<
  SalesStage,
  { label: string; color: string; badgeClass: string }
> = {
  new: { label: "New", color: "#64748B", badgeClass: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
  contacted: { label: "Contacted", color: "#0284C7", badgeClass: "bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/50 dark:text-sky-300" },
  qualified: { label: "Qualified", color: "#D97706", badgeClass: "bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300" },
  proposal: { label: "Proposal", color: "#FF5800", badgeClass: "bg-[#FFF2EA] text-[#C94500] border border-[#FFAC80] dark:bg-[#FF5800]/20 dark:text-[#FFAC80]" },
  won: { label: "Won", color: "#0D9488", badgeClass: "bg-teal-50 text-teal-700 border border-teal-200 dark:bg-teal-950/50 dark:text-teal-300" },
  lost: { label: "Lost", color: "#DC2626", badgeClass: "bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/50 dark:text-red-300" },
};

const STAGE_ORDER: SalesStage[] = ["new", "contacted", "qualified", "proposal", "won", "lost"];

function formatINR(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

export function SalesClient({
  leads,
  teamMembers,
  canManageAll,
}: {
  leads: SalesLeadRow[];
  teamMembers: Pick<Profile, "id" | "full_name">[];
  canManageAll: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [stageFilter, setStageFilter] = React.useState<string>("all");

  const [companyName, setCompanyName] = React.useState("");
  const [contactName, setContactName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [dealValue, setDealValue] = React.useState("");
  const [stage, setStage] = React.useState<SalesStage>("new");
  const [source, setSource] = React.useState("Inbound");
  const [ownerId, setOwnerId] = React.useState("");
  const [notes, setNotes] = React.useState("");

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return leads.filter((l) => {
      if (stageFilter !== "all" && l.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        l.company_name.toLowerCase().includes(q) ||
        l.contact_name.toLowerCase().includes(q) ||
        l.lead_code.toLowerCase().includes(q)
      );
    });
  }, [leads, query, stageFilter]);

  const totalPipeline = leads
    .filter((l) => l.stage !== "lost")
    .reduce((sum, l) => sum + Number(l.deal_value || 0), 0);
  const wonRevenue = leads
    .filter((l) => l.stage === "won")
    .reduce((sum, l) => sum + Number(l.deal_value || 0), 0);
  const closedCount = leads.filter((l) => l.stage === "won" || l.stage === "lost").length;
  const winRate = closedCount > 0 ? Math.round((leads.filter((l) => l.stage === "won").length / closedCount) * 100) : 0;

  const funnelData = STAGE_ORDER.map((s) => ({
    name: STAGE_META[s].label,
    value: leads.filter((l) => l.stage === s).length,
    color: STAGE_META[s].color,
  }));

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await createSalesLeadAction({
      companyName,
      contactName,
      email,
      phone,
      dealValue: Number(dealValue || 0),
      stage,
      source,
      ownerId,
      notes,
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.message || "Unable to create lead.");
      return;
    }
    toast.success("Sales lead added.");
    setCompanyName("");
    setContactName("");
    setEmail("");
    setPhone("");
    setDealValue("");
    setNotes("");
    setOpen(false);
    router.refresh();
  }

  async function handleStageChange(id: string, nextStage: SalesStage) {
    const res = await updateSalesLeadStageAction(id, nextStage);
    if (!res.ok) {
      toast.error(res.message || "Failed to update stage.");
      return;
    }
    toast.success(`Moved to ${STAGE_META[nextStage].label}.`);
    router.refresh();
  }

  async function handleDelete(id: string) {
    const res = await deleteSalesLeadAction(id);
    if (!res.ok) {
      toast.error(res.message || "Unable to delete lead.");
      return;
    }
    toast.success("Lead deleted.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Pipeline"
        description="Track clinics, partners, deal values, stages, and conversion velocity."
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="outline">
              <Link href="/meetings">
                <Video className="h-4 w-4 text-[#FF5800]" />
                Book Sales Call
              </Link>
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4" />
                  New Lead
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>Add Sales Lead</DialogTitle>
                  <DialogDescription>
                    Lead code (LEAD-YYYY-XXXX) is generated automatically.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleCreate} className="space-y-3.5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="sl-company">Company / Clinic</Label>
                      <Input id="sl-company" value={companyName} onChange={(e) => setCompanyName(e.target.value)} required />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sl-contact">Contact Person</Label>
                      <Input id="sl-contact" value={contactName} onChange={(e) => setContactName(e.target.value)} required />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sl-email">Email</Label>
                      <Input id="sl-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sl-phone">Phone</Label>
                      <Input id="sl-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sl-val">Deal Value (₹)</Label>
                      <Input id="sl-val" type="number" min={0} value={dealValue} onChange={(e) => setDealValue(e.target.value)} placeholder="150000" />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sl-stage">Stage</Label>
                      <SelectField id="sl-stage" value={stage} onChange={(e) => setStage(e.target.value as SalesStage)}>
                        {STAGE_ORDER.map((s) => (
                          <option key={s} value={s}>{STAGE_META[s].label}</option>
                        ))}
                      </SelectField>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="sl-source">Source</Label>
                      <Input id="sl-source" value={source} onChange={(e) => setSource(e.target.value)} />
                    </div>
                    {canManageAll && (
                      <div className="space-y-1">
                        <Label htmlFor="sl-owner">Owner</Label>
                        <SelectField id="sl-owner" value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
                          <option value="">Assign to me</option>
                          {teamMembers.map((m) => (
                            <option key={m.id} value={m.id}>{m.full_name}</option>
                          ))}
                        </SelectField>
                      </div>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="sl-notes">Notes</Label>
                    <Textarea id="sl-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Requirement summary, objections, next steps..." />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                    <Button type="submit" disabled={submitting}>
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      Save Lead
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        }
      />

      {/* Sales KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Active Pipeline", value: formatINR(totalPipeline), sub: "Excludes lost deals", accent: "bg-[#FF5800]" },
          { label: "Won Revenue", value: formatINR(wonRevenue), sub: "Closed-won value", accent: "bg-teal-600" },
          { label: "Total Leads", value: <AnimatedCounter value={leads.length} />, sub: "Active CRM records", accent: "bg-[#121214]" },
          { label: "Win Rate", value: `${winRate}%`, sub: `${closedCount} closed deals`, accent: "bg-amber-500" },
        ].map((kpi, idx) => (
          <motion.div
            key={kpi.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: idx * 0.06, ease: EASE_STANDARD }}
          >
            <Card className="relative overflow-hidden">
              <span className={cn("absolute inset-x-0 top-0 h-[3px]", kpi.accent)} />
              <CardContent className="p-5 pt-6">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{kpi.label}</p>
                <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-foreground">{kpi.value}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{kpi.sub}</p>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Stage Distribution Chart */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#FF5800]" />
            Pipeline by Stage
          </CardTitle>
          <CardDescription>Live count of leads across every conversion stage.</CardDescription>
        </CardHeader>
        <CardContent className="h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={funnelData} margin={{ top: 8, right: 12, left: -24, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.22} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip />
              <Bar dataKey="value" name="Leads" radius={[8, 8, 2, 2]} animationDuration={850}>
                {funnelData.map((d) => (
                  <Cell key={d.name} fill={d.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Filter & Leads Table */}
      <Card>
        <CardContent className="grid gap-3 border-b border-border p-4 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search company, contact, code..." className="pl-9" />
          </div>
          <SelectField value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}>
            <option value="all">All stages</option>
            {STAGE_ORDER.map((s) => (
              <option key={s} value={s}>{STAGE_META[s].label}</option>
            ))}
          </SelectField>
        </CardContent>
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Building2 className="h-5 w-5" />}
              title="No sales leads match"
              description="Add your first lead to start tracking your Droxcare revenue pipeline."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                  <th className="px-5 py-3">Lead</th>
                  <th className="px-3 py-3">Contact</th>
                  <th className="px-3 py-3">Owner</th>
                  <th className="px-3 py-3">Deal Value</th>
                  <th className="px-3 py-3">Stage</th>
                  {canManageAll && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {filtered.map((lead) => {
                  const meta = STAGE_META[lead.stage];
                  return (
                    <tr
                      key={lead.id}
                      className="transition-colors hover:bg-[#FFF2EA]/40 dark:hover:bg-[#FF5800]/10"
                      style={{ borderLeft: `3px solid ${meta.color}` }}
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-mono text-[10px] text-muted-foreground">{lead.lead_code}</p>
                        <p className="font-semibold text-foreground">{lead.company_name}</p>
                        <p className="text-[11px] text-muted-foreground">{lead.source}</p>
                      </td>
                      <td className="px-3 py-3.5 text-xs">
                        <p className="font-medium text-foreground">{lead.contact_name}</p>
                        <p className="text-muted-foreground">{lead.email || lead.phone || "—"}</p>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex items-center gap-2">
                          <Avatar className="h-6 w-6">
                            <AvatarFallback className="text-[10px]">{getInitials(lead.owner?.full_name)}</AvatarFallback>
                          </Avatar>
                          <span className="text-xs text-foreground">{lead.owner?.full_name || "Unassigned"}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-xs font-bold tabular-nums text-foreground">
                        {formatINR(Number(lead.deal_value || 0))}
                      </td>
                      <td className="px-3 py-3.5">
                        <SelectField
                          value={lead.stage}
                          onChange={(e) => void handleStageChange(lead.id, e.target.value as SalesStage)}
                          className="h-8 w-32 text-xs"
                        >
                          {STAGE_ORDER.map((s) => (
                            <option key={s} value={s}>{STAGE_META[s].label}</option>
                          ))}
                        </SelectField>
                      </td>
                      {canManageAll && (
                        <td className="px-4 py-3.5 text-right">
                          <Button type="button" variant="ghost" size="icon" disableMotion onClick={() => void handleDelete(lead.id)} className="h-8 w-8 text-muted-foreground hover:text-red-600">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
