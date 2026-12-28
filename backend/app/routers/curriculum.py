from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from ..core.cache import cache_get, cache_set
from ..core.database import get_db
from ..core.security import get_optional_user
from ..services.seed import ensure_v2_synced_once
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
    SectionSummaryOut,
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
        source_type=getattr(q, "source_type", "BOOK BACK") or "BOOK BACK",
        source_group=q.source_group,
        source_section=q.source_section,
        section_key=getattr(q, "section_key", "general") or "general",
        section_title=getattr(q, "section_title", "General Questions") or "General Questions",
        section_order=getattr(q, "section_order", 1) or 1,
        question_text=q.question_text,
        options_json=q.options_json or [],
        match_pairs_json=q.match_pairs_json or {},
        diagrams_json=q.diagrams_json or [],
        status=q.status,
        mark_confidence=q.mark_confidence,
        needs_mark_verification=q.needs_mark_verification,
        in_unit_test=q.in_unit_test,
        review_note=q.review_note,
        pdf_filename=getattr(q, "pdf_filename", "") or "",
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
    ensure_v2_synced_once(db)
    base_data = cache_get("curriculum:subjects_base", max_age_seconds=120.0)
    if base_data is None:
        subjects = db.query(Subject).order_by(Subject.display_order).all()
        chapters = db.query(Chapter).order_by(Chapter.unit_number).all()

        counts_rows = (
            db.query(Question.chapter_id, Question.marks, Question.source_type, Question.status, func.count(Question.id))
            .filter(Question.status != "archived")
            .group_by(Question.chapter_id, Question.marks, Question.source_type, Question.status)
            .all()
        )
        chapter_mark_counts: Dict[str, Dict[str, int]] = {}
        chapter_totals: Dict[str, int] = {}
        chapter_bb: Dict[str, int] = {}
        chapter_add: Dict[str, int] = {}
        for cid, m, src_t, st, cnt in counts_rows:
            if st != "published":
                continue
            chapter_mark_counts.setdefault(cid, {"1": 0, "2": 0, "3": 0, "4": 0, "5": 0, "7": 0})
            chapter_mark_counts[cid][str(m)] = chapter_mark_counts[cid].get(str(m), 0) + cnt
            chapter_totals[cid] = chapter_totals.get(cid, 0) + cnt
            if src_t == "BOOK BACK":
                chapter_bb[cid] = chapter_bb.get(cid, 0) + cnt
            else:
                chapter_add[cid] = chapter_add.get(cid, 0) + cnt

        sec_rows = (
            db.query(
                Question.chapter_id,
                Question.section_key,
                Question.section_title,
                Question.section_order,
                Question.source_type,
                Question.status,
                func.count(Question.id),
            )
            .filter(Question.status != "archived")
            .group_by(
                Question.chapter_id,
                Question.section_key,
                Question.section_title,
                Question.section_order,
                Question.source_type,
                Question.status,
            )
            .all()
        )
        sections_by_chapter: Dict[str, Dict[str, Dict]] = {}
        for cid, skey, stitle, sorder, src_t, st, cnt in sec_rows:
            cmap = sections_by_chapter.setdefault(cid, {})
            entry = cmap.setdefault(
                skey,
                {
                    "section_key": skey,
                    "section_title": stitle,
                    "section_order": sorder,
                    "book_back_count": 0,
                    "additional_count": 0,
                    "total_count": 0,
                    "pending_count": 0,
                },
            )
            if sorder < entry["section_order"]:
                entry["section_order"] = sorder
            if st == "published":
                if src_t == "BOOK BACK":
                    entry["book_back_count"] += cnt
                else:
                    entry["additional_count"] += cnt
                entry["total_count"] += cnt
            elif st == "pending":
                entry["pending_count"] += cnt

        chapters_by_subject: Dict[str, List[dict]] = {}
        for ch in chapters:
            secs = sorted(sections_by_chapter.get(ch.id, {}).values(), key=lambda x: (x["section_order"], x["section_title"]))
            chapters_by_subject.setdefault(ch.subject_id, []).append({
                "id": ch.id,
                "subject_id": ch.subject_id,
                "unit_number": ch.unit_number,
                "title": ch.title,
                "slug": ch.slug,
                "description": ch.description,
                "display_order": ch.display_order,
                "total_questions": chapter_totals.get(ch.id, 0),
                "book_back_count": chapter_bb.get(ch.id, 0),
                "additional_count": chapter_add.get(ch.id, 0),
                "counts_by_marks": chapter_mark_counts.get(ch.id, {"1": 0, "2": 0, "3": 0, "4": 0, "5": 0, "7": 0}),
                "sections": secs,
            })

        base_data = [
            {
                "id": s.id,
                "name": s.name,
                "slug": s.slug,
                "description": s.description,
                "display_order": s.display_order,
                "chapters": chapters_by_subject.get(s.id, []),
            }
            for s in subjects
        ]
        cache_set("curriculum:subjects_base", base_data)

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

    return [
        SubjectWithChaptersOut(
            id=s["id"],
            name=s["name"],
            slug=s["slug"],
            description=s["description"],
            display_order=s["display_order"],
            chapters=[
                ChapterBriefOut(
                    **ch,
                    completed_count=completed_by_chapter.get(ch["id"], 0),
                )
                for ch in s["chapters"]
            ],
        )
        for s in base_data
    ]


