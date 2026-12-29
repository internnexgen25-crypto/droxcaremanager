"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, MessageSquareText, Send } from "lucide-react";
import { toast } from "sonner";
import { createCommentAction } from "@/app/actions/collaboration";
import { formatIST } from "@/lib/timezone";
import { getInitials } from "@/lib/utils";
import type { Profile, Task, TaskComment } from "@/types/database";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Textarea } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";
import { EmptyState, PageHeader } from "@/components/shared/page-header";

export interface CommentFeedRow extends Omit<TaskComment, "author"> {
  author?: Pick<Profile, "id" | "full_name"> | null;
  task?: Pick<Task, "id" | "task_code" | "title"> | null;
}

export function CommentsClient({
  comments,
  tasks,
}: {
  comments: CommentFeedRow[];
  tasks: Pick<Task, "id" | "task_code" | "title">[];
}) {
  const router = useRouter();
  const [taskId, setTaskId] = React.useState(tasks[0]?.id ?? "");
  const [content, setContent] = React.useState("");
  const [commentType, setCommentType] = React.useState<
    "comment" | "progress_update" | "manager_feedback" | "employee_response"
  >("comment");
  const [submitting, setSubmitting] = React.useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!taskId) {
      toast.error("Select a task first.");
      return;
    }
    setSubmitting(true);
    const result = await createCommentAction({ taskId, content, commentType });
    setSubmitting(false);
    if (!result.ok) {
      toast.error(result.message || "Unable to post comment.");
      return;
    }
    setContent("");
    toast.success("Comment posted.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Comments & Updates"
        description="Centralized stream of task discussions, progress updates, and feedback."
      />

      <Card>
        <CardHeader>
          <CardTitle>Post an Update</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="c-task">Task</Label>
                <SelectField
                  id="c-task"
                  value={taskId}
                  onChange={(e) => setTaskId(e.target.value)}
                >
                  <option value="">Select task...</option>
                  {tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.task_code} — {t.title}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c-type">Type</Label>
                <SelectField
                  id="c-type"
                  value={commentType}
                  onChange={(e) => setCommentType(e.target.value as typeof commentType)}
                >
                  <option value="comment">Comment</option>
                  <option value="progress_update">Progress Update</option>
                  <option value="manager_feedback">Manager Feedback</option>
                  <option value="employee_response">Employee Response</option>
                </SelectField>
              </div>
            </div>
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your update..."
              required
            />
            <div className="flex justify-end">
              <Button type="submit" disabled={submitting || !taskId}>
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Post
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {comments.length === 0 ? (
        <EmptyState
          icon={<MessageSquareText className="h-5 w-5" />}
          title="No comments yet"
          description="Updates and threaded comments across tasks will appear here."
        />
      ) : (
        <div className="space-y-3">
          {comments.map((comment) => (
            <Card key={comment.id}>
              <CardContent className="flex items-start gap-3 p-4">
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="text-xs">
                    {getInitials(comment.author?.full_name)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        {comment.author?.full_name || "Team Member"}
                      </span>
                      <Badge variant="secondary" className="capitalize">
                        {comment.comment_type.replaceAll("_", " ")}
                      </Badge>
                      {comment.task && (
                        <Link
                          href={`/tasks/${comment.task.id}`}
                          className="font-mono text-[11px] text-[#FF5800] hover:underline dark:text-[#FFAC80]"
                        >
                          {comment.task.task_code}
                        </Link>
                      )}
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      {formatIST(comment.created_at)}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                    {comment.content}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
