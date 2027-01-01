"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { FormAlert } from "@/components/auth/form-alert";

interface LoginFormProps {
  supabaseConfigured: boolean;
  firebaseConfigured: boolean;
  nextPath?: string;
  initialError?: string;
  initialMessage?: string;
  accountDisabled?: boolean;
}

export function LoginForm({
  supabaseConfigured,
  firebaseConfigured,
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

    const trimmedId = email.trim();
    const errs: Record<string, string[]> = {};
    if (trimmedId.length < 2) {
      errs.email = ["Enter your work email or Firebase ID."];
    }
    if (!password) {
      errs.password = ["Enter your password."];
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    if (!supabaseConfigured) {
      setFormError("Supabase is not configured. Complete setup before signing in.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/firestore-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmedId,
          password,
          next: nextPath,
        }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        message?: string;
        redirectTo?: string;
        fieldErrors?: Record<string, string[]>;
      };

      if (!response.ok || !payload.ok) {
        setSubmitting(false);
        setFormError(payload.message || "Invalid credentials.");
        if (payload.fieldErrors) {
          setFieldErrors(payload.fieldErrors);
        }
        return;
      }

      router.replace(payload.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setSubmitting(false);
      setFormError("Unable to reach authentication server. Please try again.");
    }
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
        <Label htmlFor="login-email">Work email or Firebase ID</Label>
        <Input
          id="login-email"
          name="email"
          type="text"
          autoComplete="username"
          placeholder="you@company.com or Firebase ID"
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
        <Label htmlFor="login-password">Password</Label>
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

      <p className="text-center text-[11px] text-muted-foreground">
        {firebaseConfigured
          ? "Connected to HR Firebase Firestore & Portal Database."
          : "Sign in with your portal credentials created by an Admin."}
      </p>
    </form>
  );
}
