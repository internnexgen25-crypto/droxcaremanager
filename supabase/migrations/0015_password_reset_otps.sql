-- 0015_password_reset_otps.sql
-- Stores HMAC-hashed 6-digit password reset OTPs sent through the portal's own
-- SMTP/Resend email pipeline (bypassing Supabase Auth's default reset emails).
-- Strict defense-in-depth: RLS enabled with no public/authenticated policies and
-- table privileges revoked from anon/authenticated; only server service_role accesses it.

create table if not exists public.password_reset_otps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  email text not null,
  otp_hash text not null,
  attempts integer not null default 0 check (attempts >= 0),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_password_reset_otps_email_created
  on public.password_reset_otps (lower(email), created_at desc);

alter table public.password_reset_otps enable row level security;

revoke all on table public.password_reset_otps from public, anon, authenticated;