@router.get("/chapters/{unit_number}", response_model=ChapterDetailOut)
def get_chapter_detail(
    unit_number: int,
    db: Session = Depends(get_db),
    user: Optional[Profile] = Depends(get_optional_user),
):
    ensure_v2_synced_once(db)
    ch = db.query(Chapter).filter(Chapter.unit_number == unit_number).first()
    if not ch:
        raise HTTPException(status_code=404, detail=f"Unit {unit_number} not found")
    subj = db.get(Subject, ch.subject_id)

    counts_rows = (
        db.query(Question.marks, Question.source_type, func.count(Question.id))
        .filter(Question.chapter_id == ch.id, Question.status == "published")
        .group_by(Question.marks, Question.source_type)
        .all()
    )
    counts_by_marks = {"1": 0, "2": 0, "3": 0, "4": 0, "5": 0, "7": 0}
    total = 0
    book_back_count = 0
    additional_count = 0
    for m, src_t, cnt in counts_rows:
        counts_by_marks[str(m)] = counts_by_marks.get(str(m), 0) + cnt
        total += cnt
        if src_t == "BOOK BACK":
            book_back_count += cnt
        else:
            additional_count += cnt

    sec_rows = (
        db.query(
            Question.section_key,
            Question.section_title,
            Question.section_order,
            Question.source_type,
            Question.status,
            func.count(Question.id),
        )
        .filter(Question.chapter_id == ch.id, Question.status != "archived")
        .group_by(
            Question.section_key,
            Question.section_title,
            Question.section_order,
            Question.source_type,
            Question.status,
        )
        .all()
    )
    sec_map: Dict[str, Dict] = {}
    for skey, stitle, sorder, src_t, st, cnt in sec_rows:
        entry = sec_map.setdefault(
            skey,
            {
                "section_key": skey,
                "section_title": stitle,
                "section_order": sorder,
                "book_back_count": 0,
                "additional_count": 0,
                "total_count": 0,
                "pending_count": 0,
            },
        )
        if st == "published":
            if src_t == "BOOK BACK":
                entry["book_back_count"] += cnt
            else:
                entry["additional_count"] += cnt
            entry["total_count"] += cnt
        elif st == "pending":
            entry["pending_count"] += cnt

    sections = [
        SectionSummaryOut(**v)
        for v in sorted(sec_map.values(), key=lambda x: (x["section_order"], x["section_title"]))
    ]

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
        book_back_count=book_back_count,
        additional_count=additional_count,
        total_sections=len(sections),
        counts_by_marks=counts_by_marks,
        completed_count=completed_count,
        sections=sections,
        notes_json=ch.notes_json or {},
    )


@router.get("/chapters/{unit_number}/questions", response_model=List[QuestionOut])
def get_chapter_questions(
    unit_number: int,
    marks: Optional[int] = Query(default=None, ge=1, le=7),
    q: Optional[str] = Query(default=None),
    question_type: Optional[str] = Query(default=None),
    source_group: Optional[str] = Query(default=None),
    section_key: Optional[str] = Query(default=None),
    source_type: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    user: Optional[Profile] = Depends(get_optional_user),
):
    ensure_v2_synced_once(db)
    is_default_query = (
        marks is None
        and not (q and q.strip())
        and not question_type
        and not source_group
        and not section_key
        and not source_type
    )
    cache_key = f"curriculum:unit_qs:{unit_number}"

    if is_default_query:
        cached_list = cache_get(cache_key, max_age_seconds=120.0)
        if cached_list is not None:
            bookmarked_ids: set[str] = set()
            completed_ids: set[str] = set()
            if user and cached_list:
                cid = cached_list[0]["chapter_id"]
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
                        StudentProgress.chapter_id == cid,
                        StudentProgress.is_completed == True,  # noqa: E712
                    )
                    .all()
                }
            return [
                QuestionOut(
                    **{
                        **item,
                        "is_bookmarked": item["id"] in bookmarked_ids,
                        "is_completed": item["id"] in completed_ids,
                    }
                )
                for item in cached_list
            ]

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
    if section_key:
        query = query.filter(Question.section_key == section_key)
    if source_type:
        query = query.filter(Question.source_type == source_type)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.outerjoin(Answer, Answer.question_id == Question.id).filter(
            or_(
                Question.question_text.ilike(term),
                Question.source_section.ilike(term),
                Question.section_title.ilike(term),
                Answer.answer_text.ilike(term),
            )
        )

    questions = query.order_by(Question.section_order, Question.source_type, Question.marks, Question.question_number).all()

    subj_map = {subj.id: subj} if subj else {}
    chap_map = {ch.id: ch}

    if is_default_query:
        raw_dicts = [
            _serialize_question(item, subj_map, chap_map, set(), set()).model_dump()
            for item in questions
        ]
        cache_set(cache_key, raw_dicts)

    bookmarked_ids = set()
    completed_ids = set()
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
    ensure_v2_synced_once(db)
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
