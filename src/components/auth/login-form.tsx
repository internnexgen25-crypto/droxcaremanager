"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { loginSchema } from "@/lib/validation/auth";
import { getPostAuthRedirect } from "@/lib/auth/redirects";
import type { UserRole } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { FormAlert } from "@/components/auth/form-alert";

interface LoginFormProps {
  supabaseConfigured: boolean;
  nextPath?: string;
  initialError?: string;
  initialMessage?: string;
  accountDisabled?: boolean;
}

export function LoginForm({
  supabaseConfigured,
  nextPath,
  initialError,
  initialMessage,
  accountDisabled = false,
}: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(initialError ?? null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});

  async function handleSignOutDisabled() {
    const supabase = createClient();
    setSigningOut(true);
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSigningOut(false);
    router.replace("/login");
    router.refresh();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setFormError("Supabase is not configured. Complete setup before signing in.");
      return;
    }

    setSubmitting(true);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (error || !data.user) {
      setSubmitting(false);
      setFormError(error?.message || "Invalid email or password.");
      return;
    }

    // Fetch authoritative profile role from Supabase rather than trusting client state.
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", data.user.id)
      .is("deleted_at", null)
      .maybeSingle();

    if (profileError || !profile) {
      setSubmitting(false);
      setFormError(
        "Your account profile could not be loaded. Please contact a workspace administrator."
      );
      return;
    }

    if (!profile.is_active) {
      await supabase.auth.signOut();
      setSubmitting(false);
      setFormError(
        "Your account has been disabled. Please contact your workspace administrator."
      );
      return;
    }

    const destination = getPostAuthRedirect(profile.role as UserRole, nextPath);
    router.replace(destination);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {initialMessage && <FormAlert variant="success">{initialMessage}</FormAlert>}
      {formError && <FormAlert variant="error">{formError}</FormAlert>}

      {accountDisabled && (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={signingOut}
          onClick={handleSignOutDisabled}
        >
          {signingOut ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <LogOut className="h-4 w-4" aria-hidden="true" />
          )}
          Sign out of disabled session
        </Button>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="login-email">Work email</Label>
        <Input
          id="login-email"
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
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="login-password">Password</Label>
          <Link
            href="/forgot-password"
            className="text-xs font-medium text-[#FF5800] hover:underline dark:text-[#FFAC80]"
          >
            Forgot password?
          </Link>
        </div>
        <div className="relative">
          <Input
            id="login-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter your password"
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

      <Button
        type="submit"
        className="w-full"
        disabled={!supabaseConfigured || submitting}
      >
        {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {submitting ? "Signing in..." : "Sign in"}
      </Button>
    </form>
  );
}
