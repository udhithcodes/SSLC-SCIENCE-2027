from datetime import timedelta, timezone
import random
import re
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc
from sqlalchemy.orm import Session, joinedload

from ..core.database import get_db
from ..core.security import get_current_user
from ..models.tables import (
    Answer,
    Chapter,
    Exam,
    ExamAttempt,
    ExamQuestion,
    Profile,
    Question,
    StudentResult,
    Subject,
    utcnow,
)
from ..schemas.schemas import (
    ExamAnswerSaveIn,
    ExamAttemptPublicOut,
    ExamCreateIn,
    ExamHistoryItemOut,
    ExamQuestionPublicOut,
    ExamQuestionReviewOut,
    ExamResultOut,
)

router = APIRouter(prefix="/api/exams", tags=["exams"])


def _normalize_text(val: str) -> str:
    s = (val or "").strip().lower()
    s = re.sub(r"^[a-d]\)\s*", "", s)
    s = re.sub(r"\s+", " ", s)
    return s.strip(" .")


def _grade_question(q: Question, ans: Optional[Answer], user_entry: Dict[str, Any]) -> tuple[bool, Optional[bool]]:
    """Returns (is_auto_gradable, is_correct)."""
    qtype = (q.question_type or "").lower()
    sel = (user_entry.get("selected_option") or "").strip().lower()
    txt = (user_entry.get("text_answer") or "").strip()

    if qtype in ("mcq", "assertion_reason") and ans and ans.correct_option:
        if not sel:
            return True, False
        return True, sel == ans.correct_option.strip().lower()

    if qtype == "true_false" and ans and ans.answer_text:
        if not sel and not txt:
            return True, False
        expected_tf = "true" if ans.answer_text.strip().lower().startswith("true") else "false"
        given = (sel or txt).strip().lower()
        return True, given.startswith(expected_tf)

    if qtype in ("fill_blank", "analogy") and ans and ans.answer_text:
        if not txt:
            return True, False
        expected_variants = [
            _normalize_text(part)
            for part in re.split(r"\s*(?:/|or|,|\n)\s*", ans.answer_text)
            if _normalize_text(part)
        ]
        given_norm = _normalize_text(txt)
        if not given_norm:
            return True, False
        # Exact match or full answer match
        return True, (given_norm == _normalize_text(ans.answer_text) or given_norm in expected_variants)

    # Descriptive 2, 4, 7 mark questions: record attempted/unattempted, not strict auto-grade
    return False, None


def _finalize_attempt(db: Session, attempt: ExamAttempt, exam: Exam, timed_out: bool = False) -> StudentResult:
    existing_result = db.query(StudentResult).filter(StudentResult.attempt_id == attempt.id).first()
    if existing_result:
        return existing_result

    now = utcnow()
    attempt.status = "timed_out" if timed_out else "submitted"
    attempt.submitted_at = now
    attempt.updated_at = now

    eqs = (
        db.query(ExamQuestion)
        .options(joinedload(ExamQuestion.question).joinedload(Question.answer))
        .filter(ExamQuestion.exam_id == exam.id)
        .order_by(ExamQuestion.question_order)
        .all()
    )

    answers_map = attempt.answers_json or {}
    attempted_count = 0
    correct_count = 0
    incorrect_count = 0
    auto_score = 0.0
    max_auto_score = 0.0
    breakdown_by_marks: Dict[str, Dict[str, Any]] = {}

    for eq in eqs:
        q = eq.question
        ans = q.answer
        user_entry = answers_map.get(q.id, {})
        sel = (user_entry.get("selected_option") or "").strip()
        txt = (user_entry.get("text_answer") or "").strip()
        has_response = bool(sel or txt)
        if has_response:
            attempted_count += 1

        mkey = str(eq.marks)
        bm = breakdown_by_marks.setdefault(
            mkey,
            {"marks": eq.marks, "total": 0, "attempted": 0, "auto_gradable": 0, "correct": 0, "incorrect": 0},
        )
        bm["total"] += 1
        if has_response:
            bm["attempted"] += 1

        is_auto, is_correct = _grade_question(q, ans, user_entry)
        if is_auto:
            max_auto_score += eq.marks
            bm["auto_gradable"] += 1
            if is_correct:
                correct_count += 1
                auto_score += eq.marks
                bm["correct"] += 1
            else:
                incorrect_count += 1
                bm["incorrect"] += 1

    if max_auto_score > 0:
        percentage = round((auto_score / max_auto_score) * 100.0, 1)
    else:
        percentage = round((attempted_count / len(eqs)) * 100.0, 1) if eqs else 0.0

    result = StudentResult(
        attempt_id=attempt.id,
        exam_id=exam.id,
        user_id=attempt.user_id,
        total_questions=len(eqs),
        attempted_count=attempted_count,
        correct_count=correct_count,
        incorrect_count=incorrect_count,
        auto_graded_score=auto_score,
        max_auto_score=max_auto_score,
        total_marks=exam.total_marks,
        percentage=percentage,
        breakdown_json={"by_marks": breakdown_by_marks},
    )
    db.add(result)
    db.commit()
    db.refresh(result)
    return result


