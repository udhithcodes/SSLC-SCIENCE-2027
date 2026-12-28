from datetime import datetime, timezone
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, func
from sqlalchemy.orm import Session, joinedload

from ..core.database import get_db
from ..core.security import get_current_user
from ..models.tables import (
    Bookmark,
    Chapter,
    Exam,
    ExamAttempt,
    ExamQuestion,
    Profile,
    Question,
    StudentProgress,
    StudentResult,
    Subject,
    utcnow,
)
from ..schemas.schemas import (
    BookmarkNoteIn,
    ChapterProgressOut,
    DashboardOut,
    ExamAttemptPublicOut,
    ExamHistoryItemOut,
    ExamQuestionPublicOut,
    ProfileOut,
    ProgressSummaryOut,
    ProgressToggleIn,
    QuestionOut,
    SubjectProgressOut,
)
from .curriculum import _serialize_question
from ..services.seed import ensure_v2_synced_once

router = APIRouter(prefix="/api", tags=["learning"])


def _compute_progress(db: Session, user_id: str) -> ProgressSummaryOut:
    subjects = db.query(Subject).order_by(Subject.display_order).all()
    chapters = db.query(Chapter).order_by(Chapter.unit_number).all()

    total_by_chapter = dict(
        db.query(Question.chapter_id, func.count(Question.id))
        .filter(Question.status == "published")
        .group_by(Question.chapter_id)
        .all()
    )
    comp_rows = (
        db.query(
            StudentProgress.chapter_id,
            func.count(StudentProgress.id),
            func.max(StudentProgress.last_studied_at),
        )
        .join(Question, Question.id == StudentProgress.question_id)
        .filter(
            StudentProgress.user_id == user_id,
            StudentProgress.is_completed == True,  # noqa: E712
            Question.status == "published",
        )
        .group_by(StudentProgress.chapter_id)
        .all()
    )
    completed_by_chapter = {cid: cnt for cid, cnt, _ in comp_rows}
    last_studied_by_chapter = {
        cid: ts for cid, ts in (
            db.query(StudentProgress.chapter_id, func.max(StudentProgress.last_studied_at))
            .filter(StudentProgress.user_id == user_id)
            .group_by(StudentProgress.chapter_id)
            .all()
        )
    }

    subj_map = {s.id: s for s in subjects}
    chap_progress: List[ChapterProgressOut] = []
    subj_totals: Dict[str, Dict[str, int]] = {
        s.id: {"total": 0, "completed": 0, "chapters": 0} for s in subjects
    }

    for ch in chapters:
        tot = total_by_chapter.get(ch.id, 0)
        comp = completed_by_chapter.get(ch.id, 0)
        rem = max(0, tot - comp)
        pct = round((comp / tot) * 100, 1) if tot > 0 else 0.0
        subj = subj_map.get(ch.subject_id)
        chap_progress.append(
            ChapterProgressOut(
                chapter_id=ch.id,
                unit_number=ch.unit_number,
                title=ch.title,
                subject_id=ch.subject_id,
                subject_name=subj.name if subj else "",
                total_questions=tot,
                completed_questions=comp,
                remaining_questions=rem,
                percentage=pct,
                last_studied_at=last_studied_by_chapter.get(ch.id),
            )
        )
        if ch.subject_id in subj_totals:
            subj_totals[ch.subject_id]["total"] += tot
            subj_totals[ch.subject_id]["completed"] += comp
            subj_totals[ch.subject_id]["chapters"] += 1

    subj_progress: List[SubjectProgressOut] = []
    overall_total = 0
    overall_completed = 0
    for s in subjects:
        st = subj_totals[s.id]
        tot = st["total"]
        comp = st["completed"]
        overall_total += tot
        overall_completed += comp
        subj_progress.append(
            SubjectProgressOut(
                subject_id=s.id,
                subject_name=s.name,
                subject_slug=s.slug,
                total_questions=tot,
                completed_questions=comp,
                remaining_questions=max(0, tot - comp),
                percentage=round((comp / tot) * 100, 1) if tot > 0 else 0.0,
                chapters_count=st["chapters"],
            )
        )

    return ProgressSummaryOut(
        total_questions=overall_total,
        completed_questions=overall_completed,
        remaining_questions=max(0, overall_total - overall_completed),
        overall_percentage=round((overall_completed / overall_total) * 100, 1) if overall_total > 0 else 0.0,
        subject_progress=subj_progress,
        chapter_progress=chap_progress,
    )


