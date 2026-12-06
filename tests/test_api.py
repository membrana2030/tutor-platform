from datetime import datetime, timedelta


def _iso(days=1):
    return (datetime.now() + timedelta(days=days)).replace(microsecond=0).isoformat()


# ---------------------------------------------------------------- auth
def test_register_gives_tutor_an_invite_code(tutor):
    _, user = tutor
    assert user["role"] == "tutor"
    assert user["invite_code"]


def test_duplicate_username_is_rejected(client, tutor):
    r = client.post("/api/register", json={
        "username": "tutor", "email": "other@example.com", "password": "x12345",
        "full_name": "Other", "role": "tutor",
    })
    assert r.status_code == 400


def test_wrong_password_is_rejected(client, tutor):
    r = client.post("/api/login", json={"username": "tutor", "password": "wrong"})
    assert r.status_code == 401


def test_protected_endpoint_requires_token(client):
    assert client.get("/api/me").status_code in (401, 403)


def test_me_returns_current_user(client, tutor):
    headers, user = tutor
    r = client.get("/api/me", headers=headers)
    assert r.status_code == 200
    assert r.json()["username"] == user["username"]


# ---------------------------------------------------------------- linking
def test_student_links_with_invite_code(client, linked):
    (t_headers, _), (_, s_user) = linked
    students = client.get("/api/my-students", headers=t_headers).json()
    assert s_user["id"] in [s["id"] for s in students["students"]]


def test_invalid_invite_code(client, student):
    headers, _ = student
    r = client.post("/api/link-to-tutor", params={"invite_code": "nope"}, headers=headers)
    assert r.status_code == 404


# ---------------------------------------------------------------- lessons
def test_tutor_creates_lesson_student_sees_it(client, linked):
    (t_headers, _), (s_headers, s_user) = linked
    r = client.post("/api/lessons", headers=t_headers, json={
        "title": "Algebra", "scheduled_at": _iso(), "student_id": s_user["id"],
    })
    assert r.status_code == 200, r.text
    lessons = client.get("/api/lessons", headers=s_headers).json()["lessons"]
    assert [l["title"] for l in lessons] == ["Algebra"]
    # Both sides' names are included so the schedule can show who the lesson is with.
    assert lessons[0]["student"]["full_name"] == s_user["full_name"]
    assert lessons[0]["tutor"]["full_name"] == "Tutor"


def test_recurring_lessons_create_one_per_week(client, linked):
    (t_headers, _), (_, s_user) = linked
    client.post("/api/lessons", headers=t_headers, json={
        "title": "Weekly", "scheduled_at": _iso(), "student_id": s_user["id"],
        "is_recurring": True, "weeks_ahead": 4,
    })
    lessons = client.get("/api/lessons", headers=t_headers).json()["lessons"]
    assert len(lessons) == 4
    assert len({l["recurring_group_id"] for l in lessons}) == 1


def test_student_cannot_create_lesson(client, linked):
    _, (s_headers, s_user) = linked
    r = client.post("/api/lessons", headers=s_headers, json={
        "title": "Hack", "scheduled_at": _iso(), "student_id": s_user["id"],
    })
    assert r.status_code == 403


def test_completing_lesson_uses_prepaid_balance(client, linked):
    (t_headers, _), (_, s_user) = linked
    sid = s_user["id"]
    assert client.post(f"/api/students/{sid}/balance/adjust", headers=t_headers,
                       json={"delta": 8}).json()["balance"] == 8
    lesson = client.post("/api/lessons", headers=t_headers, json={
        "title": "Paid", "scheduled_at": _iso(), "student_id": sid,
    }).json()
    r = client.patch(f"/api/lessons/{lesson['id']}/complete", headers=t_headers)
    assert r.status_code == 200
    assert r.json()["balance"] == 7


# ---------------------------------------------------------------- homework
def test_homework_submit_and_grade(client, linked):
    (t_headers, _), (s_headers, s_user) = linked
    hw = client.post("/api/homework", headers=t_headers, json={
        "title": "Ex. 1", "description": "Solve 1-10", "due_date": _iso(7),
        "student_ids": [s_user["id"]],
    }).json()

    sub = client.post(f"/api/homework/{hw['id']}/submit", headers=s_headers,
                      json={"content": "answers"})
    assert sub.status_code == 200, sub.text

    graded = client.post(f"/api/submissions/{sub.json()['id']}/grade", headers=t_headers,
                         json={"grade": "A", "feedback": "Well done"})
    assert graded.json()["grade"] == "A"

    # A graded submission is final.
    again = client.post(f"/api/homework/{hw['id']}/submit", headers=s_headers,
                        json={"content": "new answers"})
    assert again.status_code == 400


def test_student_cannot_submit_unassigned_homework(client, linked, ):
    (t_headers, _), (s_headers, _) = linked
    hw = client.post("/api/homework", headers=t_headers, json={
        "title": "Other", "description": "-", "due_date": _iso(7), "student_ids": [],
    }).json()
    r = client.post(f"/api/homework/{hw['id']}/submit", headers=s_headers, json={"content": "x"})
    assert r.status_code == 404


# ---------------------------------------------------------------- pages
def test_html_pages_render(client):
    for path in ["/", "/login", "/register", "/dashboard"]:
        assert client.get(path).status_code == 200, path
