import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Send,
} from 'lucide-react';
import { apiRequest, resolveAssetUrl } from '../lib/api';
import { invalidateCache } from '../lib/cache';
import { ExamAttemptPublic } from '../types';
import { ExamSkeleton } from '../components/Skeletons';

function ExamTimer({
  initialSeconds,
  active,
  onExpire,
}: {
  initialSeconds: number;
  active: boolean;
  onExpire: () => void;
}) {
  const [secsLeft, setSecsLeft] = useState(initialSeconds);

  useEffect(() => {
    setSecsLeft(initialSeconds);
  }, [initialSeconds]);

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      setSecsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          onExpire();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [active, onExpire]);

  const mins = Math.floor(secsLeft / 60);
  const secs = secsLeft % 60;
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <div
      className={`flex items-center gap-2 rounded-xl px-3.5 py-2 font-mono text-sm font-bold ${
        secsLeft < 120 ? 'bg-red-100 text-red-900' : 'bg-[#302424] text-[#FCF4EE]'
      }`}
    >
      <Clock className="h-4 w-4" />
      <span>{formattedTime}</span>
    </div>
  );
}

export function ExamRunnerPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();

  const [attempt, setAttempt] = useState<ExamAttemptPublic | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [initialRemainingSeconds, setInitialRemainingSeconds] = useState(0);
  const [answers, setAnswers] = useState<Record<string, { selected_option?: string; text_answer?: string }>>({});
  const [markedForReview, setMarkedForReview] = useState<string[]>([]);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!attemptId) return;
    apiRequest<ExamAttemptPublic>(`/api/exams/${attemptId}`)
      .then((data) => {
        if (data.status !== 'in_progress') {
          navigate(`/exam/${attemptId}/result`, { replace: true });
          return;
        }
        setAttempt(data);
        setCurrentIndex(data.current_question_index || 0);
        setInitialRemainingSeconds(data.remaining_seconds);
        setAnswers(data.answers || {});
        setMarkedForReview(data.marked_for_review || []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [attemptId, navigate]);

  const handleSubmitExam = useCallback(async () => {
    if (!attemptId || submitting) return;
    setSubmitting(true);
    try {
      await apiRequest(`/api/exams/${attemptId}/submit`, { method: 'POST' });
      invalidateCache('dashboard');
      invalidateCache('exam_history');
      navigate(`/exam/${attemptId}/result`, { replace: true });
    } catch (err: any) {
      setError(err?.message || 'Submission failed.');
      setSubmitting(false);
    }
  }, [attemptId, navigate, submitting]);

  const persistAnswer = async (
    questionId: string,
    patch: { selected_option?: string; text_answer?: string; marked_for_review?: boolean; current_question_index?: number },
  ) => {
    if (!attemptId) return;
    try {
      await apiRequest(`/api/exams/${attemptId}/answer`, {
        method: 'POST',
        body: JSON.stringify({ question_id: questionId, ...patch }),
      });
    } catch {
      // ignore transient autosave failure
    }
  };

  if (loading) {
    return <ExamSkeleton />;
  }

  if (error || !attempt) {
    return (
      <div className="rounded-xl border border-red-300 bg-red-50 p-5 text-sm text-red-900">
        {error || 'Examination not found.'}
      </div>
    );
  }

  const currentQ = attempt.questions[currentIndex];
  if (!currentQ) return null;

  const currentAns = answers[currentQ.question_id] || {};
  const isMarked = markedForReview.includes(currentQ.question_id);

  const handleSelectOption = (label: string) => {
    const next = { ...answers, [currentQ.question_id]: { ...currentAns, selected_option: label } };
    setAnswers(next);
    persistAnswer(currentQ.question_id, { selected_option: label, current_question_index: currentIndex });
  };

  const handleTextChange = (val: string) => {
    const next = { ...answers, [currentQ.question_id]: { ...currentAns, text_answer: val } };
    setAnswers(next);
  };

  const handleTextBlur = () => {
    persistAnswer(currentQ.question_id, {
      text_answer: currentAns.text_answer || '',
      current_question_index: currentIndex,
    });
  };

  const handleToggleMark = () => {
    const nextMarked = isMarked
      ? markedForReview.filter((id) => id !== currentQ.question_id)
      : [...markedForReview, currentQ.question_id];
    setMarkedForReview(nextMarked);
    persistAnswer(currentQ.question_id, {
      marked_for_review: !isMarked,
      current_question_index: currentIndex,
    });
  };

  const answeredCount = attempt.questions.filter((q) => {
    const a = answers[q.question_id];
    return Boolean(a?.selected_option || (a?.text_answer && a.text_answer.trim()));
  }).length;

  return (
    <div className="space-y-5">
      {/* Top Exam Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] px-5 py-4 shadow-sm">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#B79E7E]">
            {attempt.mode === 'exam' ? 'Mock Examination' : 'Practice Test'} · {attempt.total_marks} Marks
          </span>
          <h1 className="font-heading text-lg font-bold text-[#302424]">{attempt.title}</h1>
        </div>

        <div className="flex items-center gap-3">
          <ExamTimer
            initialSeconds={initialRemainingSeconds}
            active={attempt.status === 'in_progress'}
            onExpire={handleSubmitExam}
          />

          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#433333]"
          >
            <Send className="h-3.5 w-3.5" />
            Submit Exam
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main Question Area */}
        <section className="lg:col-span-2 rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7DCCB] pb-3">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-[#302424] px-2.5 py-1 text-xs font-semibold text-[#FCF4EE]">
                Question {currentIndex + 1} of {attempt.total_questions}
              </span>
              <span className="rounded-md bg-[#E7DCCB] px-2.5 py-1 text-xs font-semibold text-[#302424]">
                {currentQ.marks} {currentQ.marks === 1 ? 'Mark' : 'Marks'}
              </span>
              <span className="text-xs text-[#AC9F92]">
                Unit {currentQ.unit_number} · {currentQ.chapter_title}
              </span>
            </div>

            <button
              type="button"
              onClick={handleToggleMark}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isMarked
                  ? 'border-[#B79E7E] bg-[#B79E7E]/30 text-[#302424]'
                  : 'border-[#E7DCCB] bg-[#FFFAF5] text-[#302424] hover:bg-[#E7DCCB]'
              }`}
            >
              <Flag className="h-3.5 w-3.5" />
              {isMarked ? 'Marked for Review' : 'Mark for Review'}
            </button>
          </div>

          <p className="whitespace-pre-wrap text-base font-medium leading-relaxed text-[#302424]">
            {currentQ.question_text}
          </p>

          {/* Diagrams if any */}
          {currentQ.diagrams_json && currentQ.diagrams_json.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {currentQ.diagrams_json.map((d, idx) =>
                d.image_url ? (
                  <img
                    key={idx}
                    src={resolveAssetUrl(d.image_url)}
                    alt={d.caption || 'Question diagram'}
                    className="max-h-56 rounded-lg border border-[#E7DCCB] bg-white p-2 object-contain"
                  />
                ) : null,
              )}
            </div>
          )}

          {/* Answer Input based on Question Type */}
          {currentQ.options_json && currentQ.options_json.length > 0 ? (
            <div className="space-y-2.5">
              {currentQ.options_json.map((opt) => {
                const selected =
                  (currentAns.selected_option || '').toLowerCase() === opt.label.toLowerCase();
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => handleSelectOption(opt.label)}
                    className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                      selected
                        ? 'border-[#302424] bg-[#302424] text-[#FCF4EE]'
                        : 'border-[#E7DCCB] bg-[#FFFAF5] text-[#302424] hover:bg-[#E7DCCB]/60'
                    }`}
                  >
                    <span className="font-bold uppercase">{opt.label})</span>
                    <span>{opt.text}</span>
                  </button>
                );
              })}
            </div>
          ) : currentQ.question_type === 'true_false' ? (
            <div className="flex gap-3">
              {['True', 'False'].map((val) => {
                const selected =
                  (currentAns.selected_option || '').toLowerCase() === val.toLowerCase();
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleSelectOption(val.toLowerCase())}
                    className={`rounded-xl border px-6 py-3 text-sm font-semibold transition-colors ${
                      selected
                        ? 'border-[#302424] bg-[#302424] text-[#FCF4EE]'
                        : 'border-[#E7DCCB] bg-[#FFFAF5] text-[#302424] hover:bg-[#E7DCCB]'
                    }`}
                  >
                    {val}
                  </button>
                );
              })}
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-[#433333]">
                Your Answer
              </label>
              <textarea
                rows={currentQ.marks >= 4 ? 6 : 3}
                value={currentAns.text_answer || ''}
                onChange={(e) => handleTextChange(e.target.value)}
                onBlur={handleTextBlur}
                placeholder="Type your answer here..."
                className="mt-1.5 w-full rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-3.5 text-sm text-[#302424] focus:border-[#B79E7E] focus:outline-none"
              />
            </div>
          )}

          {/* Previous / Next Navigation */}
          <div className="flex items-center justify-between border-t border-[#E7DCCB] pt-4">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-4 py-2 text-xs font-semibold text-[#302424] hover:bg-[#E7DCCB] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>

            <button
              type="button"
              disabled={currentIndex >= attempt.questions.length - 1}
              onClick={() =>
                setCurrentIndex((i) => Math.min(attempt.questions.length - 1, i + 1))
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#433333] disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* Question Palette */}
        <aside className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-5 h-fit">
          <h2 className="font-heading text-sm font-bold text-[#302424]">Question Palette</h2>
          <p className="mt-1 text-xs text-[#AC9F92]">
            {answeredCount} of {attempt.total_questions} answered · {markedForReview.length} marked
          </p>

          <div className="mt-4 grid grid-cols-5 gap-2">
            {attempt.questions.map((q, idx) => {
              const a = answers[q.question_id];
              const isAns = Boolean(a?.selected_option || (a?.text_answer && a.text_answer.trim()));
              const isRev = markedForReview.includes(q.question_id);
              const isCur = idx === currentIndex;

              let style = 'border border-[#E7DCCB] bg-[#FFFAF5] text-[#302424]';
              if (isRev) style = 'border-2 border-[#B79E7E] bg-[#B79E7E]/35 text-[#302424]';
              else if (isAns) style = 'bg-[#302424] text-[#FCF4EE]';

              return (
                <button
                  key={q.question_id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-9 rounded-lg text-xs font-bold transition-transform ${style} ${
                    isCur ? 'ring-2 ring-[#B79E7E] ring-offset-1' : ''
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="mt-4 space-y-1.5 border-t border-[#E7DCCB] pt-3 text-[11px] text-[#433333]">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded bg-[#302424]" /> Answered
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded border-2 border-[#B79E7E] bg-[#B79E7E]/35" /> Marked for Review
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded border border-[#E7DCCB] bg-[#FFFAF5]" /> Not Answered
            </div>
          </div>
        </aside>
      </div>

      {/* Confirmation Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#302424]/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6 shadow-xl">
            <div className="flex items-center gap-2.5 text-[#302424]">
              <AlertTriangle className="h-5 w-5 text-[#B79E7E]" />
              <h3 className="font-heading text-lg font-bold">Submit Examination?</h3>
            </div>
            <p className="mt-2 text-sm text-[#433333]">
              You have answered <strong>{answeredCount}</strong> out of{' '}
              <strong>{attempt.total_questions}</strong> questions. Once submitted, you cannot change your answers.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-4 py-2 text-xs font-semibold text-[#302424]"
              >
                Continue Test
              </button>
              <button
                type="button"
                onClick={handleSubmitExam}
                disabled={submitting}
                className="rounded-xl bg-[#302424] px-4 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#433333]"
              >
                {submitting ? 'Submitting...' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