@router.get("/progress", response_model=ProgressSummaryOut)
def get_my_progress(
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _compute_progress(db, user.id)


@router.post("/progress/{question_id}")
def set_question_completed(
    question_id: str,
    payload: ProgressToggleIn,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.get(Question, question_id)
    if not q or q.status != "published":
        raise HTTPException(status_code=404, detail="Question not found")

    prog = (
        db.query(StudentProgress)
        .filter(StudentProgress.user_id == user.id, StudentProgress.question_id == question_id)
        .first()
    )
    now = utcnow()
    if prog is None:
        prog = StudentProgress(
            user_id=user.id,
            chapter_id=q.chapter_id,
            question_id=question_id,
            is_completed=payload.is_completed,
            completed_at=now if payload.is_completed else None,
            last_studied_at=now,
        )
        db.add(prog)
    else:
        prog.is_completed = payload.is_completed
        prog.completed_at = now if payload.is_completed else None
        prog.last_studied_at = now
    db.commit()
    return {"question_id": question_id, "is_completed": prog.is_completed}


@router.get("/bookmarks", response_model=List[QuestionOut])
def list_bookmarks(
    subject_id: Optional[str] = Query(default=None),
    chapter_id: Optional[str] = Query(default=None),
    marks: Optional[int] = Query(default=None, ge=1, le=7),
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    subjects = {s.id: s for s in db.query(Subject).all()}
    chapters = {c.id: c for c in db.query(Chapter).all()}

    query = (
        db.query(Question)
        .join(Bookmark, Bookmark.question_id == Question.id)
        .options(joinedload(Question.answer))
        .filter(Bookmark.user_id == user.id, Question.status == "published")
    )
    if subject_id:
        query = query.filter(Question.subject_id == subject_id)
    if chapter_id:
        query = query.filter(Question.chapter_id == chapter_id)
    if marks is not None:
        query = query.filter(Question.marks == marks)

    questions = query.order_by(Bookmark.created_at.desc()).all()
    bookmarked_ids = {q.id for q in questions}
    completed_ids = {
        r[0]
        for r in db.query(StudentProgress.question_id)
        .filter(StudentProgress.user_id == user.id, StudentProgress.is_completed == True)  # noqa: E712
        .all()
    }
    return [
        _serialize_question(item, subjects, chapters, bookmarked_ids, completed_ids)
        for item in questions
    ]


@router.post("/bookmarks/{question_id}")
def add_bookmark(
    question_id: str,
    payload: Optional[BookmarkNoteIn] = None,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.get(Question, question_id)
    if not q or q.status != "published":
        raise HTTPException(status_code=404, detail="Question not found")
    existing = (
        db.query(Bookmark)
        .filter(Bookmark.user_id == user.id, Bookmark.question_id == question_id)
        .first()
    )
    if existing is None:
        existing = Bookmark(
            user_id=user.id,
            question_id=question_id,
            notes=payload.notes if payload else "",
        )
        db.add(existing)
    elif payload is not None:
        existing.notes = payload.notes
    db.commit()
    return {"question_id": question_id, "is_bookmarked": True}


@router.delete("/bookmarks/{question_id}")
def remove_bookmark(
    question_id: str,
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = (
        db.query(Bookmark)
        .filter(Bookmark.user_id == user.id, Bookmark.question_id == question_id)
        .first()
    )
    if existing:
        db.delete(existing)
        db.commit()
    return {"question_id": question_id, "is_bookmarked": False}


@router.get("/dashboard", response_model=DashboardOut)
def get_student_dashboard(
    user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_v2_synced_once(db)
    progress = _compute_progress(db, user.id)
    subjects = {s.id: s for s in db.query(Subject).all()}
    chapters = {c.id: c for c in db.query(Chapter).all()}

    recent_chapters = sorted(
        [cp for cp in progress.chapter_progress if cp.last_studied_at is not None],
        key=lambda x: x.last_studied_at or datetime.min.replace(tzinfo=timezone.utc),
        reverse=True,
    )[:5]

    bm_questions = (
        db.query(Question)
        .join(Bookmark, Bookmark.question_id == Question.id)
        .options(joinedload(Question.answer))
        .filter(Bookmark.user_id == user.id, Question.status == "published")
        .order_by(desc(Bookmark.created_at))
        .limit(5)
        .all()
    )
    bookmarked_ids = {q.id for q in bm_questions}
    completed_ids = {
        r[0]
        for r in db.query(StudentProgress.question_id)
        .filter(StudentProgress.user_id == user.id, StudentProgress.is_completed == True)  # noqa: E712
        .all()
    }
    bm_out = [_serialize_question(q, subjects, chapters, bookmarked_ids, completed_ids) for q in bm_questions]

    recent_results_rows = (
        db.query(StudentResult, Exam)
        .join(Exam, Exam.id == StudentResult.exam_id)
        .filter(StudentResult.user_id == user.id)
        .order_by(desc(StudentResult.created_at))
        .limit(5)
        .all()
    )
    recent_results = [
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
        for res, ex in recent_results_rows
    ]

    # Check if there is an active in-progress exam attempt
    active_attempt_out: Optional[ExamAttemptPublicOut] = None
    active_attempt = (
        db.query(ExamAttempt)
        .filter(ExamAttempt.user_id == user.id, ExamAttempt.status == "in_progress")
        .order_by(desc(ExamAttempt.started_at))
        .first()
    )
    if active_attempt:
        ex = db.get(Exam, active_attempt.exam_id)
        now = utcnow()
        exp = active_attempt.expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        rem = max(0, int((exp - now).total_seconds()))
        if ex and rem > 0:
            active_attempt_out = ExamAttemptPublicOut(
                attempt_id=active_attempt.id,
                exam_id=ex.id,
                title=ex.title,
                mode=ex.mode,
                scope_type=ex.scope_type,
                status=active_attempt.status,
                total_questions=ex.total_questions,
                total_marks=ex.total_marks,
                duration_seconds=ex.duration_seconds,
                remaining_seconds=rem,
                started_at=active_attempt.started_at,
                expires_at=active_attempt.expires_at,
                current_question_index=active_attempt.current_question_index,
                answers=active_attempt.answers_json or {},
                marked_for_review=active_attempt.marked_for_review_json or [],
                questions=[],
            )

    return DashboardOut(
        profile=ProfileOut.model_validate(user, from_attributes=True),
        total_subjects=len(subjects),
        total_chapters=len(chapters),
        total_available_questions=progress.total_questions,
        completed_questions=progress.completed_questions,
        overall_progress_percentage=progress.overall_percentage,
        subject_progress=progress.subject_progress,
        recently_studied_chapters=recent_chapters,
        bookmarked_questions=bm_out,
        recent_results=recent_results,
        active_attempt=active_attempt_out,
    )
