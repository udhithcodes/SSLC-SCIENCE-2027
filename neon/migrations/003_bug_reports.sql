-- SSLC Science 2027: BugDrop Integrated Bug Reports Table
-- Safe idempotent migration for Neon PostgreSQL

create table if not exists public.bug_reports (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique,
  project_key text not null default 'sslc-science-2027',
  reporter_user_id uuid references public.profiles(id) on delete set null,
  reporter_name text not null default '',
  reporter_email text not null default '',
  title text not null,
  description text not null default '',
  category text not null default 'bug' check (category in ('bug', 'ui', 'performance', 'feature', 'other')),
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high', 'critical')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
  page_url text not null default '',
  environment_json jsonb not null default '{}'::jsonb,
  console_errors_json jsonb not null default '[]'::jsonb,
  network_errors_json jsonb not null default '[]'::jsonb,
  breadcrumbs_json jsonb not null default '[]'::jsonb,
  screenshots_json jsonb not null default '[]'::jsonb,
  metadata_json jsonb not null default '{}'::jsonb,
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bug_reports_status_created
  on public.bug_reports(status, created_at desc);
create index if not exists idx_bug_reports_project_key
  on public.bug_reports(project_key);
