"use server";

import crypto from "node:crypto";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { sendNotificationEmail } from "@/lib/email";
import { getEmailProvider } from "@/lib/env";
import {
  forgotPasswordSchema,
  otpResetPasswordSchema,
  type ForgotPasswordInput,
  type OtpResetPasswordInput,
} from "@/lib/validation/auth";
import type { ActionResult } from "@/app/actions/auth";

const OTP_TTL_MINUTES = 10;
const OTP_COOLDOWN_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;

function hashOtp(email: string, otp: string): string {
  const secret =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.CRON_SECRET ||
    "droxcare-otp-fallback-secret";
  return crypto
    .createHmac("sha256", secret)
    .update(`${email.trim().toLowerCase()}:${otp.trim()}`)
    .digest("hex");
}

function safeHashEqual(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex, "hex");
  const b = Buffer.from(bHex, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Step 1: Generates a 6-digit OTP, stores its HMAC-SHA256 digest in `password_reset_otps`,
 * and dispatches it via Droxcare's own SMTP/Resend email service (not Supabase emails).
 */
export async function requestPasswordResetOtpAction(
  input: ForgotPasswordInput
): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Enter a valid work email address.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return {
      ok: false,
      message: "Server admin configuration (SUPABASE_SERVICE_ROLE_KEY) is required for OTP recovery.",
    };
  }

  if (getEmailProvider() === "disabled") {
    return {
      ok: false,
      message: "Email service (SMTP / Resend) is not configured in server environment.",
    };
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();

  // Check active user profile
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id, full_name, email, is_active")
    .ilike("email", normalizedEmail)
    .is("deleted_at", null)
    .maybeSingle();

  if (profileError) {
    return {
      ok: false,
      message: `Database admin authentication failed (${profileError.message}). Check SUPABASE_SERVICE_ROLE_KEY.`,
    };
  }

  // Preserve anti-enumeration: return generic success if account doesn't exist or is inactive
  if (!profile || !profile.is_active) {
    return {
      ok: true,
      message: `If an active account exists for ${normalizedEmail}, a 6-digit verification code has been sent.`,
    };
  }

  // Enforce 60-second cooldown between OTP requests for the same email
  const { data: recentOtp } = await admin
    .from("password_reset_otps")
    .select("id, created_at, consumed_at")
    .eq("user_id", profile.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (recentOtp && !recentOtp.consumed_at) {
    const elapsedSec = Math.floor(
      (Date.now() - new Date(recentOtp.created_at).getTime()) / 1000
    );
    if (elapsedSec < OTP_COOLDOWN_SECONDS) {
      return {
        ok: false,
        message: `Please wait ${OTP_COOLDOWN_SECONDS - elapsedSec}s before requesting a new OTP.`,
      };
    }
  }

  // Invalidate any prior unconsumed OTPs for this user
  const nowIso = new Date().toISOString();
  await admin
    .from("password_reset_otps")
    .update({ consumed_at: nowIso })
    .eq("user_id", profile.id)
    .is("consumed_at", null);

  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashOtp(normalizedEmail, otp);
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60_000).toISOString();

  const { error: insertError } = await admin.from("password_reset_otps").insert({
    user_id: profile.id,
    email: normalizedEmail,
    otp_hash: otpHash,
    attempts: 0,
    expires_at: expiresAt,
  });

  if (insertError) {
    return {
      ok: false,
      message: `Unable to create verification code (${insertError.message}).`,
    };
  }

  const mailRes = await sendNotificationEmail({
    to: profile.email,
    subject: `${otp} is your Droxcare Manager Portal password reset code`,
    eyebrow: "ACCOUNT RECOVERY OTP",
    title: "Password Reset Verification Code",
    message: `Hi ${profile.full_name}, use the 6-digit one-time verification code below to reset your Droxcare Manager Portal password. This code expires in ${OTP_TTL_MINUTES} minutes.`,
    otpCode: otp,
    meta: [
      { label: "Account Email", value: profile.email },
      { label: "Expires In", value: `${OTP_TTL_MINUTES} Minutes` },
      { label: "Security", value: "Single-use HMAC-verified OTP" },
    ],
    ctaLabel: "Open Forgot Password Page",
    actionPath: "/forgot-password",
  });

  if (!mailRes.sent) {
    return {
      ok: false,
      message: mailRes.error || "Unable to deliver OTP email. Check SMTP configuration.",
    };
  }

  return {
    ok: true,
    message: `Sent a 6-digit verification code to ${normalizedEmail} via Droxcare Mail.`,
  };
}