def _serialize_public_attempt(db: Session, attempt: ExamAttempt, exam: Exam) -> ExamAttemptPublicOut:
    now = utcnow()
    exp = attempt.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    remaining = max(0, int((exp - now).total_seconds()))

    eqs = (
        db.query(ExamQuestion)
        .options(joinedload(ExamQuestion.question))
        .filter(ExamQuestion.exam_id == exam.id)
        .order_by(ExamQuestion.question_order)
        .all()
    )
    subj_map = {s.id: s for s in db.query(Subject).all()}
    chap_map = {c.id: c for c in db.query(Chapter).all()}

    public_questions: List[ExamQuestionPublicOut] = []
    for eq in eqs:
        q = eq.question
        subj = subj_map.get(q.subject_id)
        chap = chap_map.get(q.chapter_id)
        mp = q.match_pairs_json or {}
        mp_public = {"left": mp.get("left", []), "right": mp.get("right", [])} if mp else {}
        public_questions.append(
            ExamQuestionPublicOut(
                question_id=q.id,
                question_order=eq.question_order,
                marks=eq.marks,
                question_type=q.question_type,
                source_group=q.source_group,
                source_section=q.source_section,
                unit_number=chap.unit_number if chap else 0,
                chapter_title=chap.title if chap else "",
                subject_name=subj.name if subj else "",
                question_text=q.question_text,
                options_json=q.options_json or [],
                match_pairs_public=mp_public,
                diagrams_json=q.diagrams_json or [],
            )
        )

    return ExamAttemptPublicOut(
        attempt_id=attempt.id,
        exam_id=exam.id,
        title=exam.title,
        mode=exam.mode,
        scope_type=exam.scope_type,
        status=attempt.status,
        total_questions=exam.total_questions,
        total_marks=exam.total_marks,
        duration_seconds=exam.duration_seconds,
        remaining_seconds=remaining,
        started_at=attempt.started_at,
        expires_at=attempt.expires_at,
        current_question_index=attempt.current_question_index,
        answers=attempt.answers_json or {},
        marked_for_review=attempt.marked_for_review_json or [],
        questions=public_questions,
    )


def _serialize_result(db: Session, result: StudentResult, attempt: ExamAttempt, exam: Exam) -> ExamResultOut:
    eqs = (
        db.query(ExamQuestion)
        .options(joinedload(ExamQuestion.question).joinedload(Question.answer))
        .filter(ExamQuestion.exam_id == exam.id)
        .order_by(ExamQuestion.question_order)
        .all()
    )
    subj_map = {s.id: s for s in db.query(Subject).all()}
    chap_map = {c.id: c for c in db.query(Chapter).all()}
    answers_map = attempt.answers_json or {}

    review_items: List[ExamQuestionReviewOut] = []
    for eq in eqs:
        q = eq.question
        ans = q.answer
        subj = subj_map.get(q.subject_id)
        chap = chap_map.get(q.chapter_id)
        user_entry = answers_map.get(q.id, {})
        is_auto, is_correct = _grade_question(q, ans, user_entry)
        diagrams = list(q.diagrams_json or []) + (list(ans.diagrams_json or []) if ans else [])
        review_items.append(
            ExamQuestionReviewOut(
                question_id=q.id,
                question_order=eq.question_order,
                marks=eq.marks,
                question_type=q.question_type,
                unit_number=chap.unit_number if chap else 0,
                chapter_title=chap.title if chap else "",
                subject_name=subj.name if subj else "",
                question_text=q.question_text,
                options_json=q.options_json or [],
                match_pairs_json=q.match_pairs_json or {},
                diagrams_json=diagrams,
                user_selected_option=user_entry.get("selected_option") or "",
                user_text_answer=user_entry.get("text_answer") or "",
                is_auto_gradable=is_auto,
                is_correct=is_correct,
                correct_option=ans.correct_option if ans else "",
                answer_text=ans.answer_text if ans else "",
                explanation=ans.explanation if ans else "",
            )
        )

    return ExamResultOut(
        result_id=result.id,
        attempt_id=attempt.id,
        exam_id=exam.id,
        title=exam.title,
        mode=exam.mode,
        scope_type=exam.scope_type,
        status=attempt.status,
        total_questions=result.total_questions,
        attempted_count=result.attempted_count,
        correct_count=result.correct_count,
        incorrect_count=result.incorrect_count,
        auto_graded_score=result.auto_graded_score,
        max_auto_score=result.max_auto_score,
        total_marks=result.total_marks,
        percentage=result.percentage,
        breakdown=result.breakdown_json or {},
        submitted_at=attempt.submitted_at,
        created_at=result.created_at,
        review_items=review_items,
    )


