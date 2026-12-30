-- 0017_mchat_nextgen_features.sql
-- Adds next-gen MChat capabilities: presence_state, conversation personalization & wallpaper studio
-- overrides, message effects, polls, scheduled messages, and message reminders.

-- 1. Profile availability state
alter table public.profiles
  add column if not exists presence_state text not null default 'available'
  check (presence_state in ('available', 'in_meeting', 'dnd'));

-- 2. Conversation personalization per member
alter table public.chat_members
  add column if not exists is_favorite boolean not null default false,
  add column if not exists custom_nickname text,
  add column if not exists custom_sound text,
  add column if not exists wallpaper_override jsonb;

-- 3. Global Wallpaper Studio configuration
alter table public.chat_user_settings
  add column if not exists wallpaper_config jsonb not null default '{}'::jsonb;

-- 4. Message effects & poll/announcement types
alter table public.chat_messages
  drop constraint if exists chat_messages_message_type_check;

alter table public.chat_messages
  add constraint chat_messages_message_type_check
  check (message_type in ('text', 'image', 'video', 'document', 'audio', 'system', 'task_ref', 'project_ref', 'poll', 'announcement'));

alter table public.chat_messages
  add column if not exists effect text;

-- 5. Interactive Group Polls
create table if not exists public.chat_polls (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  creator_id uuid not null references public.profiles(id) on delete cascade,
  question text not null,
  options jsonb not null default '[]'::jsonb,
  allow_multiple boolean not null default false,
  is_closed boolean not null default false,
  closes_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  unique (message_id)
);

create index if not exists idx_chat_polls_conv on public.chat_polls(conversation_id, created_at desc);

create table if not exists public.chat_poll_votes (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.chat_polls(id) on delete cascade,
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  option_index integer not null check (option_index >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  unique (poll_id, user_id, option_index)
);

create index if not exists idx_chat_poll_votes_poll on public.chat_poll_votes(poll_id);

-- 6. Scheduled Messages
create table if not exists public.chat_scheduled_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  message_type text not null default 'text',
  effect text,
  scheduled_for timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'cancelled')),
  sent_message_id uuid references public.chat_messages(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_chat_scheduled_messages_updated_at on public.chat_scheduled_messages;
create trigger trg_chat_scheduled_messages_updated_at
  before update on public.chat_scheduled_messages
  for each row execute function public.set_updated_at();

create index if not exists idx_chat_scheduled_due on public.chat_scheduled_messages(status, scheduled_for)
  where status = 'pending';

-- 7. Message Reminders
create table if not exists public.chat_message_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  remind_at timestamptz not null,
  note text,
  is_sent boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_chat_msg_reminders_due on public.chat_message_reminders(user_id, is_sent, remind_at);

-- 8. RLS Policies
alter table public.chat_polls enable row level security;
alter table public.chat_poll_votes enable row level security;
alter table public.chat_scheduled_messages enable row level security;
alter table public.chat_message_reminders enable row level security;

drop policy if exists "Members read chat polls" on public.chat_polls;
create policy "Members read chat polls"
  on public.chat_polls for select to authenticated
  using (public.is_chat_member(conversation_id));

drop policy if exists "Members create chat polls" on public.chat_polls;
create policy "Members create chat polls"
  on public.chat_polls for insert to authenticated
  with check (creator_id = (select auth.uid()) and public.is_chat_member(conversation_id));

drop policy if exists "Creators close own chat polls" on public.chat_polls;
create policy "Creators close own chat polls"
  on public.chat_polls for update to authenticated
  using (creator_id = (select auth.uid()) or public.is_chat_admin(conversation_id))
  with check (creator_id = (select auth.uid()) or public.is_chat_admin(conversation_id));

drop policy if exists "Members read poll votes" on public.chat_poll_votes;
create policy "Members read poll votes"
  on public.chat_poll_votes for select to authenticated
  using (public.is_chat_member(conversation_id));

drop policy if exists "Members cast poll votes" on public.chat_poll_votes;
create policy "Members cast poll votes"
  on public.chat_poll_votes for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_chat_member(conversation_id));

drop policy if exists "Members retract own poll votes" on public.chat_poll_votes;
create policy "Members retract own poll votes"
  on public.chat_poll_votes for delete to authenticated
  using (user_id = (select auth.uid()) and public.is_chat_member(conversation_id));

drop policy if exists "Users manage own scheduled chat messages" on public.chat_scheduled_messages;
create policy "Users manage own scheduled chat messages"
  on public.chat_scheduled_messages for all to authenticated
  using (sender_id = (select auth.uid()) and public.is_chat_member(conversation_id))
  with check (sender_id = (select auth.uid()) and public.is_chat_member(conversation_id));

drop policy if exists "Users manage own message reminders" on public.chat_message_reminders;
create policy "Users manage own message reminders"
  on public.chat_message_reminders for all to authenticated
  using (user_id = (select auth.uid()) and public.is_chat_member(conversation_id))
  with check (user_id = (select auth.uid()) and public.is_chat_member(conversation_id));

-- 9. Enable Realtime for Polls
alter table public.chat_polls replica identity full;
alter table public.chat_poll_votes replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_polls'
  ) then
    alter publication supabase_realtime add table public.chat_polls;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_poll_votes'
  ) then
    alter publication supabase_realtime add table public.chat_poll_votes;
  end if;
end $$;
