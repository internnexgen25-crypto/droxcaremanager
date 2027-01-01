import { cache } from "react";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Profile, UserRole } from "@/types/database";
import { hasMinRole } from "@/lib/utils";
import { canPerform, type PermissionAction } from "@/lib/auth/permissions";

export interface AuthenticatedContext {
  userId: string;
  email: string;
  profile: Profile;
}

/**
 * Retrieves the currently authenticated user and active profile on the server.
 * Returns null if unauthenticated, unconfigured, or profile is missing/inactive.
 */
export const getSessionContext = cache(async (): Promise<AuthenticatedContext | null> => {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return null;

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return null;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*, department:departments!profiles_department_id_fkey(*)")
    .eq("id", user.id)
    .is("deleted_at", null)
    .maybeSingle();

  if (profileError || !profile) {
    return null;
  }

  return {
    userId: user.id,
    email: user.email || profile.email,
    profile: profile as Profile,
  };
});

/**
 * Ensures the request has an authenticated, active user profile.
 * Redirects to /setup when Supabase isn't configured or /login when unauthenticated.
 */
export async function requireAuthContext(options?: {
  minRole?: UserRole;
  permission?: PermissionAction;
}): Promise<AuthenticatedContext> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    redirect("/setup");
  }

  const ctx = await getSessionContext();
  if (!ctx) {
    redirect("/login");
  }

  if (!ctx.profile.is_active) {
    redirect("/login?error=account_disabled");
  }

  if (options?.minRole && !hasMinRole(ctx.profile.role, options.minRole)) {
    redirect("/workspace?error=forbidden");
  }

  if (options?.permission && !canPerform(ctx.profile.role, options.permission)) {
    redirect("/workspace?error=forbidden");
  }

  return ctx;
}
