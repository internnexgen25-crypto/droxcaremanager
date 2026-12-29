-- ============================================================================
-- Droxcare Manager Portal — Migration 0007:
-- Sales CRM, Meetings (GMeet / Zoom / Teams) + Busy Conflict Detection,
-- and WhatsApp-style Direct & Group Chat with Supabase Realtime.
-- ============================================================================

-- 1. Sales Leads Pipeline
create sequence if not exists public.sales_lead_code_seq start with 1 increment by 1;

create table if not exists public.sales_leads (
  id uuid primary key default gen_random_uuid(),
  lead_code text not null unique default '',
  company_name text not null,
  contact_name text not null,
  email text,
  phone text,
  deal_value numeric(12,2) not null default 0,
  stage text not null default 'new' check (stage in ('new', 'contacted', 'qualified', 'proposal', 'won', 'lost')),
  source text not null default 'Inbound',
  owner_id uuid references public.profiles(id) on delete set null,
  next_follow_up_at timestamptz,
  notes text,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create or replace function public.prepare_sales_lead_code()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  ist_year text;
  seq_num bigint;
begin
  if tg_op = 'INSERT' and (new.lead_code is null or trim(new.lead_code) = '') then
    ist_year := to_char(timezone('Asia/Kolkata', now()), 'YYYY');
    seq_num := nextval('public.sales_lead_code_seq');
    new.lead_code := 'LEAD-' || ist_year || '-' || lpad(seq_num::text, 4, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sales_leads_code on public.sales_leads;
create trigger trg_sales_leads_code
  before insert on public.sales_leads
  for each row execute function public.prepare_sales_lead_code();

drop trigger if exists trg_sales_leads_updated_at on public.sales_leads;
create trigger trg_sales_leads_updated_at
  before update on public.sales_leads
  for each row execute function public.set_updated_at();

create index if not exists idx_sales_leads_stage on public.sales_leads(stage);
create index if not exists idx_sales_leads_owner on public.sales_leads(owner_id);

-- 2. Meetings (Google Meet, Zoom, Microsoft Teams) + Availability Tracking
create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  provider text not null default 'gmeet' check (provider in ('gmeet', 'zoom', 'teams', 'custom')),
  meeting_url text,
  external_meeting_id text,
  start_at timestamptz not null,
  end_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'completed', 'cancelled')),
  host_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint chk_meeting_time_order check (end_at > start_at)
);

drop trigger if exists trg_meetings_updated_at on public.meetings;
create trigger trg_meetings_updated_at
  before update on public.meetings
  for each row execute function public.set_updated_at();

create index if not exists idx_meetings_time on public.meetings(start_at, end_at) where status <> 'cancelled';
create index if not exists idx_meetings_host on public.meetings(host_id);

