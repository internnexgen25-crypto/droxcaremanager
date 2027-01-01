import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isFirebaseConfigured } from "@/lib/env";
import type { Department, Profile } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { UsersClient } from "@/components/users/users-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Employee & User Management" };

export default async function UsersPage() {
  const ctx = await requireAuthContext({ minRole: "admin" });
  const supabase = await createServerSupabaseClient();

  let users: Profile[] = [];
  let departments: Department[] = [];

  if (supabase) {
    const [usersRes, deptRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("*")
        .is("deleted_at", null)
        .order("full_name", { ascending: true }),
      supabase
        .from("departments")
        .select("*")
        .is("deleted_at", null)
        .order("name", { ascending: true }),
    ]);

    if (usersRes.data) users = usersRes.data as Profile[];
    if (deptRes.data) departments = deptRes.data as Department[];
  }

  return (
    <PageTransition>
      <UsersClient
        users={users}
        departments={departments}
        actorId={ctx.userId}
        actorRole={ctx.profile.role}
        firebaseConfigured={isFirebaseConfigured()}
      />
    </PageTransition>
  );
}
