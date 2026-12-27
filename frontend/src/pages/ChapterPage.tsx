import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Play,
  Search,
} from 'lucide-react';
import { apiRequest, resolveAssetUrl } from '../lib/api';
import { getStaleCached, invalidateCache, setCached } from '../lib/cache';
import { ChapterDetail, Question } from '../types';
import { QuestionCard } from '../components/QuestionCard';
import { ChapterSkeleton } from '../components/Skeletons';

const MARK_TABS: Array<{ marks: 1 | 2 | 4 | 7; label: string }> = [
  { marks: 1, label: '1-Mark' },
  { marks: 2, label: '2-Mark' },
  { marks: 4, label: '4-Mark' },
  { marks: 7, label: '7-Mark' },
];

const PAGE_BATCH = 20;

export function ChapterPage() {
  const { unitNumber } = useParams<{ unitNumber: string }>();
  const unitNum = Number(unitNumber || 1);

  const chapKey = `chapter:${unitNum}`;
  const qKey = `chapter_qs:${unitNum}`;
  const cachedChap = getStaleCached<ChapterDetail>(chapKey);
  const cachedQs = getStaleCached<Question[]>(qKey);

  const [chapter, setChapter] = useState<ChapterDetail | null>(() => cachedChap?.data ?? null);
  const [questions, setQuestions] = useState<Question[]>(() => cachedQs?.data ?? []);
  const [activeMarks, setActiveMarks] = useState<1 | 2 | 4 | 7>(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [globalShowAnswers, setGlobalShowAnswers] = useState<boolean | undefined>(undefined);
  const [showNotes, setShowNotes] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_BATCH);
  const [loading, setLoading] = useState(() => !(cachedChap?.data && cachedQs?.data));
  const [error, setError] = useState('');
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const cChap = getStaleCached<ChapterDetail>(`chapter:${unitNum}`);
    const cQs = getStaleCached<Question[]>(`chapter_qs:${unitNum}`);
    const hasCache = Boolean(cChap?.data && cQs?.data);

    setError('');
    setSearchTerm('');
    setSourceFilter('ALL');
    setGlobalShowAnswers(undefined);

    if (hasCache && cChap?.data && cQs?.data) {
      setChapter(cChap.data);
      setQuestions(cQs.data);
      setLoading(false);
      const counts = cChap.data.counts_by_marks || {};
      if ((counts['1'] || 0) === 0) {
        const firstNonEmpty = ([1, 2, 4, 7] as const).find((m) => (counts[String(m)] || 0) > 0);
        if (firstNonEmpty) setActiveMarks(firstNonEmpty);
      } else {
        setActiveMarks(1);
      }
      if (cChap.isFresh && cQs.isFresh) return;
    } else {
      setLoading(true);
    }

    Promise.all([
      apiRequest<ChapterDetail>(`/api/chapters/${unitNum}`),
      apiRequest<Question[]>(`/api/chapters/${unitNum}/questions`),
    ])
      .then(([chapData, qData]) => {
        if (!active) return;
        setCached(`chapter:${unitNum}`, chapData);
        setCached(`chapter_qs:${unitNum}`, qData);
        setChapter(chapData);
        setQuestions(qData);
        if (!hasCache) {
          const counts = chapData.counts_by_marks || {};
          if ((counts['1'] || 0) === 0) {
            const firstNonEmpty = ([1, 2, 4, 7] as const).find((m) => (counts[String(m)] || 0) > 0);
            if (firstNonEmpty) setActiveMarks(firstNonEmpty);
          } else {
            setActiveMarks(1);
          }
        }
      })
      .catch((e) => {
        if (active && !hasCache) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [unitNum]);

  const handleToggleBookmark = useCallback(
    async (questionId: string, currentlyBookmarked: boolean) => {
      // Optimistic instant update
      setQuestions((prev) => {
        const updated = prev.map((q) =>
          q.id === questionId ? { ...q, is_bookmarked: !currentlyBookmarked } : q,
        );
        setCached(`chapter_qs:${unitNum}`, updated);
        return updated;
      });
      invalidateCache('dashboard');
      invalidateCache('bookmarks');

      try {
        if (currentlyBookmarked) {
          await apiRequest(`/api/bookmarks/${questionId}`, { method: 'DELETE' });
        } else {
          await apiRequest(`/api/bookmarks/${questionId}`, {
            method: 'POST',
            body: JSON.stringify({ notes: '' }),
          });
        }
      } catch {
        // Revert on failure
        setQuestions((prev) => {
          const reverted = prev.map((q) =>
            q.id === questionId ? { ...q, is_bookmarked: currentlyBookmarked } : q,
          );
          setCached(`chapter_qs:${unitNum}`, reverted);
          return reverted;
        });
      }
    },
    [unitNum],
  );

  const handleToggleCompleted = useCallback(
    async (questionId: string, currentlyCompleted: boolean) => {
      // Optimistic instant update
      setQuestions((prev) => {
        const updated = prev.map((q) =>
          q.id === questionId ? { ...q, is_completed: !currentlyCompleted } : q,
        );
        setCached(`chapter_qs:${unitNum}`, updated);
        return updated;
      });
      setChapter((prev) => {
        if (!prev) return prev;
        const updated = {
          ...prev,
          completed_count: Math.max(0, prev.completed_count + (currentlyCompleted ? -1 : 1)),
        };
        setCached(`chapter:${unitNum}`, updated);
        return updated;
      });
      invalidateCache('dashboard');
      invalidateCache('progress');

      try {
        await apiRequest(`/api/progress/${questionId}`, {
          method: 'POST',
          body: JSON.stringify({ is_completed: !currentlyCompleted }),
        });
      } catch {
        // Revert on failure
        setQuestions((prev) => {
          const reverted = prev.map((q) =>
            q.id === questionId ? { ...q, is_completed: currentlyCompleted } : q,
          );
          setCached(`chapter_qs:${unitNum}`, reverted);
          return reverted;
        });
        setChapter((prev) => {
          if (!prev) return prev;
          const reverted = {
            ...prev,
            completed_count: Math.max(0, prev.completed_count + (currentlyCompleted ? 1 : -1)),
          };
          setCached(`chapter:${unitNum}`, reverted);
          return reverted;
        });
      }
    },
    [unitNum],
  );

  const filteredQuestions = useMemo(() => {
    const qLower = searchTerm.trim().toLowerCase();
    return questions.filter((q) => {
      if (q.marks !== activeMarks) return false;
      if (sourceFilter !== 'ALL' && q.source_group !== sourceFilter) return false;
      if (qLower) {
        const inQ = q.question_text.toLowerCase().includes(qLower);
        const inA = (q.answer?.answer_text || '').toLowerCase().includes(qLower);
        const inSec = q.source_section.toLowerCase().includes(qLower);
        if (!inQ && !inA && !inSec) return false;
      }
      return true;
    });
  }, [questions, activeMarks, sourceFilter, searchTerm]);

  const sourceGroups = useMemo(() => {
    const groups = new Set<string>();
    questions.filter((q) => q.marks === activeMarks).forEach((q) => groups.add(q.source_group));
    return Array.from(groups);
  }, [questions, activeMarks]);

  useEffect(() => {
    setVisibleCount(PAGE_BATCH);
  }, [unitNum, activeMarks, sourceFilter, searchTerm]);

  const visibleQuestions = useMemo(
    () => filteredQuestions.slice(0, visibleCount),
    [filteredQuestions, visibleCount],
  );
  const hasMore = visibleCount < filteredQuestions.length;

  useEffect(() => {
    if (!hasMore || !loadMoreRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((v) => v + PAGE_BATCH);
        }
      },
      { rootMargin: '300px' },
    );
    observer.observe(loadMoreRef.current);
    return () => observer.disconnect();
  }, [hasMore]);

  if (loading) {
    return <ChapterSkeleton />;
  }

  if (error || !chapter) {
    return (
      <div className="rounded-xl border border-red-300 bg-red-50 p-5 text-sm text-red-900">
        {error || `Unit ${unitNum} could not be loaded.`}
      </div>
    );
  }

  const pct =
    chapter.total_questions > 0
      ? Math.round((chapter.completed_count / chapter.total_questions) * 100)
      : 0;
  const hasNotes =
    (chapter.notes_json?.points_to_remember?.length || 0) > 0 ||
    (chapter.notes_json?.formulae?.length || 0) > 0 ||
    Boolean(chapter.notes_json?.mind_map_image);

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Chapter Header */}
      <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-[#302424] px-2.5 py-0.5 text-xs font-semibold text-[#FCF4EE]">
                {chapter.subject_name}
              </span>
              <span className="rounded-md bg-[#E7DCCB] px-2.5 py-0.5 text-xs font-semibold text-[#302424]">
                Unit {chapter.unit_number}
              </span>
            </div>
            <h1 className="mt-2 font-heading text-2xl font-bold text-[#302424] sm:text-3xl">
              {chapter.title}
            </h1>
            <p className="mt-1 text-sm text-[#433333]">
              {chapter.completed_count} of {chapter.total_questions} questions completed ({pct}%)
            </p>
            <div className="mt-2 h-2 w-64 max-w-full overflow-hidden rounded-full bg-[#E7DCCB]">
              <div className="h-full rounded-full bg-[#302424]" style={{ width: `${pct}%` }} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasNotes && (
              <button
                type="button"
                onClick={() => setShowNotes((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#B79E7E] bg-[#FFFAF5] px-3.5 py-2 text-xs font-semibold text-[#302424] hover:bg-[#E7DCCB]"
              >
                <BookOpen className="h-4 w-4" />
                <span>Points & Formulae</span>
                {showNotes ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            )}
            <Link
              to={`/practice?chapterId=${chapter.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#302424] px-3.5 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#433333]"
            >
              <Play className="h-3.5 w-3.5" />
              Test This Unit
            </Link>
          </div>
        </div>

        {/* Collapsible Chapter Notes / Formulae / Mind Map */}
        {showNotes && hasNotes && (
          <div className="mt-5 space-y-4 border-t border-[#E7DCCB] pt-4">
            {chapter.notes_json.points_to_remember &&
              chapter.notes_json.points_to_remember.length > 0 && (
                <div>
                  <h3 className="mb-2 font-heading text-sm font-bold text-[#302424]">
                    Points to Remember
                  </h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {chapter.notes_json.points_to_remember.map((pt, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] p-3 text-xs leading-relaxed"
                      >
                        <span className="font-bold text-[#302424]">{pt.term}: </span>
                        <span className="text-[#433333]">{pt.definition}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {chapter.notes_json.formulae && chapter.notes_json.formulae.length > 0 && (
              <div>
                <h3 className="mb-2 font-heading text-sm font-bold text-[#302424]">Formulae</h3>
                <div className="overflow-x-auto rounded-lg border border-[#E7DCCB] bg-[#FFFAF5]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#E7DCCB]/60">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Quantity / Law</th>
                        <th className="px-3 py-2 font-semibold">Formula</th>
                      </tr>
                    </thead>
                    <tbody>
                      {chapter.notes_json.formulae.map((fm, idx) => (
                        <tr key={idx} className="border-t border-[#E7DCCB]/60">
                          <td className="px-3 py-2 font-medium text-[#302424]">{fm.name}</td>
                          <td className="px-3 py-2 font-mono text-[#302424]">{fm.formula}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {chapter.notes_json.mind_map_image && (
              <div>
                <h3 className="mb-2 font-heading text-sm font-bold text-[#302424]">Mind Map</h3>
                <img
                  src={resolveAssetUrl(chapter.notes_json.mind_map_image)}
                  alt={`Unit ${chapter.unit_number} Mind Map`}
                  className="max-h-[420px] rounded-lg border border-[#E7DCCB] bg-white p-2 object-contain"
                />
              </div>
            )}
          </div>
        )}
      </section>

      {/* Four Mark Category Tabs + Controls */}
      <section className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* 1-Mark / 2-Mark / 4-Mark / 7-Mark Tabs */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" role="tablist">
            {MARK_TABS.map((tab) => {
              const count = chapter.counts_by_marks?.[String(tab.marks)] ?? 0;
              const isActive = activeMarks === tab.marks;
              return (
                <button
                  key={tab.marks}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setActiveMarks(tab.marks);
                    setSourceFilter('ALL');
                  }}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#302424] text-[#FCF4EE]'
                      : 'border border-[#E7DCCB] bg-[#FFFAF5] text-[#302424] hover:bg-[#E7DCCB]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-xs ${
                      isActive ? 'bg-[#B79E7E] text-[#302424]' : 'bg-[#E7DCCB] text-[#302424]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search within chapter & Show/Hide All */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-56 sm:flex-none">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#AC9F92]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search in this unit..."
                className="w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] py-1.5 pl-8 pr-3 text-xs text-[#302424] placeholder-[#AC9F92] focus:border-[#B79E7E] focus:outline-none"
              />
            </div>

            {sourceGroups.length > 1 && (
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-2.5 py-1.5 text-xs font-medium text-[#302424] focus:outline-none"
              >
                <option value="ALL">All Sources</option>
                {sourceGroups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setGlobalShowAnswers((prev) => (prev === false ? true : false))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-1.5 text-xs font-medium text-[#302424] hover:bg-[#E7DCCB]"
            >
              {globalShowAnswers === false ? (
                <>
                  <Eye className="h-3.5 w-3.5" /> Show All Answers
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5" /> Hide All Answers
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Questions List */}
      {filteredQuestions.length === 0 ? (
        <div className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-8 text-center">
          <p className="text-sm font-medium text-[#302424]">
            No {activeMarks}-mark questions match your current filter in Unit {chapter.unit_number}.
          </p>
          <p className="mt-1 text-xs text-[#AC9F92]">
            Switch to another mark tab or clear the search filter.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleQuestions.map((q, idx) => (
            <QuestionCard
              key={q.id}
              question={q}
              displayIndex={idx + 1}
              forceShowAnswer={globalShowAnswers}
              onToggleBookmark={handleToggleBookmark}
              onToggleCompleted={handleToggleCompleted}
            />
          ))}
          {hasMore && (
            <div ref={loadMoreRef} className="flex items-center justify-center gap-3 py-4">
              <button
                type="button"
                onClick={() => setVisibleCount((v) => v + PAGE_BATCH)}
                className="rounded-xl border border-[#B79E7E] bg-[#FFFAF5] px-4 py-2 text-xs font-semibold text-[#302424] hover:bg-[#E7DCCB]"
              >
                Load More ({filteredQuestions.length - visibleQuestions.length} remaining)
              </button>
              <button
                type="button"
                onClick={() => setVisibleCount(filteredQuestions.length)}
                className="rounded-xl bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#433333]"
              >
                Show All ({filteredQuestions.length})
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
