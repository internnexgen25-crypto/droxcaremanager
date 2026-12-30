-- 0016_enterprise_whatsapp_chat.sql
-- Upgrades existing Chat tables into a full WhatsApp-style Enterprise Communication System
-- with real-time delivery/read receipts, attachments (media/docs/voice), reactions, replies,
-- forwarding, edit history, delete-for-me/everyone, pins, saved messages, chat settings,
-- strict privacy RLS (no unrestricted admin reading of private chats), and aggregate admin metrics.

-- 1. Profile status message & last_seen tracking
alter table public.profiles
  add column if not exists status_message text default 'Available in Droxcare Manager Portal',
  add column if not exists last_seen_at timestamptz default timezone('utc', now());

-- 2. Extend chat_conversations (Project/Team integration, group permissions, avatar image)
alter table public.chat_conversations
  drop constraint if exists chat_conversations_type_check;

alter table public.chat_conversations
  add constraint chat_conversations_type_check
  check (type in ('direct', 'group', 'project', 'team'));

alter table public.chat_conversations
  add column if not exists project_id uuid references public.projects(id) on delete set null,
  add column if not exists team_id uuid references public.teams(id) on delete set null,
  add column if not exists avatar_url text,
  add column if not exists only_admins_send boolean not null default false,
  add column if not exists only_admins_edit boolean not null default true;

create index if not exists idx_chat_conversations_project on public.chat_conversations(project_id) where project_id is not null;
create index if not exists idx_chat_conversations_team on public.chat_conversations(team_id) where team_id is not null;

-- 3. Extend chat_members (Pin, archive, mute, mark unread, clear/delete for me, delivered cursor)
alter table public.chat_members
  add column if not exists is_pinned boolean not null default false,
  add column if not exists is_archived boolean not null default false,
  add column if not exists is_muted boolean not null default false,
  add column if not exists is_marked_unread boolean not null default false,
  add column if not exists cleared_at timestamptz,
  add column if not exists deleted_at timestamptz,
  add column if not exists last_delivered_at timestamptz not null default timezone('utc', now());

-- 4. Extend chat_messages (Types, replies, forwarding, edits, delete for me/everyone, task/project links)
alter table public.chat_messages
  add column if not exists message_type text not null default 'text'
    check (message_type in ('text', 'image', 'video', 'document', 'audio', 'system', 'task_ref', 'project_ref')),
  add column if not exists reply_to_id uuid references public.chat_messages(id) on delete set null,
  add column if not exists forwarded_from_id uuid references public.chat_messages(id) on delete set null,
  add column if not exists forwarded_from_name text,
  add column if not exists edited_at timestamptz,
  add column if not exists edit_history jsonb not null default '[]'::jsonb,
  add column if not exists deleted_for_everyone_at timestamptz,
  add column if not exists deleted_for_user_ids uuid[] not null default '{}',
  add column if not exists linked_task_id uuid references public.tasks(id) on delete set null,
  add column if not exists linked_project_id uuid references public.projects(id) on delete set null,
  add column if not exists mentions uuid[] not null default '{}',
  add column if not exists metadata jsonb not null default '{}'::jsonb;

create index if not exists idx_chat_messages_reply on public.chat_messages(reply_to_id) where reply_to_id is not null;
create index if not exists idx_chat_messages_conv_desc on public.chat_messages(conversation_id, created_at desc);

-- 5. New Tables: attachments, reactions, per-recipient receipts, pinned messages, saved messages, user chat settings
create table if not exists public.chat_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  uploader_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  file_size bigint not null check (file_size >= 0),
  attachment_kind text not null check (attachment_kind in ('image', 'video', 'document', 'audio')),
  duration_seconds integer,
  caption text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_chat_attachments_conv on public.chat_attachments(conversation_id, created_at desc);
create index if not exists idx_chat_attachments_msg on public.chat_attachments(message_id);

create table if not exists public.chat_message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (message_id, user_id, emoji)
);

