from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys
import uuid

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


def test_student_onboarding_and_schools_flow():
    uid = uuid.uuid4().hex[:8]
    with TestClient(app) as client:
        # 1. Fresh student login -> needs_onboarding is True
        stu_res = client.post(
            "/api/auth/dev-login",
            json={"email": f"onboard_student_{uid}@sslc.local", "full_name": "Kavya S", "role": "student"},
        )
        assert stu_res.status_code == 200
        stu_profile = stu_res.json()["profile"]
        assert stu_profile["needs_onboarding"] is True
        assert stu_profile["onboarding_completed"] is False
        stu_headers = {"Authorization": f"Bearer {stu_res.json()['access_token']}"}

        adm_res = client.post(
            "/api/auth/dev-login",
            json={"email": "onboard_admin@sslc.local", "full_name": "Admin User", "role": "admin"},
        )
        assert adm_res.status_code == 200
        assert adm_res.json()["profile"]["needs_onboarding"] is False
        adm_headers = {"Authorization": f"Bearer {adm_res.json()['access_token']}"}

        # 2. Recommended Sathyamangalam schools are seeded, TN State Board & Class 10
        schools_res = client.get("/api/schools", headers=stu_headers)
        assert schools_res.status_code == 200
        schools = schools_res.json()
        assert len(schools) >= 12
        names = {s["school_name"] for s in schools}
        for expected in (
            "Government Boys Higher Secondary School",
            "Little Flower Matriculation Higher Secondary School",
            "St. John De Britto Girls High School",
            "Sri Ragavendra Higher Secondary School",
            "St. Joseph's Matriculation Higher Secondary School",
            "Saru Matriculation Higher Secondary School",
            "St. James Matric Hr Sec School",
            "The NEST School",
            "SR Nachimuthu Gounder Matriculation School",
            "Government Girls Model Higher Secondary School",
            "Government Model Higher Secondary School",
            "Bannari Amman Vidya Niketan",
        ):
            assert expected in names
        assert all(s["is_recommended"] and s["offers_class_10"] and "State Board" in s["education_board"] for s in schools)

        # Partial case-insensitive search
        search_res = client.get("/api/schools?q=ragavendra", headers=stu_headers)
        assert search_res.status_code == 200
        assert any("Ragavendra" in s["school_name"] for s in search_res.json())

        # 3. CBSE / ICSE school cannot be marked Recommended by admin
        cbse_create = client.post(
            "/api/admin/schools",
            json={
                "school_name": "Test CBSE Public School",
                "location": "Sathyamangalam, Erode",
                "district": "Erode",
                "education_board": "CBSE",
                "classes_offered": "Classes 1 to 12",
                "offers_class_10": True,
                "management_type": "Private",
                "verification_status": "verified",
                "recommendation_status": "recommended",
            },
            headers=adm_headers,
        )
        assert cbse_create.status_code == 400

        cbse_excluded = client.post(
            "/api/admin/schools",
            json={
                "school_name": "Test CBSE Excluded School",
                "location": "Sathyamangalam, Erode",
                "district": "Erode",
                "education_board": "CBSE",
                "classes_offered": "Classes 1 to 12",
                "offers_class_10": True,
                "management_type": "Private",
                "verification_status": "rejected",
                "recommendation_status": "excluded",
            },
            headers=adm_headers,
        )
        assert cbse_excluded.status_code == 201
        assert cbse_excluded.json()["is_recommended"] is False
        # Excluded CBSE school does not appear in student school directory
        assert all("CBSE Excluded" not in s["school_name"] for s in client.get("/api/schools", headers=stu_headers).json())

        # 4. Student "Can't find your school?" request stays pending until admin approves
        req_res = client.post(
            "/api/schools/request",
            json={
                "school_name": "Government High School Bhavanisagar",
                "location": "Bhavanisagar, Erode, Tamil Nadu",
                "district": "Erode",
                "management_type": "Government",
            },
            headers=stu_headers,
        )
        assert req_res.status_code == 201
        req_school = req_res.json()["school"]
        assert req_school["verification_status"] == "pending"
        assert req_school["is_recommended"] is False

        # Duplicate request is prevented
        dup_res = client.post(
            "/api/schools/request",
            json={
                "school_name": "Government High School Bhavanisagar",
                "location": "Bhavanisagar, Erode, Tamil Nadu",
                "district": "Erode",
                "management_type": "Government",
            },
            headers=stu_headers,
        )
        assert dup_res.status_code == 201
        assert dup_res.json()["created"] is False

        # Admin verifies and approves the requested school
        verify_res = client.patch(
            f"/api/admin/schools/{req_school['id']}",
            json={"verification_status": "verified", "recommendation_status": "recommended"},
            headers=adm_headers,
        )
        assert verify_res.status_code == 200
        assert verify_res.json()["is_recommended"] is True

        # 5. Admin-configurable Departments
        depts = client.get("/api/departments", headers=stu_headers).json()
        assert {d["name"] for d in depts} >= {"Science", "Computer Science", "Commerce", "Arts", "Other"}
        adm_dept = client.post(
            "/api/admin/departments",
            json={"name": f"Bio-Maths-{uid}", "school_level": "Higher Secondary"},
            headers=adm_headers,
        )
        assert adm_dept.status_code == 201
        bio_dept_id = adm_dept.json()["id"]

        # 6. Mobile OTP verification & Onboarding completion
        otp_send = client.post(
            "/api/onboarding/mobile/send-code",
            json={"mobile_number": "9876543210"},
            headers=stu_headers,
        )
        assert otp_send.status_code == 200
        otp_data = otp_send.json()
        otp_ver = client.post(
            "/api/onboarding/mobile/verify-code",
            json={
                "mobile_number": "9876543210",
                "challenge_token": otp_data["challenge_token"],
                "code": otp_data["preview_code"],
            },
            headers=stu_headers,
        )
        assert otp_ver.status_code == 200
        assert otp_ver.json()["verified"] is True

        target_school_id = schools[0]["id"]
        done_res = client.post(
            "/api/onboarding/complete",
            json={
                "full_name": "Kavya Sundaram",
                "date_of_birth": "2011-05-14",
                "gender": "Female",
                "mobile_number": "9876543210",
                "city_location": "Sathyamangalam, Erode",
                "school_id": target_school_id,
                "department": "Science",
                "medium_of_study": "English",
            },
            headers=stu_headers,
        )
        assert done_res.status_code == 200
        done_profile = done_res.json()
        assert done_profile["onboarding_completed"] is True
        assert done_profile["needs_onboarding"] is False
        assert done_profile["mobile_verified"] is True
        assert done_profile["school_id"] == target_school_id
        assert done_profile["school_name"] == schools[0]["school_name"]
        assert done_profile["medium_of_study"] == "English"

        # 7. Profile Settings edit persists updated personal & academic info
        upd_res = client.patch(
            "/api/auth/profile",
            json={
                "city_location": "Gobichettipalayam, Erode",
                "medium_of_study": "Tamil",
                "department": "Computer Science",
            },
            headers=stu_headers,
        )
        assert upd_res.status_code == 200
        assert upd_res.json()["city_location"] == "Gobichettipalayam, Erode"
        assert upd_res.json()["medium_of_study"] == "Tamil"
        assert upd_res.json()["department"] == "Computer Science"

        # Cleanup test records created by this test so DB stays tidy
        client.delete(f"/api/admin/schools/{cbse_excluded.json()['id']}", headers=adm_headers)
        client.delete(f"/api/admin/schools/{req_school['id']}", headers=adm_headers)
        client.delete(f"/api/admin/departments/{bio_dept_id}", headers=adm_headers)


