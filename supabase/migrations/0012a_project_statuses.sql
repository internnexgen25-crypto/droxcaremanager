-- 0012a_project_statuses.sql
-- Synced with live Supabase project mgexxumxesbdertwjzga
-- Extends public.project_status enum with full project lifecycle statuses.

alter type public.project_status add value if not exists 'not_started';
alter type public.project_status add value if not exists 'planning';
alter type public.project_status add value if not exists 'in_progress';
alter type public.project_status add value if not exists 'at_risk';
alter type public.project_status add value if not exists 'cancelled';
