"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Check,
  Loader2,
  Mail,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { updateProfileSettingsAction } from "@/app/actions/auth";
import { createClient } from "@/lib/supabase/client";
import { COMMON_TIMEZONES, onboardingProfileSchema } from "@/lib/validation/auth";
import { cn, getInitials, ROLE_META } from "@/lib/utils";
import type { Department, Profile } from "@/types/database";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";

interface ProfileEditorProps {
  profile: Profile;
  email: string;
  departments: Pick<Department, "id" | "name">[];
}

export function ProfileEditor({
  profile,
  email,
  departments,
}: ProfileEditorProps) {
  const router = useRouter();
  const fileRef = React.useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = React.useState(profile.full_name || "");
  const [designation, setDesignation] = React.useState(profile.designation || "");
  const [departmentId, setDepartmentId] = React.useState(profile.department_id || "");
  const [phone, setPhone] = React.useState(profile.phone || "");
  const [timezone, setTimezone] = React.useState(profile.timezone || "Asia/Kolkata");
  const [weeklyCapacityHours, setWeeklyCapacityHours] = React.useState(
    String(profile.weekly_capacity_hours ?? 40)
  );
  const [avatarUrl, setAvatarUrl] = React.useState<string | null>(
    profile.avatar_url || null
  );

  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [savedFlag, setSavedFlag] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});

  const roleMeta = ROLE_META[profile.role];

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Select a PNG, JPG, or WebP image file.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toast.error("Avatar image must be under 3 MB.");
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      toast.error("Supabase storage is not configured.");
      return;
    }

    setUploadingAvatar(true);
    const ext = file.name.split(".").pop()?.toLowerCase() || "png";
    const path = `${profile.id}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from("avatars")
      .upload(path, file, { contentType: file.type, upsert: false });

    if (error) {
      setUploadingAvatar(false);
      toast.error(error.message || "Unable to upload avatar.");
      return;
    }

    const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
    setAvatarUrl(pub.publicUrl);
    setUploadingAvatar(false);
    toast.success("Photo uploaded! Click Save Profile Changes to apply.");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setSavedFlag(false);

    const parsed = onboardingProfileSchema.safeParse({
      fullName,
      designation,
      departmentId,
      phone,
      timezone,
      weeklyCapacityHours,
    });

    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      toast.error("Check highlighted profile fields.");
      return;
    }

    setSaving(true);
    const res = await updateProfileSettingsAction({
      ...parsed.data,
      avatarUrl: avatarUrl || "",
    });
    setSaving(false);

    if (!res.ok) {
      toast.error(res.message || "Unable to save profile settings.");
      if (res.fieldErrors) setFieldErrors(res.fieldErrors);
      return;
    }

    setSavedFlag(true);
    toast.success(res.message || "Profile settings saved!");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Avatar & Identity Banner */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border/80 bg-muted/35 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="relative">
            <Avatar className="h-16 w-16 border-2 border-border shadow-sm">
              {avatarUrl && <AvatarImage src={avatarUrl} alt={fullName || profile.full_name} />}
              <AvatarFallback className="text-lg font-extrabold">
                {getInitials(fullName || profile.full_name)}
              </AvatarFallback>
            </Avatar>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploadingAvatar}
              title="Upload profile photo"
              className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border border-background bg-[#2563EB] text-white shadow-sm transition-transform hover:scale-105 disabled:opacity-50"
            >
              {uploadingAvatar ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-3.5 w-3.5" />
              )}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleAvatarUpload}
            />
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-base font-bold text-foreground">
                {fullName || profile.full_name}
              </p>
              <span className={cn("rounded-full px-2.5 py-0.5 text-[10px] font-bold", roleMeta.badgeClass)}>
                {roleMeta.label}
              </span>
            </div>
            <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
              <Mail className="h-3.5 w-3.5" />
              {email || profile.email}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploadingAvatar}
                className="text-xs font-semibold text-blue-600 hover:underline dark:text-sky-400"
              >
                {uploadingAvatar ? "Uploading..." : "Change photo"}
              </button>
              {avatarUrl && (
                <>
                  <span className="text-muted-foreground">·</span>
                  <button
                    type="button"
                    onClick={() => setAvatarUrl(null)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline dark:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border/70 bg-card/80 px-3.5 py-2.5 text-xs">
          <p className="flex items-center gap-1.5 font-semibold text-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            Verified Account
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Role &amp; permissions governed by RBAC
          </p>
        </div>
      </div>

      {/* Editable Fields Grid */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="prof-full-name">Full Name</Label>
          <Input
            id="prof-full-name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            disabled={saving}
            required
          />
          {fieldErrors.fullName && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{fieldErrors.fullName[0]}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prof-designation">Designation / Title</Label>
          <Input
            id="prof-designation"
            value={designation}
            onChange={(e) => setDesignation(e.target.value)}
            placeholder="e.g., Founder & CEO / Operations Lead"
            disabled={saving}
          />
          {fieldErrors.designation && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{fieldErrors.designation[0]}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prof-department">Department</Label>
          <SelectField
            id="prof-department"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            disabled={saving}
          >
            <option value="">No department assigned</option>
            {departments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.name}
              </option>
            ))}
          </SelectField>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prof-phone">Phone Number</Label>
          <Input
            id="prof-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
            disabled={saving}
          />
          {fieldErrors.phone && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{fieldErrors.phone[0]}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prof-timezone">Preferred Timezone</Label>
          <SelectField
            id="prof-timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            disabled={saving}
          >
            {COMMON_TIMEZONES.map((tz) => (
              <option key={tz.value} value={tz.value}>
                {tz.label}
              </option>
            ))}
          </SelectField>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prof-capacity">Weekly Capacity (Hours)</Label>
          <Input
            id="prof-capacity"
            type="number"
            min={1}
            max={168}
            step={0.5}
            value={weeklyCapacityHours}
            onChange={(e) => setWeeklyCapacityHours(e.target.value)}
            disabled={saving}
          />
          {fieldErrors.weeklyCapacityHours && (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              {fieldErrors.weeklyCapacityHours[0]}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
        <p className="text-xs text-muted-foreground">
          Changes apply immediately across your sidebar, team directory, and notifications.
        </p>
        <Button type="submit" disabled={saving || uploadingAvatar}>
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : savedFlag ? (
            <Check className="h-4 w-4 text-emerald-300" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          {saving ? "Saving..." : savedFlag ? "Saved!" : "Save Profile Changes"}
        </Button>
      </div>
    </form>
  );
}
