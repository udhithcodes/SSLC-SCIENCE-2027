from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from ..core.database import get_db
from ..core.security import get_optional_user
from ..models.tables import (
    Answer,
    Bookmark,
    Chapter,
    Profile,
    Question,
    StudentProgress,
    Subject,
)
from ..schemas.schemas import (
    AnswerOut,
    ChapterBriefOut,
    ChapterDetailOut,
    QuestionOut,
    SearchResultsOut,
    SubjectWithChaptersOut,
)

router = APIRouter(prefix="/api", tags=["curriculum"])


def _serialize_question(
    q: Question,
    subject_map: Dict[str, Subject],
    chapter_map: Dict[str, Chapter],
    bookmarked_ids: set[str],
    completed_ids: set[str],
) -> QuestionOut:
    subj = subject_map.get(q.subject_id)
    chap = chapter_map.get(q.chapter_id)
    ans = q.answer
    return QuestionOut(
        id=q.id,
        subject_id=q.subject_id,
        subject_name=subj.name if subj else "",
        chapter_id=q.chapter_id,
        unit_number=chap.unit_number if chap else 0,
        chapter_title=chap.title if chap else "",
        question_number=q.question_number,
        original_number=q.original_number,
        marks=q.marks,
        question_type=q.question_type,
        source_group=q.source_group,
        source_section=q.source_section,
        question_text=q.question_text,
        options_json=q.options_json or [],
        match_pairs_json=q.match_pairs_json or {},
        diagrams_json=q.diagrams_json or [],
        status=q.status,
        mark_confidence=q.mark_confidence,
        needs_mark_verification=q.needs_mark_verification,
        in_unit_test=q.in_unit_test,
        review_note=q.review_note,
        pdf_page=q.pdf_page,
        answer=AnswerOut.model_validate(ans, from_attributes=True) if ans else None,
        is_bookmarked=q.id in bookmarked_ids,
        is_completed=q.id in completed_ids,
    )


@router.get("/subjects", response_model=List[SubjectWithChaptersOut])
def list_subjects_and_chapters(
    db: Session = Depends(get_db),
    user: Optional[Profile] = Depends(get_optional_user),
):
    subjects = db.query(Subject).order_by(Subject.display_order).all()
    chapters = db.query(Chapter).order_by(Chapter.unit_number).all()

    # Published counts per (chapter_id, marks)
    counts_rows = (
        db.query(Question.chapter_id, Question.marks, func.count(Question.id))
        .filter(Question.status == "published")
        .group_by(Question.chapter_id, Question.marks)
        .all()
    )
    chapter_mark_counts: Dict[str, Dict[str, int]] = {}
    chapter_totals: Dict[str, int] = {}
    for cid, m, cnt in counts_rows:
        chapter_mark_counts.setdefault(cid, {"1": 0, "2": 0, "4": 0, "7": 0})
        chapter_mark_counts[cid][str(m)] = cnt
        chapter_totals[cid] = chapter_totals.get(cid, 0) + cnt

    completed_by_chapter: Dict[str, int] = {}
    if user:
        comp_rows = (
            db.query(StudentProgress.chapter_id, func.count(StudentProgress.id))
            .join(Question, Question.id == StudentProgress.question_id)
            .filter(
                StudentProgress.user_id == user.id,
                StudentProgress.is_completed == True,  # noqa: E712
                Question.status == "published",
            )
            .group_by(StudentProgress.chapter_id)
            .all()
        )
        for cid, cnt in comp_rows:
            completed_by_chapter[cid] = cnt

    chapters_by_subject: Dict[str, List[ChapterBriefOut]] = {}
    for ch in chapters:
        chapters_by_subject.setdefault(ch.subject_id, []).append(
            ChapterBriefOut(
                id=ch.id,
                subject_id=ch.subject_id,
                unit_number=ch.unit_number,
                title=ch.title,
                slug=ch.slug,
                description=ch.description,
                display_order=ch.display_order,
                total_questions=chapter_totals.get(ch.id, 0),
                counts_by_marks=chapter_mark_counts.get(ch.id, {"1": 0, "2": 0, "4": 0, "7": 0}),
                completed_count=completed_by_chapter.get(ch.id, 0),
            )
        )

    return [
        SubjectWithChaptersOut(
            id=s.id,
            name=s.name,
            slug=s.slug,
            description=s.description,
            display_order=s.display_order,
            chapters=chapters_by_subject.get(s.id, []),
        )
        for s in subjects
    ]


@router.get("/chapters/{unit_number}", response_model=ChapterDetailOut)
def get_chapter_detail(
    unit_number: int,
    db: Session = Depends(get_db),
    user: Optional[Profile] = Depends(get_optional_user),
):
    ch = db.query(Chapter).filter(Chapter.unit_number == unit_number).first()
    if not ch:
        raise HTTPException(status_code=404, detail=f"Unit {unit_number} not found")
    subj = db.get(Subject, ch.subject_id)

    counts_rows = (
        db.query(Question.marks, func.count(Question.id))
        .filter(Question.chapter_id == ch.id, Question.status == "published")
        .group_by(Question.marks)
        .all()
    )
    counts_by_marks = {"1": 0, "2": 0, "4": 0, "7": 0}
    total = 0
    for m, cnt in counts_rows:
        counts_by_marks[str(m)] = cnt
        total += cnt

    completed_count = 0
    if user:
        completed_count = (
            db.query(func.count(StudentProgress.id))
            .join(Question, Question.id == StudentProgress.question_id)
            .filter(
                StudentProgress.user_id == user.id,
                StudentProgress.chapter_id == ch.id,
                StudentProgress.is_completed == True,  # noqa: E712
                Question.status == "published",
            )
            .scalar()
            or 0
        )

    return ChapterDetailOut(
        id=ch.id,
        subject_id=ch.subject_id,
        subject_name=subj.name if subj else "",
        subject_slug=subj.slug if subj else "",
        unit_number=ch.unit_number,
        title=ch.title,
        slug=ch.slug,
        description=ch.description,
        display_order=ch.display_order,
        total_questions=total,
        counts_by_marks=counts_by_marks,
        completed_count=completed_count,
        notes_json=ch.notes_json or {},
    )


