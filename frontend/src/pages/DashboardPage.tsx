import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Atom,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FlaskConical,
  Layers,
  Microscope,
  Monitor,
  Play,
  Trophy,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { DashboardData } from '../types';

const SUBJECT_META: Record<string, { icon: JSX.Element; firstUnit: number; unitsLabel: string }> = {
  physics: { icon: <Atom className="h-5 w-5" />, firstUnit: 1, unitsLabel: 'Units 1 – 6' },
  chemistry: { icon: <FlaskConical className="h-5 w-5" />, firstUnit: 7, unitsLabel: 'Units 7 – 11' },
  biology: { icon: <Microscope className="h-5 w-5" />, firstUnit: 12, unitsLabel: 'Units 12 – 22' },
  'computer-science': { icon: <Monitor className="h-5 w-5" />, firstUnit: 23, unitsLabel: 'Unit 23' },
};

export function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<DashboardData>('/api/dashboard')
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-2xl bg-[#FCF4EE]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-[#FCF4EE]" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-300 bg-red-50 p-5 text-sm text-red-900">
        {error || 'Failed to load dashboard.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#B79E7E]">
              10th Standard Science · Student Dashboard
            </p>
            <h1 className="mt-1 font-heading text-2xl font-bold text-[#302424] sm:text-3xl">
              Welcome back, {data.profile.full_name || 'Student'}
            </h1>
            <p className="mt-1 text-sm text-[#433333]">
              Continue learning across all 23 units or test your readiness with timed mock examinations.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/practice"
              className="inline-flex items-center gap-2 rounded-xl border border-[#302424] bg-[#FFFAF5] px-4 py-2.5 text-sm font-semibold text-[#302424] hover:bg-[#E7DCCB] transition-colors"
            >
              <ClipboardCheck className="h-4 w-4" />
              Practice Test
            </Link>
            <Link
              to="/exams"
              className="inline-flex items-center gap-2 rounded-xl bg-[#302424] px-4 py-2.5 text-sm font-semibold text-[#FCF4EE] hover:bg-[#433333] transition-colors"
            >
              <Play className="h-4 w-4" />
              Start Mock Exam
            </Link>
          </div>
        </div>

        {/* Active Exam Resume Banner */}
        {data.active_attempt && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B79E7E] bg-[#FFFAF5] p-4">
            <div className="flex items-center gap-3">
              <Clock className="h-5 w-5 text-[#302424]" />
              <div>
                <p className="text-sm font-semibold text-[#302424]">
                  In-Progress {data.active_attempt.mode === 'exam' ? 'Mock Exam' : 'Practice Test'}:{' '}
                  {data.active_attempt.title}
                </p>
                <p className="text-xs text-[#433333]">
                  {Math.ceil(data.active_attempt.remaining_seconds / 60)} minutes remaining
                </p>
              </div>
            </div>
            <Link
              to={`/exam/${data.active_attempt.attempt_id}`}
              className="rounded-lg bg-[#302424] px-3.5 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#433333]"
            >
              Resume Test
            </Link>
          </div>
        )}
      </section>

      {/* Summary Stats */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-4">
          <div className="flex items-center justify-between text-[#AC9F92]">
            <span className="text-xs font-medium">Subjects</span>
            <Layers className="h-4 w-4" />
          </div>
          <p className="mt-2 font-heading text-2xl font-bold text-[#302424]">{data.total_subjects}</p>
        </div>
        <div className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-4">
          <div className="flex items-center justify-between text-[#AC9F92]">
            <span className="text-xs font-medium">Chapters</span>
            <BookOpen className="h-4 w-4" />
          </div>
          <p className="mt-2 font-heading text-2xl font-bold text-[#302424]">{data.total_chapters}</p>
        </div>
        <div className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-4">
          <div className="flex items-center justify-between text-[#AC9F92]">
            <span className="text-xs font-medium">Total Questions</span>
            <ClipboardCheck className="h-4 w-4" />
          </div>
          <p className="mt-2 font-heading text-2xl font-bold text-[#302424]">
            {data.total_available_questions}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-4">
          <div className="flex items-center justify-between text-[#AC9F92]">
            <span className="text-xs font-medium">Completed</span>
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <p className="mt-2 font-heading text-2xl font-bold text-[#302424]">
            {data.completed_questions}
          </p>
        </div>
        <div className="col-span-2 rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-4 lg:col-span-1">
          <div className="flex items-center justify-between text-[#AC9F92]">
            <span className="text-xs font-medium">Overall Progress</span>
            <Trophy className="h-4 w-4" />
          </div>
          <p className="mt-2 font-heading text-2xl font-bold text-[#302424]">
            {data.overall_progress_percentage}%
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E7DCCB]">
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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
                className="group rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-5 transition-all hover:border-[#B79E7E] hover:bg-[#FFFAF5]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E7DCCB]/70 text-[#302424]">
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

      {/* Two-Column Detail: Recently Studied & Upcoming Practice / Results */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recently Studied Chapters */}
        <section className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-5">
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
                  className="flex items-center justify-between rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3.5 py-2.5 hover:bg-[#E7DCCB]/50 transition-colors"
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

        {/* Recent Exam Results */}
        <section className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-5">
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
                  className="flex items-center justify-between rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3.5 py-2.5 hover:bg-[#E7DCCB]/50 transition-colors"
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
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-heading text-base font-bold text-[#302424]">
              <Bookmark className="h-4 w-4 text-[#B79E7E]" />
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
                  className="block rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] p-3 hover:bg-[#E7DCCB]/50 transition-colors"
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

        {/* Recommended Practice Tests */}
        <section className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-5">
          <h2 className="font-heading text-base font-bold text-[#302424]">
            Quick Practice & Mock Tests
          </h2>
          <p className="mt-1 text-xs text-[#433333]">
            Launch a targeted test by subject, chapter, or the official 75-mark SSLC blueprint.
          </p>
          <div className="mt-3 space-y-2.5">
            <Link
              to="/exams?blueprint=1"
              className="flex items-center justify-between rounded-lg border border-[#B79E7E] bg-[#FFFAF5] p-3.5 hover:bg-[#E7DCCB]/50"
            >
              <div>
                <p className="text-sm font-semibold text-[#302424]">
                  Full Syllabus 75-Mark Mock Examination
                </p>
                <p className="text-xs text-[#AC9F92]">
                  12×1M + 7×2M + 7×4M + 3×7M · 180 Minutes
                </p>
              </div>
              <span className="rounded-lg bg-[#302424] px-3 py-1.5 text-xs font-semibold text-[#FCF4EE]">
                Start
              </span>
            </Link>

            <Link
              to="/practice"
              className="flex items-center justify-between rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] p-3.5 hover:bg-[#E7DCCB]/50"
            >
              <div>
                <p className="text-sm font-semibold text-[#302424]">
                  1-Mark Quick Revision Drill
                </p>
                <p className="text-xs text-[#AC9F92]">
                  MCQs, Fill in the Blanks, True/False, Assertion-Reason
                </p>
              </div>
              <span className="rounded-lg border border-[#302424] px-3 py-1.5 text-xs font-semibold text-[#302424]">
                Configure
              </span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
