import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Atom,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FlaskConical,
  Layers,
  Microscope,
  Monitor,
  Play,
  TrendingUp,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { getStaleCached, setCached } from '../lib/cache';
import { DashboardData } from '../types';
import { DashboardSkeleton } from '../components/Skeletons';

const SUBJECT_META: Record<string, { icon: JSX.Element; firstUnit: number; unitsLabel: string }> = {
  physics: { icon: <Atom className="h-5 w-5" />, firstUnit: 1, unitsLabel: 'Units 1 – 6' },
  chemistry: { icon: <FlaskConical className="h-5 w-5" />, firstUnit: 7, unitsLabel: 'Units 7 – 11' },
  biology: { icon: <Microscope className="h-5 w-5" />, firstUnit: 12, unitsLabel: 'Units 12 – 22' },
  'computer-science': { icon: <Monitor className="h-5 w-5" />, firstUnit: 23, unitsLabel: 'Unit 23' },
};

export function DashboardPage() {
  const initial = getStaleCached<DashboardData>('dashboard');
  const [data, setData] = useState<DashboardData | null>(() => initial?.data ?? null);
  const [loading, setLoading] = useState(() => !initial?.data);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const cached = getStaleCached<DashboardData>('dashboard');
    if (cached?.data) {
      setData(cached.data);
      setLoading(false);
      if (cached.isFresh) return;
    }
    apiRequest<DashboardData>('/api/dashboard')
      .then((res) => {
        if (!active) return;
        setCached('dashboard', res);
        setData(res);
      })
      .catch((e) => {
        if (active && !cached?.data) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-300 bg-red-50 p-5 text-sm text-red-900">
        {error || 'Failed to load dashboard.'}
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in">
      {/* Active Incomplete Exam Banner (above Welcome Hero, matching reference) */}
      {data.active_attempt && (
        <section className="rounded-2xl border border-[#B79E7E] bg-[#FCF4EE] p-4 sm:p-5 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#9E7B4F]" />
              <div>
                <p className="text-sm font-bold text-[#302424]">
                  Your previous {data.active_attempt.mode === 'exam' ? 'examination' : 'practice test'} is incomplete. Would you like to continue?
                </p>
                <p className="mt-0.5 text-xs text-[#433333]">
                  {data.active_attempt.title} ({data.active_attempt.total_questions} Questions) —{' '}
                  {Math.ceil(data.active_attempt.remaining_seconds / 60)} minutes remaining on timer.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/exam/${data.active_attempt.attempt_id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#433333] transition-colors"
              >
                <Play className="h-3.5 w-3.5" />
                Continue Examination
              </Link>
              <Link
                to={`/exams`}
                className="inline-flex items-center rounded-xl bg-[#9E7B4F] px-4 py-2 text-xs font-semibold text-[#FFFAF5] hover:bg-[#8A6A42] transition-colors"
              >
                All Examinations
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Dark Espresso Welcome Hero Card */}
      <section className="rounded-2xl bg-[#302424] p-5 text-[#FCF4EE] shadow-sm sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#B79E7E]">
              10th Standard Science · Tamil Nadu State Board (2026–2027)
            </p>
            <h1 className="mt-1.5 font-heading text-2xl font-bold text-[#FFFAF5] sm:text-3xl">
              Welcome, {data.profile.full_name || 'Student'}!
            </h1>
            {data.profile.school_name && (
              <p className="mt-1 text-xs font-medium text-[#B79E7E]">
                {data.profile.school_name}
                {data.profile.department ? ` · ${data.profile.department}` : ''}
                {data.profile.medium_of_study ? ` · ${data.profile.medium_of_study} Medium` : ''}
              </p>
            )}
            <p className="mt-1.5 text-sm leading-relaxed text-[#E7DCCB]">
              Study all {data.total_available_questions} official PDF questions across {data.total_chapters} units organised by 1, 2, 4, and 7 marks, or take timed mock examinations.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap lg:shrink-0">
            <Link
              to="/practice"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#9E7B4F] px-4 py-2.5 text-sm font-semibold text-[#FFFAF5] hover:bg-[#8A6A42] transition-colors"
            >
              <ClipboardCheck className="h-4 w-4" />
              Start Practice Test
            </Link>
            <Link
              to="/exams"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFFAF5] px-4 py-2.5 text-sm font-semibold text-[#302424] hover:bg-[#E7DCCB] transition-colors"
            >
              <Play className="h-4 w-4" />
              Start Mock Exam
            </Link>
          </div>
        </div>
      </section>

      {/* Summary Stats */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 sm:gap-4">
        <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4 shadow-sm">
          <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#F0EADA] text-[#302424]">
            <Layers className="h-4 w-4" />
          </div>
          <p className="mt-3 font-heading text-2xl font-bold text-[#302424]">{data.total_subjects}</p>
          <p className="text-xs font-semibold text-[#302424]">Subjects</p>
          <p className="text-[11px] text-[#AC9F92]">Physics, Chem, Bio, CS</p>
        </div>

        <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4 shadow-sm">
          <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#F0EADA] text-[#302424]">
            <BookOpen className="h-4 w-4" />
          </div>
          <p className="mt-3 font-heading text-2xl font-bold text-[#302424]">{data.total_chapters}</p>
          <p className="text-xs font-semibold text-[#302424]">Total Chapters</p>
          <p className="text-[11px] text-[#AC9F92]">Units 1 to 23</p>
        </div>

        <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4 shadow-sm">
          <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#F0EADA] text-[#302424]">
            <ClipboardCheck className="h-4 w-4" />
          </div>
          <p className="mt-3 font-heading text-2xl font-bold text-[#302424]">
            {data.total_available_questions}
          </p>
          <p className="text-xs font-semibold text-[#302424]">Available Questions</p>
          <p className="text-[11px] text-[#AC9F92]">Published Q&A Bank</p>
        </div>

        <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4 shadow-sm">
          <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <p className="mt-3 font-heading text-2xl font-bold text-[#302424]">
            {data.completed_questions}
          </p>
          <p className="text-xs font-semibold text-[#302424]">Completed</p>
          <p className="text-[11px] text-[#AC9F92]">Questions Marked Done</p>
        </div>

        <div className="col-span-2 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4 shadow-sm sm:col-span-1">
          <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
            <TrendingUp className="h-4 w-4" />
          </div>
          <p className="mt-3 font-heading text-2xl font-bold text-[#302424]">
            {data.overall_progress_percentage}%
          </p>
          <p className="text-xs font-semibold text-[#302424]">Overall Learning</p>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E7DCCB]">
            <div
              className="h-full rounded-full bg-[#302424]"
              style={{ width: `${data.overall_progress_percentage}%` }}
            />
          </div>
        </div>
      </section>

      {/* Quick Subject Links */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-heading text-lg font-bold text-[#302424]">Explore Subjects</h2>
          <Link to="/progress" className="text-xs font-semibold text-[#433333] hover:underline">
            View full progress →
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 sm:gap-4">
          {data.subject_progress.map((sp) => {
            const meta = SUBJECT_META[sp.subject_slug] || {
              icon: <BookOpen className="h-5 w-5" />,
              firstUnit: 1,
              unitsLabel: `${sp.chapters_count} Units`,
            };
            return (
              <Link
                key={sp.subject_id}
                to={`/unit/${meta.firstUnit}`}
                className="group rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4 sm:p-5 transition-all hover:border-[#B79E7E] hover:bg-[#FCF4EE]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0EADA] text-[#302424]">
                    {meta.icon}
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#AC9F92] transition-transform group-hover:translate-x-0.5 group-hover:text-[#302424]" />
                </div>
                <h3 className="mt-3 font-heading text-base font-bold text-[#302424]">
                  {sp.subject_name}
                </h3>
                <p className="text-xs text-[#AC9F92]">{meta.unitsLabel}</p>
                <div className="mt-3 flex items-center justify-between text-xs text-[#433333]">
                  <span>
                    {sp.completed_questions} / {sp.total_questions} Qs
                  </span>
                  <span className="font-semibold">{sp.percentage}%</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E7DCCB]">
                  <div
                    className="h-full rounded-full bg-[#302424]"
                    style={{ width: `${sp.percentage}%` }}
                  />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Two-Column Detail: Recently Studied & Recent Results */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-5">
          <h2 className="font-heading text-base font-bold text-[#302424]">
            Recently Studied Chapters
          </h2>
          {data.recently_studied_chapters.length === 0 ? (
            <p className="mt-3 text-sm text-[#AC9F92]">
              Select any unit from the left sidebar and mark questions completed to track your study history.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {data.recently_studied_chapters.map((ch) => (
                <Link
                  key={ch.chapter_id}
                  to={`/unit/${ch.unit_number}`}
                  className="flex items-center justify-between rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-3.5 py-2.5 hover:bg-[#E7DCCB]/50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#302424]">
                      Unit {ch.unit_number} – {ch.title}
                    </p>
                    <p className="text-xs text-[#AC9F92]">{ch.subject_name}</p>
                  </div>
                  <span className="ml-3 shrink-0 rounded-md bg-[#E7DCCB] px-2 py-0.5 text-xs font-semibold text-[#302424]">
                    {ch.completed_questions}/{ch.total_questions}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-base font-bold text-[#302424]">
              Recent Examination Results
            </h2>
            <Link to="/exams" className="text-xs font-semibold text-[#433333] hover:underline">
              New Exam →
            </Link>
          </div>
          {data.recent_results.length === 0 ? (
            <p className="mt-3 text-sm text-[#AC9F92]">
              No tests submitted yet. Try a Practice Test or Mock Examination!
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {data.recent_results.map((res) => (
                <Link
                  key={res.result_id}
                  to={`/exam/${res.attempt_id}/result`}
                  className="flex items-center justify-between rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] px-3.5 py-2.5 hover:bg-[#E7DCCB]/50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#302424]">{res.title}</p>
                    <p className="text-xs capitalize text-[#AC9F92]">
                      {res.mode} · {res.correct_count}/{res.total_questions} auto-graded correct
                    </p>
                  </div>
                  <span className="ml-3 shrink-0 rounded-md bg-[#302424] px-2.5 py-1 text-xs font-semibold text-[#FCF4EE]">
                    {res.percentage}%
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Bookmarked Important Questions + Quick Practice Tests */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-heading text-base font-bold text-[#302424]">
              <Bookmark className="h-4 w-4 text-[#9E7B4F]" />
              Important Bookmarked Questions
            </h2>
            <Link to="/bookmarks" className="text-xs font-semibold text-[#433333] hover:underline">
              View all →
            </Link>
          </div>
          {data.bookmarked_questions.length === 0 ? (
            <p className="mt-3 text-sm text-[#AC9F92]">
              No bookmarked questions yet. Click "Mark Important" on any question to save it here.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {data.bookmarked_questions.map((q) => (
                <Link
                  key={q.id}
                  to={`/unit/${q.unit_number}`}
                  className="block rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] p-3 hover:bg-[#E7DCCB]/50 transition-colors"
                >
                  <div className="mb-1 flex items-center gap-2">
                    <span className="rounded bg-[#E7DCCB] px-1.5 py-0.5 text-[11px] font-semibold text-[#302424]">
                      {q.marks}M
                    </span>
                    <span className="text-xs text-[#AC9F92]">
                      Unit {q.unit_number} · {q.chapter_title}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-sm text-[#302424]">{q.question_text}</p>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-5">
          <h2 className="font-heading text-base font-bold text-[#302424]">
            Quick Practice & Mock Tests
          </h2>
          <p className="mt-1 text-xs text-[#433333]">
            Launch a targeted test by subject, chapter, or the official 75-mark SSLC blueprint.
          </p>
          <div className="mt-3 space-y-2.5">
            <Link
              to="/exams?blueprint=1"
              className="flex flex-col gap-2 rounded-lg border border-[#B79E7E] bg-[#FCF4EE] p-3.5 hover:bg-[#E7DCCB]/50 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm font-semibold text-[#302424]">
                  Full Syllabus 75-Mark Mock Examination
                </p>
                <p className="text-xs text-[#AC9F92]">
                  12×1M + 7×2M + 7×4M + 3×7M · 180 Minutes
                </p>
              </div>
              <span className="w-fit rounded-lg bg-[#302424] px-3 py-1.5 text-xs font-semibold text-[#FCF4EE]">
                Start
              </span>
            </Link>

            <Link
              to="/practice"
              className="flex flex-col gap-2 rounded-lg border border-[#E7DCCB] bg-[#FCF4EE] p-3.5 hover:bg-[#E7DCCB]/50 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm font-semibold text-[#302424]">
                  1-Mark Quick Revision Drill
                </p>
                <p className="text-xs text-[#AC9F92]">
                  MCQs, Fill in the Blanks, True/False, Assertion-Reason
                </p>
              </div>
              <span className="w-fit rounded-lg border border-[#302424] px-3 py-1.5 text-xs font-semibold text-[#302424]">
                Configure
              </span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
