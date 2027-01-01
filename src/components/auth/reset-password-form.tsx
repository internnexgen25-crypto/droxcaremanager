"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { resetPasswordSchema } from "@/lib/validation/auth";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { FormAlert } from "@/components/auth/form-alert";

export function ResetPasswordForm({
  supabaseConfigured,
  hasRecoverySession,
}: {
  supabaseConfigured: boolean;
  hasRecoverySession: boolean;
}) {
  const router = useRouter();
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const [updated, setUpdated] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setFormError("Supabase is not configured.");
      return;
    }

    setSubmitting(true);
    const { error } = await supabase.auth.updateUser({
      password: parsed.data.password,
    });
    setSubmitting(false);

    if (error) {
      setFormError(error.message || "Unable to update your password. The link may have expired.");
      return;
    }

    setUpdated(true);
    setTimeout(() => {
      router.replace("/workspace");
      router.refresh();
    }, 1200);
  }

  if (updated) {
    return (
      <div className="space-y-4">
        <FormAlert variant="success" title="Password updated">
          Your password has been changed successfully. Redirecting to your workspace...
        </FormAlert>
        <Button asChild className="w-full">
          <Link href="/workspace">Continue to workspace</Link>
        </Button>
      </div>
    );
  }

  if (supabaseConfigured && !hasRecoverySession) {
    return (
      <div className="space-y-4">
        <FormAlert variant="warning" title="Reset link required">
          No active recovery session was found. Open the password reset link from
          your email or request a new one below.
        </FormAlert>
        <Button asChild className="w-full">
          <Link href="/forgot-password">Request a new reset link</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {formError && <FormAlert variant="error">{formError}</FormAlert>}

      <div className="space-y-1.5">
        <Label htmlFor="reset-password">New password</Label>
        <div className="relative">
          <Input
            id="reset-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Minimum 8 characters"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={!supabaseConfigured || submitting}
            aria-invalid={Boolean(fieldErrors.password)}
            className="pr-10"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground transition-colors hover:text-foreground"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
        {fieldErrors.password && (
          <p className="text-xs text-rose-600 dark:text-rose-400">
            {fieldErrors.password[0]}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="reset-confirm-password">Confirm new password</Label>
        <Input
          id="reset-confirm-password"
          name="confirmPassword"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Re-enter your new password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          disabled={!supabaseConfigured || submitting}
          aria-invalid={Boolean(fieldErrors.confirmPassword)}
        />
        {fieldErrors.confirmPassword && (
          <p className="text-xs text-rose-600 dark:text-rose-400">
            {fieldErrors.confirmPassword[0]}
          </p>
        )}
      </div>

      <Button
        type="submit"
        className="w-full"
        disabled={!supabaseConfigured || submitting}
      >
        {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {submitting ? "Updating password..." : "Update password"}
      </Button>
    </form>
  );
}
