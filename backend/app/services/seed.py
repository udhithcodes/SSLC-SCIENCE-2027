import json
from pathlib import Path
import re
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import func, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, joinedload

from ..core.cache import cache_invalidate
from ..core.config import BACKEND_DIR, REPO_ROOT
from ..models.tables import (
    Answer,
    Bookmark,
    Chapter,
    ExamQuestion,
    PdfUpload,
    Question,
    StudentProgress,
    Subject,
    new_uuid,
    utcnow,
)


SUBJECT_SPECS = [
    ("Physics", "physics", "Units 1 to 6: Laws of Motion, Optics, Thermal Physics, Electricity, Acoustics, and Nuclear Physics.", 1),
    ("Chemistry", "chemistry", "Units 7 to 11: Atoms and Molecules, Periodic Classification, Solutions, Chemical Reactions, and Carbon Compounds.", 2),
    ("Biology", "biology", "Units 12 to 22: Plant & Animal Physiology, Nervous System, Hormones, Reproduction, Genetics, Evolution, Biotechnology, Health, and Environment.", 3),
    ("Computer Science", "computer-science", "Unit 23: Visual Communication and Scratch Programming.", 4),
]

CHAPTER_SPECS = [
    (1, "Physics", "Laws of Motion"),
    (2, "Physics", "Optics"),
    (3, "Physics", "Thermal Physics"),
    (4, "Physics", "Electricity"),
    (5, "Physics", "Acoustics"),
    (6, "Physics", "Nuclear Physics"),
    (7, "Chemistry", "Atoms and Molecules"),
    (8, "Chemistry", "Periodic Classification of Elements"),
    (9, "Chemistry", "Solutions"),
    (10, "Chemistry", "Types of Chemical Reactions"),
    (11, "Chemistry", "Carbon and its Compounds"),
    (12, "Biology", "Plant Anatomy and Plant Physiology"),
    (13, "Biology", "Structural Organisation of Animals"),
    (14, "Biology", "Transportation in Plants and Circulation in Animals"),
    (15, "Biology", "Nervous System"),
    (16, "Biology", "Plant and Animal Hormones"),
    (17, "Biology", "Reproduction in Plants and Animals"),
    (18, "Biology", "Genetics (Heredity)"),
    (19, "Biology", "Origin and Evolution of Life"),
    (20, "Biology", "Breeding and Biotechnology"),
    (21, "Biology", "Health and Diseases"),
    (22, "Biology", "Environmental Management"),
    (23, "Computer Science", "Visual Communication"),
]


TWO_SOURCE_SYNC_MARKER = "__two_source_v2_sync__"
VALID_MARKS = (1, 2, 3, 4, 5, 7)


def _norm_qtext(txt: str) -> str:
    return re.sub(r"\W+", "", (txt or "").lower())


def _resolve_extracted_dir() -> Optional[Path]:
    d = BACKEND_DIR / "app" / "data" / "extracted"
    if d.exists():
        return d
    d = REPO_ROOT / "data" / "extracted"
    return d if d.exists() else None


def _derive_source_and_section(raw_q: Dict[str, Any]) -> Tuple[str, str, str, int]:
    sg = (raw_q.get("source_group") or "").strip()
    in_ut = bool(raw_q.get("in_unit_test", False))
    st = (raw_q.get("source_type") or "").strip().upper()
    if st not in ("BOOK BACK", "ADDITIONAL QUESTIONS"):
        st = "ADDITIONAL QUESTIONS" if ("additional" in sg.lower() or in_ut) else "BOOK BACK"

    skey = (raw_q.get("section_key") or "").strip() or (
        "unit_test" if in_ut else _slugify(raw_q.get("source_section") or raw_q.get("question_type") or "general").replace("-", "_")
    )
    stitle = (raw_q.get("section_title") or "").strip() or (
        "Unit Test" if in_ut else (raw_q.get("source_section") or "General Questions")
    )
    sorder = int(raw_q.get("section_order") or 1)
    return st, skey, stitle, sorder