@router.get("/history", response_model=List[ExamHistoryItemOut])
def get_exam_history(
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(StudentResult, Exam)
        .join(Exam, Exam.id == StudentResult.exam_id)
        .filter(StudentResult.user_id == user.id)
        .order_by(desc(StudentResult.created_at))
        .all()
    )
    return [
        ExamHistoryItemOut(
            result_id=res.id,
            attempt_id=res.attempt_id,
            exam_id=res.exam_id,
            title=ex.title,
            mode=ex.mode,
            scope_type=ex.scope_type,
            total_questions=res.total_questions,
            attempted_count=res.attempted_count,
            correct_count=res.correct_count,
            incorrect_count=res.incorrect_count,
            auto_graded_score=res.auto_graded_score,
            max_auto_score=res.max_auto_score,
            total_marks=res.total_marks,
            percentage=res.percentage,
            created_at=res.created_at,
        )
        for res, ex in rows
    ]


@router.post("", response_model=ExamAttemptPublicOut, status_code=status.HTTP_201_CREATED)
def create_and_start_exam(
    payload: ExamCreateIn,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    marks_filter = [m for m in payload.mark_categories if m in (1, 2, 4, 7)] or [1, 2, 4, 7]

    base_query = db.query(Question).filter(Question.status == "published")
    scope_label = "Full Syllabus"

    if payload.scope_type == "chapter":
        if not payload.chapter_id:
            raise HTTPException(status_code=400, detail="chapter_id is required for chapter-based tests")
        ch = db.get(Chapter, payload.chapter_id)
        if not ch:
            raise HTTPException(status_code=404, detail="Chapter not found")
        base_query = base_query.filter(Question.chapter_id == ch.id)
        scope_label = f"Unit {ch.unit_number} – {ch.title}"
    elif payload.scope_type == "subject":
        if not payload.subject_id:
            raise HTTPException(status_code=400, detail="subject_id is required for subject-based tests")
        subj = db.get(Subject, payload.subject_id)
        if not subj:
            raise HTTPException(status_code=404, detail="Subject not found")
        base_query = base_query.filter(Question.subject_id == subj.id)
        scope_label = subj.name

    selected: List[Question] = []
    if payload.use_board_blueprint:
        # 75-mark TN SSLC Board Pattern: 12 x 1m, 7 x 2m, 7 x 4m, 3 x 7m
        blueprint = [(1, 12), (2, 7), (4, 7), (7, 3)]
        selected_ids: List[str] = []
        for m, target_cnt in blueprint:
            id_pool = [r[0] for r in base_query.with_entities(Question.id).filter(Question.marks == m).all()]
            if id_pool:
                selected_ids.extend(random.sample(id_pool, min(target_cnt, len(id_pool))))
        if selected_ids:
            q_map = {q.id: q for q in db.query(Question).filter(Question.id.in_(selected_ids)).all()}
            selected = [q_map[qid] for qid in selected_ids if qid in q_map]
        duration_seconds = max(payload.duration_minutes, 180) * 60 if payload.duration_minutes == 180 else payload.duration_minutes * 60
        marks_filter = [1, 2, 4, 7]
    else:
        # Fetch only (id, marks) first so sampling doesn't pull full text/JSON for all 1,700+ questions
        id_rows = base_query.with_entities(Question.id, Question.marks).filter(Question.marks.in_(marks_filter)).all()
        if not id_rows:
            raise HTTPException(status_code=404, detail="No published questions found for the selected criteria.")
        count = min(payload.question_count, len(id_rows))
        chosen_rows = random.sample(id_rows, count)
        chosen_rows.sort(key=lambda r: (r[1], random.random()))
        chosen_ids = [r[0] for r in chosen_rows]
        q_map = {q.id: q for q in db.query(Question).filter(Question.id.in_(chosen_ids)).all()}
        selected = [q_map[qid] for qid in chosen_ids if qid in q_map]
        duration_seconds = payload.duration_minutes * 60

    if not selected:
        raise HTTPException(status_code=404, detail="No published questions available to construct this examination.")

    total_marks = sum(q.marks for q in selected)
    mode_label = "Practice Test" if payload.mode == "practice" else "Mock Examination"
    title = (payload.title or "").strip() or f"{mode_label}: {scope_label}"

    exam = Exam(
        user_id=user.id,
        title=title,
        mode=payload.mode,
        scope_type=payload.scope_type,
        subject_id=payload.subject_id,
        chapter_id=payload.chapter_id,
        mark_categories_json=marks_filter,
        total_questions=len(selected),
        total_marks=total_marks,
        duration_seconds=duration_seconds,
    )
    db.add(exam)
    db.flush()

    for idx, q in enumerate(selected, start=1):
        db.add(
            ExamQuestion(
                exam_id=exam.id,
                question_id=q.id,
                question_order=idx,
                marks=q.marks,
            )
        )

    now = utcnow()
    attempt = ExamAttempt(
        exam_id=exam.id,
        user_id=user.id,
        status="in_progress",
        started_at=now,
        expires_at=now + timedelta(seconds=duration_seconds),
        answers_json={},
        marked_for_review_json=[],
        current_question_index=0,
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    db.refresh(exam)

    return _serialize_public_attempt(db, attempt, exam)


@router.get("/{attempt_id}", response_model=ExamAttemptPublicOut)
def get_active_attempt(
    attempt_id: str,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attempt = db.get(ExamAttempt, attempt_id)
    if not attempt or (attempt.user_id != user.id and user.role != "admin"):
        raise HTTPException(status_code=404, detail="Exam attempt not found")
    exam = db.get(Exam, attempt.exam_id)
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")

    now = utcnow()
    exp = attempt.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if attempt.status == "in_progress" and now >= exp:
        _finalize_attempt(db, attempt, exam, timed_out=True)

    return _serialize_public_attempt(db, attempt, exam)


@router.post("/{attempt_id}/answer")
def save_attempt_answer(
    attempt_id: str,
    payload: ExamAnswerSaveIn,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attempt = db.get(ExamAttempt, attempt_id)
    if not attempt or attempt.user_id != user.id:
        raise HTTPException(status_code=404, detail="Exam attempt not found")
    exam = db.get(Exam, attempt.exam_id)
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")

    now = utcnow()
    exp = attempt.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if attempt.status != "in_progress":
        raise HTTPException(status_code=400, detail="Examination has already been submitted.")
    if now >= exp:
        _finalize_attempt(db, attempt, exam, timed_out=True)
        raise HTTPException(status_code=400, detail="Examination time expired; attempt was auto-submitted.")

    answers = dict(attempt.answers_json or {})
    entry = dict(answers.get(payload.question_id, {}))
    if payload.selected_option is not None:
        entry["selected_option"] = payload.selected_option
    if payload.text_answer is not None:
        entry["text_answer"] = payload.text_answer
    answers[payload.question_id] = entry
    attempt.answers_json = answers

    marked = set(attempt.marked_for_review_json or [])
    if payload.marked_for_review is True:
        marked.add(payload.question_id)
    elif payload.marked_for_review is False:
        marked.discard(payload.question_id)
    attempt.marked_for_review_json = sorted(marked)

    if payload.current_question_index is not None:
        attempt.current_question_index = max(0, payload.current_question_index)

    attempt.updated_at = now
    db.commit()
    return {
        "attempt_id": attempt.id,
        "remaining_seconds": max(0, int((exp - now).total_seconds())),
        "marked_for_review": attempt.marked_for_review_json,
    }


@router.post("/{attempt_id}/submit", response_model=ExamResultOut)
def submit_exam(
    attempt_id: str,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attempt = db.get(ExamAttempt, attempt_id)
    if not attempt or (attempt.user_id != user.id and user.role != "admin"):
        raise HTTPException(status_code=404, detail="Exam attempt not found")
    exam = db.get(Exam, attempt.exam_id)
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")

    now = utcnow()
    exp = attempt.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    timed_out = now > exp and attempt.status == "in_progress"
    result = _finalize_attempt(db, attempt, exam, timed_out=timed_out)
    return _serialize_result(db, result, attempt, exam)


@router.get("/{attempt_id}/result", response_model=ExamResultOut)
def get_exam_result(
    attempt_id: str,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attempt = db.get(ExamAttempt, attempt_id)
    if not attempt or (attempt.user_id != user.id and user.role != "admin"):
        raise HTTPException(status_code=404, detail="Exam attempt not found")
    if attempt.status == "in_progress":
        raise HTTPException(status_code=403, detail="Cannot view results or answers while examination is in progress.")
    exam = db.get(Exam, attempt.exam_id)
    result = db.query(StudentResult).filter(StudentResult.attempt_id == attempt.id).first()
    if not exam or not result:
        raise HTTPException(status_code=404, detail="Result not found")
    return _serialize_result(db, result, attempt, exam)
