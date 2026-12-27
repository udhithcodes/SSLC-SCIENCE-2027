import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ClipboardCheck, Clock, FileSpreadsheet, Play, Trophy } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { getStaleCached, invalidateCache, setCached } from '../lib/cache';
import { ExamAttemptPublic, ExamHistoryItem, SubjectWithChapters } from '../types';

interface ExamSetupPageProps {
  defaultMode: 'practice' | 'exam';
}

export function ExamSetupPage({ defaultMode }: ExamSetupPageProps) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [subjects, setSubjects] = useState<SubjectWithChapters[]>(
    () => getStaleCached<SubjectWithChapters[]>('subjects')?.data ?? [],
  );
  const [history, setHistory] = useState<ExamHistoryItem[]>(
    () => getStaleCached<ExamHistoryItem[]>('exam_history')?.data ?? [],
  );
  const [mode, setMode] = useState<'practice' | 'exam'>(defaultMode);
  const [scopeType, setScopeType] = useState<'chapter' | 'subject' | 'syllabus'>('chapter');
  const [subjectId, setSubjectId] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [selectedMarks, setSelectedMarks] = useState<number[]>([1, 2, 4, 7]);
  const [questionCount, setQuestionCount] = useState(15);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [useBoardBlueprint, setUseBoardBlueprint] = useState(
    searchParams.get('blueprint') === '1',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setMode(defaultMode);
  }, [defaultMode]);

  useEffect(() => {
    const applySubjects = (data: SubjectWithChapters[]) => {
      setSubjects(data);
      const qChapId = searchParams.get('chapterId');
      if (qChapId) {
        for (const s of data) {
          const found = s.chapters.find((c) => c.id === qChapId);
          if (found) {
            setScopeType('chapter');
            setSubjectId(s.id);
            setChapterId(found.id);
            break;
          }
        }
      } else if (data.length > 0 && !subjectId) {
        setSubjectId(data[0].id);
        if (data[0].chapters.length > 0) {
          setChapterId(data[0].chapters[0].id);
        }
      }
    };

    const cachedSubj = getStaleCached<SubjectWithChapters[]>('subjects');
    if (cachedSubj?.data) {
      applySubjects(cachedSubj.data);
    }
    if (!cachedSubj?.isFresh) {
      apiRequest<SubjectWithChapters[]>('/api/subjects').then((data) => {
        setCached('subjects', data);
        applySubjects(data);
      });
    }

    const cachedHist = getStaleCached<ExamHistoryItem[]>('exam_history');
    if (cachedHist?.data) setHistory(cachedHist.data);
    if (!cachedHist?.isFresh) {
      apiRequest<ExamHistoryItem[]>('/api/exams/history')
        .then((h) => {
          setCached('exam_history', h);
          setHistory(h);
        })
        .catch(() => {});
    }
  }, [searchParams]);

  useEffect(() => {
    if (searchParams.get('blueprint') === '1') {
      setUseBoardBlueprint(true);
      setScopeType('syllabus');
      setDurationMinutes(180);
    }
  }, [searchParams]);

  const chaptersForSubject = useMemo(() => {
    return subjects.find((s) => s.id === subjectId)?.chapters || [];
  }, [subjects, subjectId]);

  const toggleMark = (m: number) => {
    setSelectedMarks((prev) =>
      prev.includes(m) ? (prev.length > 1 ? prev.filter((x) => x !== m) : prev) : [...prev, m],
    );
  };

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const attempt = await apiRequest<ExamAttemptPublic>('/api/exams', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          scope_type: useBoardBlueprint ? 'syllabus' : scopeType,
          subject_id: scopeType === 'subject' || scopeType === 'chapter' ? subjectId || null : null,
          chapter_id: scopeType === 'chapter' ? chapterId || null : null,
          mark_categories: selectedMarks,
          question_count: questionCount,
          duration_minutes: useBoardBlueprint ? 180 : durationMinutes,
          use_board_blueprint: useBoardBlueprint,
        }),
      });
      invalidateCache('dashboard');
      invalidateCache('exam_history');
      navigate(`/exam/${attempt.attempt_id}`);
    } catch (err: any) {
      setError(err?.message || 'Could not start test.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 font-heading text-2xl font-bold text-[#302424]">
              {mode === 'practice' ? (
                <ClipboardCheck className="h-6 w-6 text-[#B79E7E]" />
              ) : (
                <FileSpreadsheet className="h-6 w-6 text-[#B79E7E]" />
              )}
              {mode === 'practice' ? 'Practice Tests' : 'Mock Examinations'}
            </h1>
            <p className="mt-1 text-sm text-[#433333]">
              {mode === 'practice'
                ? 'Configure a custom practice quiz by chapter, subject, or mark category.'
                : 'Simulate real SSLC examination conditions with randomized questions and strict timing.'}
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-1">
            <button
              type="button"
              onClick={() => setMode('practice')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                mode === 'practice' ? 'bg-[#302424] text-[#FCF4EE]' : 'text-[#302424]'
              }`}
            >
              Practice Mode
            </button>
            <button
              type="button"
              onClick={() => setMode('exam')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                mode === 'exam' ? 'bg-[#302424] text-[#FCF4EE]' : 'text-[#302424]'
              }`}
            >
              Exam Mode
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900">
            {error}
          </div>
        )}

        <form onSubmit={handleStart} className="mt-6 space-y-5">
          {/* Board Blueprint Toggle */}
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#B79E7E] bg-[#FFFAF5] p-4">
            <input
              type="checkbox"
              checked={useBoardBlueprint}
              onChange={(e) => {
                const checked = e.target.checked;
                setUseBoardBlueprint(checked);
                if (checked) {
                  setScopeType('syllabus');
                  setDurationMinutes(180);
                }
              }}
              className="mt-1 h-4 w-4 accent-[#302424]"
            />
            <div>
              <p className="text-sm font-semibold text-[#302424]">
                Use Official 75-Mark TN SSLC Board Pattern
              </p>
              <p className="text-xs text-[#433333]">
                Automatically selects 12×1-Mark, 7×2-Mark, 7×4-Mark, and 3×7-Mark questions across the syllabus (180 minutes).
              </p>
            </div>
          </label>

          {!useBoardBlueprint && (
            <>
              {/* Scope */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#433333]">
                    Test Scope
                  </label>
                  <select
                    value={scopeType}
                    onChange={(e) =>
                      setScopeType(e.target.value as 'chapter' | 'subject' | 'syllabus')
                    }
                    className="mt-1.5 w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2.5 text-sm text-[#302424]"
                  >
                    <option value="chapter">Individual Chapter</option>
                    <option value="subject">Individual Subject</option>
                    <option value="syllabus">Complete Syllabus</option>
                  </select>
                </div>

                {(scopeType === 'subject' || scopeType === 'chapter') && (
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wide text-[#433333]">
                      Subject
                    </label>
                    <select
                      value={subjectId}
                      onChange={(e) => {
                        const sid = e.target.value;
                        setSubjectId(sid);
                        const firstChap = subjects.find((s) => s.id === sid)?.chapters[0];
                        if (firstChap) setChapterId(firstChap.id);
                      }}
                      className="mt-1.5 w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2.5 text-sm text-[#302424]"
                    >
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {scopeType === 'chapter' && (
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wide text-[#433333]">
                      Chapter / Unit
                    </label>
                    <select
                      value={chapterId}
                      onChange={(e) => setChapterId(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2.5 text-sm text-[#302424]"
                    >
                      {chaptersForSubject.map((c) => (
                        <option key={c.id} value={c.id}>
                          Unit {c.unit_number} – {c.title} ({c.total_questions} Qs)
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Mark Categories */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#433333]">
                  Select Mark Categories
                </label>
                <div className="mt-2 flex flex-wrap gap-2.5">
                  {[1, 2, 4, 7].map((m) => {
                    const active = selectedMarks.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleMark(m)}
                        className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                          active
                            ? 'bg-[#302424] text-[#FCF4EE]'
                            : 'border border-[#E7DCCB] bg-[#FFFAF5] text-[#302424] hover:bg-[#E7DCCB]'
                        }`}
                      >
                        {m}-Mark
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Question Count & Duration */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#433333]">
                    Number of Questions (1 – 75)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={75}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Math.max(1, Math.min(75, Number(e.target.value))))}
                    className="mt-1.5 w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2.5 text-sm text-[#302424]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#433333]">
                    Duration (Minutes)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={durationMinutes}
                    onChange={(e) =>
                      setDurationMinutes(Math.max(1, Math.min(240, Number(e.target.value))))
                    }
                    className="mt-1.5 w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-3 py-2.5 text-sm text-[#302424]"
                  />
                </div>
              </div>
            </>
          )}

          <div className="flex items-center justify-between border-t border-[#E7DCCB] pt-4">
            <p className="flex items-center gap-1.5 text-xs text-[#AC9F92]">
              <Clock className="h-4 w-4" />
              Answers are strictly hidden until you submit the examination.
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-[#302424] px-6 py-3 text-sm font-semibold text-[#FCF4EE] hover:bg-[#433333] disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {submitting ? 'Preparing Questions...' : `Start ${mode === 'practice' ? 'Practice Test' : 'Mock Exam'}`}
            </button>
          </div>
        </form>
      </section>

      {/* Past Examination History */}
      <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6">
        <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-[#302424]">
          <Trophy className="h-5 w-5 text-[#B79E7E]" />
          Your Past Examinations
        </h2>
        {history.length === 0 ? (
          <p className="mt-3 text-sm text-[#AC9F92]">No completed tests yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-xl border border-[#E7DCCB] bg-[#FFFAF5]">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#E7DCCB]/60 text-xs uppercase text-[#302424]">
                <tr>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3">Attempted</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item.result_id} className="border-t border-[#E7DCCB]/60">
                    <td className="px-4 py-3 font-medium text-[#302424]">{item.title}</td>
                    <td className="px-4 py-3 capitalize text-xs text-[#433333]">{item.mode}</td>
                    <td className="px-4 py-3 text-xs text-[#433333]">
                      {item.attempted_count} / {item.total_questions}
                    </td>
                    <td className="px-4 py-3 text-xs font-bold text-[#302424]">
                      {item.percentage}%
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/exam/${item.attempt_id}/result`}
                        className="text-xs font-semibold text-[#302424] underline"
                      >
                        Review Answers
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
