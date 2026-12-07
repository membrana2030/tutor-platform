# API walkthrough

Full interactive reference: `/docs` (Swagger UI) while the server is running. This page shows the main flow
with `curl`: a tutor signs up, a student links to them with an invite code, and the tutor schedules a lesson.

## 1. Tutor signs up

```bash
curl -X POST http://localhost:8000/api/register \
  -H "Content-Type: application/json" \
  -d '{"username": "tutor1", "email": "tutor@example.com", "password": "pass1234",
       "full_name": "Jane Tutor", "role": "tutor"}'
```

```json
{
  "id": 1,
  "username": "tutor1",
  "full_name": "Jane Tutor",
  "role": "tutor",
  "invite_code": "09TQHGDQ",
  "created_at": "2026-06-08T21:15:38"
}
```

Tutors get an 8-character invite code (A-Z, 0-9) generated at sign-up. Students get `null`.

## 2. Log in

```bash
curl -X POST http://localhost:8000/api/login \
  -H "Content-Type: application/json" \
  -d '{"username": "tutor1", "password": "pass1234"}'
```

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer",
  "user": {"id": 1, "username": "tutor1", "role": "tutor", "invite_code": "09TQHGDQ"}
}
```

Every protected endpoint expects `Authorization: Bearer <token>`. Tokens expire after 7 days.

## 3. Student signs up and links to the tutor

```bash
curl -X POST http://localhost:8000/api/register \
  -H "Content-Type: application/json" \
  -d '{"username": "student1", "email": "student@example.com", "password": "pass1234",
       "full_name": "Sam Student", "role": "student"}'

TOKEN=$(curl -s -X POST http://localhost:8000/api/login \
  -H "Content-Type: application/json" \
  -d '{"username": "student1", "password": "pass1234"}' \
  | python3 -c "import sys, json; print(json.load(sys.stdin)['access_token'])")

curl -X POST "http://localhost:8000/api/link-to-tutor?invite_code=09TQHGDQ" \
  -H "Authorization: Bearer $TOKEN"
```

```json
{"message": "Successfully linked to tutor", "tutor": {"id": 1, "full_name": "Jane Tutor", "username": "tutor1"}}
```

A student can link to several tutors.

## 4. Tutor lists students and schedules a lesson

```bash
TOKEN=$(curl -s -X POST http://localhost:8000/api/login \
  -H "Content-Type: application/json" \
  -d '{"username": "tutor1", "password": "pass1234"}' \
  | python3 -c "import sys, json; print(json.load(sys.stdin)['access_token'])")

curl http://localhost:8000/api/my-students -H "Authorization: Bearer $TOKEN"

curl -X POST http://localhost:8000/api/lessons \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"student_id": 2, "title": "Math: derivatives", "description": "Basics of derivatives",
       "scheduled_at": "2026-06-10T15:00:00", "duration_minutes": 60}'
```

## Access rules

- A tutor sees only their own students; a student sees only their own tutors.
- Lessons, homework and goals are scoped to the tutor-student pair and checked on every request.
- Only tutors create lessons, homework and goals; only the assigned student can submit homework.
- Passwords are hashed with bcrypt.
