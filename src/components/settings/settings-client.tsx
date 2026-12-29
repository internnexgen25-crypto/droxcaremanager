"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Bell,
  Check,
  Loader2,
  Monitor,
  Moon,
  Palette,
  Settings2,
  Sun,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { saveNotificationPreferencesAction } from "@/app/actions/admin";
import { ACCENT_THEMES, useAccentTheme } from "@/components/providers/accent-theme-provider";
import type { NotificationPrefsInput } from "@/lib/validation/workspace";
import { cn } from "@/lib/utils";
import type { Department, Profile, SystemSettings } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SetupForm } from "@/components/auth/setup-form";
import { IntegrationsPanel, type IntegrationStatus } from "@/components/settings/integrations-panel";
import { ProfileEditor } from "@/components/settings/profile-editor";
import { PageHeader } from "@/components/shared/page-header";

const PREF_LABELS: { key: keyof NotificationPrefsInput; label: string; desc: string }[] = [
  { key: "in_app_enabled", label: "In-app notifications", desc: "Show real-time updates inside the bell popover and inbox." },
  { key: "email_enabled", label: "Email notifications", desc: "Send Droxcare-branded email alerts via Gmail SMTP / Resend." },
  { key: "task_assigned", label: "Task assigned", desc: "Alert when a new task is assigned to you." },
  { key: "task_reassigned", label: "Task reassigned", desc: "Alert when task ownership transfers to you." },
  { key: "status_changed", label: "Status updates", desc: "Alert when tracked deliverables move statuses." },
  { key: "task_completed", label: "Task completed", desc: "Alert task creators when deliverables finish." },
  { key: "deadline_approaching", label: "Deadline approaching", desc: "Reminders ahead of IST deadlines." },
  { key: "task_overdue", label: "Task overdue", desc: "Escalations when an assigned task passes deadline." },
  { key: "follow_up_due", label: "Follow-up & Meeting alerts", desc: "Scheduled check-ins and meeting cancellations." },
  { key: "new_comment", label: "New comment", desc: "Updates when teammates post on your tasks." },
  { key: "extension_requested", label: "Extension requests & reviews", desc: "Deadline extension submissions and approvals." },
];

