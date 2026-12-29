import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { isSupabaseConfigured } from "@/lib/env";
import { getSessionContext } from "@/lib/auth/session";
import { getDefaultRouteForRole } from "@/lib/auth/redirects";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignupForm } from "@/components/auth/signup-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create account",
};

export default async function SignupPage() {
  const configured = isSupabaseConfigured();

  if (configured) {
    const ctx = await getSessionContext();
    if (ctx && ctx.profile.is_active) {
      redirect(getDefaultRouteForRole(ctx.profile.role));
    }
  }

  return (
    <AuthShell
      title="Create your account"
      description="Join your organization's workspace or initialize a new one."
      supabaseConfigured={configured}
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-[#FF5800] hover:underline dark:text-[#FFAC80]"
          >
            Sign in
          </Link>
        </>
      }
    >
      <SignupForm supabaseConfigured={configured} />
    </AuthShell>
  );
}
