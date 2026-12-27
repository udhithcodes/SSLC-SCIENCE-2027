import csv
from datetime import timedelta
import io
from pathlib import Path
import re
import tempfile
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy import desc, func
from sqlalchemy.orm import Session, joinedload

from ..core.cache import cache_invalidate
from ..core.database import get_db
from ..core.security import require_admin
from ..models.tables import (
    Answer,
    Bookmark,
    Chapter,
    Exam,
    PdfUpload,
    Profile,
    Question,
    StudentProgress,
    StudentResult,
    Subject,
    utcnow,
)
from ..schemas.schemas import (
    AdminAnalyticsOut,
    AdminChapterCreateIn,
    AdminChapterUpdateIn,
    AdminQuestionCreateIn,
    AdminQuestionUpdateIn,
    AdminStudentProgressRowOut,
    AdminStudentUpdateIn,
    ChapterDetailOut,
    ExamHistoryItemOut,
    PdfUploadOut,
    ProfileOut,
    QuestionOut,
)
from ..services.pdf_extractor import extract_questions_from_pdf
from .curriculum import _serialize_question

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return s or "chapter"


@router.get("/analytics", response_model=AdminAnalyticsOut)
def get_admin_analytics(
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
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
    if marks in (1, 2, 4, 7):
        query = query.filter(Question.marks == marks)
    if needs_mark_verification is not None:
        query = query.filter(Question.needs_mark_verification == needs_mark_verification)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(Question.question_text.ilike(term))

    rows = (
        query.order_by(Question.status.desc(), Question.needs_mark_verification.desc(), Question.marks, Question.question_number)
        .offset(offset)
        .limit(limit)
        .all()
    )
    return [_serialize_question(item, subj_map, chap_map, set(), set()) for item in rows]


@router.post("/questions", response_model=QuestionOut, status_code=status.HTTP_201_CREATED)
def admin_create_question(
    payload: AdminQuestionCreateIn,
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if payload.marks not in (1, 2, 4, 7):
        raise HTTPException(status_code=400, detail="Marks must be one of 1, 2, 4, or 7.")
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
    q = Question(
        subject_id=subj.id,
        chapter_id=ch.id,
        question_number=max_num + 1,
        original_number=payload.original_number,
        marks=payload.marks,
        question_type=payload.question_type,
        source_group=payload.source_group,
        source_section=payload.source_section,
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

    if payload.marks is not None and payload.marks not in (1, 2, 4, 7):
        raise HTTPException(status_code=400, detail="Marks must be one of 1, 2, 4, or 7.")

    if payload.subject_id is not None:
        q.subject_id = payload.subject_id
    if payload.chapter_id is not None:
        q.chapter_id = payload.chapter_id
    if payload.marks is not None:
        q.marks = payload.marks
    if payload.question_type is not None:
        q.question_type = payload.question_type
    if payload.source_group is not None:
        q.source_group = payload.source_group
    if payload.source_section is not None:
        q.source_section = payload.source_section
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
        if marks not in (1, 2, 4, 7):
            raise HTTPException(status_code=400, detail="Marks must be one of 1, 2, 4, or 7.")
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
                marks=item.get("marks", 2) if item.get("marks") in (1, 2, 4, 7) else 2,
                question_type=item.get("question_type", "short_answer"),
                source_group=item.get("source_group", "Uploaded PDF"),
                source_section=item.get("source_section", "Uploaded PDF"),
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
