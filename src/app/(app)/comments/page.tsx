import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Task } from "@/types/database";
import { PageTransition } from "@/components/motion/motion-primitives";
import { CommentsClient, type CommentFeedRow } from "@/components/comments/comments-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Comments" };

export default async function CommentsPage() {
  await requireAuthContext();
  const supabase = await createServerSupabaseClient();

  let comments: CommentFeedRow[] = [];
  let tasks: Pick<Task, "id" | "task_code" | "title">[] = [];

  if (supabase) {
    const [commentsRes, tasksRes] = await Promise.all([
      supabase
        .from("task_comments")
        .select(
          "*, author:profiles!task_comments_author_id_fkey(id, full_name), task:tasks(id, task_code, title)"
        )
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("tasks")
        .select("id, task_code, title")
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .limit(150),
    ]);

    if (commentsRes.data) comments = commentsRes.data as unknown as CommentFeedRow[];
    if (tasksRes.data) tasks = tasksRes.data as Pick<Task, "id" | "task_code" | "title">[];
  }

  return (
    <PageTransition>
      <CommentsClient comments={comments} tasks={tasks} />
    </PageTransition>
  );
}
