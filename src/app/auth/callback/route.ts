import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getPostAuthRedirect, sanitizeNextPath } from "@/lib/auth/redirects";
import type { UserRole } from "@/types/database";

const VALID_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/setup`);
  }

  const errorParam = searchParams.get("error");
  const errorDescription = searchParams.get("error_description");
  if (errorParam) {
    const loginUrl = new URL("/login", origin);
    loginUrl.searchParams.set("error", "auth_callback_failed");
    if (errorDescription) {
      loginUrl.searchParams.set("error_description", errorDescription);
    }
    return NextResponse.redirect(loginUrl);
  }

  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const typeParam = searchParams.get("type");
  const nextParam = searchParams.get("next");

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.redirect(`${origin}/setup`);
  }

  let authError: Error | null = null;
  let userId: string | null = null;

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      authError = error;
    } else {
      userId = data.user?.id ?? null;
    }
  } else if (tokenHash && typeParam && VALID_OTP_TYPES.has(typeParam as EmailOtpType)) {
    const { data, error } = await supabase.auth.verifyOtp({
      type: typeParam as EmailOtpType,
      token_hash: tokenHash,
    });
    if (error) {
      authError = error;
    } else {
      userId = data.user?.id ?? null;
    }
  } else {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  if (authError) {
    const loginUrl = new URL("/login", origin);
    loginUrl.searchParams.set("error", "auth_callback_failed");
    loginUrl.searchParams.set("error_description", authError.message);
    return NextResponse.redirect(loginUrl);
  }

  if (typeParam === "recovery" || sanitizeNextPath(nextParam, "") === "/reset-password") {
    return NextResponse.redirect(`${origin}/reset-password`);
  }

  if (userId) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", userId)
      .is("deleted_at", null)
      .maybeSingle();

    if (profile && !profile.is_active) {
      await supabase.auth.signOut();
      return NextResponse.redirect(`${origin}/login?error=account_disabled`);
    }

    if (profile) {
      // First-time Super Admin goes through company setup after email verification.
      if (profile.role === "super_admin" && sanitizeNextPath(nextParam, "") === "/onboarding") {
        return NextResponse.redirect(`${origin}/setup`);
      }
      const target = getPostAuthRedirect(profile.role as UserRole, nextParam);
      return NextResponse.redirect(`${origin}${target}`);
    }
  }

  return NextResponse.redirect(`${origin}${sanitizeNextPath(nextParam, "/dashboard")}`);
}