export function SettingsClient({
  profile,
  departments,
  initialPrefs,
  systemSettings,
  isSuperAdmin,
  integrationStatus,
  userEmail,
}: {
  profile: Profile;
  departments: Pick<Department, "id" | "name">[];
  initialPrefs: NotificationPrefsInput;
  systemSettings: SystemSettings | null;
  isSuperAdmin: boolean;
  integrationStatus: IntegrationStatus;
  userEmail: string;
}) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { accent, setAccent, preset } = useAccentTheme();
  const [prefs, setPrefs] = React.useState<NotificationPrefsInput>(initialPrefs);
  const [savingPrefs, setSavingPrefs] = React.useState(false);

  async function handleSavePrefs() {
    setSavingPrefs(true);
    const result = await saveNotificationPreferencesAction(prefs);
    setSavingPrefs(false);
    if (!result.ok) {
      toast.error(result.message || "Unable to save preferences.");
      return;
    }
    toast.success("Notification preferences saved.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile & Workspace Settings"
        description="Edit your personal profile & avatar, personalize dashboard color themes, manage email alerts, and configure workspace rules."
      />

      <Tabs defaultValue="profile" className="space-y-5">
        <TabsList className="flex-wrap">
          <TabsTrigger value="profile" className="gap-1.5">
            <User className="h-3.5 w-3.5" />
            Profile Edit
          </TabsTrigger>
          <TabsTrigger value="appearance" className="gap-1.5">
            <Palette className="h-3.5 w-3.5" />
            Dashboard Colors
          </TabsTrigger>
          <TabsTrigger value="notifications" className="gap-1.5">
            <Bell className="h-3.5 w-3.5" />
            Email &amp; Alerts
          </TabsTrigger>
          {isSuperAdmin && (
            <TabsTrigger value="integrations" className="gap-1.5">
              Email &amp; API Keys
            </TabsTrigger>
          )}
          {isSuperAdmin && (
            <TabsTrigger value="workspace" className="gap-1.5">
              <Settings2 className="h-3.5 w-3.5" />
              Workspace Policy
            </TabsTrigger>
          )}
        </TabsList>

        {/* 1. PROFILE SETTINGS */}
        <TabsContent value="profile">
          <Card className="max-w-3xl">
            <CardHeader>
              <CardTitle>Personal Profile &amp; Photo</CardTitle>
              <CardDescription>
                Update your avatar, display name, job title, department, phone, timezone, and weekly working capacity.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ProfileEditor
                profile={profile}
                email={userEmail}
                departments={departments}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. DASHBOARD COLORS & APPEARANCE */}
        <TabsContent value="appearance" className="space-y-6">
          <Card className="max-w-3xl">
            <CardHeader>
              <CardTitle>Theme Mode</CardTitle>
              <CardDescription>
                Switch between light porcelain surfaces, deep navy dark mode, or follow your OS setting.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              {[
                { id: "light", label: "Light Mode", icon: Sun, desc: "Porcelain & crisp cards" },
                { id: "dark", label: "Dark Mode", icon: Moon, desc: "Deep navy & electric glow" },
                { id: "system", label: "System Default", icon: Monitor, desc: "Match device theme" },
              ].map((m) => {
                const Icon = m.icon;
                const active = theme === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setTheme(m.id);
                      toast.success(`Display mode set to ${m.label}`);
                    }}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl border p-4 text-left transition-all",
                      active
                        ? "border-blue-500 bg-accent/50 shadow-sm"
                        : "border-border bg-card hover:border-blue-500/40"
                    )}
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-foreground">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-foreground">{m.label}</p>
                      <p className="text-[11px] text-muted-foreground">{m.desc}</p>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          <Card className="max-w-3xl">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle>Dashboard Color &amp; Gradient Themes ({ACCENT_THEMES.length} Presets)</CardTitle>
                  <CardDescription>
                    Select any gradient palette below to instantly transform your hero banner, sidebar active indicators, and glow accents.
                  </CardDescription>
                </div>
                <span
                  className="h-6 w-6 shrink-0 rounded-full shadow-sm"
                  style={{ background: preset.gradient }}
                />
              </div>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {ACCENT_THEMES.map((t) => {
                const active = accent === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setAccent(t.id);
                      toast.success(`Dashboard palette switched to ${t.name}`);
                    }}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-all hover:-translate-y-0.5",
                      active
                        ? "border-foreground/40 bg-muted/60 shadow-card"
                        : "border-border/80 bg-card hover:border-blue-500/40"
                    )}
                  >
                    <span
                      className="h-10 w-10 shrink-0 rounded-xl shadow-sm"
                      style={{ background: t.gradient }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-foreground">{t.name}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">
                        {t.primary} · {t.secondary}
                      </p>
                    </div>
                    {active && (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-background">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. EMAIL & NOTIFICATION PREFERENCES */}
        <TabsContent value="notifications">
          <Card className="max-w-3xl">
            <CardHeader>
              <CardTitle>Notification &amp; Email Channels</CardTitle>
              <CardDescription>
                Choose which operational events send instant in-app alerts and Droxcare-branded emails.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="divide-y divide-border/70">
                {PREF_LABELS.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-foreground">{item.label}</p>
                      <p className="text-xs text-muted-foreground">{item.desc}</p>
                    </div>
                    <Switch
                      checked={prefs[item.key]}
                      onCheckedChange={(checked) =>
                        setPrefs((prev) => ({ ...prev, [item.key]: checked }))
                      }
                      aria-label={item.label}
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-end pt-2">
                <Button type="button" disabled={savingPrefs} onClick={handleSavePrefs}>
                  {savingPrefs && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Preferences
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {isSuperAdmin && (
          <TabsContent value="integrations">
            <IntegrationsPanel status={integrationStatus} defaultEmail={userEmail} />
          </TabsContent>
        )}

        {isSuperAdmin && (
          <TabsContent value="workspace">
            <Card className="max-w-3xl">
              <CardHeader>
                <CardTitle>Workspace Policy</CardTitle>
                <CardDescription>
                  Super Admin controls for company name, IST work hours, global email toggle, and escalation thresholds.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <SetupForm initialSettings={systemSettings} />
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