@router.get("/chapters/{unit_number}/questions", response_model=List[QuestionOut])
def get_chapter_questions(
    unit_number: int,
    marks: Optional[int] = Query(default=None, ge=1, le=7),
    q: Optional[str] = Query(default=None),
    question_type: Optional[str] = Query(default=None),
    source_group: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    user: Optional[Profile] = Depends(get_optional_user),
):
    ch = db.query(Chapter).filter(Chapter.unit_number == unit_number).first()
    if not ch:
        raise HTTPException(status_code=404, detail=f"Unit {unit_number} not found")
    subj = db.get(Subject, ch.subject_id)

    query = (
        db.query(Question)
        .options(joinedload(Question.answer))
        .filter(Question.chapter_id == ch.id, Question.status == "published")
    )
    if marks is not None:
        query = query.filter(Question.marks == marks)
    if question_type:
        query = query.filter(Question.question_type == question_type)
    if source_group:
        query = query.filter(Question.source_group == source_group)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.outerjoin(Answer, Answer.question_id == Question.id).filter(
            or_(
                Question.question_text.ilike(term),
                Question.source_section.ilike(term),
                Answer.answer_text.ilike(term),
            )
        )

    questions = query.order_by(Question.marks, Question.question_number).all()

    bookmarked_ids: set[str] = set()
    completed_ids: set[str] = set()
    if user:
        bookmarked_ids = {
            row[0]
            for row in db.query(Bookmark.question_id)
            .filter(Bookmark.user_id == user.id)
            .all()
        }
        completed_ids = {
            row[0]
            for row in db.query(StudentProgress.question_id)
            .filter(
                StudentProgress.user_id == user.id,
                StudentProgress.chapter_id == ch.id,
                StudentProgress.is_completed == True,  # noqa: E712
            )
            .all()
        }

    subj_map = {subj.id: subj} if subj else {}
    chap_map = {ch.id: ch}
    return [
        _serialize_question(item, subj_map, chap_map, bookmarked_ids, completed_ids)
        for item in questions
    ]


@router.get("/search", response_model=SearchResultsOut)
def global_search(
    q: str = Query(..., min_length=1),
    marks: Optional[int] = Query(default=None, ge=1, le=7),
    subject_id: Optional[str] = Query(default=None),
    limit: int = Query(default=40, ge=1, le=100),
    db: Session = Depends(get_db),
    user: Optional[Profile] = Depends(get_optional_user),
):
    raw = q.strip()
    term = f"%{raw}%"
    subjects = db.query(Subject).all()
    subj_map = {s.id: s for s in subjects}
    all_chapters = db.query(Chapter).order_by(Chapter.unit_number).all()
    chap_map = {c.id: c for c in all_chapters}

    # Match chapters by title, unit number, or description
    matched_chapters: List[ChapterDetailOut] = []
    unit_match_num: Optional[int] = None
    digits = "".join(ch for ch in raw if ch.isdigit())
    if digits and (raw.isdigit() or "unit" in raw.lower()):
        try:
            unit_match_num = int(digits)
        except ValueError:
            unit_match_num = None

    for ch in all_chapters:
        if subject_id and ch.subject_id != subject_id:
            continue
        if (
            raw.lower() in ch.title.lower()
            or raw.lower() in ch.description.lower()
            or (unit_match_num is not None and ch.unit_number == unit_match_num)
        ):
            subj = subj_map.get(ch.subject_id)
            matched_chapters.append(
                ChapterDetailOut(
                    id=ch.id,
                    subject_id=ch.subject_id,
                    subject_name=subj.name if subj else "",
                    subject_slug=subj.slug if subj else "",
                    unit_number=ch.unit_number,
                    title=ch.title,
                    slug=ch.slug,
                    description=ch.description,
                    display_order=ch.display_order,
                    notes_json={},
                )
            )

    q_query = (
        db.query(Question)
        .options(joinedload(Question.answer))
        .outerjoin(Answer, Answer.question_id == Question.id)
        .filter(
            Question.status == "published",
            or_(
                Question.question_text.ilike(term),
                Answer.answer_text.ilike(term),
                Question.source_section.ilike(term),
            ),
        )
    )
    if marks is not None:
        q_query = q_query.filter(Question.marks == marks)
    if subject_id:
        q_query = q_query.filter(Question.subject_id == subject_id)

    matched_questions = q_query.order_by(Question.marks, Question.question_number).limit(limit).all()

    bookmarked_ids: set[str] = set()
    completed_ids: set[str] = set()
    if user:
        bookmarked_ids = {r[0] for r in db.query(Bookmark.question_id).filter(Bookmark.user_id == user.id).all()}
        completed_ids = {
            r[0]
            for r in db.query(StudentProgress.question_id)
            .filter(StudentProgress.user_id == user.id, StudentProgress.is_completed == True)  # noqa: E712
            .all()
        }

    return SearchResultsOut(
        query=raw,
        chapters=matched_chapters,
        questions=[
            _serialize_question(item, subj_map, chap_map, bookmarked_ids, completed_ids)
            for item in matched_questions
        ],
    )
