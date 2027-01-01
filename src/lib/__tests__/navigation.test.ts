import { describe, expect, it } from "vitest";
import {
  APP_MODULES,
  WORKSPACE_SECTIONS,
  getModuleByPath,
  getWorkspaceSectionsForRole,
} from "@/lib/navigation";
import {
  getDefaultRouteForRole,
  getPostAuthRedirect,
  sanitizeNextPath,
} from "@/lib/auth/redirects";

describe("simplified 4-section workspace navigation and redirects", () => {
  it("defines exactly four main workspace sections with consolidated subsections", () => {
    expect(WORKSPACE_SECTIONS).toHaveLength(4);
    expect(WORKSPACE_SECTIONS.map((s) => s.title)).toEqual([
      "Task Management",
      "Projects & Operations",
      "People & Communication",
      "Reports & Administration",
    ]);
    expect(WORKSPACE_SECTIONS.map((s) => s.icon)).toEqual([
      "ClipboardList",
      "Briefcase",
      "Users",
      "BarChart3",
    ]);

    const taskItems = WORKSPACE_SECTIONS[0].items.map((i) => ({
      label: i.label,
      href: i.href,
    }));
    expect(taskItems).toEqual([
      { label: "All Tasks", href: "/tasks" },
      { label: "Kanban Board", href: "/kanban" },
      { label: "Calendar & Deadlines", href: "/calendar" },
    ]);

    const allLabels = APP_MODULES.map((m) => m.label);
    expect(allLabels).not.toContain("Dashboard");
    expect(allLabels).not.toContain("Assigned by Me");
    expect(allLabels).not.toContain("Assigned to Me");
    expect(allLabels).not.toContain("Deadlines");
  });

  it("enforces RBAC filtering for admin subsections while keeping all four sections", () => {
    const memberSections = getWorkspaceSectionsForRole("member");
    expect(memberSections).toHaveLength(4);
    const memberAdminItems = memberSections[3].items.map((i) => i.href);
    expect(memberAdminItems).toEqual(["/reports", "/settings"]);

    const adminSections = getWorkspaceSectionsForRole("admin");
    expect(adminSections[3].items.map((i) => i.href)).toEqual([
      "/reports",
      "/users",
      "/audit-logs",
      "/settings",
    ]);
  });

  it("maps legacy /deadlines path cleanly to Calendar & Deadlines metadata", () => {
    const mod = getModuleByPath("/deadlines");
    expect(mod?.href).toBe("/calendar");
    expect(mod?.label).toBe("Calendar & Deadlines");
  });

  it("defaults authentication redirects to /workspace and blocks unauthorized admin redirects", () => {
    expect(getDefaultRouteForRole("member")).toBe("/workspace");
    expect(getDefaultRouteForRole("admin")).toBe("/workspace");
    expect(sanitizeNextPath(undefined)).toBe("/workspace");
    expect(getPostAuthRedirect("member", "/users")).toBe("/workspace");
    expect(getPostAuthRedirect("admin", "/users")).toBe("/users");
  });
});
