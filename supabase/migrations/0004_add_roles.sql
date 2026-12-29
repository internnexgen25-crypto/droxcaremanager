-- ============================================================================
-- Founder's Portal — Migration 0004: Expand user_role enum for 5-tier RBAC
-- Reason: Support Super Admin, Admin, Manager, Team Lead, and Member roles
-- while preserving backward compatibility with existing super_admin/admin/member.
-- Note: Enum values are added in their own migration before being referenced
-- in SQL functions/policies in 0005.
-- ============================================================================

alter type public.user_role add value if not exists 'manager';
alter type public.user_role add value if not exists 'team_lead';
