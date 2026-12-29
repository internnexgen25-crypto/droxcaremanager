import Link from "next/link";
import type { Metadata } from "next";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Set new password",
};

export default async function ResetPasswordPage() {
  const configured = isSupabaseConfigured();
  let hasRecoverySession = false;

  if (configured) {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      hasRecoverySession = Boolean(user);
    }
  }

  return (
    <AuthShell
      title="Set a new password"
      description="Choose a strong password to secure your Droxcare Manager Portal account."
      supabaseConfigured={configured}
      footer={
        <Link
          href="/login"
          className="font-medium text-[#FF5800] hover:underline dark:text-[#FFAC80]"
        >
          Back to sign in
        </Link>
      }
    >
      <ResetPasswordForm
        supabaseConfigured={configured}
        hasRecoverySession={hasRecoverySession}
      />
    </AuthShell>
  );
}
