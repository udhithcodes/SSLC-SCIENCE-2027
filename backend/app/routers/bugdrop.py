import base64
import json
import os
from typing import Any, Dict, List, Optional
import uuid

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import desc
from sqlalchemy.orm import Session
from starlette.datastructures import UploadFile

from ..core.database import get_db
from ..core.security import get_optional_user, require_admin
from ..models.tables import BugReport, Profile, utcnow
from ..schemas.schemas import AdminBugReportUpdateIn, BugDropSubmitOut, BugReportOut

router = APIRouter(tags=["bugdrop"])

ALLOWED_CATEGORIES = {"bug", "ui", "performance", "feature", "other"}
ALLOWED_SEVERITIES = {"low", "medium", "high", "critical"}
MAX_SCREENSHOTS = 3
MAX_SCREENSHOT_BYTES = 2 * 1024 * 1024  # 2 MB


async def _parse_bugdrop_submission(request: Request) -> tuple[Dict[str, Any], List[Dict[str, Any]]]:
    content_type = (request.headers.get("content-type") or "").lower()
    screenshots: List[Dict[str, Any]] = []

    if "multipart/form-data" in content_type:
        form = await request.form()
        raw_payload = form.get("payload")
        if not raw_payload or not isinstance(raw_payload, str):
            raise HTTPException(status_code=400, detail="Missing 'payload' JSON field.")
        try:
            payload = json.loads(raw_payload)
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid JSON in 'payload'.") from exc

        files = form.getlist("screenshots")
        if len(files) > MAX_SCREENSHOTS:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="Maximum 3 screenshots are allowed per report.",
            )
        for item in files:
            if not isinstance(item, UploadFile):
                continue
            raw_bytes = await item.read()
            if len(raw_bytes) > MAX_SCREENSHOT_BYTES:
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail="Screenshot exceeds the 2 MB limit.",
                )
            mime = item.content_type or "image/webp"
            if mime not in ("image/png", "image/jpeg", "image/webp"):
                mime = "image/webp"
            b64 = base64.b64encode(raw_bytes).decode("ascii")
            screenshots.append(
                {
                    "filename": (item.filename or f"screenshot-{len(screenshots) + 1}.webp")[:120],
                    "mime_type": mime,
                    "size_bytes": len(raw_bytes),
                    "data_url": f"data:{mime};base64,{b64}",
                }
            )
    else:
        try:
            payload = await request.json()
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid JSON body.") from exc

        raw_shots = payload.get("screenshots") or []
        if not isinstance(raw_shots, list):
            raw_shots = []
        for idx, shot in enumerate(raw_shots[:MAX_SCREENSHOTS]):
            if not isinstance(shot, dict):
                continue
            data_url = str(shot.get("dataUrl") or shot.get("data_url") or "")
            if len(data_url) > 3_000_000:
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail="Screenshot exceeds maximum allowed size.",
                )
            mime = str(shot.get("mimeType") or shot.get("mime_type") or "image/webp")
            screenshots.append(
                {
                    "filename": str(shot.get("filename") or f"screenshot-{idx + 1}.webp")[:120],
                    "mime_type": mime,
                    "size_bytes": len(data_url),
                    "data_url": data_url,
                }
            )

    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Payload must be a JSON object.")
    return payload, screenshots


def _maybe_forward_to_external_bugdrop(payload: Dict[str, Any], screenshots: List[Dict[str, Any]]) -> None:
    """Optional pass-through if BUGDROP_FORWARD_ENDPOINT & BUGDROP_FORWARD_PROJECT_KEY are set on backend."""
    fwd_endpoint = os.getenv("BUGDROP_FORWARD_ENDPOINT", "").strip().rstrip("/")
    fwd_key = os.getenv("BUGDROP_FORWARD_PROJECT_KEY", "").strip()
    if not fwd_endpoint or not fwd_key:
        return
    try:
        forward_body = dict(payload)
        forward_body["projectKey"] = fwd_key
        forward_body["screenshots"] = [
            {"filename": s["filename"], "mimeType": s["mime_type"], "dataUrl": s["data_url"]}
            for s in screenshots
        ]
        httpx.post(f"{fwd_endpoint}/v1/reports", json=forward_body, timeout=5.0)
    except Exception:
        # Never fail student report persistence if external forwarding is unavailable
        pass


