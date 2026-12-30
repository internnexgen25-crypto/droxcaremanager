export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      key &&
      url.startsWith("http") &&
      !url.includes("your-project-ref") &&
      !key.includes("your-supabase-anon-key")
  );
}

export function isServiceRoleConfigured(): boolean {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Boolean(key && key.trim().length > 0 && !key.includes("your-supabase-service-role-key"));
}

export function isFirebaseConfigured(): boolean {
  const projectId = (process.env.FIREBASE_PROJECT_ID ?? "").trim();
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL ?? "").trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY ?? "").trim();
  return Boolean(
    projectId &&
      !projectId.includes("your-firebase-project-id") &&
      clientEmail &&
      !clientEmail.includes("xxxxx@") &&
      privateKey &&
      !privateKey.includes("YOUR_PRIVATE_KEY_HERE")
  );
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_USER &&
      process.env.SMTP_PASS &&
      process.env.SMTP_USER.trim().length > 0 &&
      process.env.SMTP_PASS.trim().length > 0
  );
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim().length > 0);
}

export function getEmailProvider(): "smtp" | "resend" | "disabled" {
  if (isSmtpConfigured()) return "smtp";
  if (isResendConfigured()) return "resend";
  return "disabled";
}

export function getSupabaseProjectRef(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const match = url.match(/^https:\/\/([a-z0-9-]+)\.supabase\.co/i);
  return match ? match[1] : null;
}

export function getAppUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return "http://localhost:3005";
}

export function getSupabasePublicEnv() {
  const clean = (v?: string) => (v ?? "").trim().replace(/^['"]|['"]$/g, "");
  return {
    url: clean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    anonKey: clean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  };
}