create table if not exists public.meeting_participants (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  rsvp_status text not null default 'invited' check (rsvp_status in ('invited', 'accepted', 'declined', 'busy')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (meeting_id, user_id)
);

create index if not exists idx_meeting_participants_user on public.meeting_participants(user_id);

-- 3. WhatsApp-style Direct & Group Chat
create table if not exists public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  name text,
  description text,
  type text not null default 'group' check (type in ('direct', 'group')),
  avatar_color text not null default '#FF5800',
  created_by uuid not null references public.profiles(id) on delete cascade,
  last_message_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_chat_conversations_updated_at on public.chat_conversations;
create trigger trg_chat_conversations_updated_at
  before update on public.chat_conversations
  for each row execute function public.set_updated_at();

create table if not exists public.chat_members (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default timezone('utc', now()),
  last_read_at timestamptz not null default timezone('utc', now()),
  unique (conversation_id, user_id)
);

create index if not exists idx_chat_members_user on public.chat_members(user_id);
create index if not exists idx_chat_members_conv on public.chat_members(conversation_id);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_chat_messages_conv_created on public.chat_messages(conversation_id, created_at asc);

-- Security-definer membership helper to avoid recursive RLS
create or replace function public.is_chat_member(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.chat_members cm
    where cm.conversation_id = p_conversation_id
      and cm.user_id = auth.uid()
  );
$$;

revoke execute on function public.is_chat_member(uuid) from public, anon;
grant execute on function public.is_chat_member(uuid) to authenticated;

-- Update last_message_at on conversation when message inserted
create or replace function public.touch_chat_conversation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.chat_conversations
  set last_message_at = new.created_at
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists trg_chat_messages_touch on public.chat_messages;
create trigger trg_chat_messages_touch
  after insert on public.chat_messages
  for each row execute function public.touch_chat_conversation();

-- Helper: can access meeting
create or replace function public.can_access_meeting(p_meeting_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.meetings m
    where m.id = p_meeting_id
      and (
        public.is_admin_or_above()
        or m.host_id = auth.uid()
        or exists (
          select 1 from public.meeting_participants mp
          where mp.meeting_id = m.id and mp.user_id = auth.uid()
        )
      )
  );
$$;

revoke execute on function public.can_access_meeting(uuid) from public, anon;
grant execute on function public.can_access_meeting(uuid) to authenticated;

-- Enable Row Level Security
alter table public.sales_leads enable row level security;
alter table public.meetings enable row level security;
alter table public.meeting_participants enable row level security;
alter table public.chat_conversations enable row level security;
alter table public.chat_members enable row level security;
alter table public.chat_messages enable row level security;

-- Sales Leads Policies (3-tier RBAC: Super Admin / Admin manage all; Employee owns assigned/created)
create policy "Read permitted sales leads"
  on public.sales_leads for select to authenticated
  using (public.is_admin_or_above() or owner_id = auth.uid() or created_by = auth.uid());

create policy "Insert sales leads"
  on public.sales_leads for insert to authenticated
  with check (created_by = auth.uid());

create policy "Update permitted sales leads"
  on public.sales_leads for update to authenticated
  using (public.is_admin_or_above() or owner_id = auth.uid() or created_by = auth.uid())
  with check (public.is_admin_or_above() or owner_id = auth.uid() or created_by = auth.uid());

create policy "Admins delete sales leads"
  on public.sales_leads for delete to authenticated
  using (public.is_admin_or_above());

-- Meetings Policies
create policy "Read accessible meetings"
  on public.meetings for select to authenticated
  using (public.can_access_meeting(id));

create policy "Authenticated users schedule meetings"
  on public.meetings for insert to authenticated
  with check (host_id = auth.uid() or public.is_admin_or_above());

create policy "Host or admin updates meetings"
  on public.meetings for update to authenticated
  using (host_id = auth.uid() or public.is_admin_or_above())
  with check (host_id = auth.uid() or public.is_admin_or_above());

create policy "Host or admin deletes meetings"
  on public.meetings for delete to authenticated
  using (host_id = auth.uid() or public.is_admin_or_above());

create policy "Read meeting participants"
  on public.meeting_participants for select to authenticated
  using (public.can_access_meeting(meeting_id));

create policy "Add meeting participants"
  on public.meeting_participants for insert to authenticated
  with check (
    public.is_admin_or_above()
    or exists (select 1 from public.meetings m where m.id = meeting_id and m.host_id = auth.uid())
  );

create policy "Update own RSVP or admin"
  on public.meeting_participants for update to authenticated
  using (user_id = auth.uid() or public.is_admin_or_above())
  with check (user_id = auth.uid() or public.is_admin_or_above());

create policy "Remove participants by host or admin"
  on public.meeting_participants for delete to authenticated
  using (
    public.is_admin_or_above()
    or exists (select 1 from public.meetings m where m.id = meeting_id and m.host_id = auth.uid())
  );

-- Chat Policies
create policy "Read member conversations"
  on public.chat_conversations for select to authenticated
  using (public.is_chat_member(id) or public.is_admin_or_above());

create policy "Create conversations"
  on public.chat_conversations for insert to authenticated
  with check (created_by = auth.uid());

create policy "Update conversation by admin or creator"
  on public.chat_conversations for update to authenticated
  using (created_by = auth.uid() or public.is_admin_or_above())
  with check (created_by = auth.uid() or public.is_admin_or_above());

create policy "Read chat members"
  on public.chat_members for select to authenticated
  using (public.is_chat_member(conversation_id) or public.is_admin_or_above());

create policy "Add chat members"
  on public.chat_members for insert to authenticated
  with check (
    public.is_admin_or_above()
    or user_id = auth.uid()
    or exists (
      select 1 from public.chat_conversations c
      where c.id = conversation_id and c.created_by = auth.uid()
    )
    or exists (
      select 1 from public.chat_members cm
      where cm.conversation_id = chat_members.conversation_id
        and cm.user_id = auth.uid()
        and cm.role = 'admin'
    )
  );

create policy "Update own read receipt"
  on public.chat_members for update to authenticated
  using (user_id = auth.uid() or public.is_admin_or_above())
  with check (user_id = auth.uid() or public.is_admin_or_above());

create policy "Read messages in joined conversations"
  on public.chat_messages for select to authenticated
  using (public.is_chat_member(conversation_id) or public.is_admin_or_above());

create policy "Send messages to joined conversations"
  on public.chat_messages for insert to authenticated
  with check (sender_id = auth.uid() and (public.is_chat_member(conversation_id) or public.is_admin_or_above()));

-- Enable Supabase Realtime for WhatsApp-style live messaging
do $$ begin
  alter publication supabase_realtime add table public.chat_messages;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.chat_conversations;
exception when duplicate_object then null; end $$;
