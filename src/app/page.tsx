import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";
import { getSessionContext } from "@/lib/auth/session";
import { LandingHero } from "@/components/landing/landing-hero";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configured = isSupabaseConfigured();

  if (configured) {
    const ctx = await getSessionContext();
    if (ctx) {
      redirect("/dashboard");
    }
  }

  return <LandingHero configured={configured} />;
}
