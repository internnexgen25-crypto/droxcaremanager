import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import {
  getEmailProvider,
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/env";
import { getSessionContext } from "@/lib/auth/session";
import { getDefaultRouteForRole } from "@/lib/auth/redirects";
import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Forgot password (Email OTP)",
};

export default async function ForgotPasswordPage() {
  const configured = isSupabaseConfigured();
  const otpReady =
    configured && isServiceRoleConfigured() && getEmailProvider() !== "disabled";

  if (configured) {
    const ctx = await getSessionContext();
    if (ctx && ctx.profile.is_active) {
      redirect(getDefaultRouteForRole(ctx.profile.role));
    }
  }

  return (
    <AuthShell
      title="Reset your password with OTP"
      description="Enter your registered work email to receive a 6-digit verification code directly from Droxcare Mail."
      supabaseConfigured={configured}
      footer={
        <>
          Remembered your password?{" "}
          <Link
            href="/login"
            className="font-medium text-[#FF5800] hover:underline dark:text-[#FFAC80]"
          >
            Back to sign in
          </Link>
        </>
      }
    >
      <ForgotPasswordForm
        supabaseConfigured={configured}
        otpMailConfigured={otpReady}
      />
    </AuthShell>
  );
}
