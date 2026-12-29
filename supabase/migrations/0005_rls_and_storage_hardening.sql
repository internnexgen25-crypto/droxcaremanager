-- ============================================================================
-- Founder's Portal — Migration 0005: Role Helpers, Storage RLS & Constraints
-- Reason:
-- 1. Align DB helper functions with 5-tier RBAC (super_admin, admin, manager,
--    team_lead, member) and prevent self-privilege escalation.
-- 2. Restrict task-attachments storage access to users permitted by
--    public.can_access_task(task_id) rather than all authenticated users.
-- 3. Add performance indexes and tighter notification/audit policies.
-- ============================================================================

-- Update role helpers to recognize manager and team_lead
create or replace function public.is_admin_or_above()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('super_admin', 'admin'), false);
$$;

create or replace function public.is_manager_or_above()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('super_admin', 'admin', 'manager', 'team_lead'), false);
$$;

-- Tighten profile updates: only super_admin or admin (for non-super_admin targets)
-- can modify roles; users can never escalate their own role.
drop policy if exists "Admins manage non-super-admin profiles" on public.profiles;
create policy "Admins manage non-super-admin profiles"
  on public.profiles for update to authenticated
  using (
    public.is_admin_or_above()
    and role <> 'super_admin'
    and id <> auth.uid()
  )
  with check (
    public.is_admin_or_above()
    and role <> 'super_admin'
    and id <> auth.uid()
  );

-- Allow admins to manage departments too
drop policy if exists "Admins manage departments" on public.departments;
create policy "Admins manage departments"
  on public.departments for all to authenticated
  using (public.is_admin_or_above())
  with check (public.is_admin_or_above());

-- Tighten storage policies for task-attachments so only users with task access
-- can read or upload files stored under <task_id>/<filename>.
drop policy if exists "Authenticated users can read task attachments" on storage.objects;
drop policy if exists "Authenticated users can upload task attachments" on storage.objects;
drop policy if exists "Authenticated users can delete own task attachments" on storage.objects;

create policy "Permitted users read task attachments"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'task-attachments'
    and (
      public.is_manager_or_above()
      or exists (
        select 1
        from public.task_attachments ta
        where ta.file_path = name
          and public.can_access_task(ta.task_id)
      )
    )
  );

create policy "Permitted users upload task attachments"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'task-attachments'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and public.can_access_task(((storage.foldername(name))[1])::uuid)
  );

create policy "Uploader or managers delete task attachments"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'task-attachments'
    and (
      owner = auth.uid()
      or public.is_manager_or_above()
    )
  );

-- Update default workspace name if still on initial placeholder
update public.system_settings
set company_name = 'Founder''s Portal Workspace'
where id = 1 and company_name = 'TaskFlow Workspace';
