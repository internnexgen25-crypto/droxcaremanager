import Link from "next/link";
import type { Metadata } from "next";
import Image from "next/image";
import { ArrowRight, CheckCircle2, Database, ShieldCheck } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { isSuperAdminRole } from "@/lib/utils";
import type { SystemSettings } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AuthShell } from "@/components/auth/auth-shell";
import { SetupForm } from "@/components/auth/setup-form";
import { FormAlert } from "@/components/auth/form-alert";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Workspace Setup",
};

const MIGRATIONS = [
  "supabase/migrations/0001_initial_schema.sql",
  "supabase/migrations/0002_storage_and_seed.sql",
  "supabase/migrations/0003_extended_tables.sql",
  "supabase/migrations/0004_add_roles.sql",
  "supabase/migrations/0005_rls_and_storage_hardening.sql",
];

export default async function SetupPage() {
  const configured = isSupabaseConfigured();

  // State 1: Supabase environment variables are not configured yet.
  if (!configured) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
        <div className="w-full max-w-2xl space-y-6">
          <div className="flex flex-col items-center text-center">
            <div className="rounded-xl border border-border bg-white px-5 py-3 shadow-card">
              <Image
                src="/droxcare-logo.png"
                alt="Droxcare Logo"
                width={140}
                height={52}
                className="h-11 w-auto object-contain"
                priority
              />
            </div>
            <h1 className="mt-5 text-2xl font-bold tracking-tight text-foreground">
              Droxcare Manager Portal Setup
            </h1>
            <p className="mt-1.5 max-w-lg text-sm text-muted-foreground">
              Connect your Supabase project and apply the existing SQL migrations
              before creating your first administrator account.
            </p>
          </div>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-[#FF5800] dark:text-[#FFAC80]" aria-hidden="true" />
                  1. Configure Environment Variables
                </CardTitle>
                <Badge variant="warning">Missing Config</Badge>
              </div>
              <CardDescription>
                Copy <code className="font-mono">.env.example</code> to{" "}
                <code className="font-mono">.env.local</code> and fill in your Supabase
                project credentials.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <pre className="overflow-x-auto rounded-lg border border-border bg-muted/50 p-4 font-mono text-xs leading-relaxed text-foreground">
{`NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>`}
              </pre>
              <p className="text-xs text-muted-foreground">
                Keep <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> strictly
                server-side — never prefix it with <code className="font-mono">NEXT_PUBLIC_</code>.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#FF5800] dark:text-[#FFAC80]" aria-hidden="true" />
                2. Apply Database Migrations
              </CardTitle>
              <CardDescription>
                Run the existing SQL migrations in order in your Supabase SQL editor
                or via the Supabase CLI. The <code className="font-mono">handle_new_user()</code>{" "}
                trigger will automatically grant <strong>super_admin</strong> to the
                first account created.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ol className="space-y-2 text-xs text-foreground">
                {MIGRATIONS.map((path, index) => (
                  <li
                    key={path}
                    className="flex items-center gap-2.5 rounded-lg border border-border/80 bg-muted/30 px-3 py-2 font-mono"
                  >
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFF2EA] text-[10px] font-semibold text-[#C94500] dark:bg-[#FF5800]/20 dark:text-[#FFAC80]">
                      {index + 1}
                    </span>
                    <span className="truncate">{path}</span>
                  </li>
                ))}
              </ol>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <Link
                  href="/"
                  className="text-sm font-medium text-muted-foreground hover:text-foreground"
                >
                  Back to home
                </Link>
                <div className="flex items-center gap-2.5">
                  <Button asChild variant="outline">
                    <Link href="/login">Sign in</Link>
                  </Button>
                  <Button asChild>
                    <Link href="/signup">
                      Create account
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  const ctx = await getSessionContext();

  // State 2: Supabase is configured, but the user has not signed in yet.
  if (!ctx) {
    return (
      <AuthShell
        title="Initialize your company workspace"
        description="Supabase is connected. Create the first founder account or sign in as a Super Admin to configure workspace settings."
        supabaseConfigured={true}
        footer={
          <>
            Already initialized?{" "}
            <Link
              href="/login"
              className="font-medium text-[#FF5800] hover:underline dark:text-[#FFAC80]"
            >
              Sign in
            </Link>
          </>
        }
      >
        <div className="space-y-4">
          <FormAlert variant="info" title="First-user provisioning">
            When the database has no existing profiles, the existing{" "}
            <code className="font-mono">handle_new_user()</code> trigger automatically
            assigns the first registered account as <strong>Super Admin</strong>.
            Subsequent signups default to <strong>Member</strong>.
          </FormAlert>

          <div className="flex flex-col gap-2.5">
            <Button asChild className="w-full">
              <Link href="/signup">
                Create founder account
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link href="/login?next=/setup">Sign in to configure workspace</Link>
            </Button>
          </div>
        </div>
      </AuthShell>
    );
  }

  // State 3: Authenticated, non-Super Admin user.
  if (!isSuperAdminRole(ctx.profile.role)) {
    return (
      <AuthShell
        title="Workspace already configured"
        description="Company-wide setup settings can only be modified by a Super Admin."
        supabaseConfigured={true}
      >
        <div className="space-y-4">
          <FormAlert variant="info">
            You are signed in as <strong>{ctx.profile.full_name}</strong>. Complete
            your personal profile details or open the dashboard to start working.
          </FormAlert>
          <div className="flex flex-col gap-2.5">
            <Button asChild className="w-full">
              <Link href="/onboarding">
                Complete my profile
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link href="/dashboard">Go to dashboard</Link>
            </Button>
          </div>
        </div>
      </AuthShell>
    );
  }

  // State 4: Authenticated Super Admin — first-time company settings form.
  const supabase = await createServerSupabaseClient();
  let settings: SystemSettings | null = null;
  if (supabase) {
    const { data } = await supabase
      .from("system_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    if (data) {
      settings = data as SystemSettings;
    }
  }

  return (
    <AuthShell
      title="Company workspace setup"
      description="Configure your organization name, default timezone, working hours, and escalation thresholds."
      supabaseConfigured={true}
      footer={
        <span className="inline-flex items-center gap-1.5 text-xs">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          Signed in as Super Admin ({ctx.email})
        </span>
      }
    >
      <SetupForm initialSettings={settings} />
    </AuthShell>
  );
}
