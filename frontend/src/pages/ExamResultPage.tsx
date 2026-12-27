import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Trophy, XCircle } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { ExamResult } from '../types';
import { RichContent } from '../components/RichContent';
import { ListPageSkeleton } from '../components/Skeletons';

export function ExamResultPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const [result, setResult] = useState<ExamResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!attemptId) return;
    apiRequest<ExamResult>(`/api/exams/${attemptId}/result`)
      .then(setResult)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [attemptId]);

  if (loading) {
    return <ListPageSkeleton />;
  }

  if (error || !result) {
    return (
      <div className="rounded-xl border border-red-300 bg-red-50 p-5 text-sm text-red-900">
        {error || 'Result not found.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Score Summary */}
      <section className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#B79E7E]">
              Examination Result · {result.mode}
            </p>
            <h1 className="mt-1 font-heading text-2xl font-bold text-[#302424]">{result.title}</h1>
          </div>
          <Link
            to="/exams"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] px-4 py-2 text-xs font-semibold text-[#302424] hover:bg-[#E7DCCB]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Examinations
          </Link>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4">
            <p className="flex items-center gap-1 text-xs text-[#AC9F92]">
              <Trophy className="h-3.5 w-3.5" /> Score Percentage
            </p>
            <p className="mt-1 font-heading text-2xl font-bold text-[#302424]">
              {result.percentage}%
            </p>
          </div>
          <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4">
            <p className="text-xs text-[#AC9F92]">Auto-Graded Marks</p>
            <p className="mt-1 font-heading text-2xl font-bold text-[#302424]">
              {result.auto_graded_score} / {result.max_auto_score}
            </p>
          </div>
          <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4">
            <p className="text-xs text-[#AC9F92]">Correct / Incorrect</p>
            <p className="mt-1 font-heading text-2xl font-bold text-[#302424]">
              {result.correct_count} / {result.incorrect_count}
            </p>
          </div>
          <div className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4">
            <p className="text-xs text-[#AC9F92]">Attempted</p>
            <p className="mt-1 font-heading text-2xl font-bold text-[#302424]">
              {result.attempted_count} / {result.total_questions}
            </p>
          </div>
        </div>
      </section>

      {/* Answer Review */}
      <section className="space-y-4">
        <h2 className="font-heading text-lg font-bold text-[#302424]">
          Answer Key & Detailed Review
        </h2>
        {result.review_items.map((item) => (
          <article
            key={item.question_id}
            className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-[#302424] px-2.5 py-0.5 text-xs font-semibold text-[#FCF4EE]">
                  Q{item.question_order}
                </span>
                <span className="rounded-md bg-[#E7DCCB] px-2.5 py-0.5 text-xs font-semibold text-[#302424]">
                  {item.marks} Marks
                </span>
                <span className="text-xs text-[#AC9F92]">
                  Unit {item.unit_number} · {item.chapter_title}
                </span>
              </div>

              {item.is_auto_gradable ? (
                item.is_correct ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Correct
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-900">
                    <XCircle className="h-3.5 w-3.5" /> Incorrect
                  </span>
                )
              ) : (
                <span className="rounded-md bg-[#E7DCCB] px-2.5 py-0.5 text-xs font-medium text-[#302424]">
                  Self-Check Answer
                </span>
              )}
            </div>

            <p className="whitespace-pre-wrap text-[15px] font-medium text-[#302424]">
              {item.question_text}
            </p>

            {(item.user_selected_option || item.user_text_answer) && (
              <div className="rounded-lg border border-[#E7DCCB] bg-[#F0EADA]/60 p-3 text-xs text-[#302424]">
                <span className="font-bold">Your Response: </span>
                {item.user_selected_option
                  ? `Option ${item.user_selected_option.toUpperCase()}`
                  : item.user_text_answer}
              </div>
            )}

            <div className="rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] p-4">
              <p className="mb-1 text-xs font-bold uppercase tracking-wider text-[#B79E7E]">
                Correct Answer
              </p>
              {item.answer_text ? (
                <RichContent text={item.answer_text} />
              ) : item.correct_option ? (
                <p className="text-sm font-semibold text-[#302424]">
                  Option {item.correct_option.toUpperCase()}
                </p>
              ) : (
                <p className="text-sm italic text-[#AC9F92]">No answer key recorded.</p>
              )}
              {item.explanation && (
                <p className="mt-2 border-t border-[#E7DCCB] pt-2 text-xs text-[#433333]">
                  <strong>Explanation:</strong> {item.explanation}
                </p>
              )}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
