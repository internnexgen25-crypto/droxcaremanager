import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicEnv, isSupabaseConfigured } from "@/lib/env";

const PUBLIC_PATHS = [
  "/",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
  "/api/auth/firestore-login",
  "/setup",
  "/api/health",
  "/api/cron/reminders",
];

type CookieToSet = {
  name: string;
  value: string;
  options: CookieOptions;
};

export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!isSupabaseConfigured()) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });
  const { url, anonKey } = getSupabasePublicEnv();

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = user ? "/workspace" : "/login";
    return NextResponse.redirect(redirectUrl);
  }

  const isPublic = PUBLIC_PATHS.some((p) =>
    p === "/" ? pathname === "/" : pathname === p || pathname.startsWith(`${p}/`)
  );

  if (!user && !isPublic) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    if (pathname !== "/") {
      redirectUrl.searchParams.set("next", pathname);
    }
    return NextResponse.redirect(redirectUrl);
  }

  const allowDisabledLogin =
    pathname === "/login" && request.nextUrl.searchParams.get("error") === "account_disabled";

  if (
    user &&
    !allowDisabledLogin &&
    (pathname === "/login" || pathname === "/signup" || pathname === "/forgot-password")
  ) {
    const { data: activeProfile } = await supabase
      .from("profiles")
      .select("id, is_active")
      .eq("id", user.id)
      .is("deleted_at", null)
      .maybeSingle();

    if (activeProfile?.is_active) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/workspace";
      return NextResponse.redirect(redirectUrl);
    }
  }

  return supabaseResponse;
}
