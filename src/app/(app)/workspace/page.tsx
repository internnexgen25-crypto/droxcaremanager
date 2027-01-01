import type { Metadata } from "next";
import { AlertTriangle } from "lucide-react";
import { requireAuthContext } from "@/lib/auth/session";
import { canPerform } from "@/lib/auth/permissions";
import { getWorkspaceSectionsForRole } from "@/lib/navigation";
import { ROLE_META } from "@/lib/utils";
import { PageTransition } from "@/components/motion/motion-primitives";
import { WorkspaceHub } from "@/components/workspace/workspace-hub";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Workspace" };

export default async function WorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const ctx = await requireAuthContext();
  const params = await searchParams;
  const sections = getWorkspaceSectionsForRole(ctx.profile.role);
  const firstName = ctx.profile.full_name.split(" ")[0] || ctx.profile.full_name;
  const roleLabel = ROLE_META[ctx.profile.role].label;
  const canCreateTasks = canPerform(ctx.profile.role, "create_tasks");

  return (
    <PageTransition className="space-y-4">
      {(params.error === "forbidden" || params.error === "unauthorized") && (
        <div
          role="alert"
          className="mx-auto flex max-w-5xl items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <p>
            You were redirected because that section requires elevated permissions beyond{" "}
            <strong className="font-semibold">{roleLabel}</strong>.
          </p>
        </div>
      )}

      <WorkspaceHub
        firstName={firstName}
        roleLabel={roleLabel}
        sections={sections}
        canCreateTasks={canCreateTasks}
      />
    </PageTransition>
  );
}