create index if not exists idx_chat_reactions_msg on public.chat_message_reactions(message_id);
create index if not exists idx_chat_reactions_conv on public.chat_message_reactions(conversation_id);

create table if not exists public.chat_message_receipts (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  delivered_at timestamptz,
  read_at timestamptz,
  unique (message_id, user_id)
);

create index if not exists idx_chat_receipts_msg on public.chat_message_receipts(message_id);
create index if not exists idx_chat_receipts_conv_user on public.chat_message_receipts(conversation_id, user_id);

create table if not exists public.chat_pinned_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  pinned_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  unique (conversation_id, message_id)
);

create index if not exists idx_chat_pins_conv on public.chat_pinned_messages(conversation_id, created_at desc);

create table if not exists public.chat_saved_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, message_id)
);

create index if not exists idx_chat_saved_user on public.chat_saved_messages(user_id, created_at desc);

create table if not exists public.chat_user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  sound_enabled boolean not null default true,
  desktop_notifications boolean not null default false,
  read_receipts_enabled boolean not null default true,
  show_last_seen boolean not null default true,
  show_online_status boolean not null default true,
  enter_to_send boolean not null default true,
  auto_download_media boolean not null default true,
  wallpaper text not null default 'default',
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_chat_user_settings_updated_at on public.chat_user_settings;
create trigger trg_chat_user_settings_updated_at
  before update on public.chat_user_settings
  for each row execute function public.set_updated_at();

-- 6. Security helpers & triggers
create or replace function public.is_chat_admin(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = 'public'
as $$
  select exists (
    select 1 from public.chat_members cm
    where cm.conversation_id = p_conversation_id
      and cm.user_id = (select auth.uid())
      and cm.role = 'admin'
  );
$$;

revoke execute on function public.is_chat_admin(uuid) from public, anon;
grant execute on function public.is_chat_admin(uuid) to authenticated;

create or replace function public.touch_chat_conversation()
returns trigger
language plpgsql
security definer
set search_path = 'public'
as $$
begin
  update public.chat_conversations
  set last_message_at = new.created_at
  where id = new.conversation_id;

  update public.chat_members
  set deleted_at = null,
      is_marked_unread = false
  where conversation_id = new.conversation_id
    and deleted_at is not null;

  return new;
end;
$$;

revoke execute on function public.touch_chat_conversation() from public, anon, authenticated;

-- Safe aggregate analytics for Admins/Super Admins (no message body access!)
create or replace function public.get_chat_admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = 'public'
as $$
declare
  res jsonb;
begin
  if not public.is_admin_or_above() then
    raise exception 'Forbidden: Administrator access required.';
  end if;

  select jsonb_build_object(
    'total_conversations', (select count(*) from public.chat_conversations),
    'direct_count', (select count(*) from public.chat_conversations where type = 'direct'),
    'group_count', (select count(*) from public.chat_conversations where type = 'group'),
    'project_count', (select count(*) from public.chat_conversations where type = 'project'),
    'team_count', (select count(*) from public.chat_conversations where type = 'team'),
    'active_conversations_24h', (
      select count(*) from public.chat_conversations
      where last_message_at >= timezone('utc', now()) - interval '24 hours'
    ),
    'total_messages', (select count(*) from public.chat_messages),
    'messages_today', (
      select count(*) from public.chat_messages
      where created_at >= date_trunc('day', timezone('Asia/Kolkata', now())) at time zone 'Asia/Kolkata'
    ),
    'messages_7d', (
      select count(*) from public.chat_messages
      where created_at >= timezone('utc', now()) - interval '7 days'
    ),
    'attachments_count', (select count(*) from public.chat_attachments),
    'storage_bytes', coalesce((select sum(file_size) from public.chat_attachments), 0)
  ) into res;

  return res;
end;
$$;

revoke execute on function public.get_chat_admin_overview() from public, anon;
grant execute on function public.get_chat_admin_overview() to authenticated;

-- 7. Strict Privacy-First RLS Policies
alter table public.chat_attachments enable row level security;
alter table public.chat_message_reactions enable row level security;
alter table public.chat_message_receipts enable row level security;
alter table public.chat_pinned_messages enable row level security;
alter table public.chat_saved_messages enable row level security;
alter table public.chat_user_settings enable row level security;

-- Tighten core chat SELECT policies so non-member admins cannot read private conversations
drop policy if exists "Read member conversations" on public.chat_conversations;
create policy "Read member conversations"
  on public.chat_conversations for select to authenticated
  using (created_by = (select auth.uid()) or public.is_chat_member(id));

drop policy if exists "Update conversation by admin or creator" on public.chat_conversations;
create policy "Update conversation by admin or creator"
  on public.chat_conversations for update to authenticated
  using (created_by = (select auth.uid()) or public.is_chat_admin(id))
  with check (created_by = (select auth.uid()) or public.is_chat_admin(id));

drop policy if exists "Read chat members" on public.chat_members;
create policy "Read chat members"
  on public.chat_members for select to authenticated
  using (
    public.is_chat_member(conversation_id)
    or exists (
      select 1 from public.chat_conversations c
      where c.id = chat_members.conversation_id and c.created_by = (select auth.uid())
    )
  );

drop policy if exists "Add chat members" on public.chat_members;
create policy "Add chat members"
  on public.chat_members for insert to authenticated
  with check (
    public.is_chat_admin(conversation_id)
    or user_id = (select auth.uid())
    or exists (
      select 1 from public.chat_conversations c
      where c.id = chat_members.conversation_id and c.created_by = (select auth.uid())
    )
  );

drop policy if exists "Update own read receipt" on public.chat_members;
create policy "Update own or admin chat member"
  on public.chat_members for update to authenticated
  using (user_id = (select auth.uid()) or public.is_chat_admin(conversation_id))
  with check (user_id = (select auth.uid()) or public.is_chat_admin(conversation_id));

drop policy if exists "Leave or remove chat member" on public.chat_members;
create policy "Leave or remove chat member"
  on public.chat_members for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_chat_admin(conversation_id));