def test_bugdrop_report_flow():
    import json

    with TestClient(app) as client:
        stu_res = client.post(
            "/api/auth/dev-login",
            json={"email": "bugdrop_student@sslc.local", "full_name": "Bug Tester", "role": "student"},
        )
        assert stu_res.status_code == 200
        stu_headers = {"Authorization": f"Bearer {stu_res.json()['access_token']}"}

        adm_res = client.post(
            "/api/auth/dev-login",
            json={"email": "bugdrop_admin@sslc.local", "full_name": "Bug Admin", "role": "admin"},
        )
        assert adm_res.status_code == 200
        adm_headers = {"Authorization": f"Bearer {adm_res.json()['access_token']}"}

        # 1. Multipart BugDrop submission matching @bugdrop-js/core client
        payload = {
            "projectKey": "sslc-science-2027",
            "title": "Unit 5 diagram zoom cut off",
            "description": "Diagram overflows on mobile viewport.",
            "category": "ui",
            "severity": "medium",
            "reporter": {"name": "Bug Tester", "email": "bugdrop_student@sslc.local"},
            "environment": {"url": "http://localhost:5173/unit/5", "userAgent": "pytest", "viewport": {"width": 390, "height": 844}},
            "consoleErrors": [{"level": "error", "message": "Sample console error"}],
            "networkErrors": [],
            "breadcrumbs": [{"type": "navigation", "message": "/unit/5"}],
            "metadata": {"role": "student"},
        }
        rep_res = client.post(
            "/api/bugdrop/v1/reports",
            data={"payload": json.dumps(payload)},
            files={"screenshots": ("shot.webp", b"fake-webp-bytes", "image/webp")},
            headers=stu_headers,
        )
        assert rep_res.status_code == 201
        rep_data = rep_res.json()
        assert rep_data["status"] == "created"
        assert rep_data["id"].startswith("bd-")

        # 2. Student cannot access admin bug-reports list
        assert client.get("/api/admin/bug-reports", headers=stu_headers).status_code == 403

        # 3. Admin views, updates status, and cleans up report
        list_res = client.get("/api/admin/bug-reports", headers=adm_headers)
        assert list_res.status_code == 200
        matching = [r for r in list_res.json() if r["reference_code"] == rep_data["id"]]
        assert len(matching) == 1
        report_id = matching[0]["id"]
        assert len(matching[0]["screenshots_json"]) == 1
        assert matching[0]["console_errors_json"][0]["message"] == "Sample console error"

        upd_res = client.patch(
            f"/api/admin/bug-reports/{report_id}",
            json={"status": "resolved", "admin_note": "Fixed CSS max-width"},
            headers=adm_headers,
        )
        assert upd_res.status_code == 200
        assert upd_res.json()["status"] == "resolved"

        del_res = client.delete(f"/api/admin/bug-reports/{report_id}", headers=adm_headers)
        assert del_res.status_code == 200


