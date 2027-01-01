-- 0018_project_creation_and_members.sql
-- Ensures project_members roster structure, indexes, and RLS policies
-- for Admin/Super Admin project creation, editing, and member assignment.

create table if not exists public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('manager', 'member', 'viewer')),
  added_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (project_id, user_id)
);

alter table public.project_members
  add column if not exists added_by uuid references public.profiles(id) on delete set null;

create index if not exists idx_projects_owner_id on public.projects(owner_id);
create index if not exists idx_projects_team_id on public.projects(team_id);
create index if not exists idx_project_members_project_id on public.project_members(project_id);
create index if not exists idx_project_members_user_id on public.project_members(user_id);

alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.project_activity_logs enable row level security;

drop policy if exists "Authenticated users read project members" on public.project_members;
create policy "Authenticated users read project members"
  on public.project_members
  for select
  to authenticated
  using (true);

drop policy if exists "Managers manage project members" on public.project_members;
create policy "Managers manage project members"
  on public.project_members
  for all
  to authenticated
  using (public.is_admin_or_above() or public.is_manager_or_above())
  with check (public.is_admin_or_above() or public.is_manager_or_above());

drop policy if exists "Managers can create and update projects" on public.projects;
create policy "Managers can create and update projects"
  on public.projects
  for insert
  to authenticated
  with check (public.is_admin_or_above() or public.is_manager_or_above());

drop policy if exists "Managers can edit projects" on public.projects;
create policy "Managers can edit projects"
  on public.projects
  for update
  to authenticated
  using (public.is_admin_or_above() or public.is_manager_or_above())
  with check (public.is_admin_or_above() or public.is_manager_or_above());