drop policy if exists "Read messages in joined conversations" on public.chat_messages;
create policy "Read messages in joined conversations"
  on public.chat_messages for select to authenticated
  using (public.is_chat_member(conversation_id));

drop policy if exists "Send messages to joined conversations" on public.chat_messages;
create policy "Send messages to joined conversations"
  on public.chat_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.is_chat_member(conversation_id)
  );

drop policy if exists "Members update messages in joined conversations" on public.chat_messages;
create policy "Members update messages in joined conversations"
  on public.chat_messages for update to authenticated
  using (public.is_chat_member(conversation_id))
  with check (public.is_chat_member(conversation_id));

-- Attachments
drop policy if exists "Members read chat attachments" on public.chat_attachments;
create policy "Members read chat attachments"
  on public.chat_attachments for select to authenticated
  using (public.is_chat_member(conversation_id));

drop policy if exists "Members insert own chat attachments" on public.chat_attachments;
create policy "Members insert own chat attachments"
  on public.chat_attachments for insert to authenticated
  with check (uploader_id = (select auth.uid()) and public.is_chat_member(conversation_id));

-- Reactions
drop policy if exists "Members read reactions" on public.chat_message_reactions;
create policy "Members read reactions"
  on public.chat_message_reactions for select to authenticated
  using (public.is_chat_member(conversation_id));

drop policy if exists "Members toggle own reactions" on public.chat_message_reactions;
create policy "Members toggle own reactions"
  on public.chat_message_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_chat_member(conversation_id));

drop policy if exists "Members remove own reactions" on public.chat_message_reactions;
create policy "Members remove own reactions"
  on public.chat_message_reactions for delete to authenticated
  using (user_id = (select auth.uid()) and public.is_chat_member(conversation_id));

