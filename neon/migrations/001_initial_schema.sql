-- SSLC Science 2027 (Tamil Nadu 10th Standard Science)
-- Complete PostgreSQL Schema for Neon PostgreSQL with UUIDs, Constraints, and Indexes

create extension if not exists "pgcrypto";

-- 1. PROFILES
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text not null default '',
  avatar_url text,
  role text not null default 'student' check (role in ('student', 'admin')),
  is_active boolean not null default true,
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. SUBJECTS
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text not null default '',
  display_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. CHAPTERS (All 23 Units)
create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  unit_number integer not null unique check (unit_number >= 1),
  title text not null,
  slug text not null unique,
  description text not null default '',
  notes_json jsonb not null default '{}'::jsonb,
  display_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. PDF UPLOADS
create table if not exists public.pdf_uploads (
  id uuid primary key default gen_random_uuid(),
  uploaded_by uuid references public.profiles(id) on delete set null,
  filename text not null,
  storage_path text not null default '',
  subject_id uuid references public.subjects(id) on delete set null,
  chapter_id uuid references public.chapters(id) on delete set null,
  status text not null default 'uploaded' check (status in ('uploaded', 'extracted', 'reviewed', 'failed')),
  extracted_count integer not null default 0,
  pending_count integer not null default 0,
  error_message text not null default '',
  raw_extract_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. QUESTIONS
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  pdf_upload_id uuid references public.pdf_uploads(id) on delete set null,
  question_number integer not null,
  original_number text not null default '',
  marks integer not null check (marks in (1, 2, 4, 7)),
  question_type text not null default 'short_answer',
  source_group text not null default 'Textbook Evaluation',
  source_section text not null default '',
  question_text text not null,
  options_json jsonb not null default '[]'::jsonb,
  match_pairs_json jsonb not null default '{}'::jsonb,
  diagrams_json jsonb not null default '[]'::jsonb,
  status text not null default 'published' check (status in ('published', 'pending', 'archived')),
  mark_confidence text not null default 'section_standard' check (mark_confidence in ('explicit', 'section_standard', 'needs_verification')),
  needs_mark_verification boolean not null default false,
  in_unit_test boolean not null default false,
  review_note text not null default '',
  pdf_page integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. ANSWERS (Strictly separated from questions for active-exam security)
create table if not exists public.answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null unique references public.questions(id) on delete cascade,
  answer_text text not null default '',
  correct_option text not null default '',
  explanation text not null default '',
  match_answers_json jsonb not null default '[]'::jsonb,
  diagrams_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. BOOKMARKS (Important Questions)
create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  notes text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, question_id)
);

-- 8. STUDENT PROGRESS
create table if not exists public.student_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  is_completed boolean not null default false,
  completed_at timestamptz,
  last_studied_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, question_id)
);

-- 9. EXAMS
create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  mode text not null check (mode in ('practice', 'exam')),
  scope_type text not null check (scope_type in ('chapter', 'subject', 'syllabus')),
  subject_id uuid references public.subjects(id) on delete set null,
  chapter_id uuid references public.chapters(id) on delete set null,
  mark_categories_json jsonb not null default '[1,2,4,7]'::jsonb,
  total_questions integer not null check (total_questions > 0),
  total_marks integer not null check (total_marks > 0),
  duration_seconds integer not null check (duration_seconds > 0),
  created_at timestamptz not null default now()
);

-- 10. EXAM QUESTIONS
create table if not exists public.exam_questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  question_order integer not null,
  marks integer not null check (marks in (1, 2, 4, 7)),
  unique (exam_id, question_order),
  unique (exam_id, question_id)
);

-- 11. EXAM ATTEMPTS
create table if not exists public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'timed_out')),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  submitted_at timestamptz,
  answers_json jsonb not null default '{}'::jsonb,
  marked_for_review_json jsonb not null default '[]'::jsonb,
  current_question_index integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 12. STUDENT RESULTS
create table if not exists public.student_results (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null unique references public.exam_attempts(id) on delete cascade,
  exam_id uuid not null references public.exams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  total_questions integer not null,
  attempted_count integer not null default 0,
  correct_count integer not null default 0,
  incorrect_count integer not null default 0,
  auto_graded_score double precision not null default 0,
  max_auto_score double precision not null default 0,
  total_marks integer not null,
  percentage double precision not null default 0,
  breakdown_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- INDEXES
create index if not exists idx_chapters_subject on public.chapters(subject_id, unit_number);
create index if not exists idx_questions_chapter_marks on public.questions(chapter_id, marks, status);
create index if not exists idx_questions_status on public.questions(status, needs_mark_verification);
create index if not exists idx_bookmarks_user on public.bookmarks(user_id);
create index if not exists idx_progress_user_chapter on public.student_progress(user_id, chapter_id);
create index if not exists idx_exam_attempts_user on public.exam_attempts(user_id, status);
create index if not exists idx_student_results_user on public.student_results(user_id, created_at desc);
