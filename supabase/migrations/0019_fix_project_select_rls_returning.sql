-- ============================================================================
-- 0019_fix_project_select_rls_returning.sql
-- Fixes public.projects SELECT RLS so INSERT ... RETURNING id succeeds without
-- self-referencing public.projects inside a SECURITY DEFINER helper before the
-- inserted row's command snapshot becomes visible.
-- ============================================================================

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

drop policy if exists "Permitted users read project members" on public.project_members;
create policy "Permitted users read project members"
  on public.project_members for select to authenticated
  using (
    (select public.is_admin_or_above())
    or user_id = (select auth.uid())
    or private.can_access_project(project_id)
  );