@router.post("/api/bugdrop/v1/reports", response_model=BugDropSubmitOut, status_code=status.HTTP_201_CREATED)
@router.post("/v1/reports", response_model=BugDropSubmitOut, status_code=status.HTTP_201_CREATED)
async def submit_bugdrop_report(
    request: Request,
    user: Optional[Profile] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    payload, screenshots = await _parse_bugdrop_submission(request)

    # Anti-spam honeypot check
    if str(payload.get("honeypot") or "").strip():
        return BugDropSubmitOut(id="bd-ignored", status="created")

    title = str(payload.get("title") or "").strip()[:255]
    description = str(payload.get("description") or "").strip()[:10000]
    if len(title) < 2:
        raise HTTPException(status_code=422, detail="Please enter a short issue title (at least 2 characters).")

    category = str(payload.get("category") or "bug").strip().lower()
    if category not in ALLOWED_CATEGORIES:
        category = "other"

    severity = str(payload.get("severity") or "medium").strip().lower()
    if severity not in ALLOWED_SEVERITIES:
        severity = "medium"

    reporter = payload.get("reporter") if isinstance(payload.get("reporter"), dict) else {}
    reporter_name = str(reporter.get("name") or (user.full_name if user else "") or "")[:255]
    reporter_email = str(reporter.get("email") or (user.email if user else "") or "")[:255]

    env_info = payload.get("environment") if isinstance(payload.get("environment"), dict) else {}
    page_url = str(env_info.get("url") or "")[:1024]

    console_errors = payload.get("consoleErrors") if isinstance(payload.get("consoleErrors"), list) else []
    network_errors = payload.get("networkErrors") if isinstance(payload.get("networkErrors"), list) else []
    breadcrumbs = payload.get("breadcrumbs") if isinstance(payload.get("breadcrumbs"), list) else []
    metadata = payload.get("metadata") if isinstance(payload.get("metadata"), dict) else {}

    ref_code = f"bd-{uuid.uuid4().hex[:8]}"
    report = BugReport(
        reference_code=ref_code,
        project_key=str(payload.get("projectKey") or "sslc-science-2027")[:120],
        reporter_user_id=user.id if user else None,
        reporter_name=reporter_name,
        reporter_email=reporter_email,
        title=title,
        description=description,
        category=category,
        severity=severity,
        status="open",
        page_url=page_url,
        environment_json=env_info,
        console_errors_json=console_errors[:30],
        network_errors_json=network_errors[:20],
        breadcrumbs_json=breadcrumbs[:25],
        screenshots_json=screenshots,
        metadata_json=metadata,
    )
    db.add(report)
    db.commit()
    db.refresh(report)

    _maybe_forward_to_external_bugdrop(payload, screenshots)
    return BugDropSubmitOut(id=report.reference_code, status="created")


@router.get("/api/admin/bug-reports", response_model=List[BugReportOut])
def admin_list_bug_reports(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    category: Optional[str] = Query(default=None),
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = db.query(BugReport)
    if status_filter:
        query = query.filter(BugReport.status == status_filter)
    if category:
        query = query.filter(BugReport.category == category)
    rows = query.order_by(desc(BugReport.created_at)).limit(200).all()
    return [BugReportOut.model_validate(r, from_attributes=True) for r in rows]


@router.patch("/api/admin/bug-reports/{report_id}", response_model=BugReportOut)
def admin_update_bug_report(
    report_id: str,
    payload: AdminBugReportUpdateIn,
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    report = db.get(BugReport, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Bug report not found")
    if payload.status is not None:
        report.status = payload.status
    if payload.admin_note is not None:
        report.admin_note = payload.admin_note.strip()
    report.updated_at = utcnow()
    db.commit()
    db.refresh(report)
    return BugReportOut.model_validate(report, from_attributes=True)


@router.delete("/api/admin/bug-reports/{report_id}")
def admin_delete_bug_report(
    report_id: str,
    _admin: Profile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    report = db.get(BugReport, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Bug report not found")
    db.delete(report)
    db.commit()
    return {"deleted": True, "id": report_id}
