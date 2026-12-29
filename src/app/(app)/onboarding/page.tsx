import type { Metadata } from "next";
import { UserCheck } from "lucide-react";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Department } from "@/types/database";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageTransition } from "@/components/motion/motion-primitives";
import { OnboardingForm } from "@/components/auth/onboarding-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Profile Onboarding",
};

export default async function OnboardingPage() {
  const ctx = await requireAuthContext();
  const supabase = await createServerSupabaseClient();

  let departments: Pick<Department, "id" | "name">[] = [];
  if (supabase) {
    const { data } = await supabase
      .from("departments")
      .select("id, name")
      .is("deleted_at", null)
      .order("name", { ascending: true });

    if (data) {
      departments = data as Pick<Department, "id" | "name">[];
    }
  }

  return (
    <PageTransition className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-1">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FFF2EA] text-[#FF5800] dark:bg-[#FF5800]/20 dark:text-[#FFAC80]">
            <UserCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Complete your profile
          </h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Confirm your role details, department, timezone, and weekly working
          capacity so task deadlines and workload metrics stay accurate.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Team Member Details</CardTitle>
          <CardDescription>
            Signed in as <span className="font-medium text-foreground">{ctx.email}</span>.
            You can update these settings anytime later.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OnboardingForm profile={ctx.profile} departments={departments} />
        </CardContent>
      </Card>
    </PageTransition>
  );
}
