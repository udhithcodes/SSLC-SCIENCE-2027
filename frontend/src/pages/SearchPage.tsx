import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Search } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { invalidateCache } from '../lib/cache';
import { SearchResults } from '../types';
import { QuestionCard } from '../components/QuestionCard';
import { ListPageSkeleton } from '../components/Skeletons';

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [marksFilter, setMarksFilter] = useState<string>('');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = (searchParams.get('q') || '').trim();
    setQueryInput(q);
    if (!q) {
      setResults(null);
      return;
    }
    setLoading(true);
    const params = new URLSearchParams({ q });
    if (marksFilter) params.set('marks', marksFilter);
    apiRequest<SearchResults>(`/api/search?${params.toString()}`)
      .then(setResults)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [searchParams, marksFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryInput.trim()) return;
    setSearchParams({ q: queryInput.trim() });
  };

  const handleToggleBookmark = useCallback(async (questionId: string, currentlyBookmarked: boolean) => {
    setResults((prev) =>
      prev
        ? {
            ...prev,
            questions: prev.questions.map((q) =>
              q.id === questionId ? { ...q, is_bookmarked: !currentlyBookmarked } : q,
            ),
          }
        : prev,
    );
    invalidateCache('dashboard');
    invalidateCache('bookmarks');
    invalidateCache('chapter_qs:');
    if (currentlyBookmarked) {
      apiRequest(`/api/bookmarks/${questionId}`, { method: 'DELETE' }).catch(() => {});
    } else {
      apiRequest(`/api/bookmarks/${questionId}`, { method: 'POST', body: JSON.stringify({ notes: '' }) }).catch(() => {});
    }
  }, []);

  const handleToggleCompleted = useCallback(async (questionId: string, currentlyCompleted: boolean) => {
    setResults((prev) =>
      prev
        ? {
            ...prev,
            questions: prev.questions.map((q) =>
              q.id === questionId ? { ...q, is_completed: !currentlyCompleted } : q,
            ),
          }
        : prev,
    );
    invalidateCache('dashboard');
    invalidateCache('progress');
    invalidateCache('chapter');
    apiRequest(`/api/progress/${questionId}`, {
      method: 'POST',
      body: JSON.stringify({ is_completed: !currentlyCompleted }),
    }).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
        <h1 className="font-heading text-2xl font-bold text-[#302424]">Global Syllabus Search</h1>
        <p className="mt-1 text-sm text-[#433333]">
          Search across chapter names, unit numbers, questions, and scientific keywords.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-wrap gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#AC9F92]" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="e.g., Newton, Unit 12, Snell's law, photosynthesis..."
              className="w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] py-2.5 pl-9 pr-4 text-sm text-[#302424] focus:border-[#B79E7E] focus:outline-none"
            />
          </div>
          <select
            value={marksFilter}
            onChange={(e) => setMarksFilter(e.target.value)}
            className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2.5 text-sm text-[#302424] focus:outline-none"
          >
            <option value="">All Marks</option>
            <option value="1">1-Mark</option>
            <option value="2">2-Mark</option>
            <option value="4">4-Mark</option>
            <option value="7">7-Mark</option>
          </select>
          <button
            type="submit"
            className="rounded-xl bg-[#302424] px-5 py-2.5 text-sm font-semibold text-[#FCF4EE] hover:bg-[#433333]"
          >
            Search
          </button>
        </form>
      </section>

      {loading && <ListPageSkeleton />}

      {!loading && results && (
        <div className="space-y-6">
          {results.chapters.length > 0 && (
            <section>
              <h2 className="mb-3 font-heading text-base font-bold text-[#302424]">
                Matching Chapters ({results.chapters.length})
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {results.chapters.map((ch) => (
                  <Link
                    key={ch.id}
                    to={`/unit/${ch.unit_number}`}
                    className="flex items-center gap-3 rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-4 hover:bg-[#FFFAF5]"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#302424] text-xs font-bold text-[#FCF4EE]">
                      U{ch.unit_number}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#302424]">{ch.title}</p>
                      <p className="text-xs text-[#AC9F92]">{ch.subject_name}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="mb-3 font-heading text-base font-bold text-[#302424]">
              Matching Questions ({results.questions.length})
            </h2>
            {results.questions.length === 0 ? (
              <div className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-8 text-center text-sm text-[#AC9F92]">
                <BookOpen className="mx-auto mb-2 h-6 w-6" />
                No matching questions found for "{results.query}".
              </div>
            ) : (
              <div className="space-y-4">
                {results.questions.map((q, idx) => (
                  <QuestionCard
                    key={q.id}
                    question={q}
                    displayIndex={idx + 1}
                    showChapterBadge
                    onToggleBookmark={handleToggleBookmark}
                    onToggleCompleted={handleToggleCompleted}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
