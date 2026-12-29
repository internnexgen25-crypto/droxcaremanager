-- Fix chat_conversations SELECT policy so creator can INSERT ... RETURNING * before chat_members row exists
drop policy if exists "Read member conversations" on public.chat_conversations;
create policy "Read member conversations"
  on public.chat_conversations for select to authenticated
  using (created_by = auth.uid() or public.is_chat_member(id) or public.is_admin_or_above());

drop policy if exists "Add chat members" on public.chat_members;
create policy "Add chat members"
  on public.chat_members for insert to authenticated
  with check (
    public.is_admin_or_above()
    or user_id = auth.uid()
    or exists (select 1 from public.chat_conversations c where c.id = conversation_id and c.created_by = auth.uid())
  );

create table if not exists public.personal_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  notes text,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  due_date date,
  start_time time,
  end_time time,
  remind_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_personal_tasks_updated_at on public.personal_tasks;
create trigger trg_personal_tasks_updated_at
  before update on public.personal_tasks
  for each row execute function public.set_updated_at();

create index if not exists idx_personal_tasks_user on public.personal_tasks(user_id, due_date);
alter table public.personal_tasks enable row level security;

create policy "Users manage own personal tasks"
  on public.personal_tasks for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
