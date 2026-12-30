"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MailCheck,
  RefreshCw,
} from "lucide-react";
import {
  requestPasswordResetOtpAction,
  verifyOtpAndResetPasswordAction,
} from "@/app/actions/password-reset";
import {
  forgotPasswordSchema,
  otpResetPasswordSchema,
} from "@/lib/validation/auth";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { FormAlert } from "@/components/auth/form-alert";

export function ForgotPasswordForm({
  supabaseConfigured,
  otpMailConfigured = true,
}: {
  supabaseConfigured: boolean;
  otpMailConfigured?: boolean;
}) {
  const [step, setStep] = React.useState<"email" | "otp" | "done">("email");
  const [email, setEmail] = React.useState("");
  const [otp, setOtp] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);

  const [submitting, setSubmitting] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [cooldown, setCooldown] = React.useState(0);
  const [infoMsg, setInfoMsg] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => {
      setCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  async function handleSendOtp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setInfoMsg(null);
    setFieldErrors({});

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    setSubmitting(true);
    const res = await requestPasswordResetOtpAction({ email: parsed.data.email });
    setSubmitting(false);

    if (!res.ok) {
      setFormError(res.message || "Unable to send OTP right now.");
      return;
    }

    setInfoMsg(res.message || `Verification code sent to ${parsed.data.email}.`);
    setCooldown(60);
    setStep("otp");
  }

  async function handleResendOtp() {
    if (cooldown > 0 || resending) return;
    setFormError(null);
    setInfoMsg(null);
    setResending(true);
    const res = await requestPasswordResetOtpAction({ email });
    setResending(false);

    if (!res.ok) {
      setFormError(res.message || "Unable to resend OTP.");
      return;
    }
    setInfoMsg("A fresh 6-digit verification code has been sent to your email.");
    setCooldown(60);
  }

  async function handleVerifyAndReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setInfoMsg(null);
    setFieldErrors({});

    const parsed = otpResetPasswordSchema.safeParse({
      email,
      otp,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    setSubmitting(true);
    const res = await verifyOtpAndResetPasswordAction(parsed.data);
    setSubmitting(false);

    if (!res.ok) {
      setFormError(res.message || "Unable to verify OTP and update password.");
      return;
    }

    setStep("done");
  }

  if (step === "done") {
    return (
      <div className="space-y-4 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold text-foreground">
            Password Reset Complete
          </h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Your password for{" "}
            <span className="font-medium text-foreground">{email}</span> has been
            updated. You can now sign in immediately.
          </p>
        </div>
        <Button asChild className="w-full">
          <Link href="/login">Sign in with new password</Link>
        </Button>
      </div>
    );
  }

  if (step === "otp") {
    return (
      <form onSubmit={handleVerifyAndReset} noValidate className="space-y-4">
        {formError && <FormAlert variant="error">{formError}</FormAlert>}
        {infoMsg && (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
            <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{infoMsg}</span>
          </div>
        )}

        <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs">
          <span className="truncate font-medium text-foreground">{email}</span>
          <button
            type="button"
            onClick={() => {
              setStep("email");
              setOtp("");
              setFormError(null);
              setInfoMsg(null);
            }}
            className="inline-flex items-center gap-1 font-medium text-[#FF5800] hover:underline dark:text-[#FFAC80]"
          >
            <ArrowLeft className="h-3 w-3" />
            Change email
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="otp-code">6-Digit OTP Code</Label>
            <button
              type="button"
              onClick={handleResendOtp}
              disabled={cooldown > 0 || resending}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF5800] disabled:opacity-50 hover:underline dark:text-[#FFAC80]"
            >
              <RefreshCw className={`h-3 w-3 ${resending ? "animate-spin" : ""}`} />
              {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend OTP"}
            </button>
          </div>
          <Input
            id="otp-code"
            name="otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
            disabled={submitting}
            className="text-center font-mono text-lg font-bold tracking-[0.45em]"
            aria-invalid={Boolean(fieldErrors.otp)}
          />
          {fieldErrors.otp && (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              {fieldErrors.otp[0]}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="otp-new-password">New password</Label>
          <div className="relative">
            <Input
              id="otp-new-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              className="pr-10"
              aria-invalid={Boolean(fieldErrors.password)}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {fieldErrors.password && (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              {fieldErrors.password[0]}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="otp-confirm-password">Confirm new password</Label>
          <Input
            id="otp-confirm-password"
            name="confirmPassword"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Re-enter your new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.confirmPassword)}
          />
          {fieldErrors.confirmPassword && (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              {fieldErrors.confirmPassword[0]}
            </p>
          )}
        </div>

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <KeyRound className="h-4 w-4" aria-hidden="true" />
          )}
          {submitting ? "Verifying & resetting..." : "Verify OTP & Reset Password"}
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={handleSendOtp} noValidate className="space-y-4">
      {!otpMailConfigured && supabaseConfigured && (
        <FormAlert variant="error">
          Server SMTP / Service Role email delivery is not configured yet. Set{" "}
          <code>SMTP_USER</code>, <code>SMTP_PASS</code>, and{" "}
          <code>SUPABASE_SERVICE_ROLE_KEY</code> in environment variables.
        </FormAlert>
      )}
      {formError && <FormAlert variant="error">{formError}</FormAlert>}

      <div className="space-y-1.5">
        <Label htmlFor="forgot-email">Work email</Label>
        <Input
          id="forgot-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@droxcare.app"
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

      <Button
        type="submit"
        className="w-full"
        disabled={!supabaseConfigured || !otpMailConfigured || submitting}
      >
        {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {submitting ? "Sending OTP via Droxcare Mail..." : "Send 6-Digit OTP"}
      </Button>
    </form>
  );
}
