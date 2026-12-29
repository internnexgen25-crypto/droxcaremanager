-- 0012b_teams_progress_milestones.sql
-- Synced with live Supabase project mgexxumxesbdertwjzga
-- Adds teams (Super Admin managed), team_members, project_daily_progress (append-only),
-- project_milestones, project_activity_logs, project/meeting lifecycle columns,
-- and the recalculate_project_health() trigger on public.tasks.

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  color text not null default '#FF5800',
  leader_id uuid references public.profiles(id) on delete set null,
  is_active boolean not null default true,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('leader', 'member')),
  added_at timestamptz not null default timezone('utc', now()),
  unique (team_id, user_id)
);

alter table public.projects
  add column if not exists team_id uuid references public.teams(id) on delete set null,
  add column if not exists priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  add column if not exists actual_completed_at timestamptz,
  add column if not exists completion_percent integer not null default 0 check (completion_percent between 0 and 100);

alter table public.meetings
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references public.profiles(id) on delete set null,
  add column if not exists cancellation_reason text,
  add column if not exists deleted_at timestamptz;

create table if not exists public.project_daily_progress (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete restrict,
  progress_date date not null default current_date,
  work_completed text not null,
  tasks_completed_count integer not null default 0,
  tasks_in_progress_count integer not null default 0,
  tasks_pending_count integer not null default 0,
  blockers text,
  next_day_plan text,
  time_spent_hours numeric(5,2) not null default 0,
  progress_percent integer not null default 0 check (progress_percent between 0 and 100),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  description text,
  phase text not null default 'milestone' check (phase in ('planning', 'milestone', 'delivery', 'meeting')),
  due_date date not null,
  completed_at timestamptz,
  status text not null default 'upcoming' check (status in ('upcoming', 'ongoing', 'completed', 'delayed')),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.project_activity_logs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

-- RLS Policies
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.project_daily_progress enable row level security;
alter table public.project_milestones enable row level security;
alter table public.project_activity_logs enable row level security;

drop policy if exists "Authenticated users read teams" on public.teams;
create policy "Authenticated users read teams" on public.teams for select to authenticated using (true);
drop policy if exists "Super admins manage teams" on public.teams;
create policy "Super admins manage teams" on public.teams for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists "Authenticated users read team members" on public.team_members;
create policy "Authenticated users read team members" on public.team_members for select to authenticated using (true);
drop policy if exists "Super admins manage team members" on public.team_members;
create policy "Super admins manage team members" on public.team_members for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists "Authenticated users read daily progress" on public.project_daily_progress;
create policy "Authenticated users read daily progress" on public.project_daily_progress for select to authenticated using (true);
drop policy if exists "Authenticated users append own daily progress" on public.project_daily_progress;
create policy "Authenticated users append own daily progress" on public.project_daily_progress for insert to authenticated
  with check (author_id = auth.uid());

drop policy if exists "Authenticated users read milestones" on public.project_milestones;
create policy "Authenticated users read milestones" on public.project_milestones for select to authenticated using (true);
drop policy if exists "Admins manage milestones" on public.project_milestones;
create policy "Admins manage milestones" on public.project_milestones for all to authenticated
  using (public.is_admin_or_above()) with check (public.is_admin_or_above());

drop policy if exists "Authenticated users read project activities" on public.project_activity_logs;
create policy "Authenticated users read project activities" on public.project_activity_logs for select to authenticated using (true);
drop policy if exists "Authenticated users log project activities" on public.project_activity_logs;
create policy "Authenticated users log project activities" on public.project_activity_logs for insert to authenticated
  with check ((actor_id = auth.uid()) or public.is_admin_or_above());

-- Auto-completion trigger: marks project completed ONLY when all non-cancelled tasks are completed.
create or replace function public.recalculate_project_health()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_proj_id uuid;
  v_total integer;
  v_done integer;
  v_pct integer;
  v_curr_status public.project_status;
begin
  for v_proj_id in
    select distinct x from unnest(array[coalesce(new.project_id, old.project_id), old.project_id]) as x where x is not null
  loop
    select count(*), count(*) filter (where status = 'completed')
    into v_total, v_done
    from public.tasks
    where project_id = v_proj_id and deleted_at is null and status <> 'cancelled';

    if v_total > 0 then
      v_pct := round((v_done::numeric * 100.0) / v_total::numeric)::integer;
    else
      v_pct := 0;
    end if;

    select status into v_curr_status from public.projects where id = v_proj_id;

    if v_total > 0 and v_done = v_total then
      update public.projects
      set completion_percent = 100,
          status = 'completed',
          actual_completed_at = coalesce(actual_completed_at, timezone('utc', now()))
      where id = v_proj_id;
    elsif v_curr_status = 'completed' and v_total > 0 and v_done < v_total then
      update public.projects
      set completion_percent = v_pct,
          status = 'in_progress',
          actual_completed_at = null
      where id = v_proj_id;
    else
      update public.projects
      set completion_percent = v_pct
      where id = v_proj_id;
    end if;
  end loop;
  return coalesce(new, old);
end;
$function$;

revoke execute on function public.recalculate_project_health() from public, anon, authenticated;

drop trigger if exists trg_tasks_recalc_project on public.tasks;
create trigger trg_tasks_recalc_project
  after insert or update or delete on public.tasks
  for each row execute function public.recalculate_project_health();
