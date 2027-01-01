import { z } from "zod";

export const projectMemberRoleSchema = z.enum(["manager", "member", "viewer"]);
export type ProjectMemberRole = z.infer<typeof projectMemberRoleSchema>;

export const projectMemberInputSchema = z.object({
  userId: z.string().uuid("Invalid employee identifier."),
  role: projectMemberRoleSchema.default("member"),
});

export type ProjectMemberInput = z.infer<typeof projectMemberInputSchema>;

export const projectFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Code must be at least 2 characters.")
    .max(20, "Code cannot exceed 20 characters.")
    .regex(/^[A-Za-z0-9_-]+$/, "Use letters, numbers, dashes, or underscores."),
  name: z.string().trim().min(2, "Project name is required.").max(120),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Select a valid hex accent color.")
    .default("#2563EB"),
  status: z
    .enum([
      "not_started",
      "planning",
      "in_progress",
      "active",
      "on_hold",
      "at_risk",
      "completed",
      "cancelled",
      "archived",
    ])
    .default("planning"),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  teamId: z.string().uuid().optional().or(z.literal("")),
  ownerId: z.string().uuid().optional().or(z.literal("")),
  departmentId: z.string().uuid().optional().or(z.literal("")),
  startDate: z.string().optional().or(z.literal("")),
  dueDate: z.string().optional().or(z.literal("")),
  members: z.array(projectMemberInputSchema).optional(),
  memberIds: z.array(z.string().uuid()).optional(),
});

export type ProjectFormInput = z.infer<typeof projectFormSchema>;

/**
 * Deduplicates and merges assigned project members with the project manager (`ownerId`),
 * preserving explicit roles while preventing duplicate `(project_id, user_id)` rows.
 */
export function normalizeProjectMembers(params: {
  members?: ProjectMemberInput[];
  memberIds?: string[];
  ownerId?: string | null;
}): ProjectMemberInput[] {
  const byUser = new Map<string, ProjectMemberRole>();

  for (const uid of params.memberIds ?? []) {
    if (uid) byUser.set(uid, "member");
  }

  for (const item of params.members ?? []) {
    if (item.userId) {
      byUser.set(item.userId, item.role);
    }
  }

  if (params.ownerId) {
    byUser.set(params.ownerId, "manager");
  }

  return Array.from(byUser.entries()).map(([userId, role]) => ({
    userId,
    role,
  }));
}
