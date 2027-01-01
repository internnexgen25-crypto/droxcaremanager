-- ============================================================================
-- 0018_project_creation_and_members.sql
-- Phase 1: Project Creation, Creator Attribution, and Employee Assignments
-- Note: Structures public.projects and public.project_members cleanly so
-- Phase 2 can automatically provision group chats in chat_conversations
-- linked by project_id without duplicating employee or membership tables.
-- ============================================================================

-- 1. Add created_by to public.projects and backfill from owner_id
alter table public.projects
  add column if not exists created_by uuid references public.profiles(id) on delete set null;

update public.projects
set created_by = owner_id
where created_by is null and owner_id is not null;

create index if not exists idx_projects_created_by on public.projects(created_by);
create index if not exists idx_projects_team_id on public.projects(team_id);
create index if not exists idx_team_members_user_id on public.team_members(user_id);

-- Enforce end date >= start date on new/updated projects (NOT VALID preserves any legacy rows)
alter table public.projects
  drop constraint if exists chk_project_date_order;

alter table public.projects
  add constraint chk_project_date_order
  check (start_date is null or due_date is null or due_date >= start_date) not valid;

-- 2. Enhance existing public.project_members with assigned_at & helpful indexes
alter table public.project_members
  add column if not exists assigned_at timestamptz not null default timezone('utc', now());

update public.project_members
set assigned_at = created_at
where assigned_at is null;

comment on table public.project_members is
  'Relational join table connecting projects and assigned employees (profiles). Ready for Phase 2 automatic project group chat creation via chat_conversations.project_id.';

-- 3. Private schema RLS Access Helper (not exposed via Data API / PostgREST)
create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.can_access_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.projects p
    where p.id = p_project_id
      and p.deleted_at is null
      and (
        (select public.is_admin_or_above())
        or p.created_by = (select auth.uid())
        or p.owner_id = (select auth.uid())
        or exists (
          select 1 from public.project_members pm
          where pm.project_id = p.id and pm.user_id = (select auth.uid())
        )
        or (
          p.team_id is not null
          and exists (
            select 1 from public.team_members tm
            where tm.team_id = p.team_id and tm.user_id = (select auth.uid())
          )
        )
        or exists (
          select 1 from public.tasks t
          where t.project_id = p.id
            and t.deleted_at is null
            and (
              t.created_by = (select auth.uid())
              or t.primary_assignee_id = (select auth.uid())
              or exists (
                select 1 from public.task_assignees ta
                where ta.task_id = t.id and ta.user_id = (select auth.uid())
              )
            )
        )
      )
  );
$$;

revoke all on function private.can_access_project(uuid) from public, anon;
grant execute on function private.can_access_project(uuid) to authenticated;

