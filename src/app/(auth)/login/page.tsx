import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { isSupabaseConfigured } from "@/lib/env";
import { getSessionContext } from "@/lib/auth/session";
import { getPostAuthRedirect } from "@/lib/auth/redirects";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
};

const ERROR_MESSAGES: Record<string, string> = {
  account_disabled:
    "Your account has been disabled. Please contact your workspace administrator.",
  auth_callback_failed:
    "Email verification or sign-in link could not be validated. Please try again.",
  missing_code:
    "The authentication link is incomplete or expired. Please request a new one.",
};

const INFO_MESSAGES: Record<string, string> = {
  password_updated: "Your password has been updated. You can now sign in.",
  verified: "Your email has been verified. Sign in to continue.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    next?: string;
    error?: string;
    error_description?: string;
    message?: string;
  }>;
}) {
  const configured = isSupabaseConfigured();
  const params = await searchParams;
  const isDisabledParam = params.error === "account_disabled";

  if (configured && !isDisabledParam) {
    const ctx = await getSessionContext();
    if (ctx && ctx.profile.is_active) {
      redirect(getPostAuthRedirect(ctx.profile.role, params.next));
    }
  }

  const initialError = params.error
    ? ERROR_MESSAGES[params.error] ?? params.error_description ?? "Unable to sign in."
    : undefined;
  const initialMessage = params.message
    ? INFO_MESSAGES[params.message] ?? undefined
    : undefined;

  return (
    <AuthShell
      title="Sign in to your workspace"
      description="Enter your credentials to access Droxcare Manager Portal."
      supabaseConfigured={configured}
      footer={
        <>
          Need an account?{" "}
          <Link
            href="/signup"
            className="font-medium text-[#FF5800] hover:underline dark:text-[#FFAC80]"
          >
            Create one
          </Link>
        </>
      }
    >
      <LoginForm
        supabaseConfigured={configured}
        nextPath={params.next}
        initialError={initialError}
        initialMessage={initialMessage}
        accountDisabled={isDisabledParam}
      />
    </AuthShell>
  );
}