def ensure_two_source_schema(engine: Engine) -> None:
    """Idempotently add two-source section columns and widen marks check on existing DBs."""
    is_sqlite = engine.dialect.name == "sqlite"
    with engine.begin() as conn:
        if is_sqlite:
            cols = {
                row[1]
                for row in conn.execute(text("PRAGMA table_info(questions)")).fetchall()
            }
            if not cols:
                return
            ddl_row = conn.execute(
                text("SELECT sql FROM sqlite_master WHERE type='table' AND name='questions'")
            ).fetchone()
            needs_sqlite_check_upgrade = bool(ddl_row and "1, 2, 4, 7" in (ddl_row[0] or ""))

            if "source_type" not in cols:
                conn.execute(text("ALTER TABLE questions ADD COLUMN source_type VARCHAR(32) NOT NULL DEFAULT 'BOOK BACK'"))
            if "section_key" not in cols:
                conn.execute(text("ALTER TABLE questions ADD COLUMN section_key VARCHAR(80) NOT NULL DEFAULT 'general'"))
            if "section_title" not in cols:
                conn.execute(text("ALTER TABLE questions ADD COLUMN section_title VARCHAR(180) NOT NULL DEFAULT 'General Questions'"))
            if "section_order" not in cols:
                conn.execute(text("ALTER TABLE questions ADD COLUMN section_order INTEGER NOT NULL DEFAULT 1"))
            if "pdf_filename" not in cols:
                conn.execute(text("ALTER TABLE questions ADD COLUMN pdf_filename VARCHAR(255) NOT NULL DEFAULT ''"))

            if needs_sqlite_check_upgrade:
                # Rebuild table in-place preserving every single ID and foreign key
                conn.execute(text("PRAGMA foreign_keys=OFF"))
                conn.execute(text("DROP TABLE IF EXISTS questions_v2_tmp"))
                conn.execute(text(
                    """
                    CREATE TABLE questions_v2_tmp (
                        id CHAR(32) NOT NULL PRIMARY KEY,
                        subject_id CHAR(32) NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
                        chapter_id CHAR(32) NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
                        pdf_upload_id CHAR(32) REFERENCES pdf_uploads(id) ON DELETE SET NULL,
                        question_number INTEGER NOT NULL,
                        original_number VARCHAR(32) NOT NULL DEFAULT '',
                        marks INTEGER NOT NULL,
                        question_type VARCHAR(40) NOT NULL DEFAULT 'short_answer',
                        source_type VARCHAR(32) NOT NULL DEFAULT 'BOOK BACK',
                        source_group VARCHAR(80) NOT NULL DEFAULT 'Textbook Evaluation',
                        source_section VARCHAR(255) NOT NULL DEFAULT '',
                        section_key VARCHAR(80) NOT NULL DEFAULT 'general',
                        section_title VARCHAR(180) NOT NULL DEFAULT 'General Questions',
                        section_order INTEGER NOT NULL DEFAULT 1,
                        question_text TEXT NOT NULL,
                        options_json JSON NOT NULL DEFAULT '[]',
                        match_pairs_json JSON NOT NULL DEFAULT '{}',
                        diagrams_json JSON NOT NULL DEFAULT '[]',
                        status VARCHAR(24) NOT NULL DEFAULT 'published',
                        mark_confidence VARCHAR(32) NOT NULL DEFAULT 'section_standard',
                        needs_mark_verification BOOLEAN NOT NULL DEFAULT 0,
                        in_unit_test BOOLEAN NOT NULL DEFAULT 0,
                        review_note TEXT NOT NULL DEFAULT '',
                        pdf_filename VARCHAR(255) NOT NULL DEFAULT '',
                        pdf_page INTEGER,
                        created_at DATETIME NOT NULL,
                        updated_at DATETIME NOT NULL,
                        CONSTRAINT ck_questions_marks CHECK (marks IN (1, 2, 3, 4, 5, 7)),
                        CONSTRAINT ck_questions_status CHECK (status IN ('published', 'pending', 'archived')),
                        CONSTRAINT ck_questions_source_type CHECK (source_type IN ('BOOK BACK', 'ADDITIONAL QUESTIONS'))
                    )
                    """
                ))
                conn.execute(text(
                    """
                    INSERT INTO questions_v2_tmp (
                        id, subject_id, chapter_id, pdf_upload_id, question_number, original_number,
                        marks, question_type, source_type, source_group, source_section,
                        section_key, section_title, section_order, question_text, options_json,
                        match_pairs_json, diagrams_json, status, mark_confidence, needs_mark_verification,
                        in_unit_test, review_note, pdf_filename, pdf_page, created_at, updated_at
                    )
                    SELECT
                        id, subject_id, chapter_id, pdf_upload_id, question_number, original_number,
                        marks, question_type,
                        COALESCE(NULLIF(source_type, ''), 'BOOK BACK'),
                        source_group, source_section,
                        COALESCE(NULLIF(section_key, ''), 'general'),
                        COALESCE(NULLIF(section_title, ''), 'General Questions'),
                        COALESCE(section_order, 1),
                        question_text, options_json, match_pairs_json, diagrams_json,
                        status, mark_confidence, needs_mark_verification, in_unit_test,
                        review_note, COALESCE(pdf_filename, ''), pdf_page, created_at, updated_at
                    FROM questions
                    """
                ))
                conn.execute(text("DROP TABLE questions"))
                conn.execute(text("ALTER TABLE questions_v2_tmp RENAME TO questions"))
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_questions_subject_id ON questions(subject_id)"))
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_questions_chapter_id ON questions(chapter_id)"))
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_questions_marks ON questions(marks)"))
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_questions_status ON questions(status)"))
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_questions_source_type ON questions(source_type)"))
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_questions_section_key ON questions(section_key)"))
                conn.execute(text("PRAGMA foreign_keys=ON"))
        else:
            conn.execute(text(
                """
                ALTER TABLE questions
                    ADD COLUMN IF NOT EXISTS source_type VARCHAR(32) NOT NULL DEFAULT 'BOOK BACK',
                    ADD COLUMN IF NOT EXISTS section_key VARCHAR(80) NOT NULL DEFAULT 'general',
                    ADD COLUMN IF NOT EXISTS section_title VARCHAR(180) NOT NULL DEFAULT 'General Questions',
                    ADD COLUMN IF NOT EXISTS section_order INT NOT NULL DEFAULT 1,
                    ADD COLUMN IF NOT EXISTS pdf_filename VARCHAR(255) NOT NULL DEFAULT '';
                """
            ))
            conn.execute(text("ALTER TABLE questions DROP CONSTRAINT IF EXISTS ck_questions_marks"))
            conn.execute(text("ALTER TABLE questions ADD CONSTRAINT ck_questions_marks CHECK (marks IN (1, 2, 3, 4, 5, 7))"))
            conn.execute(text("ALTER TABLE questions DROP CONSTRAINT IF EXISTS ck_questions_source_type"))
            conn.execute(text("ALTER TABLE questions ADD CONSTRAINT ck_questions_source_type CHECK (source_type IN ('BOOK BACK', 'ADDITIONAL QUESTIONS'))"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS idx_questions_chapter_section_source ON questions(chapter_id, section_key, source_type, section_order)"))


def sync_two_source_dataset(db: Session) -> Dict[str, int]:
    """
    In-place sync of all 23 units from updated extracted JSONs.
    Matches existing questions by normalized text so Question IDs, StudentProgress,
    Bookmarks, and ExamQuestion history are strictly preserved.
    """
    marker = db.query(PdfUpload).filter(PdfUpload.filename == TWO_SOURCE_SYNC_MARKER).first()
    if marker and marker.status == "reviewed":
        return {"synced": 0, "updated": 0, "inserted": 0}

    extracted_dir = _resolve_extracted_dir()
    if not extracted_dir:
        return {"synced": 0, "updated": 0, "inserted": 0}

    chapters_by_unit = {c.unit_number: c for c in db.query(Chapter).all()}
    if not chapters_by_unit:
        return {"synced": 0, "updated": 0, "inserted": 0}

    upload_map: Dict[str, PdfUpload] = {u.filename: u for u in db.query(PdfUpload).all()}

    referenced_ids: set[str] = set()
    for qid, in db.query(StudentProgress.question_id).all():
        referenced_ids.add(qid)
    for qid, in db.query(Bookmark.question_id).all():
        referenced_ids.add(qid)
    for qid, in db.query(ExamQuestion.question_id).all():
        referenced_ids.add(qid)

    updated_cnt = 0
    inserted_cnt = 0
    archived_cnt = 0
    deleted_cnt = 0

    for json_file in sorted(extracted_dir.glob("unit_*.json")):
        try:
            with open(json_file, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception:
            continue

        unit_num = int(data.get("unit_number", 0))
        ch = chapters_by_unit.get(unit_num)
        if not ch:
            continue

        notes = dict(ch.notes_json or {})
        mm_img = REPO_ROOT / "frontend" / "public" / "diagrams" / f"unit_{unit_num:02d}_mindmap.png"
        if mm_img.exists():
            notes["mind_map_image"] = f"/diagrams/unit_{unit_num:02d}_mindmap.png"
        ch.notes_json = notes

        pdf_filename = data.get("pdf_file") or ""
        upload_rec = None
        if pdf_filename:
            upload_rec = upload_map.get(pdf_filename)
            if upload_rec is None:
                upload_rec = PdfUpload(
                    filename=pdf_filename,
                    storage_path=f"pdf/{pdf_filename}",
                    subject_id=ch.subject_id,
                    status="extracted",
                    extracted_count=0,
                    pending_count=0,
                )
                db.add(upload_rec)
                db.flush()
                upload_map[pdf_filename] = upload_rec

        existing_qs = (
            db.query(Question)
            .options(joinedload(Question.answer))
            .filter(Question.chapter_id == ch.id)
            .all()
        )
        by_norm: Dict[str, List[Question]] = {}
        by_short: Dict[str, List[Question]] = {}
        for eq in existing_qs:
            n = _norm_qtext(eq.question_text)
            if n:
                by_norm.setdefault(n[:90], []).append(eq)
                by_short.setdefault(n[:45], []).append(eq)

        matched_ids: set[str] = set()
        mark_counters: Dict[int, int] = {m: 0 for m in VALID_MARKS}
        new_q_batch: List[Question] = []
        new_a_batch: List[Answer] = []

        for raw_q in data.get("questions") or []:
            qtext = (raw_q.get("question_text") or "").strip()
            if not qtext:
                continue

            marks = int(raw_q.get("marks", 2))
            if marks not in VALID_MARKS:
                marks = 2
            mark_counters[marks] = mark_counters.get(marks, 0) + 1

            src_type, sec_key, sec_title, sec_order = _derive_source_and_section(raw_q)
            atext = (raw_q.get("answer_text") or "").strip()
            copt = (raw_q.get("correct_option") or "").strip().lower()
            status_val = raw_q.get("status", "published")
            if status_val not in ("published", "pending", "archived"):
                status_val = "published"
            if not atext and not copt:
                status_val = "pending"

            conf = raw_q.get("mark_confidence", "section_standard")
            if conf not in ("explicit", "section_standard", "needs_verification"):
                conf = "section_standard"
            needs_ver = conf == "needs_verification"

            diagrams = []
            for d in raw_q.get("diagrams") or []:
                img_url = d.get("image_url")
                if img_url or d.get("caption"):
                    diagrams.append(
                        {
                            "image_url": img_url or "",
                            "caption": d.get("caption", ""),
                            "page": d.get("page"),
                        }
                    )

            mp = raw_q.get("match_pairs") or {}
            q_pdf = (raw_q.get("pdf_filename") or pdf_filename or "")[:255]

            # Find existing match not yet claimed
            n = _norm_qtext(qtext)
            candidate: Optional[Question] = None
            for pool in (by_norm.get(n[:90], []), by_short.get(n[:45], [])):
                for item in pool:
                    if item.id not in matched_ids:
                        # Prefer same source_type or same marks when ambiguous
                        candidate = item
                        break
                if candidate:
                    break

            if candidate is not None:
                matched_ids.add(candidate.id)
                candidate.question_number = mark_counters[marks]
                candidate.original_number = str(raw_q.get("original_number") or mark_counters[marks])[:32]
                candidate.marks = marks
                candidate.question_type = raw_q.get("question_type", "short_answer")
                candidate.source_type = src_type
                candidate.source_group = raw_q.get("source_group", "Textbook Evaluation")
                candidate.source_section = (raw_q.get("source_section", "") or "")[:255]
                candidate.section_key = sec_key[:80]
                candidate.section_title = sec_title[:180]
                candidate.section_order = sec_order
                candidate.question_text = qtext
                candidate.options_json = raw_q.get("options") or []
                candidate.match_pairs_json = mp
                if diagrams:
                    candidate.diagrams_json = diagrams
                candidate.status = status_val
                candidate.mark_confidence = conf
                candidate.needs_mark_verification = needs_ver
                candidate.in_unit_test = bool(raw_q.get("in_unit_test", False))
                candidate.review_note = raw_q.get("review_note", "")
                candidate.pdf_filename = q_pdf
                candidate.pdf_page = raw_q.get("pdf_page")
                candidate.updated_at = utcnow()
                if candidate.answer is None:
                    candidate.answer = Answer(id=new_uuid(), question_id=candidate.id)
                    db.add(candidate.answer)
                candidate.answer.answer_text = atext
                candidate.answer.correct_option = copt
                candidate.answer.explanation = raw_q.get("explanation", "")
                candidate.answer.match_answers_json = mp.get("answers", []) if isinstance(mp, dict) else []
                candidate.answer.updated_at = utcnow()
                updated_cnt += 1
            else:
                qid = new_uuid()
                new_q_batch.append(
                    Question(
                        id=qid,
                        subject_id=ch.subject_id,
                        chapter_id=ch.id,
                        pdf_upload_id=upload_rec.id if upload_rec else None,
                        question_number=mark_counters[marks],
                        original_number=str(raw_q.get("original_number") or mark_counters[marks])[:32],
                        marks=marks,
                        question_type=raw_q.get("question_type", "short_answer"),
                        source_type=src_type,
                        source_group=raw_q.get("source_group", "Textbook Evaluation"),
                        source_section=(raw_q.get("source_section", "") or "")[:255],
                        section_key=sec_key[:80],
                        section_title=sec_title[:180],
                        section_order=sec_order,
                        question_text=qtext,
                        options_json=raw_q.get("options") or [],
                        match_pairs_json=mp,
                        diagrams_json=diagrams,
                        status=status_val,
                        mark_confidence=conf,
                        needs_mark_verification=needs_ver,
                        in_unit_test=bool(raw_q.get("in_unit_test", False)),
                        review_note=raw_q.get("review_note", ""),
                        pdf_filename=q_pdf,
                        pdf_page=raw_q.get("pdf_page"),
                    )
                )
                new_a_batch.append(
                    Answer(
                        id=new_uuid(),
                        question_id=qid,
                        answer_text=atext,
                        correct_option=copt,
                        explanation=raw_q.get("explanation", ""),
                        match_answers_json=mp.get("answers", []) if isinstance(mp, dict) else [],
                        diagrams_json=[],
                    )
                )
                inserted_cnt += 1

        if new_q_batch:
            db.add_all(new_q_batch)
            db.flush()
            db.add_all(new_a_batch)

        # Clean up unreferenced old OCR fragments; archive referenced stale fragments
        for eq in existing_qs:
            if eq.id not in matched_ids:
                if eq.id in referenced_ids:
                    eq.status = "archived"
                    eq.updated_at = utcnow()
                    archived_cnt += 1
                else:
                    db.delete(eq)
                    deleted_cnt += 1

    if marker is None:
        marker = PdfUpload(
            filename=TWO_SOURCE_SYNC_MARKER,
            storage_path="system/two_source_v2_sync",
            status="reviewed",
            extracted_count=updated_cnt + inserted_cnt,
            pending_count=0,
        )
        db.add(marker)
    else:
        marker.status = "reviewed"
        marker.extracted_count = updated_cnt + inserted_cnt
        marker.updated_at = utcnow()

    db.commit()
    cache_invalidate("curriculum:")
    return {
        "synced": 23,
        "updated": updated_cnt,
        "inserted": inserted_cnt,
        "archived": archived_cnt,
        "deleted": deleted_cnt,
    }


def _slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def seed_curriculum_if_needed(db: Session, force_reseed: bool = False) -> Dict[str, int]:
    existing_subj_count = db.query(func.count(Subject.id)).scalar() or 0
    existing_q_count = db.query(func.count(Question.id)).scalar() or 0

    if not force_reseed and existing_subj_count >= 4 and existing_q_count > 0:
        return {"subjects": existing_subj_count, "questions": existing_q_count}

    # Ensure all 4 Subjects exist
    subj_map: Dict[str, Subject] = {}
    for name, slug, desc, order in SUBJECT_SPECS:
        s = db.query(Subject).filter(Subject.slug == slug).first()
        if s is None:
            s = Subject(name=name, slug=slug, description=desc, display_order=order)
            db.add(s)
            db.flush()
        subj_map[name] = s

    # Ensure all 23 Chapters exist
    chap_map: Dict[int, Chapter] = {}
    for unit_num, subj_name, title in CHAPTER_SPECS:
        subj = subj_map[subj_name]
        ch = db.query(Chapter).filter(Chapter.unit_number == unit_num).first()
        if ch is None:
            ch = Chapter(
                subject_id=subj.id,
                unit_number=unit_num,
                title=title,
                slug=f"unit-{unit_num}-{_slugify(title)}",
                description=f"10th Standard {subj_name} — Unit {unit_num}: {title}",
                display_order=unit_num,
                notes_json={},
            )
            db.add(ch)
            db.flush()
        chap_map[unit_num] = ch

    extracted_dir = BACKEND_DIR / "app" / "data" / "extracted"
    if not extracted_dir.exists():
        extracted_dir = REPO_ROOT / "data" / "extracted"
    if not extracted_dir.exists():
        db.commit()
        return {"subjects": len(subj_map), "chapters": len(chap_map), "questions": existing_q_count}

    # Track PDF uploads seeded from workspace
    upload_map: Dict[str, PdfUpload] = {
        u.filename: u for u in db.query(PdfUpload).all()
    }

    added_questions = 0
    if force_reseed:
        db.query(Question).delete()
        db.flush()
        existing_q_count = 0

    for json_file in sorted(extracted_dir.glob("unit_*.json")):
        try:
            with open(json_file, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception:
            continue

        unit_num = int(data.get("unit_number", 0))
        ch = chap_map.get(unit_num)
        if not ch:
            continue

        # Save notes + mind map reference image path if present
        notes = dict(data.get("notes") or {})
        mind_map_page = notes.get("mind_map_page")
        if mind_map_page:
            mm_img = REPO_ROOT / "frontend" / "public" / "diagrams" / f"unit_{unit_num:02d}_mindmap.png"
            if mm_img.exists():
                notes["mind_map_image"] = f"/diagrams/unit_{unit_num:02d}_mindmap.png"
        ch.notes_json = notes

        # Skip inserting questions if this chapter already has questions and not force_reseed
        existing_for_ch = db.query(func.count(Question.id)).filter(Question.chapter_id == ch.id).scalar() or 0
        if existing_for_ch > 0 and not force_reseed:
            continue

        pdf_filename = data.get("pdf_file") or ""
        upload_rec = None
        if pdf_filename:
            upload_rec = upload_map.get(pdf_filename)
            if upload_rec is None:
                upload_rec = PdfUpload(
                    filename=pdf_filename,
                    storage_path=f"pdf/{pdf_filename}",
                    subject_id=ch.subject_id,
                    status="extracted",
                    extracted_count=0,
                    pending_count=0,
                )
                db.add(upload_rec)
                db.flush()
                upload_map[pdf_filename] = upload_rec

        qs = data.get("questions") or []
        mark_counters: Dict[int, int] = {m: 0 for m in VALID_MARKS}
        pending_for_upload = 0
        q_batch = []
        a_batch = []

        for raw_q in qs:
            marks = int(raw_q.get("marks", 2))
            if marks not in VALID_MARKS:
                marks = 2
            mark_counters[marks] = mark_counters.get(marks, 0) + 1

            qtext = (raw_q.get("question_text") or "").strip()
            if not qtext:
                continue

            src_type, sec_key, sec_title, sec_order = _derive_source_and_section(raw_q)
            atext = (raw_q.get("answer_text") or "").strip()
            copt = (raw_q.get("correct_option") or "").strip().lower()
            status_val = raw_q.get("status", "published")
            if status_val not in ("published", "pending", "archived"):
                status_val = "published"
            if not atext and not copt:
                status_val = "pending"

            conf = raw_q.get("mark_confidence", "section_standard")
            if conf not in ("explicit", "section_standard", "needs_verification"):
                conf = "section_standard"
            needs_ver = conf == "needs_verification"

            diagrams = []
            for d in raw_q.get("diagrams") or []:
                img_url = d.get("image_url")
                if img_url or d.get("caption"):
                    diagrams.append({
                        "image_url": img_url or "",
                        "caption": d.get("caption", ""),
                        "page": d.get("page"),
                    })

            qid = new_uuid()
            q_obj = Question(
                id=qid,
                subject_id=ch.subject_id,
                chapter_id=ch.id,
                pdf_upload_id=upload_rec.id if upload_rec else None,
                question_number=mark_counters[marks],
                original_number=str(raw_q.get("original_number") or mark_counters[marks])[:32],
                marks=marks,
                question_type=raw_q.get("question_type", "short_answer"),
                source_type=src_type,
                source_group=raw_q.get("source_group", "Textbook Evaluation"),
                source_section=(raw_q.get("source_section", "") or "")[:255],
                section_key=sec_key[:80],
                section_title=sec_title[:180],
                section_order=sec_order,
                question_text=qtext,
                options_json=raw_q.get("options") or [],
                match_pairs_json=raw_q.get("match_pairs") or {},
                diagrams_json=diagrams,
                status=status_val,
                mark_confidence=conf,
                needs_mark_verification=needs_ver,
                in_unit_test=bool(raw_q.get("in_unit_test", False)),
                review_note=raw_q.get("review_note", ""),
                pdf_filename=(raw_q.get("pdf_filename") or pdf_filename or "")[:255],
                pdf_page=raw_q.get("pdf_page"),
            )
            q_batch.append(q_obj)

            mp = raw_q.get("match_pairs") or {}
            ans_obj = Answer(
                id=new_uuid(),
                question_id=qid,
                answer_text=atext,
                correct_option=copt,
                explanation=raw_q.get("explanation", ""),
                match_answers_json=mp.get("answers", []) if isinstance(mp, dict) else [],
                diagrams_json=[],
            )
            a_batch.append(ans_obj)
            added_questions += 1
            if status_val == "pending":
                pending_for_upload += 1

        if q_batch:
            db.add_all(q_batch)
            db.flush()
            db.add_all(a_batch)

        if upload_rec:
            upload_rec.extracted_count += len(qs)
            upload_rec.pending_count += pending_for_upload

    if not db.query(PdfUpload).filter(PdfUpload.filename == TWO_SOURCE_SYNC_MARKER).first():
        db.add(
            PdfUpload(
                filename=TWO_SOURCE_SYNC_MARKER,
                storage_path="system/two_source_v2_sync",
                status="reviewed",
                extracted_count=added_questions,
                pending_count=0,
            )
        )
    db.commit()
    return {
        "subjects": len(subj_map),
        "chapters": len(chap_map),
        "questions": existing_q_count + added_questions,
    }
