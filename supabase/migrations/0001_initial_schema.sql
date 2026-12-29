-- ============================================================================
-- TaskFlow — Complete PostgreSQL Schema, Triggers & Row Level Security
-- Default Timezone: Asia/Kolkata
-- ============================================================================

create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- ----------------------------------------------------------------------------
-- Enums
-- ----------------------------------------------------------------------------
do $$ begin
  create type public.user_role as enum ('super_admin', 'admin', 'member');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.project_status as enum ('active', 'on_hold', 'completed', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.task_priority as enum ('low', 'medium', 'high', 'urgent');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.task_status as enum (
    'not_started',
    'pending',
    'in_progress',
    'on_hold',
    'under_review',
    'completed',
    'cancelled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.approval_status as enum ('none', 'pending_review', 'approved', 'changes_requested');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.follow_up_status as enum ('scheduled', 'due', 'missed', 'completed', 'rescheduled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.note_visibility as enum ('private', 'team');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.comment_type as enum (
    'comment',
    'progress_update',
    'manager_feedback',
    'employee_response',
    'system'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.notification_type as enum (
    'task_assigned',
    'deadline_approaching',
    'task_overdue',
    'follow_up_due',
    'follow_up_missed',
    'status_changed',
    'new_comment',
    'mention',
    'task_completed',
    'extension_requested',
    'extension_reviewed',
    'task_reassigned',
    'task_approved'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.reminder_type as enum (
    'on_deadline',
    '1_day_before',
    '2_days_before',
    '3_days_before',
    'custom'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.extension_status as enum ('pending', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- Utility Triggers
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- Departments
-- ----------------------------------------------------------------------------
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  head_id uuid,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create trigger trg_departments_updated_at
  before update on public.departments
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Profiles (linked 1:1 to auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  avatar_url text,
  role public.user_role not null default 'member',
  designation text default 'Team Member',
  department_id uuid references public.departments(id) on delete set null,
  phone text,
  timezone text not null default 'Asia/Kolkata',
  is_active boolean not null default true,
  weekly_capacity_hours numeric(5,2) not null default 40,
  notification_preferences jsonb not null default '{
    "in_app": true,
    "email": true,
    "task_assigned": true,
    "deadline_approaching": true,
    "task_overdue": true,
    "follow_up_due": true,
    "follow_up_missed": true,
    "status_changed": true,
    "new_comment": true,
    "mention": true,
    "task_completed": true,
    "extension_requested": true,
    "task_reassigned": true
  }'::jsonb,
  saved_filter_preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

alter table public.departments
  drop constraint if exists fk_departments_head;
alter table public.departments
  add constraint fk_departments_head
  foreign key (head_id) references public.profiles(id) on delete set null;

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_department on public.profiles(department_id);
create index if not exists idx_profiles_active on public.profiles(is_active) where deleted_at is null;

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Security Definer Role Helpers (non-recursive RLS)
-- ----------------------------------------------------------------------------
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and deleted_at is null and is_active = true;
$$;

create or replace function public.is_manager_or_above()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('super_admin', 'admin'), false);
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() = 'super_admin', false);
$$;

-- Auto-create profile when user signs up via Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_count integer;
  assigned_role public.user_role;
  full_name_val text;
begin
  select count(*) into existing_count from public.profiles;
  if existing_count = 0 then
    assigned_role := 'super_admin';
  else
    assigned_role := 'member';
  end if;

  full_name_val := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(new.email, '@', 1)
  );

  insert into public.profiles (id, email, full_name, avatar_url, role, designation)
  values (
    new.id,
    new.email,
    full_name_val,
    new.raw_user_meta_data ->> 'avatar_url',
    assigned_role,
    case when assigned_role = 'super_admin' then 'Workspace Founder / Super Admin' else 'Team Member' end
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- Categories & Projects & Templates
-- ----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  color text not null default '#2563EB',
  description text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_categories_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  color text not null default '#2563EB',
  status public.project_status not null default 'active',
  owner_id uuid references public.profiles(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  start_date date,
  due_date date,
  archived_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index if not exists idx_projects_status on public.projects(status) where deleted_at is null;
create index if not exists idx_projects_owner on public.projects(owner_id);

create trigger trg_projects_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

create table if not exists public.task_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  title_template text not null,
  description_template text,
  default_priority public.task_priority not null default 'medium',
  default_estimated_hours numeric(6,2),
  default_category_id uuid references public.categories(id) on delete set null,
  default_subtasks jsonb not null default '[]'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_task_templates_updated_at
  before update on public.task_templates
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Tasks & Task Code Sequence (TASK-2026-0001)
-- ----------------------------------------------------------------------------
create sequence if not exists public.task_code_seq start with 1 increment by 1;

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  task_code text not null unique,
  title text not null,
  description text,
  project_id uuid references public.projects(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  parent_task_id uuid references public.tasks(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete restrict,
  primary_assignee_id uuid references public.profiles(id) on delete set null,
  start_date date,
  deadline_date date,
  deadline_time time default '18:00:00',
  deadline_at timestamptz,
  priority public.task_priority not null default 'medium',
  status public.task_status not null default 'pending',
  progress_percent integer not null default 0 check (progress_percent >= 0 and progress_percent <= 100),
  estimated_hours numeric(6,2),
  actual_hours numeric(6,2),
  follow_up_date timestamptz,
  reference_links jsonb not null default '[]'::jsonb,
  is_recurring boolean not null default false,
  recurrence_rule jsonb,
  approval_status public.approval_status not null default 'none',
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  completed_at timestamptz,
  position double precision not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create or replace function public.prepare_task_before_write()
returns trigger
language plpgsql
as $$
declare
  ist_year text;
  seq_num bigint;
  eff_time time;
begin
  if tg_op = 'INSERT' and (new.task_code is null or trim(new.task_code) = '') then
    ist_year := to_char(timezone('Asia/Kolkata', now()), 'YYYY');
    seq_num := nextval('public.task_code_seq');
    new.task_code := 'TASK-' || ist_year || '-' || lpad(seq_num::text, 4, '0');
  end if;

  if new.deadline_date is not null then
    eff_time := coalesce(new.deadline_time, '18:00:00'::time);
    new.deadline_at := ((new.deadline_date::text || ' ' || eff_time::text)::timestamp at time zone 'Asia/Kolkata');
  else
    new.deadline_at := null;
  end if;

  if new.status = 'completed' and (old is null or old.status <> 'completed') then
    new.completed_at := coalesce(new.completed_at, timezone('utc', now()));
    new.progress_percent := 100;
  elsif new.status <> 'completed' and old is not null and old.status = 'completed' then
    new.completed_at := null;
  end if;

  return new;
end;
$$;

create trigger trg_tasks_before_write
  before insert or update on public.tasks
  for each row execute function public.prepare_task_before_write();

create trigger trg_tasks_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

create index if not exists idx_tasks_status on public.tasks(status) where deleted_at is null;
create index if not exists idx_tasks_priority on public.tasks(priority) where deleted_at is null;
create index if not exists idx_tasks_primary_assignee on public.tasks(primary_assignee_id) where deleted_at is null;
create index if not exists idx_tasks_project on public.tasks(project_id) where deleted_at is null;
create index if not exists idx_tasks_parent on public.tasks(parent_task_id) where deleted_at is null;
create index if not exists idx_tasks_deadline_at on public.tasks(deadline_at) where deleted_at is null;
create index if not exists idx_tasks_created_by on public.tasks(created_by);
create index if not exists idx_tasks_title_trgm on public.tasks using gin (title gin_trgm_ops);

-- Manager-only internal notes isolated by RLS
create table if not exists public.task_internal_notes (
  task_id uuid primary key references public.tasks(id) on delete cascade,
  content text not null default '',
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_task_internal_notes_updated_at
  before update on public.task_internal_notes
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Task Assignees & Collaborators
-- ----------------------------------------------------------------------------
create table if not exists public.task_assignees (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'collaborator' check (role in ('owner', 'collaborator')),
  assigned_by uuid references public.profiles(id) on delete set null,
  assigned_at timestamptz not null default timezone('utc', now()),
  unique (task_id, user_id)
);

create index if not exists idx_task_assignees_user on public.task_assignees(user_id);
create index if not exists idx_task_assignees_task on public.task_assignees(task_id);

-- ----------------------------------------------------------------------------
-- Task Dependencies
-- ----------------------------------------------------------------------------
create table if not exists public.task_dependencies (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  depends_on_task_id uuid not null references public.tasks(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  constraint chk_no_self_dependency check (task_id <> depends_on_task_id),
  unique (task_id, depends_on_task_id)
);

-- ----------------------------------------------------------------------------
-- Task Visibility Helper for RLS
-- ----------------------------------------------------------------------------
create or replace function public.can_access_task(p_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.tasks t
    where t.id = p_task_id
      and t.deleted_at is null
      and (
        public.is_manager_or_above()
        or t.created_by = auth.uid()
        or t.primary_assignee_id = auth.uid()
        or exists (
          select 1 from public.task_assignees ta
          where ta.task_id = t.id and ta.user_id = auth.uid()
        )
      )
  );
$$;

-- ----------------------------------------------------------------------------
-- Deadline Extension Requests
-- ----------------------------------------------------------------------------
create table if not exists public.deadline_extension_requests (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete cascade,
  current_deadline_at timestamptz,
  requested_deadline_date date not null,
  requested_deadline_time time default '18:00:00',
  reason text not null,
  status public.extension_status not null default 'pending',
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_extension_requests_task on public.deadline_extension_requests(task_id);
create index if not exists idx_extension_requests_status on public.deadline_extension_requests(status);

create trigger trg_extension_requests_updated_at
  before update on public.deadline_extension_requests
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Comments & Communication
-- ----------------------------------------------------------------------------
create table if not exists public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  parent_comment_id uuid references public.task_comments(id) on delete set null,
  content text not null,
  comment_type public.comment_type not null default 'comment',
  mentions uuid[] not null default '{}',
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index if not exists idx_task_comments_task on public.task_comments(task_id) where deleted_at is null;
create index if not exists idx_task_comments_content_trgm on public.task_comments using gin (content gin_trgm_ops);

create trigger trg_task_comments_updated_at
  before update on public.task_comments
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Attachments
-- ----------------------------------------------------------------------------
create table if not exists public.task_attachments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  file_name text not null,
  file_path text not null,
  file_size bigint not null default 0,
  mime_type text,
  storage_bucket text not null default 'task-attachments',
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_task_attachments_task on public.task_attachments(task_id);

-- ----------------------------------------------------------------------------
-- Immutable Activity & Audit Logs
-- ----------------------------------------------------------------------------
create table if not exists public.task_activity_logs (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  field_name text,
  old_value text,
  new_value text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_task_activity_task on public.task_activity_logs(task_id, created_at desc);
create index if not exists idx_task_activity_created_at on public.task_activity_logs(created_at desc);

-- ----------------------------------------------------------------------------
-- Follow-Ups (Preserved permanently even after task completion)
-- ----------------------------------------------------------------------------
create table if not exists public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete restrict,
  scheduled_by uuid not null references public.profiles(id) on delete restrict,
  assigned_to uuid references public.profiles(id) on delete set null,
  follow_up_at timestamptz not null,
  instructions text not null,
  employee_response text,
  manager_notes text,
  status public.follow_up_status not null default 'scheduled',
  rescheduled_from timestamptz,
  completed_at timestamptz,
  completed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_follow_ups_task on public.follow_ups(task_id);
create index if not exists idx_follow_ups_at on public.follow_ups(follow_up_at);
create index if not exists idx_follow_ups_status on public.follow_ups(status);
create index if not exists idx_follow_ups_assigned_to on public.follow_ups(assigned_to);

create trigger trg_follow_ups_updated_at
  before update on public.follow_ups
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Notes & Knowledge Base (Never auto-deleted)
-- ----------------------------------------------------------------------------
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null,
  created_by uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  task_id uuid references public.tasks(id) on delete set null,
  employee_id uuid references public.profiles(id) on delete set null,
  category text not null default 'General',
  tags text[] not null default '{}',
  visibility public.note_visibility not null default 'team',
  is_pinned boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_notes_created_by on public.notes(created_by);
create index if not exists idx_notes_project on public.notes(project_id);
create index if not exists idx_notes_task on public.notes(task_id);
create index if not exists idx_notes_employee on public.notes(employee_id);
create index if not exists idx_notes_tags on public.notes using gin (tags);
create index if not exists idx_notes_title_trgm on public.notes using gin (title gin_trgm_ops);

create trigger trg_notes_updated_at
  before update on public.notes
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Notifications & Reminder Schedules
-- ----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  task_id uuid references public.tasks(id) on delete set null,
  follow_up_id uuid references public.follow_ups(id) on delete set null,
  type public.notification_type not null,
  title text not null,
  message text not null,
  action_url text,
  is_read boolean not null default false,
  read_at timestamptz,
  email_sent boolean not null default false,
  email_sent_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_notifications_recipient on public.notifications(recipient_id, is_read, created_at desc);

create table if not exists public.reminder_schedules (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reminder_type public.reminder_type not null,
  remind_at timestamptz not null,
  is_sent boolean not null default false,
  sent_at timestamptz,
  channel text not null default 'both' check (channel in ('in_app', 'email', 'both')),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_reminder_schedules_pending on public.reminder_schedules(remind_at) where is_sent = false;
create index if not exists idx_reminder_schedules_task on public.reminder_schedules(task_id);

-- ----------------------------------------------------------------------------
-- System Settings
-- ----------------------------------------------------------------------------
create table if not exists public.system_settings (
  id integer primary key default 1 check (id = 1),
  company_name text not null default 'TaskFlow Workspace',
  default_timezone text not null default 'Asia/Kolkata',
  work_hours_start text not null default '09:30',
  work_hours_end text not null default '18:30',
  escalation_hours_overdue integer not null default 24,
  stale_task_hours integer not null default 48,
  email_notifications_enabled boolean not null default true,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_system_settings_updated_at
  before update on public.system_settings
  for each row execute function public.set_updated_at();

-- ============================================================================
-- ROW LEVEL SECURITY POLICIES
-- ============================================================================
alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.projects enable row level security;
alter table public.task_templates enable row level security;
alter table public.tasks enable row level security;
alter table public.task_internal_notes enable row level security;
alter table public.task_assignees enable row level security;
alter table public.task_dependencies enable row level security;
alter table public.deadline_extension_requests enable row level security;
alter table public.task_comments enable row level security;
alter table public.task_attachments enable row level security;
alter table public.task_activity_logs enable row level security;
alter table public.follow_ups enable row level security;
alter table public.notes enable row level security;
alter table public.notifications enable row level security;
alter table public.reminder_schedules enable row level security;
alter table public.system_settings enable row level security;

-- Departments
create policy "Authenticated users can read departments"
  on public.departments for select to authenticated
  using (deleted_at is null);
create policy "Super admins manage departments"
  on public.departments for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Profiles
create policy "Authenticated users can view active team directory"
  on public.profiles for select to authenticated
  using (deleted_at is null);
create policy "Users can update own profile preferences and details"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and role = (select p.role from public.profiles p where p.id = auth.uid()));
create policy "Super admins can manage all profiles"
  on public.profiles for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Categories
create policy "Authenticated users can read categories"
  on public.categories for select to authenticated
  using (true);
create policy "Managers can manage categories"
  on public.categories for all to authenticated
  using (public.is_manager_or_above())
  with check (public.is_manager_or_above());

-- Projects
create policy "Authenticated users can read projects"
  on public.projects for select to authenticated
  using (deleted_at is null);
create policy "Managers can create and update projects"
  on public.projects for insert to authenticated
  with check (public.is_manager_or_above());
create policy "Managers can edit projects"
  on public.projects for update to authenticated
  using (public.is_manager_or_above())
  with check (public.is_manager_or_above());
create policy "Super admins can delete projects"
  on public.projects for delete to authenticated
  using (public.is_super_admin());

-- Task Templates
create policy "Authenticated users can read templates"
  on public.task_templates for select to authenticated
  using (true);
create policy "Managers can manage templates"
  on public.task_templates for all to authenticated
  using (public.is_manager_or_above())
  with check (public.is_manager_or_above());

-- Tasks
create policy "Users can read permitted tasks"
  on public.tasks for select to authenticated
  using (public.can_access_task(id));

create policy "Managers can create tasks; members can create subtasks on own tasks"
  on public.tasks for insert to authenticated
  with check (
    public.is_manager_or_above()
    or (
      created_by = auth.uid()
      and (primary_assignee_id is null or primary_assignee_id = auth.uid())
      and (parent_task_id is null or public.can_access_task(parent_task_id))
    )
  );

create policy "Managers and assigned users can update tasks"
  on public.tasks for update to authenticated
  using (public.can_access_task(id))
  with check (public.can_access_task(id));

create policy "Managers can soft-delete tasks"
  on public.tasks for delete to authenticated
  using (public.is_manager_or_above());

-- Internal Manager Notes (strictly hidden from team members)
create policy "Only managers and super admins access internal task notes"
  on public.task_internal_notes for all to authenticated
  using (public.is_manager_or_above())
  with check (public.is_manager_or_above());

-- Task Assignees
create policy "Users see assignees on accessible tasks"
  on public.task_assignees for select to authenticated
  using (public.can_access_task(task_id));
create policy "Managers manage task assignees"
  on public.task_assignees for all to authenticated
  using (public.is_manager_or_above())
  with check (public.is_manager_or_above());

-- Task Dependencies
create policy "Users see dependencies on accessible tasks"
  on public.task_dependencies for select to authenticated
  using (public.can_access_task(task_id));
create policy "Managers manage task dependencies"
  on public.task_dependencies for all to authenticated
  using (public.is_manager_or_above())
  with check (public.is_manager_or_above());

-- Deadline Extension Requests
create policy "Users see extension requests for accessible tasks"
  on public.deadline_extension_requests for select to authenticated
  using (public.can_access_task(task_id));
create policy "Assignees can request extensions on their tasks"
  on public.deadline_extension_requests for insert to authenticated
  with check (requested_by = auth.uid() and public.can_access_task(task_id));
create policy "Managers can review extension requests"
  on public.deadline_extension_requests for update to authenticated
  using (public.is_manager_or_above())
  with check (public.is_manager_or_above());

-- Task Comments
create policy "Users read comments on accessible tasks"
  on public.task_comments for select to authenticated
  using (deleted_at is null and public.can_access_task(task_id));
create policy "Users post comments on accessible tasks"
  on public.task_comments for insert to authenticated
  with check (author_id = auth.uid() and public.can_access_task(task_id));
create policy "Authors or managers edit comments"
  on public.task_comments for update to authenticated
  using (author_id = auth.uid() or public.is_manager_or_above())
  with check (author_id = auth.uid() or public.is_manager_or_above());

-- Task Attachments
create policy "Users read attachments on accessible tasks"
  on public.task_attachments for select to authenticated
  using (public.can_access_task(task_id));
create policy "Users upload attachments on accessible tasks"
  on public.task_attachments for insert to authenticated
  with check (uploaded_by = auth.uid() and public.can_access_task(task_id));
create policy "Uploader or managers delete attachments"
  on public.task_attachments for delete to authenticated
  using (uploaded_by = auth.uid() or public.is_manager_or_above());

-- Activity Logs (Read & Append only)
create policy "Users read activity on accessible tasks"
  on public.task_activity_logs for select to authenticated
  using (public.can_access_task(task_id));
create policy "Users insert activity on accessible tasks"
  on public.task_activity_logs for insert to authenticated
  with check (public.can_access_task(task_id));

-- Follow-Ups
create policy "Managers see all follow-ups; members see own"
  on public.follow_ups for select to authenticated
  using (
    public.is_manager_or_above()
    or assigned_to = auth.uid()
    or scheduled_by = auth.uid()
    or public.can_access_task(task_id)
  );
create policy "Managers schedule follow-ups"
  on public.follow_ups for insert to authenticated
  with check (public.is_manager_or_above());
create policy "Managers update follow-ups; assigned members can record response"
  on public.follow_ups for update to authenticated
  using (public.is_manager_or_above() or assigned_to = auth.uid())
  with check (public.is_manager_or_above() or assigned_to = auth.uid());

-- Notes (Never auto-deleted)
create policy "Users read team notes or own private notes"
  on public.notes for select to authenticated
  using (
    created_by = auth.uid()
    or (
      visibility = 'team'
      and (task_id is null or public.can_access_task(task_id))
    )
  );
create policy "Users create notes"
  on public.notes for insert to authenticated
  with check (created_by = auth.uid());
create policy "Authors or super admins update notes"
  on public.notes for update to authenticated
  using (created_by = auth.uid() or public.is_super_admin())
  with check (created_by = auth.uid() or public.is_super_admin());

-- Notifications
create policy "Users read own notifications"
  on public.notifications for select to authenticated
  using (recipient_id = auth.uid());
create policy "Users update own notifications"
  on public.notifications for update to authenticated
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());
create policy "Authenticated actors can dispatch notifications"
  on public.notifications for insert to authenticated
  with check (true);

-- Reminder Schedules
create policy "Users read reminders for accessible tasks"
  on public.reminder_schedules for select to authenticated
  using (user_id = auth.uid() or public.is_manager_or_above());
create policy "Users or managers create reminders"
  on public.reminder_schedules for insert to authenticated
  with check (user_id = auth.uid() or public.is_manager_or_above());
create policy "Managers or owners manage reminders"
  on public.reminder_schedules for delete to authenticated
  using (user_id = auth.uid() or public.is_manager_or_above());

-- System Settings
create policy "Authenticated users read system settings"
  on public.system_settings for select to authenticated
  using (true);
create policy "Super admins update system settings"
  on public.system_settings for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());
