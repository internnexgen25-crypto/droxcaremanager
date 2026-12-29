import { getModuleByPath } from "@/lib/navigation";
import { hasMinRole } from "@/lib/utils";
import type { UserRole } from "@/types/database";

const AUTH_ONLY_PATHS = ["/login", "/signup", "/forgot-password"];

/**
 * Accepts only same-origin relative paths and rejects protocol-relative URLs
 * or auth pages to prevent open redirects and redirect loops.
 */
export function sanitizeNextPath(
  next: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!next || typeof next !== "string") return fallback;
  const trimmed = next.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  const pathOnly = trimmed.split("?")[0]?.split("#")[0] ?? "/";
  if (AUTH_ONLY_PATHS.some((p) => pathOnly === p || pathOnly.startsWith(`${p}/`))) {
    return fallback;
  }
  return trimmed;
}

/**
 * Returns the default landing route for an authenticated user role.
 */
export function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case "super_admin":
    case "admin":
    case "manager":
    case "team_lead":
    case "member":
    default:
      return "/dashboard";
  }
}

/**
 * Resolves a safe post-authentication destination, ensuring the user's role
 * meets any module minimum role requirement before redirecting there.
 */
export function getPostAuthRedirect(
  role: UserRole,
  requestedNext: string | null | undefined
): string {
  const defaultRoute = getDefaultRouteForRole(role);
  const safeNext = sanitizeNextPath(requestedNext, defaultRoute);
  const pathOnly = safeNext.split("?")[0]?.split("#")[0] ?? defaultRoute;
  const targetModule = getModuleByPath(pathOnly);

  if (targetModule?.minRole && !hasMinRole(role, targetModule.minRole)) {
    return defaultRoute;
  }

  return safeNext;
}
