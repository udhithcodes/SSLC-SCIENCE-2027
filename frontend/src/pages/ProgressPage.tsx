import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, CheckCircle2, Circle, Layers } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { getStaleCached, setCached } from '../lib/cache';
import { ProgressSummary } from '../types';
import { ListPageSkeleton } from '../components/Skeletons';

export function ProgressPage() {
  const initial = getStaleCached<ProgressSummary>('progress');
  const [progress, setProgress] = useState<ProgressSummary | null>(() => initial?.data ?? null);
  const [loading, setLoading] = useState(() => !initial?.data);

  useEffect(() => {
    let active = true;
    const cached = getStaleCached<ProgressSummary>('progress');
    if (cached?.data) {
      setProgress(cached.data);
      setLoading(false);
      if (cached.isFresh) return;
    }
    apiRequest<ProgressSummary>('/api/progress')
      .then((res) => {
        if (!active) return;
        setCached('progress', res);
        setProgress(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <ListPageSkeleton />;
  }

  if (!progress) {
    return (
      <div className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-6 text-sm text-[#433333]">
        Could not load progress summary.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
        <h1 className="flex items-center gap-2 font-heading text-2xl font-bold text-[#302424]">
          <BarChart3 className="h-6 w-6 text-[#B79E7E]" />
          My Learning Progress
        </h1>
        <p className="mt-1 text-sm text-[#433333]">
          Track your completion across all 23 units and 4 science subjects.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4">
            <p className="text-xs text-[#AC9F92]">Total Questions</p>
            <p className="mt-1 font-heading text-2xl font-bold text-[#302424]">
              {progress.total_questions}
            </p>
          </div>
          <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4">
            <p className="flex items-center gap-1 text-xs text-[#AC9F92]">
              <CheckCircle2 className="h-3.5 w-3.5" /> Completed
            </p>
            <p className="mt-1 font-heading text-2xl font-bold text-[#302424]">
              {progress.completed_questions}
            </p>
          </div>
          <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4">
            <p className="flex items-center gap-1 text-xs text-[#AC9F92]">
              <Circle className="h-3.5 w-3.5" /> Remaining
            </p>
            <p className="mt-1 font-heading text-2xl font-bold text-[#302424]">
              {progress.remaining_questions}
            </p>
          </div>
          <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4">
            <p className="flex items-center gap-1 text-xs text-[#AC9F92]">
              <Layers className="h-3.5 w-3.5" /> Completion
            </p>
            <p className="mt-1 font-heading text-2xl font-bold text-[#302424]">
              {progress.overall_percentage}%
            </p>
          </div>
        </div>
      </section>

      {/* Subject-wise Progress */}
      <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
        <h2 className="font-heading text-lg font-bold text-[#302424]">Subject-wise Progress</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {progress.subject_progress.map((sp) => (
            <div key={sp.subject_id} className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-base font-bold text-[#302424]">
                  {sp.subject_name}
                </h3>
                <span className="text-sm font-bold text-[#302424]">{sp.percentage}%</span>
              </div>
              <p className="mt-0.5 text-xs text-[#AC9F92]">
                {sp.completed_questions} completed · {sp.remaining_questions} remaining
              </p>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#E7DCCB]">
                <div className="h-full rounded-full bg-[#302424]" style={{ width: `${sp.percentage}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Chapter-wise Progress */}
      <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
        <h2 className="font-heading text-lg font-bold text-[#302424]">
          Chapter-wise Completion (All 23 Units)
        </h2>
        <div className="mt-4 overflow-x-auto rounded-xl border border-[#E7DCCB] bg-[#FFFAF5]">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#E7DCCB]/60 text-xs uppercase text-[#302424]">
              <tr>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Completed</th>
                <th className="px-4 py-3">Remaining</th>
                <th className="px-4 py-3">Progress</th>
              </tr>
            </thead>
            <tbody>
              {progress.chapter_progress.map((cp) => (
                <tr key={cp.chapter_id} className="border-t border-[#E7DCCB]/60 hover:bg-[#F0EADA]/40">
                  <td className="px-4 py-3 font-medium text-[#302424]">
                    <Link to={`/unit/${cp.unit_number}`} className="hover:underline">
                      Unit {cp.unit_number} – {cp.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#433333]">{cp.subject_name}</td>
                  <td className="px-4 py-3 text-xs font-semibold text-[#302424]">
                    {cp.completed_questions} / {cp.total_questions}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#AC9F92]">{cp.remaining_questions}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-[#E7DCCB]">
                        <div
                          className="h-full rounded-full bg-[#302424]"
                          style={{ width: `${cp.percentage}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-[#302424]">{cp.percentage}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
