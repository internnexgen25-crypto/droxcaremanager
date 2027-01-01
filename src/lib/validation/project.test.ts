import { describe, expect, it } from "vitest";
import { normalizeProjectMembers, projectFormSchema } from "@/lib/validation/project";
import { computeProjectPrediction } from "@/lib/project-intelligence";

describe("projectFormSchema & normalizeProjectMembers", () => {
  it("validates a complete project creation payload with assigned members", () => {
    const parsed = projectFormSchema.safeParse({
      code: "prj-201",
      name: "Clinic Onboarding Portal",
      description: "Full portal launch across 12 clinics.",
      color: "#2563EB",
      status: "planning",
      priority: "high",
      ownerId: "06f18323-bade-40c9-afe1-fcbf2cf811b7",
      startDate: "2027-01-01",
      dueDate: "2027-01-20",
      members: [
        { userId: "eec42b13-de2e-4e92-bb0c-fca3e4e42eb3", role: "member" },
      ],
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects invalid project codes and short names", () => {
    const parsed = projectFormSchema.safeParse({
      code: "x",
      name: "A",
    });

    expect(parsed.success).toBe(false);
  });

  it("deduplicates members and promotes ownerId to manager", () => {
    const ownerId = "06f18323-bade-40c9-afe1-fcbf2cf811b7";
    const empId = "eec42b13-de2e-4e92-bb0c-fca3e4e42eb3";

    const result = normalizeProjectMembers({
      memberIds: [empId, ownerId],
      members: [
        { userId: empId, role: "viewer" },
        { userId: ownerId, role: "member" },
      ],
      ownerId,
    });

    expect(result).toHaveLength(2);
    expect(result.find((m) => m.userId === ownerId)?.role).toBe("manager");
    expect(result.find((m) => m.userId === empId)?.role).toBe("viewer");
  });
});

describe("computeProjectPrediction", () => {
  it("reports 100% completed when all non-cancelled tasks are completed", () => {
    const pred = computeProjectPrediction({
      tasks: [
        {
          status: "completed",
          created_at: "2026-12-20T09:00:00Z",
          completed_at: "2026-12-24T17:00:00Z",
        },
        {
          status: "completed",
          created_at: "2026-12-21T09:00:00Z",
          completed_at: "2026-12-28T17:00:00Z",
        },
      ],
      startDate: "2026-12-20",
      dueDate: "2026-12-30",
      actualCompletedAt: "2026-12-28T17:00:00Z",
    });

    expect(pred.completionPercent).toBe(100);
    expect(pred.completedTasks).toBe(2);
    expect(pred.pendingTasks).toBe(0);
    expect(pred.inProgressTasks).toBe(0);
    expect(pred.scheduleHealth).toBe("completed");
  });
});