-- Receipts
drop policy if exists "Members read receipts" on public.chat_message_receipts;
create policy "Members read receipts"
  on public.chat_message_receipts for select to authenticated
  using (public.is_chat_member(conversation_id));

drop policy if exists "Members upsert own receipts" on public.chat_message_receipts;
create policy "Members upsert own receipts"
  on public.chat_message_receipts for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_chat_member(conversation_id));

drop policy if exists "Members update own receipts" on public.chat_message_receipts;
create policy "Members update own receipts"
  on public.chat_message_receipts for update to authenticated
  using (user_id = (select auth.uid()) and public.is_chat_member(conversation_id))
  with check (user_id = (select auth.uid()) and public.is_chat_member(conversation_id));

-- Pinned Messages
drop policy if exists "Members read pinned messages" on public.chat_pinned_messages;
create policy "Members read pinned messages"
  on public.chat_pinned_messages for select to authenticated
  using (public.is_chat_member(conversation_id));

drop policy if exists "Members pin messages" on public.chat_pinned_messages;
create policy "Members pin messages"
  on public.chat_pinned_messages for insert to authenticated
  with check (pinned_by = (select auth.uid()) and public.is_chat_member(conversation_id));

drop policy if exists "Members unpin messages" on public.chat_pinned_messages;
create policy "Members unpin messages"
  on public.chat_pinned_messages for delete to authenticated
  using (public.is_chat_member(conversation_id));

-- Saved Messages
drop policy if exists "Users manage own saved messages" on public.chat_saved_messages;
create policy "Users manage own saved messages"
  on public.chat_saved_messages for all to authenticated
  using (user_id = (select auth.uid()) and public.is_chat_member(conversation_id))
  with check (user_id = (select auth.uid()) and public.is_chat_member(conversation_id));

-- User Chat Settings
drop policy if exists "Users read peer chat settings" on public.chat_user_settings;
create policy "Users read peer chat settings"
  on public.chat_user_settings for select to authenticated
  using (true);

drop policy if exists "Users manage own chat settings" on public.chat_user_settings;
create policy "Users manage own chat settings"
  on public.chat_user_settings for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users update own chat settings" on public.chat_user_settings;
create policy "Users update own chat settings"
  on public.chat_user_settings for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 8. Private Storage Bucket for Chat Media, Documents & Voice Messages
insert into storage.buckets (id, name, public, file_size_limit)
values ('chat-media', 'chat-media', false, 52428800)
on conflict (id) do nothing;

drop policy if exists "Chat members read conversation media" on storage.objects;
create policy "Chat members read conversation media"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'chat-media'
    and split_part(name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
    and public.is_chat_member(split_part(name, '/', 1)::uuid)
  );

drop policy if exists "Chat members upload conversation media" on storage.objects;
create policy "Chat members upload conversation media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'chat-media'
    and owner = (select auth.uid())
    and split_part(name, '/', 1) ~ '^[0-9a-fA-F-]{36}$'
    and public.is_chat_member(split_part(name, '/', 1)::uuid)
  );

drop policy if exists "Chat uploaders delete own conversation media" on storage.objects;
create policy "Chat uploaders delete own conversation media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'chat-media'
    and owner = (select auth.uid())
  );

-- 9. Realtime Publication & Replica Identity for Live Updates across Devices
alter table public.chat_messages replica identity full;
alter table public.chat_conversations replica identity full;
alter table public.chat_members replica identity full;
alter table public.chat_message_reactions replica identity full;
alter table public.chat_message_receipts replica identity full;
alter table public.chat_pinned_messages replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_members'
  ) then
    alter publication supabase_realtime add table public.chat_members;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_attachments'
  ) then
    alter publication supabase_realtime add table public.chat_attachments;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_message_reactions'
  ) then
    alter publication supabase_realtime add table public.chat_message_reactions;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_message_receipts'
  ) then
    alter publication supabase_realtime add table public.chat_message_receipts;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_pinned_messages'
  ) then
    alter publication supabase_realtime add table public.chat_pinned_messages;
  end if;
end $$;
