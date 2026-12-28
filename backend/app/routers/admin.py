import csv
from datetime import timedelta
import io
from pathlib import Path
import re
import tempfile
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy import desc, func, or_
from sqlalchemy.orm import Session, joinedload

from ..core.cache import cache_invalidate
from ..core.database import get_db
from ..core.security import require_admin
from ..models.tables import (
    Answer,
    Bookmark,
    Chapter,
    Department,
    Exam,
    PdfUpload,
    Profile,
    Question,
    School,
    StudentProgress,
    StudentResult,
    Subject,
    utcnow,
)
from ..schemas.schemas import (
    AdminAnalyticsOut,
    AdminChapterCreateIn,
    AdminChapterUpdateIn,
    AdminDepartmentCreateIn,
    AdminDepartmentUpdateIn,
    AdminDuplicateGroupOut,
    AdminDuplicateItemOut,
    AdminQuestionCreateIn,
    AdminQuestionUpdateIn,
    AdminSchoolCreateIn,
    AdminSchoolUpdateIn,
    AdminSectionCountRowOut,
    AdminStudentProgressRowOut,
    AdminStudentUpdateIn,
    AdminUnitCountSummaryOut,
    ChapterDetailOut,
    DepartmentOut,
    ExamHistoryItemOut,
    PdfUploadOut,
    ProfileOut,
    QuestionOut,
    SchoolOut,
)
from ..services.onboarding_seed import (
    is_eligible_for_tn_sslc_recommendation,
    normalize_school_name,
)
from ..services.pdf_extractor import extract_questions_from_pdf
from ..services.seed import ensure_v2_synced_once
from .curriculum import _serialize_question
from .onboarding import serialize_school

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return s or "chapter"


@router.get("/analytics", response_model=AdminAnalyticsOut)
def get_admin_analytics(
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ensure_v2_synced_once(db)
    total_students = db.query(func.count(Profile.id)).filter(Profile.role == "student").scalar() or 0
    week_ago = utcnow() - timedelta(days=7)
    active_students = (
        db.query(func.count(Profile.id))
        .filter(Profile.role == "student", Profile.is_active == True, Profile.last_active_at >= week_ago)  # noqa: E712
        .scalar()
        or 0
    )
    total_questions = db.query(func.count(Question.id)).scalar() or 0
    total_chapters = db.query(func.count(Chapter.id)).scalar() or 0
    published_questions = db.query(func.count(Question.id)).filter(Question.status == "published").scalar() or 0
    pending_questions = db.query(func.count(Question.id)).filter(Question.status == "pending").scalar() or 0
    needs_mark_verification = (
        db.query(func.count(Question.id))
        .filter(Question.needs_mark_verification == True)  # noqa: E712
        .scalar()
        or 0
    )
    total_exams = db.query(func.count(StudentResult.id)).scalar() or 0
    avg_score = db.query(func.avg(StudentResult.percentage)).scalar()
    avg_score_val = round(float(avg_score), 1) if avg_score is not None else 0.0

    return AdminAnalyticsOut(
        total_registered_students=total_students,
        active_students=active_students,
        total_questions=total_questions,
        total_chapters=total_chapters,
        published_questions=published_questions,
        pending_questions=pending_questions,
        needs_mark_verification_count=needs_mark_verification,
        total_examinations=total_exams,
        average_student_score=avg_score_val,
    )


@router.get("/questions", response_model=List[QuestionOut])
def admin_list_questions(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    chapter_id: Optional[str] = Query(default=None),
    subject_id: Optional[str] = Query(default=None),
    marks: Optional[int] = Query(default=None),
    source_type: Optional[str] = Query(default=None),
    section_key: Optional[str] = Query(default=None),
    missing_answer: Optional[bool] = Query(default=None),
    needs_mark_verification: Optional[bool] = Query(default=None),
    q: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    subj_map = {s.id: s for s in db.query(Subject).all()}
    chap_map = {c.id: c for c in db.query(Chapter).all()}

    query = db.query(Question).options(joinedload(Question.answer))
    if status_filter:
        query = query.filter(Question.status == status_filter)
    if chapter_id:
        query = query.filter(Question.chapter_id == chapter_id)
    if subject_id:
        query = query.filter(Question.subject_id == subject_id)
    if marks in (1, 2, 3, 4, 5, 7):
        query = query.filter(Question.marks == marks)
    if source_type in ("BOOK BACK", "ADDITIONAL QUESTIONS"):
        query = query.filter(Question.source_type == source_type)
    if section_key:
        query = query.filter(Question.section_key == section_key)
    if missing_answer:
        query = query.outerjoin(Answer, Answer.question_id == Question.id).filter(
            or_(
                Answer.id.is_(None),
                (func.length(func.trim(func.coalesce(Answer.answer_text, ""))) == 0)
                & (func.length(func.trim(func.coalesce(Answer.correct_option, ""))) == 0),
            )
        )
    if needs_mark_verification is not None:
        query = query.filter(Question.needs_mark_verification == needs_mark_verification)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Question.question_text.ilike(term),
                Question.section_title.ilike(term),
                Question.source_section.ilike(term),
            )
        )

    rows = (
        query.order_by(Question.status.desc(), Question.needs_mark_verification.desc(), Question.section_order, Question.marks, Question.question_number)
        .offset(offset)
        .limit(limit)
        .all()
    )
    return [_serialize_question(item, subj_map, chap_map, set(), set()) for item in rows]


