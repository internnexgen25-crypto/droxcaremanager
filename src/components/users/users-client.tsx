"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Building2, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  createDepartmentAction,
  toggleUserActiveAction,
  updateUserDepartmentAction,
  updateUserRoleAction,
} from "@/app/actions/admin";
import { getAssignableRoles } from "@/lib/auth/permissions";
import { cn, getInitials, ROLE_META } from "@/lib/utils";
import type { Department, Profile, UserRole } from "@/types/database";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/shared/page-header";

export function UsersClient({
  users,
  departments,
  actorId,
  actorRole,
}: {
  users: Profile[];
  departments: Department[];
  actorId: string;
  actorRole: UserRole;
}) {
  const router = useRouter();
  const [deptName, setDeptName] = React.useState("");
  const [deptDesc, setDeptDesc] = React.useState("");
  const [creatingDept, setCreatingDept] = React.useState(false);
  const [busyUserId, setBusyUserId] = React.useState<string | null>(null);

  const assignableRoles = getAssignableRoles(actorRole);

  async function handleRoleChange(targetId: string, nextRole: UserRole) {
    setBusyUserId(targetId);
    const result = await updateUserRoleAction(targetId, nextRole);
    setBusyUserId(null);
    if (!result.ok) {
      toast.error(result.message || "Unable to change role.");
      return;
    }
    toast.success("Role updated.");
    router.refresh();
  }

  async function handleDepartmentChange(targetId: string, deptId: string) {
    setBusyUserId(targetId);
    const result = await updateUserDepartmentAction(targetId, deptId || null);
    setBusyUserId(null);
    if (!result.ok) {
      toast.error(result.message || "Unable to change department.");
      return;
    }
    toast.success("Department updated.");
    router.refresh();
  }

  async function handleToggleActive(targetId: string, active: boolean) {
    setBusyUserId(targetId);
    const result = await toggleUserActiveAction(targetId, active);
    setBusyUserId(null);
    if (!result.ok) {
      toast.error(result.message || "Unable to update account status.");
      return;
    }
    toast.success(active ? "Account activated." : "Account deactivated.");
    router.refresh();
  }

  async function handleCreateDept(event: React.FormEvent) {
    event.preventDefault();
    setCreatingDept(true);
    const result = await createDepartmentAction(deptName, deptDesc);
    setCreatingDept(false);
    if (!result.ok) {
      toast.error(result.message || "Unable to create department.");
      return;
    }
    setDeptName("");
    setDeptDesc("");
    toast.success("Department created.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management"
        description="3-tier Role-Based Access Control: Super Admin, Admin, and Employee — plus departments and account status."
      />

      <Card>
        <CardHeader>
          <CardTitle>Team Accounts ({users.length})</CardTitle>
          <CardDescription>
            Privilege escalation is blocked server-side and audited in{" "}
            <code className="font-mono">audit_logs</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                  <th className="px-5 py-3">User</th>
                  <th className="px-3 py-3">Role</th>
                  <th className="px-3 py-3">Department</th>
                  <th className="px-3 py-3 text-right">Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {users.map((user) => {
                  const isSelf = user.id === actorId;
                  const canEditTarget =
                    !isSelf &&
                    (actorRole === "super_admin" || user.role !== "super_admin");
                  const roleMeta = ROLE_META[user.role];

                  return (
                    <tr key={user.id}>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            <AvatarFallback className="text-xs">
                              {getInitials(user.full_name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">
                              {user.full_name}{" "}
                              {isSelf && (
                                <Badge variant="outline" className="ml-1 text-[10px]">
                                  You
                                </Badge>
                              )}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {user.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        {canEditTarget && assignableRoles.length > 0 ? (
                          <SelectField
                            value={user.role}
                            disabled={busyUserId === user.id}
                            onChange={(e) =>
                              void handleRoleChange(user.id, e.target.value as UserRole)
                            }
                            className="h-8 w-36 text-xs"
                          >
                            {assignableRoles.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_META[r].label}
                              </option>
                            ))}
                          </SelectField>
                        ) : (
                          <span
                            className={cn(
                              "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                              roleMeta.badgeClass
                            )}
                          >
                            {roleMeta.label}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3.5">
                        <SelectField
                          value={user.department_id || ""}
                          disabled={busyUserId === user.id}
                          onChange={(e) =>
                            void handleDepartmentChange(user.id, e.target.value)
                          }
                          className="h-8 w-44 text-xs"
                        >
                          <option value="">No department</option>
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </SelectField>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Switch
                          checked={user.is_active}
                          disabled={isSelf || !canEditTarget || busyUserId === user.id}
                          onCheckedChange={(checked) =>
                            void handleToggleActive(user.id, checked)
                          }
                          aria-label={`Toggle active status for ${user.full_name}`}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#FF5800]" />
            Departments ({departments.length})
          </CardTitle>
          <CardDescription>Create organizational departments for reporting and routing.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleCreateDept} className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="dept-name">Name</Label>
              <Input
                id="dept-name"
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                placeholder="Customer Success"
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dept-desc">Description</Label>
              <Input
                id="dept-desc"
                value={deptDesc}
                onChange={(e) => setDeptDesc(e.target.value)}
                placeholder="Onboarding and retention"
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={creatingDept} className="w-full sm:w-auto">
                {creatingDept ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Add Department
              </Button>
            </div>
          </form>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {departments.map((d) => (
              <div
                key={d.id}
                className="rounded-lg border border-border/80 px-3.5 py-2.5"
              >
                <p className="text-sm font-medium text-foreground">{d.name}</p>
                {d.description && (
                  <p className="mt-0.5 text-xs text-muted-foreground">{d.description}</p>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
