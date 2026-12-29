"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, MailCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { signupSchema } from "@/lib/validation/auth";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { FormAlert } from "@/components/auth/form-alert";

interface SignupFormProps {
  supabaseConfigured: boolean;
}

export function SignupForm({ supabaseConfigured }: SignupFormProps) {
  const router = useRouter();
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const [verificationSentTo, setVerificationSentTo] = React.useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = signupSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setFormError("Supabase is not configured. Complete setup before creating an account.");
      return;
    }

    setSubmitting(true);
    const origin = window.location.origin;

    // Profile row and initial role are created solely by the DB handle_new_user() trigger.
    // Never supply a role from the client.
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        data: {
          full_name: parsed.data.fullName,
        },
        emailRedirectTo: `${origin}/auth/callback?next=/onboarding`,
      },
    });

    setSubmitting(false);

    if (error) {
      setFormError(error.message || "Unable to create your account right now.");
      return;
    }

    // Supabase returns an empty identities array when email already exists and confirmation is on.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      setFormError("An account with this email already exists. Try signing in instead.");
      return;
    }

    if (data.session) {
      // Email confirmation is disabled; check if this user is the workspace Super Admin.
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.session.user.id)
        .maybeSingle();

      router.replace(profile?.role === "super_admin" ? "/setup" : "/onboarding");
      router.refresh();
      return;
    }

    setVerificationSentTo(parsed.data.email);
  }

  if (verificationSentTo) {
    return (
      <div className="space-y-4 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FFF2EA] text-[#FF5800] dark:bg-[#FF5800]/20 dark:text-[#FFAC80]">
          <MailCheck className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold text-foreground">
            Verify your email address
          </h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            We sent a verification link to{" "}
            <span className="font-medium text-foreground">{verificationSentTo}</span>.
            Open the link to activate your account and complete onboarding.
          </p>
        </div>
        <FormAlert variant="info" className="text-left">
          The first verified account created in an empty workspace is automatically
          assigned the <strong>Super Admin</strong> role by the database trigger.
        </FormAlert>
        <div className="pt-1">
          <Link
            href="/login"
            className="text-sm font-medium text-[#FF5800] hover:underline dark:text-[#FFAC80]"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {formError && <FormAlert variant="error">{formError}</FormAlert>}

      <div className="space-y-1.5">
        <Label htmlFor="signup-name">Full name</Label>
        <Input
          id="signup-name"
          name="fullName"
          type="text"
          autoComplete="name"
          placeholder="Your full name"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          disabled={!supabaseConfigured || submitting}
          aria-invalid={Boolean(fieldErrors.fullName)}
        />
        {fieldErrors.fullName && (
          <p className="text-xs text-rose-600 dark:text-rose-400">
            {fieldErrors.fullName[0]}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="signup-email">Work email</Label>
        <Input
          id="signup-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={!supabaseConfigured || submitting}
          aria-invalid={Boolean(fieldErrors.email)}
        />
        {fieldErrors.email && (
          <p className="text-xs text-rose-600 dark:text-rose-400">
            {fieldErrors.email[0]}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="signup-password">Password</Label>
        <div className="relative">
          <Input
            id="signup-password"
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
        <Label htmlFor="signup-confirm-password">Confirm password</Label>
        <Input
          id="signup-confirm-password"
          name="confirmPassword"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Re-enter your password"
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
        {submitting ? "Creating account..." : "Create account"}
      </Button>

      <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
        Roles are assigned securely by workspace policy upon account creation.
      </p>
    </form>
  );
}
