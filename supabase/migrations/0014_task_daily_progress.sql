-- 0014_task_daily_progress.sql
-- Adds append-only everyday progress logging for all tasks, automatic sync to
-- public.tasks (progress_percent, actual_hours, status transitions & completed_at),
-- and strict RLS scoped by can_access_task(task_id).

create table if not exists public.task_daily_progress (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete restrict,
  progress_date date not null default current_date,
  work_done text not null,
  progress_percent integer not null check (progress_percent between 0 and 100),
  hours_spent numeric(5,2) not null default 0 check (hours_spent >= 0),
  blockers text,
  next_step text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_task_daily_progress_task_date
  on public.task_daily_progress(task_id, progress_date desc, created_at desc);

create index if not exists idx_task_daily_progress_date
  on public.task_daily_progress(progress_date desc);

alter table public.task_daily_progress enable row level security;

drop policy if exists "Users read task daily progress on accessible tasks" on public.task_daily_progress;
create policy "Users read task daily progress on accessible tasks"
  on public.task_daily_progress
  for select
  to authenticated
  using (public.can_access_task(task_id));

drop policy if exists "Users append own task daily progress on accessible tasks" on public.task_daily_progress;
create policy "Users append own task daily progress on accessible tasks"
  on public.task_daily_progress
  for insert
  to authenticated
  with check (
    (select auth.uid()) = author_id
    and public.can_access_task(task_id)
  );

create or replace function public.sync_task_progress_from_daily()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  update public.tasks
  set
    progress_percent = new.progress_percent,
    actual_hours = case
      when coalesce(new.hours_spent, 0) > 0
        then coalesce(actual_hours, 0) + new.hours_spent
      else actual_hours
    end,
    status = case
      when new.progress_percent = 100 then 'completed'::public.task_status
      when new.progress_percent > 0 and status in ('not_started'::public.task_status, 'pending'::public.task_status)
        then 'in_progress'::public.task_status
      else status
    end,
    completed_at = case
      when new.progress_percent = 100 and completed_at is null then timezone('utc', now())
      else completed_at
    end,
    updated_at = timezone('utc', now())
  where id = new.task_id;

  return new;
end;
$$;

revoke execute on function public.sync_task_progress_from_daily() from public, anon, authenticated;

drop trigger if exists trg_sync_task_progress_from_daily on public.task_daily_progress;
create trigger trg_sync_task_progress_from_daily
  after insert on public.task_daily_progress
  for each row
  execute function public.sync_task_progress_from_daily();
