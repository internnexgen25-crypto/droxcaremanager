-- ============================================================================
-- TaskFlow — Storage Buckets & Initial Reference Data
-- ============================================================================

-- Default system settings (id = 1)
insert into public.system_settings (
  id,
  company_name,
  default_timezone,
  work_hours_start,
  work_hours_end,
  escalation_hours_overdue,
  stale_task_hours,
  email_notifications_enabled
)
values (
  1,
  'TaskFlow Workspace',
  'Asia/Kolkata',
  '09:30',
  '18:30',
  24,
  48,
  true
)
on conflict (id) do nothing;

-- Starter Departments
insert into public.departments (name, description) values
  ('Engineering', 'Software engineering, architecture, and QA'),
  ('Product & Design', 'Product strategy, UI/UX design, and research'),
  ('Operations', 'Business operations, vendor management, and delivery'),
  ('Growth & Marketing', 'Marketing campaigns, content, and customer acquisition'),
  ('Finance & Legal', 'Accounting, compliance, and corporate governance')
on conflict (name) do nothing;

-- Starter Categories
insert into public.categories (name, color, description) values
  ('Deliverable', '#2563EB', 'Client or executive deliverable'),
  ('Operations', '#0F172A', 'Internal operational workflow'),
  ('Engineering', '#0284C7', 'Technical implementation or bug fix'),
  ('Review & QA', '#D97706', 'Verification, audit, or quality assurance'),
  ('Compliance', '#059669', 'Regulatory, legal, or policy requirement')
on conflict (name) do nothing;

-- Storage Buckets
insert into storage.buckets (id, name, public, file_size_limit)
values
  ('task-attachments', 'task-attachments', false, 26214400),
  ('avatars', 'avatars', true, 5242880)
on conflict (id) do nothing;

-- Storage Policies
create policy "Authenticated users can read task attachments"
  on storage.objects for select to authenticated
  using (bucket_id = 'task-attachments');

create policy "Authenticated users can upload task attachments"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'task-attachments');

create policy "Authenticated users can delete own task attachments"
  on storage.objects for delete to authenticated
  using (bucket_id = 'task-attachments' and owner = auth.uid());

create policy "Public read access for avatars"
  on storage.objects for select to public
  using (bucket_id = 'avatars');

create policy "Authenticated users upload own avatar"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars');
