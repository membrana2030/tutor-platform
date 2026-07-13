"""Idempotent seed script: creates test users and sample data.

Run:  ../venv/bin/python seed.py  (from the backend/ directory)

Test accounts:
  tutor   / tutor123    (репетитор, invite-код выводится при запуске)
  student / student123  (ученик, уже привязан к репетитору)
"""
from datetime import datetime, timedelta

import auth
import crud
import database
import models
import schemas

database.Base.metadata.create_all(bind=database.engine)
database.migrate_schema()


def get_or_create_user(db, username, password, full_name, role):
    user = crud.get_user_by_username(db, username)
    if user:
        print(f"  exists: {username} ({role})")
        return user
    email = f"{username}@example.com"
    if crud.get_user_by_email(db, email):
        email = f"{username}.seed@example.com"
    user = crud.create_user(db, schemas.UserCreate(
        username=username,
        email=email,
        password=password,
        full_name=full_name,
        role=role,
    ))
    print(f"  created: {username} / {password} ({role})")
    return user


def main():
    db = database.SessionLocal()
    try:
        print("Seeding test users...")
        tutor = get_or_create_user(db, "tutor", "tutor123", "Тест Репетитор", "tutor")
        student = get_or_create_user(db, "student", "student123", "Тест Ученик", "student")

        if not crud.are_linked(db, tutor.id, student.id):
            crud.link_student_to_tutor(db, tutor_id=tutor.id, student_id=student.id)
            crud.adjust_balance(db, tutor.id, student.id, 8)
            print("  linked student to tutor, balance set to 8 lessons")
        if not crud.get_rate(db, tutor.id, student.id):
            crud.set_rate(db, tutor.id, student.id, 1500)
            print("  lesson rate set to 1500")

        has_lessons = crud.get_tutor_lessons(db, tutor_id=tutor.id)
        if not has_lessons:
            crud.create_lesson(db, schemas.LessonCreate(
                title="Математика: квадратные уравнения",
                description="Разбор дискриминанта",
                scheduled_at=datetime.now() + timedelta(days=2, hours=3),
                duration_minutes=60,
                student_id=student.id,
            ), tutor_id=tutor.id)
            completed = crud.create_lesson(db, schemas.LessonCreate(
                title="Математика: вводный урок",
                description="Знакомство и план занятий",
                scheduled_at=datetime.now() - timedelta(days=5),
                duration_minutes=60,
                student_id=student.id,
            ), tutor_id=tutor.id)
            crud.complete_lesson(db, completed.id, tutor.id)
            print("  created sample lessons (1 upcoming, 1 completed)")

        if not crud.get_tutor_homework(db, tutor_id=tutor.id):
            hw = crud.create_homework(db, schemas.HomeworkCreate(
                title="Решить уравнения №1-10",
                description="Учебник, стр. 42. Полные решения, не только ответы.",
                due_date=datetime.now() + timedelta(days=7),
                student_ids=[student.id],
            ), tutor_id=tutor.id)
            crud.upsert_submission(db, hw.id, student.id, "Решил 1-8, в 9 и 10 не понял дискриминант.")
            print("  created sample homework with a submission")

        if not crud.get_student_goals(db, student_id=student.id):
            crud.create_goal(db, schemas.GoalCreate(
                title="Освоить квадратные уравнения",
                description="Уверенно решать любые квадратные уравнения",
                target_date=datetime.now() + timedelta(days=30),
                student_id=student.id,
            ), tutor_id=tutor.id)
            print("  created sample goal")

        print(f"\nDone. Tutor invite code: {tutor.invite_code}")
        print("Login: tutor/tutor123 or student/student123 at http://localhost:8000/login")
    finally:
        db.close()


if __name__ == "__main__":
    main()
