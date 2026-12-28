import { memo, useState } from 'react';
import {
  Bookmark,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Eye,
  EyeOff,
  AlertTriangle,
} from 'lucide-react';
import { Question } from '../types';
import { resolveAssetUrl } from '../lib/api';
import { RichContent } from './RichContent';

interface QuestionCardProps {
  question: Question;
  displayIndex?: number;
  forceShowAnswer?: boolean;
  onToggleBookmark: (questionId: string, currentlyBookmarked: boolean) => Promise<void> | void;
  onToggleCompleted: (questionId: string, currentlyCompleted: boolean) => Promise<void> | void;
  showChapterBadge?: boolean;
}

export const QuestionCard = memo(function QuestionCard({
  question,
  displayIndex,
  forceShowAnswer,
  onToggleBookmark,
  onToggleCompleted,
  showChapterBadge = false,
}: QuestionCardProps) {
  const [localShowAnswer, setLocalShowAnswer] = useState(true);
  const [copied, setCopied] = useState(false);

  const isAnswerVisible = forceShowAnswer !== undefined ? forceShowAnswer : localShowAnswer;
  const answerText = question.answer?.answer_text || '';
  const correctOpt = question.answer?.correct_option || '';

  const handleCopy = async () => {
    const parts = [
      `Q${displayIndex ?? question.question_number}. ${question.question_text}`,
      '',
      `Answer: ${answerText || (correctOpt ? `Option ${correctOpt})` : 'Pending')}`,
    ];
    try {
      await navigator.clipboard.writeText(parts.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <article
      className={`question-card-perf rounded-xl border transition-colors ${
        question.is_completed
          ? 'border-[#B79E7E] bg-[#FFFAF5]'
          : 'border-[#E7DCCB] bg-[#FCF4EE]'
      } p-5 shadow-sm`}
    >
      {/* Top Meta Row */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-[#302424] px-2.5 py-0.5 text-xs font-semibold text-[#FCF4EE]">
            Q{question.original_number || displayIndex || question.question_number}
          </span>
          <span className="inline-flex items-center rounded-md bg-[#E7DCCB] px-2.5 py-0.5 text-xs font-semibold text-[#302424]">
            {question.marks} {question.marks === 1 ? 'Mark' : 'Marks'}
          </span>
          <span
            className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-bold tracking-wide uppercase ${
              question.source_type === 'ADDITIONAL QUESTIONS'
                ? 'border border-[#B79E7E] bg-[#FFFAF5] text-[#433333]'
                : 'border border-[#302424]/20 bg-[#F0EADA] text-[#302424]'
            }`}
          >
            {question.source_type || (question.in_unit_test || question.source_group?.toLowerCase().includes('additional') ? 'ADDITIONAL QUESTIONS' : 'BOOK BACK')}
          </span>
          {question.section_title && (
            <span className="inline-flex items-center rounded-md border border-[#E7DCCB] bg-[#FFFAF5] px-2 py-0.5 text-xs font-medium text-[#433333]">
              {question.section_title}
            </span>
          )}
          {(showChapterBadge || question.unit_number > 0) && question.unit_number > 0 && (
            <span className="inline-flex items-center rounded-md bg-[#F0EADA] px-2 py-0.5 text-xs font-medium text-[#302424]">
              {showChapterBadge && question.subject_name ? `${question.subject_name} · ` : ''}Unit {question.unit_number}
            </span>
          )}
          {question.pdf_page && (
            <span
              title={question.pdf_filename || 'Source Don Science Guide PDF'}
              className="inline-flex items-center rounded-md border border-[#E7DCCB] bg-[#FFFAF5] px-2 py-0.5 text-[11px] font-medium text-[#6B5B53]"
            >
              PDF p.{question.pdf_page}
            </span>
          )}
          {question.in_unit_test && (
            <span className="inline-flex items-center rounded-md bg-[#B79E7E]/30 px-2 py-0.5 text-xs font-semibold text-[#302424]">
              Unit Test
            </span>
          )}
          {question.needs_mark_verification && (
            <span
              title="Mark category flagged for verification"
              className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900"
            >
              <AlertTriangle className="h-3 w-3" />
              Verify Marks
            </span>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLocalShowAnswer((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-2.5 py-1.5 text-xs font-medium text-[#302424] hover:bg-[#E7DCCB] transition-colors"
          >
            {isAnswerVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {isAnswerVisible ? 'Hide Answer' : 'Show Answer'}
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] px-2.5 py-1.5 text-xs font-medium text-[#302424] hover:bg-[#E7DCCB] transition-colors"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy Answer'}
          </button>

          <button
            type="button"
            onClick={() => onToggleBookmark(question.id, question.is_bookmarked)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              question.is_bookmarked
                ? 'border-[#B79E7E] bg-[#B79E7E]/25 text-[#302424]'
                : 'border-[#E7DCCB] bg-[#FFFAF5] text-[#302424] hover:bg-[#E7DCCB]'
            }`}
          >
            <Bookmark
              className={`h-3.5 w-3.5 ${question.is_bookmarked ? 'fill-[#302424] text-[#302424]' : ''}`}
            />
            {question.is_bookmarked ? 'Important' : 'Mark Important'}
          </button>

          <button
            type="button"
            onClick={() => onToggleCompleted(question.id, question.is_completed)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
              question.is_completed
                ? 'bg-[#302424] text-[#FCF4EE] hover:bg-[#433333]'
                : 'border border-[#E7DCCB] bg-[#FFFAF5] text-[#302424] hover:bg-[#E7DCCB]'
            }`}
          >
            {question.is_completed ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <Circle className="h-3.5 w-3.5" />
            )}
            {question.is_completed ? 'Completed' : 'Mark Completed'}
          </button>
        </div>
      </div>

      {/* Question Text */}
      <div className="mb-3">
        <p className="whitespace-pre-wrap text-[15.5px] font-medium leading-relaxed text-[#302424]">
          {question.question_text}
        </p>

        {/* MCQ / Assertion Options */}
        {question.options_json && question.options_json.length > 0 && (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {question.options_json.map((opt) => {
              const isCorrect =
                isAnswerVisible &&
                correctOpt &&
                opt.label.toLowerCase() === correctOpt.toLowerCase();
              return (
                <div
                  key={opt.label}
                  className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
                    isCorrect
                      ? 'border-[#302424] bg-[#E7DCCB] font-semibold text-[#302424]'
                      : 'border-[#E7DCCB] bg-[#FFFAF5] text-[#302424]'
                  }`}
                >
                  <span className="font-semibold uppercase">{opt.label})</span>
                  <span>{opt.text}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Match the following columns */}
        {question.match_pairs_json?.left && question.match_pairs_json.left.length > 0 && (
          <div className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] p-3 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-[#AC9F92]">Column I</p>
              <ul className="space-y-1 text-sm text-[#302424]">
                {question.match_pairs_json.left.map((item) => (
                  <li key={item.label}>
                    <span className="font-semibold">{item.label}.</span> {item.text}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-[#AC9F92]">Column II</p>
              <ul className="space-y-1 text-sm text-[#302424]">
                {(question.match_pairs_json.right || []).map((item) => (
                  <li key={item.label}>
                    <span className="font-semibold">{item.label})</span> {item.text}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Diagrams */}
        {question.diagrams_json && question.diagrams_json.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-3">
            {question.diagrams_json.map((d, idx) =>
              d.image_url ? (
                <figure
                  key={idx}
                  className="overflow-hidden rounded-lg border border-[#E7DCCB] bg-white p-2"
                >
                  <img
                    src={resolveAssetUrl(d.image_url)}
                    alt={d.caption || 'Science Diagram'}
                    className="max-h-60 w-auto object-contain"
                    loading="lazy"
                  />
                  {d.caption && (
                    <figcaption className="mt-1 text-center text-xs text-[#AC9F92]">
                      {d.caption}
                    </figcaption>
                  )}
                </figure>
              ) : null,
            )}
          </div>
        )}
      </div>

      {/* Answer Section */}
      {isAnswerVisible && (
        <div className="mt-3 rounded-lg border border-[#E7DCCB] bg-[#FFFAF5] p-4">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#B79E7E]">
              Answer
            </span>
            {question.pdf_page && (
              <span className="text-[11px] text-[#AC9F92]">Source PDF p.{question.pdf_page}</span>
            )}
          </div>
          {answerText ? (
            <RichContent text={answerText} />
          ) : correctOpt ? (
            <p className="text-sm font-semibold text-[#302424]">Option {correctOpt})</p>
          ) : (
            <p className="text-sm italic text-[#AC9F92]">Answer pending verification.</p>
          )}
          {question.answer?.explanation && (
            <div className="mt-2 border-t border-[#E7DCCB] pt-2 text-xs text-[#433333]">
              <span className="font-semibold">Note: </span>
              {question.answer.explanation}
            </div>
          )}
        </div>
      )}
    </article>
  );
});
