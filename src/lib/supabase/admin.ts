import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicEnv, isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/env";

export function createAdminSupabaseClient() {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return null;
  }
  const { url } = getSupabasePublicEnv();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "")
    .trim()
    .replace(/^['"]|['"]$/g, "");

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
