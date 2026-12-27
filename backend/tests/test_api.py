from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402


def test_full_platform_flow():
    with TestClient(app) as client:
        # 1. Health & Auth Config
        r = client.get("/api/health")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"

        cfg = client.get("/api/auth/config-status")
        assert cfg.status_code == 200
        assert cfg.json()["dev_auth_enabled"] is True

        # 2. Student & Admin dev login
        stu_res = client.post(
            "/api/auth/dev-login",
            json={"email": "pytest_student@sslc.local", "full_name": "Test Student", "role": "student"},
        )
        assert stu_res.status_code == 200
        stu_token = stu_res.json()["access_token"]
        stu_headers = {"Authorization": f"Bearer {stu_token}"}

        adm_res = client.post(
            "/api/auth/dev-login",
            json={"email": "pytest_admin@sslc.local", "full_name": "Test Admin", "role": "admin"},
        )
        assert adm_res.status_code == 200
        adm_token = adm_res.json()["access_token"]
        adm_headers = {"Authorization": f"Bearer {adm_token}"}

        # 3. Verify all 4 subjects & 23 units
        subj_res = client.get("/api/subjects", headers=stu_headers)
        assert subj_res.status_code == 200
        subjects = subj_res.json()
        assert len(subjects) == 4
        total_chapters = sum(len(s["chapters"]) for s in subjects)
        assert total_chapters == 23

        # 4. Verify all 23 chapters and 1/2/4/7-mark filtering
        for unit in range(1, 24):
            c_res = client.get(f"/api/chapters/{unit}", headers=stu_headers)
            assert c_res.status_code == 200
            q_res = client.get(f"/api/chapters/{unit}/questions", headers=stu_headers)
            assert q_res.status_code == 200
            assert len(q_res.json()) > 0
        for m in (1, 2, 4, 7):
            m_res = client.get(f"/api/chapters/1/questions?marks={m}", headers=stu_headers)
            assert m_res.status_code == 200

        # 4b. Google auth endpoint validates missing/invalid tokens cleanly
        g_empty = client.post("/api/auth/google", json={})
        assert g_empty.status_code in (400, 401)

        # 5. Global Search
        sr = client.get("/api/search?q=Newton", headers=stu_headers)
        assert sr.status_code == 200
        assert len(sr.json()["questions"]) > 0

        # 6. Bookmark & Progress toggle
        q_first = client.get("/api/chapters/5/questions", headers=stu_headers).json()[0]
        qid = q_first["id"]
        assert client.post(f"/api/bookmarks/{qid}", headers=stu_headers).status_code == 200
        assert any(b["id"] == qid for b in client.get("/api/bookmarks", headers=stu_headers).json())
        assert client.post(
            f"/api/progress/{qid}",
            json={"is_completed": True},
            headers=stu_headers,
        ).status_code == 200

        dash = client.get("/api/dashboard", headers=stu_headers).json()
        assert dash["total_chapters"] == 23
        assert dash["completed_questions"] >= 1

        # 7. Online Examination Security (no answers exposed during active exam)
        ex_res = client.post(
            "/api/exams",
            json={
                "mode": "exam",
                "scope_type": "syllabus",
                "mark_categories": [1],
                "question_count": 5,
                "duration_minutes": 15,
            },
            headers=stu_headers,
        )
        assert ex_res.status_code == 201
        attempt = ex_res.json()
        attempt_id = attempt["attempt_id"]
        assert len(attempt["questions"]) == 5
        for eq in attempt["questions"]:
            assert "answer" not in eq
            assert "correct_option" not in eq
            assert "answer_text" not in eq

        # Result endpoint must be blocked while in_progress
        blocked = client.get(f"/api/exams/{attempt_id}/result", headers=stu_headers)
        assert blocked.status_code == 403

        # Save an answer & submit
        first_eq = attempt["questions"][0]
        save_res = client.post(
            f"/api/exams/{attempt_id}/answer",
            json={"question_id": first_eq["question_id"], "selected_option": "a"},
            headers=stu_headers,
        )
        assert save_res.status_code == 200

        sub_res = client.post(f"/api/exams/{attempt_id}/submit", headers=stu_headers)
        assert sub_res.status_code == 200
        result_data = sub_res.json()
        assert result_data["total_questions"] == 5
        assert len(result_data["review_items"]) == 5

        # 8. RBAC: Student cannot access Admin, Admin can
        assert client.get("/api/admin/analytics", headers=stu_headers).status_code == 403
        adm_an = client.get("/api/admin/analytics", headers=adm_headers)
        assert adm_an.status_code == 200
        assert adm_an.json()["total_chapters"] == 23
        assert adm_an.json()["total_questions"] > 2000

        csv_res = client.get("/api/admin/results/export.csv", headers=adm_headers)
        assert csv_res.status_code == 200
        assert "Student Name" in csv_res.text

        # 9. Concurrency & Cache Stress Check (60 parallel requests across endpoints)
        def hit_endpoint(i: int):
            unit = (i % 23) + 1
            r1 = client.get("/api/subjects", headers=stu_headers)
            r2 = client.get(f"/api/chapters/{unit}/questions", headers=stu_headers)
            return r1.status_code, r2.status_code

        with ThreadPoolExecutor(max_workers=20) as pool:
            statuses = list(pool.map(hit_endpoint, range(30)))
        assert all(s1 == 200 and s2 == 200 for s1, s2 in statuses)