@router.get("/question-counts", response_model=List[AdminUnitCountSummaryOut])
def admin_question_counts(
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ensure_v2_synced_once(db)
    subj_map = {s.id: s for s in db.query(Subject).all()}
    chapters = db.query(Chapter).order_by(Chapter.unit_number).all()
    rows = (
        db.query(
            Question.chapter_id,
            Question.section_key,
            Question.section_title,
            Question.section_order,
            Question.source_type,
            Question.status,
            Answer.answer_text,
            Answer.correct_option,
        )
        .outerjoin(Answer, Answer.question_id == Question.id)
        .filter(Question.status != "archived")
        .all()
    )
    by_chap: Dict[str, Dict] = {}
    for cid, skey, stitle, sorder, src_t, st, atext, copt in rows:
        c_entry = by_chap.setdefault(
            cid,
            {
                "bb": 0,
                "add": 0,
                "pub": 0,
                "pend": 0,
                "miss": 0,
                "tot": 0,
                "sections": {},
            },
        )
        s_entry = c_entry["sections"].setdefault(
            skey,
            {
                "section_key": skey,
                "section_title": stitle,
                "section_order": sorder,
                "book_back_count": 0,
                "additional_count": 0,
                "published_count": 0,
                "pending_count": 0,
                "missing_answer_count": 0,
                "total_count": 0,
            },
        )
        c_entry["tot"] += 1
        s_entry["total_count"] += 1
        if src_t == "BOOK BACK":
            c_entry["bb"] += 1
            s_entry["book_back_count"] += 1
        else:
            c_entry["add"] += 1
            s_entry["additional_count"] += 1
        if st == "published":
            c_entry["pub"] += 1
            s_entry["published_count"] += 1
        elif st == "pending":
            c_entry["pend"] += 1
            s_entry["pending_count"] += 1
        if not ((atext or "").strip() or (copt or "").strip()):
            c_entry["miss"] += 1
            s_entry["missing_answer_count"] += 1

    out: List[AdminUnitCountSummaryOut] = []
    for ch in chapters:
        subj = subj_map.get(ch.subject_id)
        ce = by_chap.get(ch.id, {"bb": 0, "add": 0, "pub": 0, "pend": 0, "miss": 0, "tot": 0, "sections": {}})
        secs = [
            AdminSectionCountRowOut(**s)
            for s in sorted(ce["sections"].values(), key=lambda x: (x["section_order"], x["section_title"]))
        ]
        out.append(
            AdminUnitCountSummaryOut(
                chapter_id=ch.id,
                unit_number=ch.unit_number,
                unit_title=ch.title,
                subject_name=subj.name if subj else "",
                book_back_count=ce["bb"],
                additional_count=ce["add"],
                published_count=ce["pub"],
                pending_count=ce["pend"],
                missing_answer_count=ce["miss"],
                total_count=ce["tot"],
                sections=secs,
            )
        )
    return out


@router.get("/duplicates", response_model=List[AdminDuplicateGroupOut])
def admin_detect_duplicates(
    chapter_id: Optional[str] = Query(default=None),
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ensure_v2_synced_once(db)
    chap_map = {c.id: c for c in db.query(Chapter).all()}
    query = db.query(Question).filter(Question.status != "archived")
    if chapter_id:
        query = query.filter(Question.chapter_id == chapter_id)
    groups: Dict[str, List[Question]] = {}
    for q in query.all():
        norm = re.sub(r"\W+", "", (q.question_text or "").lower())[:85]
        if len(norm) < 12:
            continue
        groups.setdefault(norm, []).append(q)

    res: List[AdminDuplicateGroupOut] = []
    for norm, items in groups.items():
        if len(items) < 2:
            continue
        units = {chap_map[it.chapter_id].unit_number if it.chapter_id in chap_map else 0 for it in items}
        res.append(
            AdminDuplicateGroupOut(
                normalized_key=norm,
                count=len(items),
                same_unit=len(units) == 1,
                items=[
                    AdminDuplicateItemOut(
                        id=it.id,
                        unit_number=chap_map[it.chapter_id].unit_number if it.chapter_id in chap_map else 0,
                        chapter_title=chap_map[it.chapter_id].title if it.chapter_id in chap_map else "",
                        source_type=it.source_type,
                        section_title=it.section_title,
                        marks=it.marks,
                        status=it.status,
                        question_text=it.question_text,
                        pdf_page=it.pdf_page,
                    )
                    for it in sorted(items, key=lambda x: (chap_map[x.chapter_id].unit_number if x.chapter_id in chap_map else 0, x.source_type))
                ],
            )
        )
    res.sort(key=lambda g: (-int(g.same_unit), -g.count))
    return res[:80]


@router.post("/questions", response_model=QuestionOut, status_code=status.HTTP_201_CREATED)
def admin_create_question(
    payload: AdminQuestionCreateIn,
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if payload.marks not in (1, 2, 3, 4, 5, 7):
        raise HTTPException(status_code=400, detail="Marks must be one of 1, 2, 3, 4, 5, or 7.")
    ch = db.get(Chapter, payload.chapter_id)
    subj = db.get(Subject, payload.subject_id)
    if not ch or not subj:
        raise HTTPException(status_code=404, detail="Subject or Chapter not found")

    max_num = (
        db.query(func.max(Question.question_number))
        .filter(Question.chapter_id == ch.id, Question.marks == payload.marks)
        .scalar()
        or 0
    )
    src_group = payload.source_group
    if src_group in ("Admin Added", "Textbook Evaluation", "Additional Questions"):
        src_group = "Textbook Evaluation" if payload.source_type == "BOOK BACK" else "Additional Questions"

    sec_title = (payload.section_title or "General Questions").strip()
    sec_key = (payload.section_key or "").strip() or _slugify(sec_title).replace("-", "_")

    q = Question(
        subject_id=subj.id,
        chapter_id=ch.id,
        question_number=max_num + 1,
        original_number=payload.original_number,
        marks=payload.marks,
        question_type=payload.question_type,
        source_type=payload.source_type,
        source_group=src_group,
        source_section=payload.source_section or sec_title,
        section_key=sec_key,
        section_title=sec_title,
        section_order=payload.section_order,
        pdf_filename=payload.pdf_filename,
        pdf_page=payload.pdf_page,
        question_text=payload.question_text,
        options_json=payload.options_json,
        status=payload.status,
        mark_confidence="explicit" if not payload.needs_mark_verification else "needs_verification",
        needs_mark_verification=payload.needs_mark_verification,
        review_note=payload.review_note,
    )
    db.add(q)
    db.flush()
    db.add(
        Answer(
            question_id=q.id,
            answer_text=payload.answer_text,
            correct_option=payload.correct_option,
            explanation=payload.explanation,
        )
    )
    db.commit()
    db.refresh(q)
    cache_invalidate("curriculum:")
    return _serialize_question(q, {subj.id: subj}, {ch.id: ch}, set(), set())


@router.patch("/questions/{question_id}", response_model=QuestionOut)
def admin_update_question(
    question_id: str,
    payload: AdminQuestionUpdateIn,
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = db.query(Question).options(joinedload(Question.answer)).filter(Question.id == question_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Question not found")

    if payload.marks is not None and payload.marks not in (1, 2, 3, 4, 5, 7):
        raise HTTPException(status_code=400, detail="Marks must be one of 1, 2, 3, 4, 5, or 7.")

    if payload.subject_id is not None:
        q.subject_id = payload.subject_id
    if payload.chapter_id is not None:
        q.chapter_id = payload.chapter_id
    if payload.marks is not None:
        q.marks = payload.marks
    if payload.question_type is not None:
        q.question_type = payload.question_type
    if payload.source_type is not None:
        q.source_type = payload.source_type
        q.source_group = "Textbook Evaluation" if payload.source_type == "BOOK BACK" else "Additional Questions"
    if payload.source_group is not None:
        q.source_group = payload.source_group
    if payload.source_section is not None:
        q.source_section = payload.source_section
    if payload.section_key is not None:
        q.section_key = payload.section_key
    if payload.section_title is not None:
        q.section_title = payload.section_title
        if payload.section_key is None:
            q.section_key = _slugify(payload.section_title).replace("-", "_")
    if payload.section_order is not None:
        q.section_order = payload.section_order
    if payload.pdf_filename is not None:
        q.pdf_filename = payload.pdf_filename
    if payload.pdf_page is not None:
        q.pdf_page = payload.pdf_page
    if payload.question_text is not None:
        q.question_text = payload.question_text
    if payload.options_json is not None:
        q.options_json = payload.options_json
    if payload.status is not None:
        q.status = payload.status
    if payload.mark_confidence is not None:
        q.mark_confidence = payload.mark_confidence
    if payload.needs_mark_verification is not None:
        q.needs_mark_verification = payload.needs_mark_verification
    if payload.review_note is not None:
        q.review_note = payload.review_note

    ans = q.answer
    if ans is None:
        ans = Answer(question_id=q.id)
        db.add(ans)
    if payload.answer_text is not None:
        ans.answer_text = payload.answer_text
    if payload.correct_option is not None:
        ans.correct_option = payload.correct_option
    if payload.explanation is not None:
        ans.explanation = payload.explanation
    ans.updated_at = utcnow()
    q.updated_at = utcnow()
    db.commit()
    db.refresh(q)
    cache_invalidate("curriculum:")

    subj_map = {s.id: s for s in db.query(Subject).all()}
    chap_map = {c.id: c for c in db.query(Chapter).all()}
    return _serialize_question(q, subj_map, chap_map, set(), set())


@router.post("/questions/{question_id}/approve", response_model=QuestionOut)
def admin_approve_question(
    question_id: str,
    marks: Optional[int] = Query(default=None),
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = db.query(Question).options(joinedload(Question.answer)).filter(Question.id == question_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Question not found")
    if marks is not None:
        if marks not in (1, 2, 3, 4, 5, 7):
            raise HTTPException(status_code=400, detail="Marks must be one of 1, 2, 3, 4, 5, or 7.")
        q.marks = marks
    if not q.answer or not (q.answer.answer_text.strip() or q.answer.correct_option.strip()):
        raise HTTPException(
            status_code=400,
            detail="Cannot publish a question with an empty answer. Add the answer first.",
        )
    q.status = "published"
    q.mark_confidence = "explicit"
    q.needs_mark_verification = False
    q.updated_at = utcnow()
    db.commit()
    db.refresh(q)
    cache_invalidate("curriculum:")
    subj_map = {s.id: s for s in db.query(Subject).all()}
    chap_map = {c.id: c for c in db.query(Chapter).all()}
    return _serialize_question(q, subj_map, chap_map, set(), set())


@router.delete("/questions/{question_id}")
def admin_delete_question(
    question_id: str,
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = db.get(Question, question_id)
    if not q:
        raise HTTPException(status_code=404, detail="Question not found")
    db.delete(q)
    db.commit()
    cache_invalidate("curriculum:")
    return {"deleted": True, "id": question_id}


@router.post("/chapters", response_model=ChapterDetailOut, status_code=status.HTTP_201_CREATED)
def admin_create_chapter(
    payload: AdminChapterCreateIn,
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    subj = db.get(Subject, payload.subject_id)
    if not subj:
        raise HTTPException(status_code=404, detail="Subject not found")
    if db.query(Chapter).filter(Chapter.unit_number == payload.unit_number).first():
        raise HTTPException(status_code=409, detail=f"Unit {payload.unit_number} already exists")

    ch = Chapter(
        subject_id=subj.id,
        unit_number=payload.unit_number,
        title=payload.title.strip(),
        slug=f"unit-{payload.unit_number}-{_slugify(payload.title)}",
        description=payload.description.strip(),
        display_order=payload.unit_number,
        notes_json={},
    )
    db.add(ch)
    db.commit()
    db.refresh(ch)
    cache_invalidate("curriculum:")
    return ChapterDetailOut(
        id=ch.id,
        subject_id=ch.subject_id,
        subject_name=subj.name,
        subject_slug=subj.slug,
        unit_number=ch.unit_number,
        title=ch.title,
        slug=ch.slug,
        description=ch.description,
        display_order=ch.display_order,
        notes_json={},
    )


@router.patch("/chapters/{chapter_id}", response_model=ChapterDetailOut)
def admin_update_chapter(
    chapter_id: str,
    payload: AdminChapterUpdateIn,
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ch = db.get(Chapter, chapter_id)
    if not ch:
        raise HTTPException(status_code=404, detail="Chapter not found")
    if payload.subject_id is not None:
        ch.subject_id = payload.subject_id
    if payload.unit_number is not None:
        ch.unit_number = payload.unit_number
        ch.display_order = payload.unit_number
    if payload.title is not None:
        ch.title = payload.title.strip()
        ch.slug = f"unit-{ch.unit_number}-{_slugify(ch.title)}"
    if payload.description is not None:
        ch.description = payload.description.strip()
    ch.updated_at = utcnow()
    db.commit()
    db.refresh(ch)
    cache_invalidate("curriculum:")
    subj = db.get(Subject, ch.subject_id)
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
        notes_json=ch.notes_json or {},
    )


@router.delete("/chapters/{chapter_id}")
def admin_delete_chapter(
    chapter_id: str,
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ch = db.get(Chapter, chapter_id)
    if not ch:
        raise HTTPException(status_code=404, detail="Chapter not found")
    db.delete(ch)
    db.commit()
    cache_invalidate("curriculum:")
    return {"deleted": True, "id": chapter_id}


@router.get("/students", response_model=List[AdminStudentProgressRowOut])
def admin_list_students(
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    profiles = db.query(Profile).order_by(desc(Profile.created_at)).all()
    comp_map = dict(
        db.query(StudentProgress.user_id, func.count(StudentProgress.id))
        .filter(StudentProgress.is_completed == True)  # noqa: E712
        .group_by(StudentProgress.user_id)
        .all()
    )
    bm_map = dict(
        db.query(Bookmark.user_id, func.count(Bookmark.id))
        .group_by(Bookmark.user_id)
        .all()
    )
    exam_stats = {
        uid: (cnt, round(float(avg or 0.0), 1))
        for uid, cnt, avg in db.query(
            StudentResult.user_id,
            func.count(StudentResult.id),
            func.avg(StudentResult.percentage),
        )
        .group_by(StudentResult.user_id)
        .all()
    }

    return [
        AdminStudentProgressRowOut(
            id=p.id,
            email=p.email,
            full_name=p.full_name,
            avatar_url=p.avatar_url,
            role=p.role,
            is_active=p.is_active,
            date_of_birth=p.date_of_birth,
            gender=p.gender,
            mobile_number=p.mobile_number,
            mobile_verified=bool(p.mobile_verified),
            city_location=p.city_location,
            school_id=p.school_id,
            school_name=p.school_name,
            department=p.department,
            medium_of_study=p.medium_of_study,
            onboarding_completed=bool(p.onboarding_completed),
            last_active_at=p.last_active_at,
            created_at=p.created_at,
            completed_questions=comp_map.get(p.id, 0),
            bookmarks_count=bm_map.get(p.id, 0),
            exams_taken=exam_stats.get(p.id, (0, 0.0))[0],
            average_score=exam_stats.get(p.id, (0, 0.0))[1],
        )
        for p in profiles
    ]


@router.patch("/students/{user_id}", response_model=ProfileOut)
def admin_update_student(
    user_id: str,
    payload: AdminStudentUpdateIn,
    admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    p = db.get(Profile, user_id)
    if not p:
        raise HTTPException(status_code=404, detail="Student not found")
    if p.id == admin.id and payload.is_active is False:
        raise HTTPException(status_code=400, detail="Cannot deactivate your own admin account.")
    if payload.is_active is not None:
        p.is_active = payload.is_active
    if payload.role is not None:
        p.role = payload.role
    if payload.full_name is not None:
        p.full_name = payload.full_name.strip()
    p.updated_at = utcnow()
    db.commit()
    db.refresh(p)
    return ProfileOut.model_validate(p, from_attributes=True)


@router.get("/results")
def admin_list_results(
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(StudentResult, Exam, Profile)
        .join(Exam, Exam.id == StudentResult.exam_id)
        .join(Profile, Profile.id == StudentResult.user_id)
        .order_by(desc(StudentResult.created_at))
        .limit(200)
        .all()
    )
    return [
        {
            "result_id": res.id,
            "attempt_id": res.attempt_id,
            "student_email": prof.email,
            "student_name": prof.full_name,
            "exam_title": ex.title,
            "mode": ex.mode,
            "scope_type": ex.scope_type,
            "total_questions": res.total_questions,
            "attempted_count": res.attempted_count,
            "correct_count": res.correct_count,
            "incorrect_count": res.incorrect_count,
            "auto_graded_score": res.auto_graded_score,
            "max_auto_score": res.max_auto_score,
            "total_marks": res.total_marks,
            "percentage": res.percentage,
            "created_at": res.created_at.isoformat(),
        }
        for res, ex, prof in rows
    ]


@router.get("/results/export.csv")
def admin_export_results_csv(
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(StudentResult, Exam, Profile)
        .join(Exam, Exam.id == StudentResult.exam_id)
        .join(Profile, Profile.id == StudentResult.user_id)
        .order_by(desc(StudentResult.created_at))
        .all()
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "Result ID",
        "Student Name",
        "Student Email",
        "Exam Title",
        "Mode",
        "Scope",
        "Total Questions",
        "Attempted",
        "Correct",
        "Incorrect",
        "Auto Graded Score",
        "Max Auto Score",
        "Total Marks",
        "Percentage",
        "Submitted At",
    ])
    for res, ex, prof in rows:
        writer.writerow([
            res.id,
            prof.full_name,
            prof.email,
            ex.title,
            ex.mode,
            ex.scope_type,
            res.total_questions,
            res.attempted_count,
            res.correct_count,
            res.incorrect_count,
            res.auto_graded_score,
            res.max_auto_score,
            res.total_marks,
            res.percentage,
            res.created_at.isoformat(),
        ])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=sslc_science_exam_results.csv"},
    )


@router.get("/pdf-uploads", response_model=List[PdfUploadOut])
def admin_list_pdf_uploads(
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    uploads = db.query(PdfUpload).order_by(desc(PdfUpload.created_at)).all()
    return [PdfUploadOut.model_validate(u, from_attributes=True) for u in uploads]


@router.post("/pdf-uploads/upload", response_model=PdfUploadOut, status_code=status.HTTP_201_CREATED)
async def admin_upload_and_extract_pdf(
    file: UploadFile = File(...),
    subject_id: Optional[str] = Form(default=None),
    chapter_id: Optional[str] = Form(default=None),
    default_marks: Optional[int] = Form(default=None),
    admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")

    ch = db.get(Chapter, chapter_id) if chapter_id else db.query(Chapter).order_by(Chapter.unit_number).first()
    if not ch:
        raise HTTPException(status_code=400, detail="Target chapter could not be resolved.")
    resolved_subject_id = subject_id or ch.subject_id

    raw_bytes = await file.read()
    with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp:
        tmp.write(raw_bytes)
        tmp_path = Path(tmp.name)

    upload = PdfUpload(
        uploaded_by=admin.id,
        filename=file.filename,
        storage_path=f"uploads/{file.filename}",
        subject_id=resolved_subject_id,
        chapter_id=ch.id,
        status="uploaded",
    )
    db.add(upload)
    db.flush()

    try:
        parsed = extract_questions_from_pdf(tmp_path, default_marks=default_marks)
        items = parsed["items"]
        max_num = (
            db.query(func.max(Question.question_number))
            .filter(Question.chapter_id == ch.id)
            .scalar()
            or 0
        )
        created_cnt = 0
        for idx, item in enumerate(items, start=1):
            q = Question(
                subject_id=resolved_subject_id,
                chapter_id=ch.id,
                pdf_upload_id=upload.id,
                question_number=max_num + idx,
                original_number=str(item.get("original_number") or idx),
                marks=item.get("marks", 2) if item.get("marks") in (1, 2, 3, 4, 5, 7) else 2,
                question_type=item.get("question_type", "short_answer"),
                source_type="ADDITIONAL QUESTIONS" if "additional" in (item.get("source_group", "")).lower() else "BOOK BACK",
                source_group=item.get("source_group", "Uploaded PDF"),
                source_section=item.get("source_section", "Uploaded PDF"),
                section_key=_slugify(item.get("source_section", "Uploaded PDF")).replace("-", "_"),
                section_title=item.get("source_section", "Uploaded PDF"),
                section_order=99,
                pdf_filename=file.filename or "",
                question_text=item.get("question_text", "").strip(),
                options_json=item.get("options_json", []),
                status="pending",
                mark_confidence="needs_verification",
                needs_mark_verification=True,
                review_note=item.get("review_note", "Pending admin verification"),
                pdf_page=item.get("pdf_page"),
            )
            if not q.question_text:
                continue
            db.add(q)
            db.flush()
            db.add(
                Answer(
                    question_id=q.id,
                    answer_text=item.get("answer_text", "").strip(),
                    correct_option=item.get("correct_option", "").strip(),
                )
            )
            created_cnt += 1

        upload.status = "extracted"
        upload.extracted_count = created_cnt
        upload.pending_count = created_cnt
        upload.error_message = parsed.get("warning", "")
        upload.raw_extract_json = items[:100]
        db.commit()
        db.refresh(upload)
    except Exception as exc:
        upload.status = "failed"
        upload.error_message = str(exc)
        db.commit()
        db.refresh(upload)
    finally:
        tmp_path.unlink(missing_ok=True)

    return PdfUploadOut.model_validate(upload, from_attributes=True)


def _resolve_admin_school_status(
    education_board: str,
    offers_class_10: bool,
    verification_status: str,
    requested_rec_status: str,
) -> tuple[str, str]:
    """Enforce TN State Board + Class 10 SSLC eligibility rules on admin verification/recommendation."""
    board_lower = (education_board or "").strip().lower()
    is_non_state = any(b in board_lower for b in ("cbse", "icse", "ib", "igcse", "cambridge"))
    eligible = is_eligible_for_tn_sslc_recommendation(education_board, offers_class_10, verification_status)

    if is_non_state or not offers_class_10 or verification_status == "rejected":
        if requested_rec_status == "recommended":
            raise HTTPException(
                status_code=400,
                detail="Only verified Tamil Nadu State Board schools offering Class 10 (SSLC) can be marked Recommended. CBSE/ICSE and non-Class-10 schools are excluded.",
            )
        return verification_status, "excluded"

    if verification_status == "pending":
        return "pending", "standard"

    # Verified TN State Board Class 10 school
    if requested_rec_status == "recommended" and eligible:
        return "verified", "recommended"
    if requested_rec_status == "excluded":
        return "verified", "excluded"
    return "verified", "standard"


@router.get("/schools", response_model=List[SchoolOut])
def admin_list_schools(
    verification_status: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = db.query(School)
    if verification_status:
        query = query.filter(School.verification_status == verification_status)
    if q and q.strip():
        pat = f"%{q.strip()}%"
        query = query.filter(
            or_(
                School.school_name.ilike(pat),
                School.location.ilike(pat),
                School.district.ilike(pat),
                School.education_board.ilike(pat),
            )
        )
    rows = query.order_by(School.verification_status.asc(), School.school_name.asc()).all()
    return [serialize_school(s) for s in rows]


@router.post("/schools", response_model=SchoolOut, status_code=status.HTTP_201_CREATED)
def admin_create_school(
    payload: AdminSchoolCreateIn,
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    clean_name = re.sub(r"\s+", " ", payload.school_name.strip())
    norm = normalize_school_name(clean_name)
    if not norm:
        raise HTTPException(status_code=422, detail="Invalid school name.")
    if db.query(School).filter(School.normalized_name == norm).first():
        raise HTTPException(status_code=409, detail=f"School '{clean_name}' already exists.")

    ver_status, rec_status = _resolve_admin_school_status(
        payload.education_board,
        payload.offers_class_10,
        payload.verification_status,
        payload.recommendation_status,
    )
    school = School(
        school_name=clean_name,
        normalized_name=norm,
        location=payload.location.strip(),
        district=payload.district.strip(),
        education_board=payload.education_board.strip(),
        classes_offered=payload.classes_offered.strip(),
        offers_class_10=payload.offers_class_10,
        management_type=payload.management_type,
        verification_status=ver_status,
        recommendation_status=rec_status,
        review_note=payload.review_note.strip(),
    )
    db.add(school)
    db.commit()
    db.refresh(school)
    return serialize_school(school)


@router.patch("/schools/{school_id}", response_model=SchoolOut)
def admin_update_school(
    school_id: str,
    payload: AdminSchoolUpdateIn,
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    school = db.get(School, school_id)
    if not school:
        raise HTTPException(status_code=404, detail="School not found")

    if payload.school_name is not None:
        clean_name = re.sub(r"\s+", " ", payload.school_name.strip())
        norm = normalize_school_name(clean_name)
        dup = db.query(School).filter(School.normalized_name == norm, School.id != school.id).first()
        if dup:
            raise HTTPException(status_code=409, detail=f"Another school named '{dup.school_name}' already exists.")
        school.school_name = clean_name
        school.normalized_name = norm
    if payload.location is not None:
        school.location = payload.location.strip()
    if payload.district is not None:
        school.district = payload.district.strip()
    if payload.education_board is not None:
        school.education_board = payload.education_board.strip()
    if payload.classes_offered is not None:
        school.classes_offered = payload.classes_offered.strip()
    if payload.offers_class_10 is not None:
        school.offers_class_10 = payload.offers_class_10
    if payload.management_type is not None:
        school.management_type = payload.management_type
    if payload.review_note is not None:
        school.review_note = payload.review_note.strip()

    target_ver = payload.verification_status or school.verification_status
    target_rec = payload.recommendation_status or school.recommendation_status
    ver_status, rec_status = _resolve_admin_school_status(
        school.education_board,
        school.offers_class_10,
        target_ver,
        target_rec,
    )
    school.verification_status = ver_status
    school.recommendation_status = rec_status
    school.updated_at = utcnow()
    db.commit()
    db.refresh(school)
    return serialize_school(school)


@router.delete("/schools/{school_id}")
def admin_delete_school(
    school_id: str,
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    school = db.get(School, school_id)
    if not school:
        raise HTTPException(status_code=404, detail="School not found")
    db.delete(school)
    db.commit()
    return {"deleted": True, "id": school_id}


@router.get("/departments", response_model=List[DepartmentOut])
def admin_list_departments(
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.query(Department).order_by(Department.display_order.asc(), Department.name.asc()).all()
    return [DepartmentOut.model_validate(d, from_attributes=True) for d in rows]


@router.post("/departments", response_model=DepartmentOut, status_code=status.HTTP_201_CREATED)
def admin_create_department(
    payload: AdminDepartmentCreateIn,
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    clean_name = payload.name.strip()
    if db.query(Department).filter(func.lower(Department.name) == clean_name.lower()).first():
        raise HTTPException(status_code=409, detail=f"Department '{clean_name}' already exists.")
    dept = Department(
        name=clean_name,
        school_level=payload.school_level.strip(),
        description=payload.description.strip(),
        display_order=payload.display_order,
        is_active=payload.is_active,
    )
    db.add(dept)
    db.commit()
    db.refresh(dept)
    return DepartmentOut.model_validate(dept, from_attributes=True)


@router.patch("/departments/{dept_id}", response_model=DepartmentOut)
def admin_update_department(
    dept_id: str,
    payload: AdminDepartmentUpdateIn,
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    dept = db.get(Department, dept_id)
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
    if payload.name is not None:
        clean_name = payload.name.strip()
        dup = db.query(Department).filter(func.lower(Department.name) == clean_name.lower(), Department.id != dept_id).first()
        if dup:
            raise HTTPException(status_code=409, detail=f"Department '{clean_name}' already exists.")
        dept.name = clean_name
    if payload.school_level is not None:
        dept.school_level = payload.school_level.strip()
    if payload.description is not None:
        dept.description = payload.description.strip()
    if payload.display_order is not None:
        dept.display_order = payload.display_order
    if payload.is_active is not None:
        dept.is_active = payload.is_active
    dept.updated_at = utcnow()
    db.commit()
    db.refresh(dept)
    return DepartmentOut.model_validate(dept, from_attributes=True)


@router.delete("/departments/{dept_id}")
def admin_delete_department(
    dept_id: str,
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    dept = db.get(Department, dept_id)
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
    db.delete(dept)
    db.commit()
    return {"deleted": True, "id": dept_id}
