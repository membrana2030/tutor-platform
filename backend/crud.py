from sqlalchemy.orm import Session
from sqlalchemy import and_, or_
import models
import schemas
import auth
import uuid
from datetime import timedelta

# User CRUD
def get_user_by_username(db: Session, username: str):
    return db.query(models.User).filter(models.User.username == username).first()

def get_user_by_email(db: Session, email: str):
    return db.query(models.User).filter(models.User.email == email).first()

def get_user_by_invite_code(db: Session, invite_code: str):
    return db.query(models.User).filter(
        and_(models.User.invite_code == invite_code, models.User.role == "tutor")
    ).first()

def create_user(db: Session, user: schemas.UserCreate):
    hashed_password = auth.get_password_hash(user.password)
    invite_code = auth.generate_invite_code() if user.role == "tutor" else None

    db_user = models.User(
        username=user.username,
        email=user.email,
        password_hash=hashed_password,
        full_name=user.full_name,
        role=user.role,
        invite_code=invite_code
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user

def authenticate_user(db: Session, username: str, password: str):
    user = get_user_by_username(db, username)
    if not user:
        return False
    if not auth.verify_password(password, user.password_hash):
        return False
    # Transparently upgrade legacy SHA256 hashes to bcrypt
    if auth.is_legacy_hash(user.password_hash):
        user.password_hash = auth.get_password_hash(password)
        db.commit()
        db.refresh(user)
    return user

def link_student_to_tutor(db: Session, tutor_id: int, student_id: int):
    """Link student to tutor"""
    tutor = db.query(models.User).filter(models.User.id == tutor_id).first()
    student = db.query(models.User).filter(models.User.id == student_id).first()

    if tutor and student and tutor.role == "tutor" and student.role == "student":
        tutor.students.append(student)
        db.commit()
        return True
    return False

def get_tutor_students(db: Session, tutor_id: int):
    """Get all students for a tutor"""
    tutor = db.query(models.User).filter(models.User.id == tutor_id).first()
    if tutor and tutor.role == "tutor":
        return tutor.students
    return []

def get_student_tutors(db: Session, student_id: int):
    """Get all tutors for a student"""
    student = db.query(models.User).filter(models.User.id == student_id).first()
    if student and student.role == "student":
        return student.tutors
    return []

# Lesson CRUD
def create_lesson(db: Session, lesson: schemas.LessonCreate, tutor_id: int):
    if lesson.is_recurring:
        # Create recurring lessons
        return create_recurring_lessons(db, lesson, tutor_id)
    else:
        # Create single lesson
        db_lesson = models.Lesson(
            tutor_id=tutor_id,
            student_id=lesson.student_id,
            title=lesson.title,
            description=lesson.description,
            scheduled_at=lesson.scheduled_at,
            duration_minutes=lesson.duration_minutes,
            is_recurring=False
        )
        db.add(db_lesson)
        db.commit()
        db.refresh(db_lesson)
        return db_lesson

def create_recurring_lessons(db: Session, lesson: schemas.LessonCreate, tutor_id: int):
    """Create recurring weekly lessons"""
    group_id = str(uuid.uuid4())
    day_of_week = lesson.scheduled_at.weekday()
    created_lessons = []

    for week in range(lesson.weeks_ahead):
        scheduled_time = lesson.scheduled_at + timedelta(weeks=week)
        db_lesson = models.Lesson(
            tutor_id=tutor_id,
            student_id=lesson.student_id,
            title=lesson.title,
            description=lesson.description,
            scheduled_at=scheduled_time,
            duration_minutes=lesson.duration_minutes,
            is_recurring=True,
            recurring_group_id=group_id,
            day_of_week=day_of_week
        )
        db.add(db_lesson)
        created_lessons.append(db_lesson)

    db.commit()
    return created_lessons[0] if created_lessons else None

def delete_recurring_lessons(db: Session, recurring_group_id: str):
    """Delete all lessons in a recurring group"""
    db.query(models.Lesson).filter(
        models.Lesson.recurring_group_id == recurring_group_id,
        models.Lesson.status == "scheduled"
    ).delete()
    db.commit()

def cancel_lesson(db: Session, lesson_id: int, tutor_id: int):
    """Cancel a single lesson (only by its tutor)"""
    lesson = db.query(models.Lesson).filter(
        and_(models.Lesson.id == lesson_id, models.Lesson.tutor_id == tutor_id)
    ).first()
    if lesson:
        lesson.status = "cancelled"
        db.commit()
        return lesson
    return None

def get_tutor_lessons(db: Session, tutor_id: int, skip: int = 0, limit: int = 100):
    return db.query(models.Lesson).filter(models.Lesson.tutor_id == tutor_id).offset(skip).limit(limit).all()

def get_student_lessons(db: Session, student_id: int, skip: int = 0, limit: int = 100):
    return db.query(models.Lesson).filter(models.Lesson.student_id == student_id).offset(skip).limit(limit).all()

# Homework CRUD
def create_homework(db: Session, homework: schemas.HomeworkCreate, tutor_id: int):
    db_homework = models.Homework(
        tutor_id=tutor_id,
        title=homework.title,
        description=homework.description,
        due_date=homework.due_date
    )
    db.add(db_homework)
    db.flush()  # Get the homework ID without committing

    # Assign to students
    for student_id in homework.student_ids:
        student = db.query(models.User).filter(models.User.id == student_id).first()
        if student:
            db_homework.assigned_students.append(student)

    db.commit()
    db.refresh(db_homework)
    return db_homework

def get_tutor_homework(db: Session, tutor_id: int, skip: int = 0, limit: int = 100):
    return db.query(models.Homework).filter(models.Homework.tutor_id == tutor_id).offset(skip).limit(limit).all()

def get_student_homework(db: Session, student_id: int, skip: int = 0, limit: int = 100):
    """Get homework assigned to a specific student"""
    return db.query(models.Homework).join(
        models.homework_assignments
    ).filter(
        models.homework_assignments.c.student_id == student_id
    ).offset(skip).limit(limit).all()

# Goal CRUD
def create_goal(db: Session, goal: schemas.GoalCreate, tutor_id: int):
    db_goal = models.Goal(
        tutor_id=tutor_id,
        student_id=goal.student_id,
        title=goal.title,
        description=goal.description,
        target_date=goal.target_date
    )
    db.add(db_goal)
    db.commit()
    db.refresh(db_goal)
    return db_goal

def get_student_goals(db: Session, student_id: int):
    return db.query(models.Goal).filter(models.Goal.student_id == student_id).all()

def mark_goal_complete(db: Session, goal_id: int):
    """Mark a goal as completed"""
    goal = db.query(models.Goal).filter(models.Goal.id == goal_id).first()
    if goal:
        goal.completed = True
        db.commit()
        db.refresh(goal)
        return goal
    return None

def delete_goal(db: Session, goal_id: int, tutor_id: int):
    """Delete a goal"""
    result = db.query(models.Goal).filter(
        and_(models.Goal.id == goal_id, models.Goal.tutor_id == tutor_id)
    ).delete()
    db.commit()
    return result > 0

def delete_homework(db: Session, homework_id: int, tutor_id: int):
    """Delete homework with all related rows (SQLite has no FK cascade here).
    Returns list of stored attachment filenames to remove from disk, or None
    if the homework was not found."""
    hw = db.query(models.Homework).filter(
        and_(models.Homework.id == homework_id, models.Homework.tutor_id == tutor_id)
    ).first()
    if not hw:
        return None

    submissions = list(hw.submissions)
    submission_ids = [s.id for s in submissions]
    attachments = db.query(models.Attachment).filter(
        or_(
            models.Attachment.homework_id == homework_id,
            models.Attachment.submission_id.in_(submission_ids) if submission_ids else False
        )
    ).all()
    stored_names = [a.stored_name for a in attachments]
    for att in attachments:
        db.delete(att)
    for submission in submissions:
        db.delete(submission)
    hw.assigned_students.clear()  # clears homework_assignments rows
    db.delete(hw)
    db.commit()
    return stored_names

# Message CRUD
def create_message(db: Session, message: schemas.MessageCreate, sender_id: int):
    db_message = models.Message(
        sender_id=sender_id,
        recipient_id=message.recipient_id,
        content=message.content
    )
    db.add(db_message)
    db.commit()
    db.refresh(db_message)
    return db_message

def get_conversation(db: Session, user1_id: int, user2_id: int, skip: int = 0, limit: int = 50):
    """Get messages between two users"""
    # Mark messages as read BEFORE selecting: commit() expires already-loaded
    # objects and they would serialize as empty dicts in the response
    db.query(models.Message).filter(
        and_(
            models.Message.recipient_id == user1_id,
            models.Message.sender_id == user2_id,
            models.Message.read == False
        )
    ).update({models.Message.read: True})
    db.commit()

    return db.query(models.Message).filter(
        and_(
            models.Message.sender_id.in_([user1_id, user2_id]),
            models.Message.recipient_id.in_([user1_id, user2_id])
        )
    ).order_by(models.Message.created_at.desc()).offset(skip).limit(limit).all()

def get_unread_count(db: Session, user_id: int):
    """Get count of unread messages for a user"""
    return db.query(models.Message).filter(
        and_(
            models.Message.recipient_id == user_id,
            models.Message.read == False
        )
    ).count()

def get_unread_by_sender(db: Session, user_id: int):
    """Get unread message counts grouped by sender"""
    from sqlalchemy import func

    result = db.query(
        models.Message.sender_id,
        func.count(models.Message.id).label('count')
    ).filter(
        and_(
            models.Message.recipient_id == user_id,
            models.Message.read == False
        )
    ).group_by(models.Message.sender_id).all()

    return {sender_id: count for sender_id, count in result}

# Submission CRUD
def get_homework(db: Session, homework_id: int):
    return db.query(models.Homework).filter(models.Homework.id == homework_id).first()

def is_assigned_to_homework(db: Session, homework_id: int, student_id: int):
    return db.query(models.homework_assignments).filter(
        and_(
            models.homework_assignments.c.homework_id == homework_id,
            models.homework_assignments.c.student_id == student_id
        )
    ).first() is not None

def upsert_submission(db: Session, homework_id: int, student_id: int, content: str):
    """Create or update a student's submission (resubmit allowed until graded)"""
    submission = db.query(models.HomeworkSubmission).filter(
        and_(
            models.HomeworkSubmission.homework_id == homework_id,
            models.HomeworkSubmission.student_id == student_id
        )
    ).first()
    if submission:
        if submission.grade:
            return None  # already graded, no resubmission
        submission.content = content
        from datetime import datetime
        submission.submitted_at = datetime.utcnow()
    else:
        submission = models.HomeworkSubmission(
            homework_id=homework_id, student_id=student_id, content=content
        )
        db.add(submission)
    db.commit()
    db.refresh(submission)
    return submission

def get_submission(db: Session, submission_id: int):
    return db.query(models.HomeworkSubmission).filter(
        models.HomeworkSubmission.id == submission_id
    ).first()

def get_my_submission(db: Session, homework_id: int, student_id: int):
    return db.query(models.HomeworkSubmission).filter(
        and_(
            models.HomeworkSubmission.homework_id == homework_id,
            models.HomeworkSubmission.student_id == student_id
        )
    ).first()

def get_homework_submissions(db: Session, homework_id: int):
    return db.query(models.HomeworkSubmission).filter(
        models.HomeworkSubmission.homework_id == homework_id
    ).all()

def grade_submission(db: Session, submission_id: int, grade: str, feedback: str = None):
    submission = get_submission(db, submission_id)
    if not submission:
        return None
    submission.grade = grade
    submission.feedback = feedback
    db.commit()
    db.refresh(submission)
    return submission

# Attachment CRUD
def create_attachment(db: Session, uploader_id: int, stored_name: str,
                      original_name: str, content_type: str, size: int,
                      homework_id: int = None, submission_id: int = None):
    attachment = models.Attachment(
        uploader_id=uploader_id,
        homework_id=homework_id,
        submission_id=submission_id,
        stored_name=stored_name,
        original_name=original_name,
        content_type=content_type,
        size=size
    )
    db.add(attachment)
    db.commit()
    db.refresh(attachment)
    return attachment

def get_attachment(db: Session, attachment_id: int):
    return db.query(models.Attachment).filter(models.Attachment.id == attachment_id).first()

def get_homework_attachments(db: Session, homework_id: int):
    return db.query(models.Attachment).filter(
        models.Attachment.homework_id == homework_id
    ).all()

def get_submission_attachments(db: Session, submission_id: int):
    return db.query(models.Attachment).filter(
        models.Attachment.submission_id == submission_id
    ).all()

# Balance (prepaid lessons) CRUD
def are_linked(db: Session, tutor_id: int, student_id: int):
    return db.query(models.tutor_student).filter(
        and_(
            models.tutor_student.c.tutor_id == tutor_id,
            models.tutor_student.c.student_id == student_id
        )
    ).first() is not None

def get_balance(db: Session, tutor_id: int, student_id: int):
    row = db.query(models.tutor_student.c.lessons_paid).filter(
        and_(
            models.tutor_student.c.tutor_id == tutor_id,
            models.tutor_student.c.student_id == student_id
        )
    ).first()
    return (row[0] or 0) if row else None

def adjust_balance(db: Session, tutor_id: int, student_id: int, delta: int):
    """Add/remove prepaid lessons; returns new balance or None if not linked"""
    current = get_balance(db, tutor_id, student_id)
    if current is None:
        return None
    new_balance = current + delta
    db.execute(
        models.tutor_student.update().where(
            and_(
                models.tutor_student.c.tutor_id == tutor_id,
                models.tutor_student.c.student_id == student_id
            )
        ).values(lessons_paid=new_balance)
    )
    db.commit()
    return new_balance

def complete_lesson(db: Session, lesson_id: int, tutor_id: int):
    """Mark lesson as completed and use up one prepaid lesson"""
    lesson = db.query(models.Lesson).filter(
        and_(models.Lesson.id == lesson_id, models.Lesson.tutor_id == tutor_id)
    ).first()
    if not lesson or lesson.status == "completed":
        return None
    lesson.status = "completed"
    lesson.charged = True
    db.commit()
    adjust_balance(db, tutor_id, lesson.student_id, -1)
    db.refresh(lesson)
    return lesson

def miss_lesson(db: Session, lesson_id: int, tutor_id: int, charge: bool):
    """Mark lesson as missed by the student; optionally charge it anyway"""
    lesson = db.query(models.Lesson).filter(
        and_(models.Lesson.id == lesson_id, models.Lesson.tutor_id == tutor_id)
    ).first()
    if not lesson or lesson.status != "scheduled":
        return None
    lesson.status = "missed"
    lesson.charged = charge
    db.commit()
    if charge:
        adjust_balance(db, tutor_id, lesson.student_id, -1)
    db.refresh(lesson)
    return lesson

def hard_delete_lesson(db: Session, lesson_id: int, tutor_id: int):
    """Remove a lesson record entirely"""
    result = db.query(models.Lesson).filter(
        and_(models.Lesson.id == lesson_id, models.Lesson.tutor_id == tutor_id)
    ).delete()
    db.commit()
    return result > 0

# Lesson rate (money) CRUD
def get_rate(db: Session, tutor_id: int, student_id: int):
    row = db.query(models.tutor_student.c.lesson_rate).filter(
        and_(
            models.tutor_student.c.tutor_id == tutor_id,
            models.tutor_student.c.student_id == student_id
        )
    ).first()
    return (row[0] or 0) if row else None

def set_rate(db: Session, tutor_id: int, student_id: int, rate: int):
    if not are_linked(db, tutor_id, student_id):
        return None
    db.execute(
        models.tutor_student.update().where(
            and_(
                models.tutor_student.c.tutor_id == tutor_id,
                models.tutor_student.c.student_id == student_id
            )
        ).values(lesson_rate=rate)
    )
    db.commit()
    return rate

# Shared board CRUD
def _generate_board_link():
    """Excalidraw collab room: 20 hex chars room id + 22 char key"""
    import secrets
    import string
    room = secrets.token_hex(10)
    alphabet = string.ascii_letters + string.digits + "_-"
    key = "".join(secrets.choice(alphabet) for _ in range(22))
    return f"https://excalidraw.com/#room={room},{key}"

def get_board_link(db: Session, tutor_id: int, student_id: int):
    row = db.query(models.tutor_student.c.board_link).filter(
        and_(
            models.tutor_student.c.tutor_id == tutor_id,
            models.tutor_student.c.student_id == student_id
        )
    ).first()
    return row[0] if row else None

def ensure_board_link(db: Session, tutor_id: int, student_id: int, force_new: bool = False):
    """Return the pair's persistent board link, creating it if missing.
    Returns (link, created) or (None, False) if the pair is not linked."""
    if not are_linked(db, tutor_id, student_id):
        return None, False
    link = get_board_link(db, tutor_id, student_id)
    if link and not force_new:
        return link, False
    link = _generate_board_link()
    db.execute(
        models.tutor_student.update().where(
            and_(
                models.tutor_student.c.tutor_id == tutor_id,
                models.tutor_student.c.student_id == student_id
            )
        ).values(board_link=link)
    )
    db.commit()
    return link, True

# Student notes CRUD
def get_note(db: Session, tutor_id: int, student_id: int):
    return db.query(models.StudentNote).filter(
        and_(
            models.StudentNote.tutor_id == tutor_id,
            models.StudentNote.student_id == student_id
        )
    ).first()

def upsert_note(db: Session, tutor_id: int, student_id: int, content: str):
    note = get_note(db, tutor_id, student_id)
    if note:
        note.content = content
    else:
        note = models.StudentNote(tutor_id=tutor_id, student_id=student_id, content=content)
        db.add(note)
    db.commit()
    db.refresh(note)
    return note
