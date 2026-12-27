-- SSLC Science 2027: Student First-Login Onboarding, Schools & Configurable Departments
-- Safe idempotent migration for Neon PostgreSQL

-- 1. SCHOOLS TABLE
create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  school_name text not null,
  normalized_name text not null unique,
  location text not null,
  district text not null default 'Erode',
  education_board text not null default 'Tamil Nadu State Board',
  classes_offered text not null default 'Classes 6 to 12 (SSLC)',
  offers_class_10 boolean not null default true,
  management_type text not null default 'Private' check (management_type in ('Government', 'Private')),
  verification_status text not null default 'pending' check (verification_status in ('verified', 'pending', 'rejected')),
  recommendation_status text not null default 'standard' check (recommendation_status in ('recommended', 'standard', 'excluded')),
  requested_by_user_id uuid references public.profiles(id) on delete set null,
  review_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. DEPARTMENTS TABLE (Admin configurable)
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  school_level text not null default 'SSLC / Class 10 & Higher Secondary',
  description text not null default '',
  display_order integer not null default 1,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. EXTEND PROFILES WITH ONBOARDING & ACADEMIC FIELDS
alter table public.profiles add column if not exists date_of_birth date;
alter table public.profiles add column if not exists gender text;
alter table public.profiles add column if not exists mobile_number text;
alter table public.profiles add column if not exists mobile_verified boolean not null default false;
alter table public.profiles add column if not exists city_location text;
alter table public.profiles add column if not exists school_id uuid references public.schools(id) on delete set null;
alter table public.profiles add column if not exists department text;
alter table public.profiles add column if not exists medium_of_study text;
alter table public.profiles add column if not exists onboarding_completed boolean not null default false;

-- 4. INDEXES
create index if not exists idx_schools_verification_recommendation
  on public.schools(verification_status, recommendation_status, district);
create index if not exists idx_profiles_school_id
  on public.profiles(school_id);
create index if not exists idx_profiles_onboarding_completed
  on public.profiles(onboarding_completed);
