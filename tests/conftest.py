import os
import sys
import tempfile
from pathlib import Path

import pytest

# Isolated database per test session; must be set before the app modules are imported.
_tmp = tempfile.mkdtemp(prefix="tutor-tests-")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp) / 'test.db'}"
os.environ.setdefault("SECRET_KEY", "test-secret")

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from fastapi.testclient import TestClient  # noqa: E402

import database  # noqa: E402
import main  # noqa: E402


@pytest.fixture()
def client():
    database.Base.metadata.drop_all(bind=database.engine)
    database.Base.metadata.create_all(bind=database.engine)
    with TestClient(main.app) as c:
        yield c


def _register_and_login(client, username, role):
    r = client.post("/api/register", json={
        "username": username,
        "email": f"{username}@example.com",
        "password": "secret123",
        "full_name": username.title(),
        "role": role,
    })
    assert r.status_code == 200, r.text
    r = client.post("/api/login", json={"username": username, "password": "secret123"})
    assert r.status_code == 200, r.text
    body = r.json()
    return {"Authorization": f"Bearer {body['access_token']}"}, body["user"]


@pytest.fixture()
def tutor(client):
    return _register_and_login(client, "tutor", "tutor")


@pytest.fixture()
def student(client):
    return _register_and_login(client, "student", "student")


@pytest.fixture()
def linked(client, tutor, student):
    """Tutor and student linked through the tutor's invite code."""
    t_headers, t_user = tutor
    s_headers, s_user = student
    r = client.post("/api/link-to-tutor", params={"invite_code": t_user["invite_code"]}, headers=s_headers)
    assert r.status_code == 200, r.text
    return tutor, student
