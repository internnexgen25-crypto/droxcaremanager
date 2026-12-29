-- 1. Fix meetings RLS (avoid self-referencing subquery during INSERT ... RETURNING)
drop policy if exists "Read accessible meetings" on public.meetings;
create policy "Read accessible meetings"
  on public.meetings for select to authenticated
  using (
    public.is_admin_or_above()
    or host_id = auth.uid()
    or exists (
      select 1 from public.meeting_participants mp
      where mp.meeting_id = meetings.id and mp.user_id = auth.uid()
    )
  );

drop policy if exists "Authenticated users schedule meetings" on public.meetings;
create policy "Admins schedule meetings"
  on public.meetings for insert to authenticated
  with check (public.is_admin_or_above() and host_id = auth.uid());

drop policy if exists "Host or admin updates meetings" on public.meetings;
create policy "Admins update meetings"
  on public.meetings for update to authenticated
  using (public.is_admin_or_above())
  with check (public.is_admin_or_above());

drop policy if exists "Host or admin deletes meetings" on public.meetings;
create policy "Admins delete meetings"
  on public.meetings for delete to authenticated
  using (public.is_admin_or_above());

drop policy if exists "Users can read permitted tasks" on public.tasks;
create policy "Users can read permitted tasks"
  on public.tasks for select to authenticated
  using (
    public.is_manager_or_above()
    or created_by = auth.uid()
    or primary_assignee_id = auth.uid()
    or exists (
      select 1 from public.task_assignees ta
      where ta.task_id = tasks.id and ta.user_id = auth.uid()
    )
  );

create table if not exists public.user_meeting_configs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  zoom_account_id text,
  zoom_client_id text,
  zoom_client_secret text,
  google_client_id text,
  google_client_secret text,
  google_refresh_token text,
  ms_tenant_id text,
  ms_client_id text,
  ms_client_secret text,
  ms_organizer_user_id text,
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_user_meeting_configs_updated_at on public.user_meeting_configs;
create trigger trg_user_meeting_configs_updated_at
  before update on public.user_meeting_configs
  for each row execute function public.set_updated_at();

alter table public.user_meeting_configs enable row level security;

create policy "Admins manage own meeting API configs"
  on public.user_meeting_configs for all to authenticated
  using (user_id = auth.uid() and public.is_admin_or_above())
  with check (user_id = auth.uid() and public.is_admin_or_above());