create or replace function private.is_project_assigned_user(
  p_project_id uuid,
  p_team_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    exists (
      select 1 from public.project_members pm
      where pm.project_id = p_project_id
        and pm.user_id = (select auth.uid())
    )
    or (
      p_team_id is not null
      and exists (
        select 1 from public.team_members tm
        where tm.team_id = p_team_id
          and tm.user_id = (select auth.uid())
      )
    )
    or exists (
      select 1 from public.tasks t
      where t.project_id = p_project_id
        and t.deleted_at is null
        and (
          t.created_by = (select auth.uid())
          or t.primary_assignee_id = (select auth.uid())
          or exists (
            select 1 from public.task_assignees ta
            where ta.task_id = t.id and ta.user_id = (select auth.uid())
          )
        )
    );
$$;

revoke all on function private.is_project_assigned_user(uuid, uuid) from public, anon;
grant execute on function private.is_project_assigned_user(uuid, uuid) to authenticated;

-- 4. Tighten RLS policies on projects and project_members (explicit per-operation policies)
drop policy if exists "Authenticated users can read projects" on public.projects;
drop policy if exists "Authorized users can read permitted projects" on public.projects;
create policy "Authorized users can read permitted projects"
  on public.projects for select to authenticated
  using (
    deleted_at is null
    and (
      (select public.is_admin_or_above())
      or created_by = (select auth.uid())
      or owner_id = (select auth.uid())
      or private.is_project_assigned_user(id, team_id)
    )
  );

drop policy if exists "Managers can create and update projects" on public.projects;
drop policy if exists "Admins can create projects" on public.projects;
create policy "Admins can create projects"
  on public.projects for insert to authenticated
  with check (
    (select public.is_admin_or_above())
    and (created_by is null or created_by = (select auth.uid()))
  );

drop policy if exists "Managers can edit projects" on public.projects;
drop policy if exists "Admins can edit projects" on public.projects;
create policy "Admins can edit projects"
  on public.projects for update to authenticated
  using ((select public.is_admin_or_above()))
  with check ((select public.is_admin_or_above()));

drop policy if exists "Authenticated users read project members" on public.project_members;
drop policy if exists "Permitted users read project members" on public.project_members;
create policy "Permitted users read project members"
  on public.project_members for select to authenticated
  using (private.can_access_project(project_id));

drop policy if exists "Managers manage project members" on public.project_members;
drop policy if exists "Admins manage project members" on public.project_members;
drop policy if exists "Admins insert project members" on public.project_members;
create policy "Admins insert project members"
  on public.project_members for insert to authenticated
  with check ((select public.is_admin_or_above()));

drop policy if exists "Admins update project members" on public.project_members;
create policy "Admins update project members"
  on public.project_members for update to authenticated
  using ((select public.is_admin_or_above()))
  with check ((select public.is_admin_or_above()));

drop policy if exists "Admins delete project members" on public.project_members;
create policy "Admins delete project members"
  on public.project_members for delete to authenticated
  using ((select public.is_admin_or_above()));

-- 5. Atomic Transactional Project Creation RPC (SECURITY INVOKER — obeys RLS natively)
create or replace function public.create_project_with_members(
  p_code text,
  p_name text,
  p_description text,
  p_color text default '#2563EB',
  p_status public.project_status default 'planning',
  p_priority text default 'medium',
  p_department_id uuid default null,
  p_team_id uuid default null,
  p_start_date date default null,
  p_due_date date default null,
  p_employee_ids uuid[] default '{}'
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_actor_id uuid;
  v_clean_name text;
  v_clean_desc text;
  v_clean_code text;
  v_emp_ids uuid[];
  v_eligible_count integer;
  v_project_id uuid;
begin
  v_actor_id := auth.uid();
  if v_actor_id is null or not public.is_admin_or_above() then
    raise exception 'Only authorized Admins and Super Admins can create projects.'
      using errcode = '42501';
  end if;

  v_clean_name := trim(coalesce(p_name, ''));
  v_clean_desc := trim(coalesce(p_description, ''));
  v_clean_code := upper(trim(coalesce(p_code, '')));

  if char_length(v_clean_name) < 2 then
    raise exception 'Project name must be at least 2 characters.' using errcode = '22023';
  end if;

  if char_length(v_clean_desc) < 5 then
    raise exception 'Project description must be at least 5 characters.' using errcode = '22023';
  end if;

  if p_start_date is null or p_due_date is null then
    raise exception 'Project start date and end date are required.' using errcode = '22023';
  end if;

  if p_due_date < p_start_date then
    raise exception 'Project end date cannot be earlier than start date.' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.projects
    where deleted_at is null
      and lower(trim(name)) = lower(v_clean_name)
  ) then
    raise exception 'A project with this name already exists.' using errcode = '23505';
  end if;

  if v_clean_code = '' then
    v_clean_code := 'PRJ-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  end if;

  if exists (
    select 1 from public.projects
    where upper(code) = v_clean_code
  ) then
    raise exception 'A project with code "%" already exists.', v_clean_code using errcode = '23505';
  end if;

  select array_agg(distinct x)
  into v_emp_ids
  from unnest(coalesce(p_employee_ids, '{}')) as x
  where x is not null;

  if v_emp_ids is null or array_length(v_emp_ids, 1) is null or array_length(v_emp_ids, 1) = 0 then
    raise exception 'Select at least one employee to assign to the project.' using errcode = '22023';
  end if;

  select count(*)
  into v_eligible_count
  from public.profiles
  where id = any(v_emp_ids)
    and deleted_at is null
    and is_active = true
    and role in ('member', 'team_lead');

  if v_eligible_count <> array_length(v_emp_ids, 1) then
    raise exception 'One or more selected employee IDs do not exist or are not eligible employees.'
      using errcode = '22023';
  end if;

  insert into public.projects (
    code,
    name,
    description,
    color,
    status,
    priority,
    owner_id,
    created_by,
    department_id,
    team_id,
    start_date,
    due_date
  )
  values (
    v_clean_code,
    v_clean_name,
    v_clean_desc,
    coalesce(nullif(trim(p_color), ''), '#2563EB'),
    coalesce(p_status, 'planning'),
    coalesce(nullif(trim(p_priority), ''), 'medium'),
    v_actor_id,
    v_actor_id,
    p_department_id,
    p_team_id,
    p_start_date,
    p_due_date
  )
  returning id into v_project_id;

  insert into public.project_members (project_id, user_id, role, added_by, assigned_at)
  select v_project_id, uid, 'member', v_actor_id, timezone('utc', now())
  from unnest(v_emp_ids) as uid
  on conflict (project_id, user_id) do nothing;

  insert into public.project_activity_logs (project_id, actor_id, action, details)
  values (
    v_project_id,
    v_actor_id,
    'project_created',
    jsonb_build_object(
      'name', v_clean_name,
      'code', v_clean_code,
      'status', coalesce(p_status, 'planning'),
      'priority', coalesce(nullif(trim(p_priority), ''), 'medium'),
      'assigned_employee_count', array_length(v_emp_ids, 1)
    )
  );

  return v_project_id;
end;
$$;

revoke execute on function public.create_project_with_members(text, text, text, text, public.project_status, text, uuid, uuid, date, date, uuid[]) from public, anon;
grant execute on function public.create_project_with_members(text, text, text, text, public.project_status, text, uuid, uuid, date, date, uuid[]) to authenticated;

-- 6. Atomic Transactional Project Update + Employee Sync RPC (SECURITY INVOKER)
create or replace function public.update_project_with_members(
  p_project_id uuid,
  p_name text,
  p_description text,
  p_color text default '#2563EB',
  p_status public.project_status default 'planning',
  p_priority text default 'medium',
  p_department_id uuid default null,
  p_start_date date default null,
  p_due_date date default null,
  p_employee_ids uuid[] default '{}'
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_actor_id uuid;
  v_clean_name text;
  v_clean_desc text;
  v_emp_ids uuid[];
  v_eligible_count integer;
  v_existing_id uuid;
begin
  v_actor_id := auth.uid();
  if v_actor_id is null or not public.is_admin_or_above() then
    raise exception 'Only authorized Admins and Super Admins can edit projects.'
      using errcode = '42501';
  end if;

  select id into v_existing_id
  from public.projects
  where id = p_project_id and deleted_at is null;

  if v_existing_id is null then
    raise exception 'Project not found.' using errcode = 'P0002';
  end if;

  v_clean_name := trim(coalesce(p_name, ''));
  v_clean_desc := trim(coalesce(p_description, ''));

  if char_length(v_clean_name) < 2 then
    raise exception 'Project name must be at least 2 characters.' using errcode = '22023';
  end if;

  if char_length(v_clean_desc) < 5 then
    raise exception 'Project description must be at least 5 characters.' using errcode = '22023';
  end if;

  if p_start_date is null or p_due_date is null then
    raise exception 'Project start date and end date are required.' using errcode = '22023';
  end if;

  if p_due_date < p_start_date then
    raise exception 'Project end date cannot be earlier than start date.' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.projects
    where deleted_at is null
      and id <> p_project_id
      and lower(trim(name)) = lower(v_clean_name)
  ) then
    raise exception 'A project with this name already exists.' using errcode = '23505';
  end if;

  select array_agg(distinct x)
  into v_emp_ids
  from unnest(coalesce(p_employee_ids, '{}')) as x
  where x is not null;

  if v_emp_ids is null or array_length(v_emp_ids, 1) is null or array_length(v_emp_ids, 1) = 0 then
    raise exception 'Select at least one employee to assign to the project.' using errcode = '22023';
  end if;

  select count(*)
  into v_eligible_count
  from public.profiles
  where id = any(v_emp_ids)
    and deleted_at is null
    and is_active = true
    and role in ('member', 'team_lead');

  if v_eligible_count <> array_length(v_emp_ids, 1) then
    raise exception 'One or more selected employee IDs do not exist or are not eligible employees.'
      using errcode = '22023';
  end if;

  update public.projects
  set
    name = v_clean_name,
    description = v_clean_desc,
    color = coalesce(nullif(trim(p_color), ''), '#2563EB'),
    status = coalesce(p_status, status),
    priority = coalesce(nullif(trim(p_priority), ''), priority),
    department_id = p_department_id,
    start_date = p_start_date,
    due_date = p_due_date,
    archived_at = case when p_status = 'archived' then coalesce(archived_at, timezone('utc', now())) else null end,
    actual_completed_at = case when p_status = 'completed' then coalesce(actual_completed_at, timezone('utc', now())) else actual_completed_at end
  where id = p_project_id;

  delete from public.project_members
  where project_id = p_project_id
    and not (user_id = any(v_emp_ids));

  insert into public.project_members (project_id, user_id, role, added_by, assigned_at)
  select p_project_id, uid, 'member', v_actor_id, timezone('utc', now())
  from unnest(v_emp_ids) as uid
  on conflict (project_id, user_id) do nothing;

  insert into public.project_activity_logs (project_id, actor_id, action, details)
  values (
    p_project_id,
    v_actor_id,
    'project_updated',
    jsonb_build_object(
      'name', v_clean_name,
      'status', p_status,
      'assigned_employee_count', array_length(v_emp_ids, 1)
    )
  );

  return p_project_id;
end;
$$;

revoke execute on function public.update_project_with_members(uuid, text, text, text, public.project_status, text, uuid, date, date, uuid[]) from public, anon;
grant execute on function public.update_project_with_members(uuid, text, text, text, public.project_status, text, uuid, date, date, uuid[]) to authenticated;
