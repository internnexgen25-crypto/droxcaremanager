"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  createDepartmentAction,
  createEmployeeAccountAction,
  resetEmployeeLocalPasswordAction,
  syncFirebaseEmployeesAction,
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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";
import { Switch } from "@/components/ui/switch";
import { EmptyState, PageHeader } from "@/components/shared/page-header";

function generateStrongPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghjkmnpqrstuvwxyz";
  const nums = "23456789";
  const syms = "@#$!";
  const pick = (s: string) => s[Math.floor(Math.random() * s.length)];
  const raw = [
    pick(upper),
    pick(upper),
    pick(lower),
    pick(lower),
    pick(lower),
    pick(nums),
    pick(nums),
    pick(syms),
    pick(lower),
    pick(nums),
  ];
  return raw.sort(() => Math.random() - 0.5).join("");
}

export function UsersClient({
  users,
  departments,
  actorId,
  actorRole,
  firebaseConfigured,
}: {
  users: Profile[];
  departments: Department[];
  actorId: string;
  actorRole: UserRole;
  firebaseConfigured: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState<"all" | "member" | "admin" | "super_admin">("all");
  const [deptName, setDeptName] = React.useState("");
  const [deptDesc, setDeptDesc] = React.useState("");
  const [creatingDept, setCreatingDept] = React.useState(false);
  const [busyUserId, setBusyUserId] = React.useState<string | null>(null);
  const [syncingFirebase, setSyncingFirebase] = React.useState(false);

  // Create Employee Modal
  const [createOpen, setCreateOpen] = React.useState(false);
  const [creatingEmployee, setCreatingEmployee] = React.useState(false);
  const [empName, setEmpName] = React.useState("");
  const [empEmail, setEmpEmail] = React.useState("");
  const [empPassword, setEmpPassword] = React.useState("");
  const [showEmpPass, setShowEmpPass] = React.useState(false);
  const [empRole, setEmpRole] = React.useState<UserRole>("member");
  const [empDesignation, setEmpDesignation] = React.useState("");
  const [empDeptId, setEmpDeptId] = React.useState("");
  const [empPhone, setEmpPhone] = React.useState("");
  const [empCapacity, setEmpCapacity] = React.useState("40");

  // Reset Password Modal
  const [pwdTarget, setPwdTarget] = React.useState<Profile | null>(null);
  const [newPwd, setNewPwd] = React.useState("");
  const [showNewPwd, setShowNewPwd] = React.useState(false);
  const [savingPwd, setSavingPwd] = React.useState(false);

  const assignableRoles = getAssignableRoles(actorRole);
  const deptMap = React.useMemo(
    () => new Map(departments.map((d) => [d.id, d.name])),
    [departments]
  );

  const stats = React.useMemo(() => {
    const active = users.filter((u) => u.is_active).length;
    const employees = users.filter((u) => u.role === "member" || u.role === "team_lead").length;
    const admins = users.filter((u) => u.role === "admin" || u.role === "super_admin" || u.role === "manager").length;
    return { total: users.length, active, employees, admins };
  }, [users]);

  const filteredUsers = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter === "member" && u.role !== "member" && u.role !== "team_lead") return false;
      if (roleFilter === "admin" && u.role !== "admin" && u.role !== "manager") return false;
      if (roleFilter === "super_admin" && u.role !== "super_admin") return false;
      if (!q) return true;
      const dName = u.department_id ? deptMap.get(u.department_id)?.toLowerCase() ?? "" : "";
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.designation?.toLowerCase().includes(q) ?? false) ||
        (u.phone?.toLowerCase().includes(q) ?? false) ||
        dName.includes(q)
      );
    });
  }, [users, search, roleFilter, deptMap]);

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

  async function handleCreateEmployee(event: React.FormEvent) {
    event.preventDefault();
    setCreatingEmployee(true);
    const res = await createEmployeeAccountAction({
      fullName: empName,
      email: empEmail,
      password: empPassword,
      role: empRole,
      designation: empDesignation || null,
      departmentId: empDeptId || null,
      phone: empPhone || null,
      weeklyCapacityHours: Number(empCapacity) || 40,
    });
    setCreatingEmployee(false);
    if (!res.ok) {
      toast.error(res.message || "Unable to create employee account.");
      return;
    }
    toast.success(res.message || "Employee ID created!");
    setEmpName("");
    setEmpEmail("");
    setEmpPassword("");
    setEmpRole("member");
    setEmpDesignation("");
    setEmpDeptId("");
    setEmpPhone("");
    setEmpCapacity("40");
    setCreateOpen(false);
    router.refresh();
  }

  async function handleSyncFirebase() {
    setSyncingFirebase(true);
    const res = await syncFirebaseEmployeesAction();
    setSyncingFirebase(false);
    if (!res.ok) {
      toast.error(res.message || "Unable to sync Firebase employees.");
      return;
    }
    toast.success(res.message || "Firebase employees synced.");
    router.refresh();
  }

  async function handleResetPassword(event: React.FormEvent) {
    event.preventDefault();
    if (!pwdTarget) return;
    setSavingPwd(true);
    const res = await resetEmployeeLocalPasswordAction(pwdTarget.id, newPwd);
    setSavingPwd(false);
    if (!res.ok) {
      toast.error(res.message || "Unable to update password.");
      return;
    }
    toast.success(res.message || "Password updated.");
    setPwdTarget(null);
    setNewPwd("");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employee List & ID Management"
        description="View all Firebase-synced and locally created employees, manage permissions, and create new employee login IDs directly in this database."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={syncingFirebase}
              onClick={() => void handleSyncFirebase()}
              title={
                firebaseConfigured
                  ? "Pull active employees from Firebase Firestore"
                  : "Requires FIREBASE_* env vars"
              }
            >
              {syncingFirebase ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4 text-[#FF5800]" />
              )}
              Sync Firebase Employees
            </Button>
            <Button
              type="button"
              variant="gradient"
              onClick={() => setCreateOpen(true)}
            >
              <UserPlus className="h-4 w-4" />
              Create Employee ID
            </Button>
          </div>
        }
      />

      {/* Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="overflow-hidden border-border/80">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Total People
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-foreground">
                {stats.total}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-sky-400">
              <Users className="h-5 w-5" />
            </span>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-border/80">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Employees
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-teal-600 dark:text-teal-400">
                {stats.employees}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
              <Sparkles className="h-5 w-5" />
            </span>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-border/80">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Active Logins
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                {stats.active}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </span>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-border/80">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Admins &amp; Founders
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#FF5800]">
                {stats.admins}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FF5800]/10 text-[#FF5800]">
              <ShieldCheck className="h-5 w-5" />
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Main Employee Directory Table */}
      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>Employee Directory ({filteredUsers.length})</CardTitle>
              <Badge variant={firebaseConfigured ? "success" : "secondary"} className="gap-1">
                <Flame className="h-3 w-3" />
                {firebaseConfigured
                  ? "Dual Auth: Firebase + Portal DB"
                  : "Portal Database Auth Ready"}
              </Badge>
            </div>
            <CardDescription>
              Employees can sign in with their Firebase HR credentials or any ID created here by an Admin.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, role..."
                className="h-9 pl-8 text-xs"
              />
            </div>
          </div>
        </CardHeader>

        <div className="flex flex-wrap gap-1.5 border-b border-border/70 px-6 pb-3">
          {(
            [
              { id: "all", label: `All (${users.length})` },
              { id: "member", label: `Employees (${stats.employees})` },
              {
                id: "admin",
                label: `Admins (${users.filter((u) => u.role === "admin" || u.role === "manager").length})`,
              },
              {
                id: "super_admin",
                label: `Super Admins (${users.filter((u) => u.role === "super_admin").length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRoleFilter(tab.id)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                roleFilter === tab.id
                  ? "bg-foreground text-background"
                  : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <CardContent className="p-0">
          {filteredUsers.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title="No employees match your filter"
                description="Create an employee ID in this database or sync your active employees from Firebase."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="enterprise-table w-full min-w-[880px] text-left text-sm">
                <thead>
                  <tr>
                    <th className="px-5 py-3">Employee</th>
                    <th className="px-3 py-3">Designation &amp; Capacity</th>
                    <th className="px-3 py-3">Role</th>
                    <th className="px-3 py-3">Department</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((user) => {
                    const isSelf = user.id === actorId;
                    const canEditTarget =
                      !isSelf &&
                      (actorRole === "super_admin" || user.role !== "super_admin");
                    const roleMeta = ROLE_META[user.role];

                    return (
                      <tr key={user.id}>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-9 w-9">
                              <AvatarFallback className="bg-gradient-to-br from-[#2563EB]/15 to-[#FF5800]/15 text-xs font-bold text-foreground">
                                {getInitials(user.full_name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-foreground">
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
                          <p className="text-xs font-medium text-foreground">
                            {user.designation || "Team Member"}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {user.weekly_capacity_hours || 40}h/wk
                            {user.phone ? ` · ${user.phone}` : ""}
                          </p>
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
                        <td className="px-3 py-3.5">
                          <Badge variant={user.is_active ? "success" : "secondary"}>
                            {user.is_active ? "Active" : "Disabled"}
                          </Badge>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-2.5">
                            {(actorRole === "super_admin" || user.role !== "super_admin") && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                title="Set or reset local portal password"
                                onClick={() => {
                                  setPwdTarget(user);
                                  setNewPwd("");
                                }}
                                className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            <Switch
                              checked={user.is_active}
                              disabled={isSelf || !canEditTarget || busyUserId === user.id}
                              onCheckedChange={(checked) =>
                                void handleToggleActive(user.id, checked)
                              }
                              aria-label={`Toggle active status for ${user.full_name}`}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Departments Card */}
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

      {/* Create Employee ID Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[#FF5800]" />
              Create Employee ID in Portal Database
            </DialogTitle>
            <DialogDescription>
              Provision a direct login account in this portal for employees not connected via Firebase. They will appear immediately in the Employee List.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateEmployee} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="emp-name">Full Name *</Label>
                <Input
                  id="emp-name"
                  value={empName}
                  onChange={(e) => setEmpName(e.target.value)}
                  placeholder="Riya Sharma"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="emp-email">Work Email / Login ID *</Label>
                <Input
                  id="emp-email"
                  type="email"
                  value={empEmail}
                  onChange={(e) => setEmpEmail(e.target.value)}
                  placeholder="riya@droxcare.com"
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="emp-pass">Login Password *</Label>
                <button
                  type="button"
                  onClick={() => {
                    setEmpPassword(generateStrongPassword());
                    setShowEmpPass(true);
                  }}
                  className="text-[11px] font-semibold text-[#2563EB] hover:underline"
                >
                  Generate password
                </button>
              </div>
              <div className="relative">
                <Input
                  id="emp-pass"
                  type={showEmpPass ? "text" : "password"}
                  value={empPassword}
                  onChange={(e) => setEmpPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  minLength={6}
                  required
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowEmpPass((p) => !p)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showEmpPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="emp-role">Portal Role *</Label>
                <SelectField
                  id="emp-role"
                  value={empRole}
                  onChange={(e) => setEmpRole(e.target.value as UserRole)}
                >
                  {assignableRoles.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div className="space-y-1">
                <Label htmlFor="emp-dept">Department</Label>
                <SelectField
                  id="emp-dept"
                  value={empDeptId}
                  onChange={(e) => setEmpDeptId(e.target.value)}
                >
                  <option value="">No department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </SelectField>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="emp-title">Designation</Label>
                <Input
                  id="emp-title"
                  value={empDesignation}
                  onChange={(e) => setEmpDesignation(e.target.value)}
                  placeholder="Operations Executive"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="emp-cap">Weekly Hrs</Label>
                <Input
                  id="emp-cap"
                  type="number"
                  min={1}
                  max={168}
                  value={empCapacity}
                  onChange={(e) => setEmpCapacity(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="emp-phone">Phone (Optional)</Label>
              <Input
                id="emp-phone"
                value={empPhone}
                onChange={(e) => setEmpPhone(e.target.value)}
                placeholder="+91 98XXXXXXXX"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="gradient" disabled={creatingEmployee}>
                {creatingEmployee && <Loader2 className="h-4 w-4 animate-spin" />}
                Create Employee ID
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Set Local Password Modal */}
      <Dialog open={Boolean(pwdTarget)} onOpenChange={(o) => !o && setPwdTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Set Portal Login Password</DialogTitle>
            <DialogDescription>
              Update the local portal database password for{" "}
              <strong className="text-foreground">{pwdTarget?.full_name}</strong> ({pwdTarget?.email}).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="reset-emp-pwd">New Password</Label>
              <div className="relative">
                <Input
                  id="reset-emp-pwd"
                  type={showNewPwd ? "text" : "password"}
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  placeholder="Minimum 6 characters"
                  minLength={6}
                  required
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPwd((p) => !p)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showNewPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPwdTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingPwd}>
                {savingPwd && <Loader2 className="h-4 w-4 animate-spin" />}
                Update Password
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
