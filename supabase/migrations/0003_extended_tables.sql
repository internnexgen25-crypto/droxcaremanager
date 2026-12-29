-- ============================================================================
-- TaskFlow — Extended Relational Tables (Project Members, Follow-Up Responses,
-- Notification Preferences, System Audit Logs)
-- ============================================================================

create table if not exists public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('manager', 'member', 'viewer')),
  added_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (project_id, user_id)
);

create index if not exists idx_project_members_project on public.project_members(project_id);
create index if not exists idx_project_members_user on public.project_members(user_id);

create table if not exists public.follow_up_responses (
  id uuid primary key default gen_random_uuid(),
  follow_up_id uuid not null references public.follow_ups(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  response_text text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_follow_up_responses_fu on public.follow_up_responses(follow_up_id, created_at asc);

create table if not exists public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  in_app_enabled boolean not null default true,
  email_enabled boolean not null default true,
  task_assigned boolean not null default true,
  task_reassigned boolean not null default true,
  deadline_approaching boolean not null default true,
  task_overdue boolean not null default true,
  follow_up_due boolean not null default true,
  follow_up_missed boolean not null default true,
  status_changed boolean not null default true,
  new_comment boolean not null default true,
  mention boolean not null default true,
  task_completed boolean not null default true,
  extension_requested boolean not null default true,
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  entity_type text not null,
  entity_id text not null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_audit_logs_entity on public.audit_logs(entity_type, entity_id);
create index if not exists idx_audit_logs_created_at on public.audit_logs(created_at desc);

alter table public.project_members enable row level security;
alter table public.follow_up_responses enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.audit_logs enable row level security;

create policy "Authenticated users read project members"
  on public.project_members for select to authenticated using (true);
create policy "Managers manage project members"
  on public.project_members for all to authenticated
  using (public.is_manager_or_above())
  with check (public.is_manager_or_above());

create policy "Permitted users read follow-up responses"
  on public.follow_up_responses for select to authenticated
  using (
    public.is_manager_or_above()
    or exists (
      select 1 from public.follow_ups f
      where f.id = follow_up_id
        and (f.assigned_to = auth.uid() or f.scheduled_by = auth.uid() or public.can_access_task(f.task_id))
    )
  );
create policy "Permitted users add follow-up responses"
  on public.follow_up_responses for insert to authenticated
  with check (author_id = auth.uid());

create policy "Users manage own notification preferences"
  on public.notification_preferences for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "Super admins and managers read audit logs"
  on public.audit_logs for select to authenticated
  using (public.is_manager_or_above());
create policy "Authenticated actors insert audit logs"
  on public.audit_logs for insert to authenticated
  with check (true);
