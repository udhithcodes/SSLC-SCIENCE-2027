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
  const { unitNumber, sectionKey } = useParams<{ unitNumber: string; sectionKey?: string }>();
  const [activeSourceTab, setActiveSourceTab] = useState<'BOOK BACK' | 'ADDITIONAL QUESTIONS'>('BOOK BACK');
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
    setVisibleCount(PAGE_BATCH);
    setSearchTerm('');
  }, [unitNum, sectionKey]);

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

      {/* Two-Source Section View OR Unit Overview & Mark Filter */}
      {(() => {
        const sections = chapter.sections || [];
        const activeSectionObj = sectionKey
          ? sections.find((s) => s.section_key === sectionKey)
          : undefined;
        const unitCompletedCount = questions.filter((q) => q.is_completed).length;
        const unitBookBackCount = questions.filter(
          (q) => (q.source_type || (q.in_unit_test || q.source_group?.toLowerCase().includes('additional') ? 'ADDITIONAL QUESTIONS' : 'BOOK BACK')) === 'BOOK BACK',
        ).length;
        const unitAdditionalCount = questions.length - unitBookBackCount;

        if (activeSectionObj || sectionKey) {
          const secTitle = activeSectionObj?.section_title || sectionKey?.replace(/_/g, ' ') || 'Section';
          const secQuestions = questions.filter((q) => q.section_key === sectionKey);
          const bbQuestions = secQuestions.filter(
            (q) => (q.source_type || (q.in_unit_test || q.source_group?.toLowerCase().includes('additional') ? 'ADDITIONAL QUESTIONS' : 'BOOK BACK')) === 'BOOK BACK',
          );
          const addQuestions = secQuestions.filter(
            (q) => (q.source_type || (q.in_unit_test || q.source_group?.toLowerCase().includes('additional') ? 'ADDITIONAL QUESTIONS' : 'BOOK BACK')) === 'ADDITIONAL QUESTIONS',
          );
          const bbCompleted = bbQuestions.filter((q) => q.is_completed).length;
          const addCompleted = addQuestions.filter((q) => q.is_completed).length;
          const combinedCompleted = bbCompleted + addCompleted;
          const combinedTotal = secQuestions.length;
          const pendingInSec = activeSectionObj?.pending_count || 0;

          const activePool = activeSourceTab === 'BOOK BACK' ? bbQuestions : addQuestions;
          const qTerm = searchTerm.trim().toLowerCase();
          const secFiltered = qTerm
            ? activePool.filter(
                (q) =>
                  q.question_text.toLowerCase().includes(qTerm) ||
                  (q.answer?.answer_text || '').toLowerCase().includes(qTerm) ||
                  q.source_section.toLowerCase().includes(qTerm),
              )
            : activePool;
          const secVisible = secFiltered.slice(0, visibleCount);
          const secHasMore = visibleCount < secFiltered.length;

          return (
            <div className="space-y-4">
              {/* Breadcrumb + Quick Section Switcher */}
              <section className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#433333]">
                    <Link to="/dashboard" className="hover:text-[#302424] hover:underline">
                      Science
                    </Link>
                    <span>/</span>
                    <span>{chapter.subject_name}</span>
                    <span>/</span>
                    <Link
                      to={`/unit/${chapter.unit_number}`}
                      className="font-semibold text-[#302424] hover:underline"
                    >
                      Unit {chapter.unit_number} – {chapter.title}
                    </Link>
                    <span>/</span>
                    <span className="rounded-md bg-[#302424] px-2 py-0.5 font-semibold text-[#FCF4EE]">
                      {secTitle}
                    </span>
                  </div>

                  <Link
                    to={`/unit/${chapter.unit_number}`}
                    className="rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-1 text-xs font-semibold text-[#302424] hover:bg-[#E7DCCB]"
                  >
                    Unit Overview
                  </Link>
                </div>

                {/* Combined & Source Statistics */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div className="rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3.5 py-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#AC9F92]">
                      Book Back
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-[#302424]">
                      {bbQuestions.length} Questions{' '}
                      <span className="text-xs font-medium text-[#433333]">
                        ({bbCompleted} completed)
                      </span>
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3.5 py-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#AC9F92]">
                      Additional Questions
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-[#302424]">
                      {addQuestions.length} Questions{' '}
                      <span className="text-xs font-medium text-[#433333]">
                        ({addCompleted} completed)
                      </span>
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-3.5 py-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#AC9F92]">
                      Combined Section Total
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-[#302424]">
                      {combinedTotal} Questions{' '}
                      <span className="text-xs font-medium text-[#433333]">
                        ({combinedCompleted} completed)
                      </span>
                    </p>
                  </div>
                </div>

                {/* Two-Source Tabs + Section Controls */}
                <div className="flex flex-col gap-3 pt-1 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-wrap gap-2" role="tablist" aria-label="Question Sources">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeSourceTab === 'BOOK BACK'}
                      onClick={() => setActiveSourceTab('BOOK BACK')}
                      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold tracking-wide uppercase transition-colors ${
                        activeSourceTab === 'BOOK BACK'
                          ? 'bg-[#302424] text-[#FCF4EE]'
                          : 'border border-[#E7DCCB] bg-[#FFFAF5] text-[#302424] hover:bg-[#E7DCCB]'
                      }`}
                    >
                      <span>BOOK BACK QUESTIONS</span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-xs ${
                          activeSourceTab === 'BOOK BACK'
                            ? 'bg-[#B79E7E] text-[#302424]'
                            : 'bg-[#E7DCCB] text-[#302424]'
                        }`}
                      >
                        {bbQuestions.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeSourceTab === 'ADDITIONAL QUESTIONS'}
                      onClick={() => setActiveSourceTab('ADDITIONAL QUESTIONS')}
                      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold tracking-wide uppercase transition-colors ${
                        activeSourceTab === 'ADDITIONAL QUESTIONS'
                          ? 'bg-[#302424] text-[#FCF4EE]'
                          : 'border border-[#E7DCCB] bg-[#FFFAF5] text-[#302424] hover:bg-[#E7DCCB]'
                      }`}
                    >
                      <span>ADDITIONAL QUESTIONS</span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-xs ${
                          activeSourceTab === 'ADDITIONAL QUESTIONS'
                            ? 'bg-[#B79E7E] text-[#302424]'
                            : 'bg-[#E7DCCB] text-[#302424]'
                        }`}
                      >
                        {addQuestions.length}
                      </span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 sm:w-56 sm:flex-none">
                      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#AC9F92]" />
                      <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder={`Search in ${secTitle}...`}
                        className="w-full rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] py-1.5 pl-8 pr-3 text-xs text-[#302424] placeholder-[#AC9F92] focus:border-[#B79E7E] focus:outline-none"
                      />
                    </div>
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

              {/* Questions for Selected Source Tab */}
              {secFiltered.length === 0 ? (
                <div className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-8 text-center">
                  <p className="text-sm font-semibold text-[#302424]">
                    {qTerm
                      ? `No ${activeSourceTab} match "${searchTerm}" in ${secTitle}.`
                      : `No ${activeSourceTab === 'BOOK BACK' ? 'Book Back Questions' : 'Additional Questions'} available in "${secTitle}" for Unit ${chapter.unit_number}.`}
                  </p>
                  <p className="mt-1.5 text-xs text-[#433333]">
                    {pendingInSec > 0 && activeSourceTab === 'ADDITIONAL QUESTIONS'
                      ? `${pendingInSec} questions from the Unit Test / source PDF do not have printed answers in the guide and are queued for Admin verification.`
                      : 'The Don Science Guide PDF does not include questions under this source for this section.'}
                  </p>
                  {!qTerm && (activeSourceTab === 'BOOK BACK' ? addQuestions.length > 0 : bbQuestions.length > 0) && (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveSourceTab(activeSourceTab === 'BOOK BACK' ? 'ADDITIONAL QUESTIONS' : 'BOOK BACK')
                      }
                      className="mt-4 rounded-xl bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE]"
                    >
                      Switch to {activeSourceTab === 'BOOK BACK' ? 'Additional Questions' : 'Book Back Questions'} (
                      {activeSourceTab === 'BOOK BACK' ? addQuestions.length : bbQuestions.length})
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {secVisible.map((q, idx) => (
                    <QuestionCard
                      key={q.id}
                      question={q}
                      displayIndex={idx + 1}
                      forceShowAnswer={globalShowAnswers}
                      onToggleBookmark={handleToggleBookmark}
                      onToggleCompleted={handleToggleCompleted}
                    />
                  ))}
                  {secHasMore && (
                    <div ref={loadMoreRef} className="flex items-center justify-center gap-3 py-4">
                      <button
                        type="button"
                        onClick={() => setVisibleCount((v) => v + PAGE_BATCH)}
                        className="rounded-xl border border-[#B79E7E] bg-[#FFFAF5] px-4 py-2 text-xs font-semibold text-[#302424] hover:bg-[#E7DCCB]"
                      >
                        Load More ({secFiltered.length - secVisible.length} remaining)
                      </button>
                      <button
                        type="button"
                        onClick={() => setVisibleCount(secFiltered.length)}
                        className="rounded-xl bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#433333]"
                      >
                        Show All ({secFiltered.length})
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        }

        return (
          <div className="space-y-5">
            {/* Dynamic Unit Dashboard */}
            <section className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-base font-bold text-[#302424]">
                  Unit {chapter.unit_number} Dashboard
                </h2>
                <span className="text-xs font-medium text-[#433333]">
                  Learning Progress: {unitCompletedCount} / {questions.length} completed (
                  {questions.length > 0 ? Math.round((unitCompletedCount / questions.length) * 100) : 0}%)
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-3">
                  <p className="text-[11px] font-semibold uppercase text-[#AC9F92]">Total Sections</p>
                  <p className="mt-1 font-heading text-xl font-bold text-[#302424]">{sections.length}</p>
                </div>
                <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-3">
                  <p className="text-[11px] font-semibold uppercase text-[#AC9F92]">Book Back Questions</p>
                  <p className="mt-1 font-heading text-xl font-bold text-[#302424]">{unitBookBackCount}</p>
                </div>
                <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-3">
                  <p className="text-[11px] font-semibold uppercase text-[#AC9F92]">Additional Questions</p>
                  <p className="mt-1 font-heading text-xl font-bold text-[#302424]">{unitAdditionalCount}</p>
                </div>
                <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-3">
                  <p className="text-[11px] font-semibold uppercase text-[#AC9F92]">Total Questions</p>
                  <p className="mt-1 font-heading text-xl font-bold text-[#302424]">{questions.length}</p>
                </div>
              </div>

              {/* Dynamic Mark Distribution Strip (1, 2, 3, 4, 5, 7 Marks) */}
              <div className="flex flex-wrap items-center gap-2">
                {[1, 2, 3, 4, 5, 7].map((m) => (
                  <span
                    key={m}
                    className="rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-2.5 py-1 text-xs font-medium text-[#302424]"
                  >
                    {m}-Mark: <span className="font-bold">{chapter.counts_by_marks?.[String(m)] ?? 0}</span>
                  </span>
                ))}
              </div>

              {/* Actual Sections Directory for This Unit */}
              {sections.length > 0 && (
                <div>
                  <h3 className="mb-2.5 font-heading text-xs font-bold uppercase tracking-wider text-[#433333]">
                    Sections in Unit {chapter.unit_number} ({sections.length})
                  </h3>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {sections.map((sec) => {
                      const secQs = questions.filter((q) => q.section_key === sec.section_key);
                      const secDone = secQs.filter((q) => q.is_completed).length;
                      return (
                        <Link
                          key={sec.section_key}
                          to={`/unit/${chapter.unit_number}/section/${sec.section_key}`}
                          className="group rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-3.5 transition-colors hover:border-[#302424] hover:bg-[#F0EADA]/50"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-bold text-[#302424] group-hover:underline">
                              {sec.section_order}. {sec.section_title}
                            </p>
                            <span className="shrink-0 rounded-md bg-[#E7DCCB] px-2 py-0.5 text-[11px] font-bold text-[#302424]">
                              {sec.total_count}
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-[#433333]">
                            <span>Book Back: {sec.book_back_count}</span>
                            <span>·</span>
                            <span>Additional: {sec.additional_count}</span>
                            {sec.pending_count > 0 && (
                              <>
                                <span>·</span>
                                <span className="text-amber-800">{sec.pending_count} pending</span>
                              </>
                            )}
                          </div>
                          {sec.total_count > 0 && (
                            <p className="mt-1 text-[11px] font-medium text-[#AC9F92]">
                              {secDone} / {sec.total_count} completed
                            </p>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Mark Category Explorer (Preserved) */}
            <section className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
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
      })()}
    </div>
  );
}
