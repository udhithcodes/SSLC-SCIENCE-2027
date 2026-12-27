import json
from pathlib import Path
import re
from typing import Dict
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..core.config import BACKEND_DIR, REPO_ROOT
from ..models.tables import Answer, Chapter, PdfUpload, Question, Subject, new_uuid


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
        mark_counters: Dict[int, int] = {1: 0, 2: 0, 4: 0, 7: 0}
        pending_for_upload = 0
        q_batch = []
        a_batch = []

        for raw_q in qs:
            marks = int(raw_q.get("marks", 2))
            if marks not in (1, 2, 4, 7):
                marks = 2
            mark_counters[marks] += 1

            qtext = (raw_q.get("question_text") or "").strip()
            if not qtext:
                continue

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
                if img_url:
                    diagrams.append({
                        "image_url": img_url,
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
                original_number=str(raw_q.get("original_number") or mark_counters[marks]),
                marks=marks,
                question_type=raw_q.get("question_type", "short_answer"),
                source_group=raw_q.get("source_group", "Textbook Evaluation"),
                source_section=raw_q.get("source_section", ""),
                question_text=qtext,
                options_json=raw_q.get("options") or [],
                match_pairs_json=raw_q.get("match_pairs") or {},
                diagrams_json=diagrams,
                status=status_val,
                mark_confidence=conf,
                needs_mark_verification=needs_ver,
                in_unit_test=bool(raw_q.get("in_unit_test", False)),
                review_note=raw_q.get("review_note", ""),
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

    db.commit()
    return {
        "subjects": len(subj_map),
        "chapters": len(chap_map),
        "questions": existing_q_count + added_questions,
    }
