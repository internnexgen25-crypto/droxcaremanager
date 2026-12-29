import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Project } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { NotesClient, type NoteRow } from "@/components/notes/notes-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Notes" };

export default async function NotesPage() {
  await requireAuthContext();
  const supabase = await createServerSupabaseClient();

  let notes: NoteRow[] = [];
  let projects: Pick<Project, "id" | "code" | "name">[] = [];

  if (supabase) {
    const [notesRes, projRes] = await Promise.all([
      supabase
        .from("notes")
        .select(
          "*, author:profiles!notes_created_by_fkey(id, full_name), project:projects(id, code, name)"
        )
        .order("is_pinned", { ascending: false })
        .order("updated_at", { ascending: false })
        .limit(150),
      supabase
        .from("projects")
        .select("id, code, name")
        .is("deleted_at", null)
        .order("name", { ascending: true }),
    ]);

    if (notesRes.data) notes = notesRes.data as unknown as NoteRow[];
    if (projRes.data) projects = projRes.data as Pick<Project, "id" | "code" | "name">[];
  }

  return (
    <PageTransition>
      <NotesClient notes={notes} projects={projects} />
    </PageTransition>
  );
}
