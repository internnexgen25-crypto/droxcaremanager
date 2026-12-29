"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Loader2, Pin, Plus } from "lucide-react";
import { toast } from "sonner";
import { createNoteAction, toggleNotePinAction } from "@/app/actions/collaboration";
import { formatIST } from "@/lib/timezone";
import { cn } from "@/lib/utils";
import type { Note, Profile, Project } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";
import { EmptyState, PageHeader } from "@/components/shared/page-header";

export interface NoteRow extends Omit<Note, "author" | "project"> {
  author?: Pick<Profile, "id" | "full_name"> | null;
  project?: Pick<Project, "id" | "code" | "name"> | null;
}

export function NotesClient({
  notes,
  projects,
}: {
  notes: NoteRow[];
  projects: Pick<Project, "id" | "code" | "name">[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [content, setContent] = React.useState("");
  const [category, setCategory] = React.useState("General");
  const [visibility, setVisibility] = React.useState<"team" | "private">("team");
  const [projectId, setProjectId] = React.useState("");
  const [tagsText, setTagsText] = React.useState("");
  const [query, setQuery] = React.useState("");

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [notes, query]);

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    const tags = tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const result = await createNoteAction({
      title,
      content,
      category,
      tags,
      visibility,
      projectId,
      isPinned: false,
    });
    setSubmitting(false);
    if (!result.ok) {
      toast.error(result.message || "Unable to create note.");
      return;
    }
    toast.success("Note saved.");
    setTitle("");
    setContent("");
    setTagsText("");
    setProjectId("");
    setOpen(false);
    router.refresh();
  }

  async function handleTogglePin(note: NoteRow) {
    const result = await toggleNotePinAction(note.id, !note.is_pinned);
    if (!result.ok) {
      toast.error(result.message || "Unable to update pin.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notes & Knowledge Base"
        description="Persistent SOPs, meeting briefs, and private notes."
        actions={
          <div className="flex items-center gap-2">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search notes..."
              className="w-48 sm:w-56"
            />
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4" />
                  New Note
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create Note</DialogTitle>
                  <DialogDescription>
                    Keep shared documentation or private reference notes.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleCreate} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="note-title">Title</Label>
                    <Input
                      id="note-title"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="note-cat">Category</Label>
                      <Input
                        id="note-cat"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="note-vis">Visibility</Label>
                      <SelectField
                        id="note-vis"
                        value={visibility}
                        onChange={(e) => setVisibility(e.target.value as "team" | "private")}
                      >
                        <option value="team">Team</option>
                        <option value="private">Private</option>
                      </SelectField>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="note-proj">Project (optional)</Label>
                      <SelectField
                        id="note-proj"
                        value={projectId}
                        onChange={(e) => setProjectId(e.target.value)}
                      >
                        <option value="">None</option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} — {p.name}
                          </option>
                        ))}
                      </SelectField>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="note-tags">Tags (comma separated)</Label>
                      <Input
                        id="note-tags"
                        value={tagsText}
                        onChange={(e) => setTagsText(e.target.value)}
                        placeholder="sop, q1, ops"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="note-content">Content</Label>
                    <Textarea
                      id="note-content"
                      className="min-h-[140px]"
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      required
                    />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={submitting}>
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      Save Note
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        }
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="No notes found"
          description="Create your first team SOP, meeting brief, or private note."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((note) => (
            <Card key={note.id} className="flex flex-col">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary">{note.category}</Badge>
                    <Badge variant={note.visibility === "private" ? "warning" : "outline"} className="capitalize">
                      {note.visibility}
                    </Badge>
                  </div>
                  <button
                    type="button"
                    aria-label={note.is_pinned ? "Unpin note" : "Pin note"}
                    onClick={() => void handleTogglePin(note)}
                    className={cn(
                      "rounded p-1 transition-colors hover:bg-muted",
                      note.is_pinned ? "text-[#FF5800]" : "text-muted-foreground"
                    )}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>
                </div>
                <CardTitle className="pt-1">{note.title}</CardTitle>
                <CardDescription>
                  {note.author?.full_name || "Team member"} · {formatIST(note.updated_at)}
                </CardDescription>
              </CardHeader>
              <CardContent className="mt-auto space-y-3">
                <p className="line-clamp-5 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                  {note.content}
                </p>
                {note.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {note.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