/**
 * Step 2: Verifies the 6-digit OTP against the stored HMAC digest, enforces max attempts
 * & expiry, atomically consumes the OTP, and updates the user's Supabase Auth password.
 */
export async function verifyOtpAndResetPasswordAction(
  input: OtpResetPasswordInput
): Promise<ActionResult> {
  const parsed = otpResetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check your verification code and password fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return {
      ok: false,
      message: "Server admin configuration is missing.",
    };
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();

  const { data: otpRow, error: otpLookupError } = await admin
    .from("password_reset_otps")
    .select("id, user_id, email, otp_hash, attempts, expires_at, consumed_at")
    .ilike("email", normalizedEmail)
    .is("consumed_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (otpLookupError) {
    return {
      ok: false,
      message: `Database admin lookup failed (${otpLookupError.message}). Check SUPABASE_SERVICE_ROLE_KEY.`,
    };
  }

  if (!otpRow) {
    return {
      ok: false,
      message: "No active verification code found. Please request a new OTP.",
    };
  }

  if (new Date(otpRow.expires_at).getTime() < Date.now()) {
    await admin
      .from("password_reset_otps")
      .update({ consumed_at: new Date().toISOString() })
      .eq("id", otpRow.id);
    return {
      ok: false,
      message: "This verification code has expired. Request a new OTP.",
    };
  }

  if (otpRow.attempts >= OTP_MAX_ATTEMPTS) {
    await admin
      .from("password_reset_otps")
      .update({ consumed_at: new Date().toISOString() })
      .eq("id", otpRow.id);
    return {
      ok: false,
      message: "Too many incorrect attempts. Please request a fresh OTP.",
    };
  }

  const candidateHash = hashOtp(normalizedEmail, parsed.data.otp);
  if (!safeHashEqual(candidateHash, otpRow.otp_hash)) {
    const nextAttempts = otpRow.attempts + 1;
    await admin
      .from("password_reset_otps")
      .update({
        attempts: nextAttempts,
        ...(nextAttempts >= OTP_MAX_ATTEMPTS ? { consumed_at: new Date().toISOString() } : {}),
      })
      .eq("id", otpRow.id);

    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts);
    return {
      ok: false,
      message:
        remaining > 0
          ? `Incorrect verification code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
          : "Too many incorrect attempts. Request a new OTP.",
    };
  }

  // Atomically mark OTP consumed before updating credentials
  const { data: consumedRow, error: consumeError } = await admin
    .from("password_reset_otps")
    .update({ consumed_at: new Date().toISOString() })
    .eq("id", otpRow.id)
    .is("consumed_at", null)
    .select("id")
    .maybeSingle();

  if (consumeError || !consumedRow) {
    return {
      ok: false,
      message: "Verification code has already been used. Request a new OTP.",
    };
  }

  const { error: authUpdateError } = await admin.auth.admin.updateUserById(
    otpRow.user_id,
    { password: parsed.data.password }
  );

  if (authUpdateError) {
    return {
      ok: false,
      message: authUpdateError.message || "Failed to update password.",
    };
  }

  await admin.from("audit_logs").insert({
    actor_id: otpRow.user_id,
    entity_type: "profile",
    entity_id: otpRow.user_id,
    action: "password_reset_via_otp",
    details: { email: normalizedEmail, method: "droxcare_smtp_otp" },
  });

  // Notify user that their password was updated
  await sendNotificationEmail({
    to: normalizedEmail,
    subject: "Security Alert: Your Droxcare Manager Portal password was reset",
    eyebrow: "SECURITY CONFIRMATION",
    title: "Password Successfully Updated",
    message:
      "Your Droxcare Manager Portal password was just changed using a verified 6-digit email OTP. If you did not perform this change, contact your Super Admin immediately.",
    meta: [
      { label: "Account", value: normalizedEmail },
      { label: "Verification Method", value: "6-Digit Email OTP" },
    ],
    ctaLabel: "Sign In Now",
    actionPath: "/login",
  });

  return {
    ok: true,
    message: "Your password has been reset successfully. You can now sign in.",
  };
}
