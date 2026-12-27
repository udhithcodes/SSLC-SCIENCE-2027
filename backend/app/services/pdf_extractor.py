"""PDF parsing and question-extraction helper for Admin PDF uploads.

Extracts embedded text via pypdf and segments standard TN SSLC / Don Science Guide
question blocks into pending review items—never inventing missing answers or
guessing ambiguous marks.
"""

from pathlib import Path
import re
from typing import Any, Dict, List, Optional
from pypdf import PdfReader


SECTION_RULES = [
    (re.compile(r"choose\s+the\s+most\s+suitable|multiple\s+choice", re.I), ("mcq", 1, "section_standard")),
    (re.compile(r"fill\s+in\s+the\s+blanks", re.I), ("fill_blank", 1, "section_standard")),
    (re.compile(r"true\s+or\s+false", re.I), ("true_false", 1, "section_standard")),
    (re.compile(r"match\s+the\s+following", re.I), ("match", 1, "section_standard")),
    (re.compile(r"assertion\s+and\s+reason", re.I), ("assertion_reason", 1, "section_standard")),
    (re.compile(r"answer\s+in\s+(?:a\s+)?(?:word|sentence)", re.I), ("one_sentence", 1, "section_standard")),
    (re.compile(r"short\s+answer|answer\s+(?:very\s+)?briefly|one\s+or\s+two\s+lines", re.I), ("short_answer", 2, "section_standard")),
    (re.compile(r"solve\s+the\s+given\s+problems|numerical", re.I), ("numerical", 4, "needs_verification")),
    (re.compile(r"higher\s+order\s+thinking|hots", re.I), ("hots", 4, "needs_verification")),
    (re.compile(r"value\s+based", re.I), ("value_based", 4, "needs_verification")),
    (re.compile(r"long\s+answer|answer\s+in\s+detail", re.I), ("long_answer", 7, "needs_verification")),
]


def extract_questions_from_pdf(
    pdf_path: Path,
    default_marks: Optional[int] = None,
) -> Dict[str, Any]:
    reader = PdfReader(str(pdf_path))
    items: List[Dict[str, Any]] = []
    pages_with_no_text = 0

    cur_section = "Uploaded PDF"
    cur_type = "short_answer"
    cur_marks = default_marks if default_marks in (1, 2, 4, 7) else 2
    cur_conf = "needs_verification" if default_marks is None else "explicit"

    q_pattern = re.compile(r"^(\d{1,3})\.\s+(.+)$")

    for page_idx, page in enumerate(reader.pages, start=1):
        text = (page.extract_text() or "").strip()
        # Filter boilerplate footer/header lines
        meaningful_lines = [
            ln.strip()
            for ln in text.splitlines()
            if ln.strip()
            and "www.nammakalvi" not in ln.lower()
            and ln.strip().lower() != "namma kalvi"
        ]
        if not meaningful_lines:
            pages_with_no_text += 1
            continue

        cur_q: Optional[Dict[str, Any]] = None
        for line in meaningful_lines:
            matched_section = False
            for pat, (qtype, marks, conf) in SECTION_RULES:
                if pat.search(line):
                    if cur_q:
                        items.append(cur_q)
                        cur_q = None
                    cur_section = line[:200]
                    cur_type = qtype
                    if default_marks is None:
                        cur_marks = marks
                        cur_conf = conf
                    matched_section = True
                    break
            if matched_section:
                continue

            m = q_pattern.match(line)
            if m:
                if cur_q:
                    items.append(cur_q)
                qnum, qtxt = m.group(1), m.group(2).strip()
                cur_q = {
                    "original_number": qnum,
                    "question_text": qtxt,
                    "answer_text": "",
                    "options_json": [],
                    "correct_option": "",
                    "marks": cur_marks,
                    "question_type": cur_type,
                    "source_group": "Uploaded PDF",
                    "source_section": cur_section,
                    "mark_confidence": cur_conf,
                    "needs_mark_verification": True,
                    "status": "pending",
                    "review_note": "Extracted from uploaded PDF — verify question, answer, and marks before publishing.",
                    "pdf_page": page_idx,
                }
            elif cur_q is not None:
                if line.lower().startswith("ans:") or line.lower().startswith("ans :"):
                    cur_q["answer_text"] = (cur_q["answer_text"] + "\n" + line[4:].strip()).strip()
                elif not cur_q["answer_text"] and re.match(r"^[a-d]\)\s+", line, re.I):
                    # Option line
                    opt_parts = re.split(r"\s+(?=[b-d]\)\s+)", line)
                    for part in opt_parts:
                        om = re.match(r"^([a-d])\)\s*(.+)$", part.strip(), re.I)
                        if om:
                            cur_q["options_json"].append({"label": om.group(1).lower(), "text": om.group(2).strip()})
                else:
                    if cur_q["answer_text"]:
                        cur_q["answer_text"] += "\n" + line
                    else:
                        cur_q["question_text"] += " " + line

        if cur_q:
            items.append(cur_q)

    # Scanned/image-only PDF check: if no items were extracted, create a pending review notice item or return info
    warning = ""
    if not items and pages_with_no_text == len(reader.pages):
        warning = (
            f"Scanned/image-only PDF detected ({len(reader.pages)} pages without embedded selectable text). "
            "No questions were guessed; please add or verify questions manually in Admin Review."
        )

    return {
        "page_count": len(reader.pages),
        "pages_without_text": pages_with_no_text,
        "items": items,
        "warning": warning,
    }
