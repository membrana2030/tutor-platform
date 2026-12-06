# Tutor Platform

[![CI](https://github.com/membrana2030/tutor-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/membrana2030/tutor-platform/actions/workflows/ci.yml)

> A multi-tenant web platform for private tutors and their students: scheduling, homework, chat, prepaid lessons and progress analytics.

I built it for my own math tutoring. One tutor account manages many students; each student links to a tutor with an invite code and sees only their own data.

| Dashboard | Schedule |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.jpg) | ![Schedule](docs/screenshots/schedule.jpg) |

*The UI is in Russian because my students are Russian-speaking.*

## Quick start

```bash
docker compose up --build
# → http://localhost:8000
```

Or without Docker:

```bash
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cd backend
python seed.py      # optional demo data: tutor/tutor123, student/student123
python main.py      # → http://localhost:8000, API docs at /docs
```

## Features

| Area | What it does |
|---|---|
| **Accounts** | Tutor and student roles, JWT auth, bcrypt passwords (legacy SHA-256 hashes upgraded on login) |
| **Linking** | Tutor gets an invite code; students join with it, many-to-many tutor ↔ student |
| **Schedule** | One-off and weekly recurring lessons, complete / missed / cancel, iCal feed for Google or Apple Calendar |
| **Homework** | Assign to several students, file attachments, submissions, grading with feedback (graded work is final) |
| **Payments** | Prepaid lesson balance per student, per-student rate, earnings; completing a lesson spends one prepaid lesson |
| **Chat** | Real-time messaging over WebSocket with unread counters |
| **Goals & notes** | Learning goals per student, private tutor notes |
| **Analytics** | Lessons, homework and earnings charts (Chart.js) |
| **Whiteboard** | Persistent shared board link per tutor–student pair |

## Stack

| Layer | Tech |
|---|---|
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Pydantic |
| Database | SQLite (any SQLAlchemy URL via `DATABASE_URL`) |
| Frontend | Server-rendered Jinja2 templates, vanilla JavaScript, Chart.js |
| Real time | WebSocket chat |
| Tests | pytest + FastAPI TestClient (isolated database per run) |
| CI | GitHub Actions: ruff lint, tests, Docker build and smoke test |

## Project layout

```
backend/
  main.py        app setup, HTML routes
  api.py         REST API (/api/*)
  ws_chat.py     WebSocket chat
  models.py      SQLAlchemy models
  schemas.py     Pydantic request/response schemas
  crud.py        database operations
  auth.py        JWT and password hashing
  database.py    engine, session, additive schema migration
  seed.py        idempotent demo data
frontend/
  templates/     Jinja2 pages
  static/        JS and CSS
tests/           API tests
```

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `SECRET_KEY` | dev-only value | JWT signing key; set it in production |
| `DATABASE_URL` | `sqlite:///./tutor_platform.db` | SQLAlchemy database URL |

Copy `.env.example` to `.env` to set them locally.

## Tests

```bash
pip install -r requirements-dev.txt
pytest          # auth, linking, lessons, recurring lessons, balance, homework flow, permissions
ruff check backend tests
```

## Design notes

- **Additive schema migration.** `create_all()` never alters existing tables, so `database.migrate_schema()` adds columns that exist in the models but not in the database. It keeps an SQLite deployment upgradeable without a migration framework; a larger deployment would switch to Alembic.
- **Permissions in the API, not the UI.** Every endpoint checks role and ownership (a student cannot create lessons or submit homework that is not assigned to them); tests cover these rules.
- **iCal via token link.** The calendar feed takes the token as a query parameter, so it can be pasted into a calendar app as a plain URL.

## API

Interactive docs at `/docs` when the server is running. Request examples (in Russian): [docs/api-examples.ru.md](docs/api-examples.ru.md).

## Status and roadmap

Working v1, developed as a personal project. Known gaps, roughly in priority order:

- [ ] Edit existing lessons and goals (create and delete work; edit is not implemented)
- [ ] Filter homework by status
- [ ] Password reset and email notifications
- [ ] Restrict CORS origins for production (currently `*`)
- [ ] Alembic migrations and PostgreSQL for multi-instance deployment
- [ ] English UI (i18n)

## License

MIT
