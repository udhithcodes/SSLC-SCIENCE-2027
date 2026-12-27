import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bookmark } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { getStaleCached, invalidateCache, setCached } from '../lib/cache';
import { Question, SubjectWithChapters } from '../types';
import { QuestionCard } from '../components/QuestionCard';
import { ListPageSkeleton } from '../components/Skeletons';

export function BookmarksPage() {
  const [subjects, setSubjects] = useState<SubjectWithChapters[]>(
    () => getStaleCached<SubjectWithChapters[]>('subjects')?.data ?? [],
  );
  const [questions, setQuestions] = useState<Question[]>(
    () => getStaleCached<Question[]>('bookmarks:')?.data ?? [],
  );
  const [subjectId, setSubjectId] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [marks, setMarks] = useState('');
  const [loading, setLoading] = useState(() => !getStaleCached<Question[]>('bookmarks:')?.data);

  useEffect(() => {
    if (subjects.length === 0) {
      apiRequest<SubjectWithChapters[]>('/api/subjects')
        .then((d) => {
          setCached('subjects', d);
          setSubjects(d);
        })
        .catch(() => {});
    }
  }, [subjects.length]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (subjectId) params.set('subject_id', subjectId);
    if (chapterId) params.set('chapter_id', chapterId);
    if (marks) params.set('marks', marks);
    const cacheKey = `bookmarks:${params.toString()}`;
    const cached = getStaleCached<Question[]>(cacheKey);

    if (cached?.data) {
      setQuestions(cached.data);
      setLoading(false);
      if (cached.isFresh) return;
    } else {
      setLoading(true);
    }

    apiRequest<Question[]>(`/api/bookmarks?${params.toString()}`)
      .then((res) => {
        setCached(cacheKey, res);
        setQuestions(res);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [subjectId, chapterId, marks]);

  const availableChapters = useMemo(() => {
    if (!subjectId) return subjects.flatMap((s) => s.chapters);
    return subjects.find((s) => s.id === subjectId)?.chapters || [];
  }, [subjects, subjectId]);

  const handleToggleBookmark = useCallback(async (questionId: string, currentlyBookmarked: boolean) => {
    if (currentlyBookmarked) {
      setQuestions((prev) => prev.filter((q) => q.id !== questionId));
      invalidateCache('bookmarks');
      invalidateCache('dashboard');
      invalidateCache('chapter_qs:');
      apiRequest(`/api/bookmarks/${questionId}`, { method: 'DELETE' }).catch(() => {});
    }
  }, []);

  const handleToggleCompleted = useCallback(async (questionId: string, currentlyCompleted: boolean) => {
    setQuestions((prev) =>
      prev.map((q) => (q.id === questionId ? { ...q, is_completed: !currentlyCompleted } : q)),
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
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="flex items-center gap-2 font-heading text-2xl font-bold text-[#302424]">
              <Bookmark className="h-6 w-6 text-[#B79E7E]" />
              Important Questions
            </h1>
            <p className="mt-1 text-sm text-[#433333]">
              All questions you bookmarked for quick revision before examinations.
            </p>
          </div>
          <span className="rounded-xl bg-[#302424] px-3.5 py-1.5 text-xs font-semibold text-[#FCF4EE]">
            {questions.length} Saved
          </span>
        </div>

        {/* Filters */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setChapterId('');
            }}
            className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-sm text-[#302424]"
          >
            <option value="">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={chapterId}
            onChange={(e) => setChapterId(e.target.value)}
            className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-sm text-[#302424]"
          >
            <option value="">All Chapters</option>
            {availableChapters.map((c) => (
              <option key={c.id} value={c.id}>
                Unit {c.unit_number} – {c.title}
              </option>
            ))}
          </select>

          <select
            value={marks}
            onChange={(e) => setMarks(e.target.value)}
            className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2 text-sm text-[#302424]"
          >
            <option value="">All Marks</option>
            <option value="1">1-Mark</option>
            <option value="2">2-Mark</option>
            <option value="4">4-Mark</option>
            <option value="7">7-Mark</option>
          </select>
        </div>
      </section>

      {loading ? (
        <ListPageSkeleton />
      ) : questions.length === 0 ? (
        <div className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-8 text-center text-sm text-[#AC9F92]">
          No bookmarked questions match these filters.
        </div>
      ) : (
        <div className="space-y-4">
          {questions.map((q, idx) => (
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
    </div>
  );
}
