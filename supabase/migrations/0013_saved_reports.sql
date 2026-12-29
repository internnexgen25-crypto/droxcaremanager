-- 0013_saved_reports.sql
-- Stores custom BI report builder presets owned by authenticated users.

create table if not exists public.saved_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  category text not null,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.saved_reports enable row level security;

drop policy if exists "Users read own saved reports" on public.saved_reports;
create policy "Users read own saved reports" on public.saved_reports
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users insert own saved reports" on public.saved_reports;
create policy "Users insert own saved reports" on public.saved_reports
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users update own saved reports" on public.saved_reports;
create policy "Users update own saved reports" on public.saved_reports
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users delete own saved reports" on public.saved_reports;
create policy "Users delete own saved reports" on public.saved_reports
  for delete to authenticated
  using (user_id = (select auth.uid()));
