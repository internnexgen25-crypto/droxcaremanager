-- ============================================================================
-- 0020_fix_update_project_rpc_param.sql
-- Fixes p_project_id reference inside update_project_with_members activity log insert.
-- ============================================================================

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
