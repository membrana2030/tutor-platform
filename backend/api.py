from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File
from fastapi.responses import FileResponse, Response
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from datetime import timedelta
from pathlib import Path
import uuid
import crud
import schemas
import auth
import database

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB
ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".gif", ".webp",
                      ".doc", ".docx", ".txt", ".zip"}

router = APIRouter(prefix="/api", tags=["api"])
security = HTTPBearer()

# Dependency to get DB session
def get_db():
    db = database.SessionLocal()
    try:
        yield db
    finally:
        db.close()

# Dependency to get current user from JWT token
def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):
    token = credentials.credentials
    payload = auth.decode_access_token(token)
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials"
        )
    user = crud.get_user_by_username(db, username=payload.get("sub"))
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return user

# ============================================
# AUTH ENDPOINTS
# ============================================

@router.post("/register", response_model=schemas.User)
def register(user: schemas.UserCreate, db: Session = Depends(get_db)):
    """
    Register new user (tutor or student)
    - Tutor gets auto-generated invite_code
    - Student registers but needs to link to tutor separately
    """
    # Check if username exists
    db_user = crud.get_user_by_username(db, username=user.username)
    if db_user:
        raise HTTPException(status_code=400, detail="Username already registered")

    # Check if email exists
    db_user = crud.get_user_by_email(db, email=user.email)
    if db_user:
        raise HTTPException(status_code=400, detail="Email already registered")

    return crud.create_user(db=db, user=user)

@router.post("/login")
def login(user: schemas.UserLogin, db: Session = Depends(get_db)):
    """
    Login and get JWT token
    """
    db_user = crud.authenticate_user(db, user.username, user.password)
    if not db_user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password"
        )

    access_token = auth.create_access_token(
        data={"sub": db_user.username, "role": db_user.role, "user_id": db_user.id}
    )

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": db_user.id,
            "username": db_user.username,
            "full_name": db_user.full_name,
            "role": db_user.role,
            "invite_code": db_user.invite_code
        }
    }

@router.get("/me", response_model=schemas.User)
def get_me(current_user = Depends(get_current_user)):
    """Get current user info"""
    return current_user

# ============================================
# STUDENT-TUTOR LINKING
# ============================================

@router.post("/link-to-tutor")
def link_to_tutor(
    invite_code: str,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Student links to tutor using invite code
    """
    if current_user.role != "student":
        raise HTTPException(status_code=400, detail="Only students can link to tutors")

    tutor = crud.get_user_by_invite_code(db, invite_code=invite_code)
    if not tutor:
        raise HTTPException(status_code=404, detail="Invalid invite code")

    success = crud.link_student_to_tutor(db, tutor_id=tutor.id, student_id=current_user.id)
    if not success:
        raise HTTPException(status_code=400, detail="Failed to link to tutor")

    return {
        "message": "Successfully linked to tutor",
        "tutor": {
            "id": tutor.id,
            "full_name": tutor.full_name,
            "username": tutor.username
        }
    }

@router.get("/my-students")
def get_my_students(
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Tutor gets list of their students
    """
    if current_user.role != "tutor":
        raise HTTPException(status_code=400, detail="Only tutors can view students")

    students = crud.get_tutor_students(db, tutor_id=current_user.id)
    return {
        "students": [
            {
                "id": s.id,
                "username": s.username,
                "full_name": s.full_name,
                "email": s.email
            }
            for s in students
        ]
    }

@router.get("/my-tutors")
def get_my_tutors(
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Student gets list of their tutors
    """
    if current_user.role != "student":
        raise HTTPException(status_code=400, detail="Only students can view tutors")

    tutors = crud.get_student_tutors(db, student_id=current_user.id)
    return {
        "tutors": [
            {
                "id": t.id,
                "username": t.username,
                "full_name": t.full_name,
                "email": t.email
            }
            for t in tutors
        ]
    }

# ============================================
# LESSON ENDPOINTS
# ============================================

@router.post("/lessons", response_model=schemas.Lesson)
def create_lesson(
    lesson: schemas.LessonCreate,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Tutor creates a lesson for a student
    """
    if current_user.role != "tutor":
        raise HTTPException(status_code=403, detail="Only tutors can create lessons")

    return crud.create_lesson(db=db, lesson=lesson, tutor_id=current_user.id)

@router.get("/lessons")
def get_lessons(
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get lessons for current user (tutor sees their lessons, student sees theirs)
    """
    if current_user.role == "tutor":
        lessons = crud.get_tutor_lessons(db, tutor_id=current_user.id)
    else:
        lessons = crud.get_student_lessons(db, student_id=current_user.id)

    return {"lessons": [_lesson_with_people(lesson) for lesson in lessons]}


def _lesson_with_people(lesson):
    """Lesson columns plus tutor/student names (the UI shows the other side's name)."""
    data = {c.name: getattr(lesson, c.name) for c in lesson.__table__.columns}
    for side in ("tutor", "student"):
        person = getattr(lesson, side)
        data[side] = {"id": person.id, "full_name": person.full_name} if person else None
    return data

# ============================================
# HOMEWORK ENDPOINTS
# ============================================

@router.post("/homework", response_model=schemas.Homework)
def create_homework(
    homework: schemas.HomeworkCreate,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Tutor creates homework
    """
    if current_user.role != "tutor":
        raise HTTPException(status_code=403, detail="Only tutors can create homework")

    return crud.create_homework(db=db, homework=homework, tutor_id=current_user.id)

@router.get("/homework")
def get_homework(
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get homework with submission info
    (tutor sees their created homework, student sees assigned homework)
    """
    def attachments_of(hw):
        return [
            {"id": a.id, "original_name": a.original_name, "size": a.size}
            for a in crud.get_homework_attachments(db, hw.id)
        ]

    result = []
    if current_user.role == "tutor":
        for hw in crud.get_tutor_homework(db, tutor_id=current_user.id):
            submissions = crud.get_homework_submissions(db, hw.id)
            result.append({
                "id": hw.id, "title": hw.title, "description": hw.description,
                "due_date": hw.due_date, "created_at": hw.created_at,
                "attachments": attachments_of(hw),
                "assigned_count": len(hw.assigned_students),
                "submitted_count": len(submissions),
                "graded_count": len([s for s in submissions if s.grade]),
            })
    else:
        for hw in crud.get_student_homework(db, student_id=current_user.id):
            sub = crud.get_my_submission(db, hw.id, current_user.id)
            result.append({
                "id": hw.id, "title": hw.title, "description": hw.description,
                "due_date": hw.due_date, "created_at": hw.created_at,
                "attachments": attachments_of(hw),
                "submission": {
                    "id": sub.id, "content": sub.content,
                    "submitted_at": sub.submitted_at,
                    "grade": sub.grade, "feedback": sub.feedback,
                    "attachments": [
                        {"id": a.id, "original_name": a.original_name, "size": a.size}
                        for a in crud.get_submission_attachments(db, sub.id)
                    ],
                } if sub else None,
            })

    return {"homework": result}

# ============================================
# GOAL ENDPOINTS
# ============================================

@router.post("/goals", response_model=schemas.Goal)
def create_goal(
    goal: schemas.GoalCreate,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Tutor creates goal for student
    """
    if current_user.role != "tutor":
        raise HTTPException(status_code=403, detail="Only tutors can create goals")

    return crud.create_goal(db=db, goal=goal, tutor_id=current_user.id)

@router.get("/goals")
def get_goals(
    student_id: int = None,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get goals (tutor can specify student_id, student sees their own)
    """
    if current_user.role == "student":
        goals = crud.get_student_goals(db, student_id=current_user.id)
    elif student_id:
        goals = crud.get_student_goals(db, student_id=student_id)
    else:
        raise HTTPException(status_code=400, detail="student_id required for tutors")

    return {"goals": goals}

@router.patch("/goals/{goal_id}/complete")
def mark_goal_complete(
    goal_id: int,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Mark goal as completed
    """
    if current_user.role != "tutor":
        raise HTTPException(status_code=403, detail="Only tutors can mark goals as complete")

    goal = crud.mark_goal_complete(db, goal_id=goal_id)
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")

    return {"message": "Goal marked as complete", "goal": goal}

@router.delete("/goals/{goal_id}")
def delete_goal(
    goal_id: int,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Delete a goal
    """
    if current_user.role != "tutor":
        raise HTTPException(status_code=403, detail="Only tutors can delete goals")

    success = crud.delete_goal(db, goal_id=goal_id, tutor_id=current_user.id)
    if not success:
        raise HTTPException(status_code=404, detail="Goal not found")

    return {"message": "Goal deleted"}

@router.delete("/homework/{homework_id}")
def delete_homework(
    homework_id: int,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Delete homework
    """
    if current_user.role != "tutor":
        raise HTTPException(status_code=403, detail="Only tutors can delete homework")

    stored_names = crud.delete_homework(db, homework_id=homework_id, tutor_id=current_user.id)
    if stored_names is None:
        raise HTTPException(status_code=404, detail="Homework not found")

    for name in stored_names:
        (UPLOAD_DIR / name).unlink(missing_ok=True)

    return {"message": "Homework deleted"}

# ============================================
# MESSAGE ENDPOINTS
# ============================================

@router.post("/messages", response_model=schemas.Message)
def send_message(
    message: schemas.MessageCreate,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Send message to another user
    """
    return crud.create_message(db=db, message=message, sender_id=current_user.id)

@router.get("/messages/unread/count")
def get_unread_messages_count(
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get total unread messages count and by sender
    """
    total = crud.get_unread_count(db, user_id=current_user.id)
    by_sender = crud.get_unread_by_sender(db, user_id=current_user.id)

    return {
        "total": total,
        "by_sender": by_sender
    }

@router.get("/messages/{user_id}")
def get_messages(
    user_id: int,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get conversation with specific user (marks messages as read)
    """
    messages = crud.get_conversation(db, user1_id=current_user.id, user2_id=user_id)
    return {"messages": messages}

# ============================================
# LESSON MANAGEMENT
# ============================================

@router.delete("/lessons/{lesson_id}")
def cancel_lesson(
    lesson_id: int,
    hard: bool = False,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Cancel a lesson (keeps the record); ?hard=true removes it entirely
    """
    if current_user.role != "tutor":
        raise HTTPException(status_code=403, detail="Only tutors can manage lessons")

    if hard:
        if not crud.hard_delete_lesson(db, lesson_id=lesson_id, tutor_id=current_user.id):
            raise HTTPException(status_code=404, detail="Lesson not found")
        return {"message": "Lesson deleted"}

    lesson = crud.cancel_lesson(db, lesson_id=lesson_id, tutor_id=current_user.id)
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found")

    return {"message": "Lesson cancelled", "lesson": lesson}

@router.delete("/lessons/recurring/{recurring_group_id}")
def cancel_recurring_lessons(
    recurring_group_id: str,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Cancel all future lessons in a recurring group
    """
    if current_user.role != "tutor":
        raise HTTPException(status_code=403, detail="Only tutors can cancel lessons")

    crud.delete_recurring_lessons(db, recurring_group_id=recurring_group_id)
    return {"message": "Recurring lessons cancelled"}

@router.patch("/lessons/{lesson_id}/complete")
def complete_lesson(
    lesson_id: int,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Mark lesson as completed (uses up one prepaid lesson from the balance)
    """
    if current_user.role != "tutor":
        raise HTTPException(status_code=403, detail="Only tutors can complete lessons")

    lesson = crud.complete_lesson(db, lesson_id=lesson_id, tutor_id=current_user.id)
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found or already completed")

    balance = crud.get_balance(db, current_user.id, lesson.student_id)
    return {"message": "Lesson completed", "lesson_id": lesson.id, "balance": balance}

@router.patch("/lessons/{lesson_id}/miss")
def miss_lesson(
    lesson_id: int,
    charge: bool = False,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Mark a scheduled lesson as missed by the student.
    ?charge=true also uses up one prepaid lesson (counts toward earnings).
    """
    if current_user.role != "tutor":
        raise HTTPException(status_code=403, detail="Only tutors can mark lessons missed")

    lesson = crud.miss_lesson(db, lesson_id=lesson_id, tutor_id=current_user.id, charge=charge)
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found or not scheduled")

    balance = crud.get_balance(db, current_user.id, lesson.student_id)
    return {"message": "Lesson marked as missed", "lesson_id": lesson.id,
            "charged": lesson.charged, "balance": balance}

# ============================================
# HOMEWORK SUBMISSIONS
# ============================================

@router.post("/homework/{homework_id}/submit", response_model=schemas.Submission)
def submit_homework(
    homework_id: int,
    submission: schemas.SubmissionCreate,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Student submits (or resubmits until graded) their homework
    """
    if current_user.role != "student":
        raise HTTPException(status_code=403, detail="Only students can submit homework")
    if not crud.is_assigned_to_homework(db, homework_id, current_user.id):
        raise HTTPException(status_code=404, detail="Homework not found")

    result = crud.upsert_submission(db, homework_id, current_user.id, submission.content)
    if result is None:
        raise HTTPException(status_code=400, detail="Homework already graded, resubmission not allowed")
    return result

@router.get("/homework/{homework_id}/submissions")
def get_homework_submissions(
    homework_id: int,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Tutor views all submissions for their homework
    """
    hw = crud.get_homework(db, homework_id)
    if not hw or hw.tutor_id != current_user.id:
        raise HTTPException(status_code=404, detail="Homework not found")

    submissions = crud.get_homework_submissions(db, homework_id)
    return {
        "homework": {"id": hw.id, "title": hw.title},
        "assigned_students": [
            {"id": st.id, "full_name": st.full_name} for st in hw.assigned_students
        ],
        "submissions": [
            {
                "id": s.id, "student_id": s.student_id,
                "student_name": s.student.full_name,
                "content": s.content, "submitted_at": s.submitted_at,
                "grade": s.grade, "feedback": s.feedback,
                "attachments": [
                    {"id": a.id, "original_name": a.original_name, "size": a.size}
                    for a in crud.get_submission_attachments(db, s.id)
                ],
            }
            for s in submissions
        ],
    }

@router.post("/submissions/{submission_id}/grade", response_model=schemas.Submission)
def grade_submission(
    submission_id: int,
    grade: schemas.SubmissionGrade,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Tutor grades a submission and leaves feedback
    """
    submission = crud.get_submission(db, submission_id)
    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")
    hw = crud.get_homework(db, submission.homework_id)
    if hw.tutor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not your homework")

    return crud.grade_submission(db, submission_id, grade.grade, grade.feedback)

# ============================================
# FILE ATTACHMENTS
# ============================================

def _save_upload(file: UploadFile, uploader_id: int, db: Session,
                 homework_id: int = None, submission_id: int = None):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"File type {ext or '(none)'} not allowed")

    content = file.file.read(MAX_FILE_SIZE + 1)
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="File too large (max 10 MB)")

    UPLOAD_DIR.mkdir(exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}{ext}"
    (UPLOAD_DIR / stored_name).write_bytes(content)

    return crud.create_attachment(
        db, uploader_id=uploader_id, stored_name=stored_name,
        original_name=file.filename, content_type=file.content_type or "application/octet-stream",
        size=len(content), homework_id=homework_id, submission_id=submission_id
    )

@router.post("/homework/{homework_id}/files", response_model=schemas.Attachment)
def upload_homework_file(
    homework_id: int,
    file: UploadFile = File(...),
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Tutor attaches a file to their homework
    """
    hw = crud.get_homework(db, homework_id)
    if not hw or hw.tutor_id != current_user.id:
        raise HTTPException(status_code=404, detail="Homework not found")
    return _save_upload(file, current_user.id, db, homework_id=homework_id)

@router.post("/submissions/{submission_id}/files", response_model=schemas.Attachment)
def upload_submission_file(
    submission_id: int,
    file: UploadFile = File(...),
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Student attaches a file to their submission
    """
    submission = crud.get_submission(db, submission_id)
    if not submission or submission.student_id != current_user.id:
        raise HTTPException(status_code=404, detail="Submission not found")
    if submission.grade:
        raise HTTPException(status_code=400, detail="Already graded")
    return _save_upload(file, current_user.id, db, submission_id=submission_id)

@router.get("/files/{attachment_id}")
def download_file(
    attachment_id: int,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Download an attachment (homework participants only)
    """
    att = crud.get_attachment(db, attachment_id)
    if not att:
        raise HTTPException(status_code=404, detail="File not found")

    allowed = att.uploader_id == current_user.id
    if not allowed and att.homework_id:
        hw = crud.get_homework(db, att.homework_id)
        allowed = hw and (
            hw.tutor_id == current_user.id
            or crud.is_assigned_to_homework(db, hw.id, current_user.id)
        )
    if not allowed and att.submission_id:
        sub = crud.get_submission(db, att.submission_id)
        if sub:
            hw = crud.get_homework(db, sub.homework_id)
            allowed = hw and hw.tutor_id == current_user.id
    if not allowed:
        raise HTTPException(status_code=403, detail="No access to this file")

    path = UPLOAD_DIR / att.stored_name
    if not path.exists():
        raise HTTPException(status_code=404, detail="File missing on disk")
    return FileResponse(path, filename=att.original_name, media_type=att.content_type)

# ============================================
# PREPAID LESSONS BALANCE
# ============================================

@router.get("/students/{student_id}/balance")
def get_student_balance(
    student_id: int,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Tutor checks prepaid lessons balance of their student
    """
    if current_user.role != "tutor":
        raise HTTPException(status_code=403, detail="Only tutors can view balances")
    balance = crud.get_balance(db, current_user.id, student_id)
    if balance is None:
        raise HTTPException(status_code=404, detail="Student not linked to you")
    return {"student_id": student_id, "balance": balance}

@router.post("/students/{student_id}/balance/adjust")
def adjust_student_balance(
    student_id: int,
    adjust: schemas.BalanceAdjust,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Tutor adds/removes prepaid lessons (e.g. +8 after payment)
    """
    if current_user.role != "tutor":
        raise HTTPException(status_code=403, detail="Only tutors can adjust balances")
    balance = crud.adjust_balance(db, current_user.id, student_id, adjust.delta)
    if balance is None:
        raise HTTPException(status_code=404, detail="Student not linked to you")
    return {"student_id": student_id, "balance": balance}

@router.post("/students/{student_id}/rate")
def set_student_rate(
    student_id: int,
    rate_update: schemas.RateUpdate,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Tutor sets how much this student pays per lesson
    """
    if current_user.role != "tutor":
        raise HTTPException(status_code=403, detail="Only tutors can set rates")
    if rate_update.rate < 0:
        raise HTTPException(status_code=400, detail="Rate cannot be negative")
    rate = crud.set_rate(db, current_user.id, student_id, rate_update.rate)
    if rate is None:
        raise HTTPException(status_code=404, detail="Student not linked to you")
    return {"student_id": student_id, "rate": rate}

@router.get("/my-balance")
def get_my_balance(
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Student sees their prepaid balance with each tutor
    """
    if current_user.role != "student":
        raise HTTPException(status_code=403, detail="Students only")
    return {
        "balances": [
            {
                "tutor_id": t.id,
                "tutor_name": t.full_name,
                "balance": crud.get_balance(db, t.id, current_user.id) or 0,
            }
            for t in crud.get_student_tutors(db, student_id=current_user.id)
        ]
    }

# ============================================
# SHARED WHITEBOARD
# ============================================

def _board_pair(current_user, contact_id: int):
    """Resolve (tutor_id, student_id) from current user and their chat contact"""
    if current_user.role == "tutor":
        return current_user.id, contact_id
    return contact_id, current_user.id

@router.get("/board/{contact_id}")
def get_board(
    contact_id: int,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get the persistent shared board link for this tutor-student pair (may be null)
    """
    tutor_id, student_id = _board_pair(current_user, contact_id)
    if not crud.are_linked(db, tutor_id, student_id):
        raise HTTPException(status_code=404, detail="Not linked with this user")
    return {"link": crud.get_board_link(db, tutor_id, student_id)}

@router.post("/board/{contact_id}")
def create_board(
    contact_id: int,
    new: bool = False,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Return the pair's persistent board, creating it if missing.
    ?new=true replaces it with a fresh board.
    """
    tutor_id, student_id = _board_pair(current_user, contact_id)
    link, created = crud.ensure_board_link(db, tutor_id, student_id, force_new=new)
    if link is None:
        raise HTTPException(status_code=404, detail="Not linked with this user")
    return {"link": link, "created": created}

# ============================================
# PRIVATE STUDENT NOTES
# ============================================

@router.get("/students/{student_id}/note")
def get_student_note(
    student_id: int,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Tutor's private note about a student
    """
    if current_user.role != "tutor":
        raise HTTPException(status_code=403, detail="Only tutors have notes")
    if not crud.are_linked(db, current_user.id, student_id):
        raise HTTPException(status_code=404, detail="Student not linked to you")
    note = crud.get_note(db, current_user.id, student_id)
    return {"content": note.content if note else "", "updated_at": note.updated_at if note else None}

@router.put("/students/{student_id}/note")
def save_student_note(
    student_id: int,
    note: schemas.NoteUpdate,
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Save tutor's private note about a student
    """
    if current_user.role != "tutor":
        raise HTTPException(status_code=403, detail="Only tutors have notes")
    if not crud.are_linked(db, current_user.id, student_id):
        raise HTTPException(status_code=404, detail="Student not linked to you")
    saved = crud.upsert_note(db, current_user.id, student_id, note.content)
    return {"content": saved.content, "updated_at": saved.updated_at}

# ============================================
# ICAL EXPORT
# ============================================

def _ical_escape(text: str) -> str:
    return (text or "").replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")

@router.get("/schedule.ics")
def export_schedule_ics(
    token: str,
    db: Session = Depends(get_db)
):
    """
    Export lessons as iCalendar file (token via query so it works as a plain link)
    """
    payload = auth.decode_access_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = crud.get_user_by_username(db, username=payload.get("sub"))
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if user.role == "tutor":
        lessons = crud.get_tutor_lessons(db, tutor_id=user.id, limit=500)
    else:
        lessons = crud.get_student_lessons(db, student_id=user.id, limit=500)

    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Tutor Platform//RU",
        "CALSCALE:GREGORIAN",
        "X-WR-CALNAME:Lessons — Tutor Platform",
    ]
    for lesson in lessons:
        if lesson.status == "cancelled":
            continue
        start = lesson.scheduled_at
        end = start + timedelta(minutes=lesson.duration_minutes or 60)
        lines += [
            "BEGIN:VEVENT",
            f"UID:lesson-{lesson.id}@tutor-platform",
            f"DTSTAMP:{lesson.created_at.strftime('%Y%m%dT%H%M%S')}",
            f"DTSTART:{start.strftime('%Y%m%dT%H%M%S')}",
            f"DTEND:{end.strftime('%Y%m%dT%H%M%S')}",
            f"SUMMARY:{_ical_escape(lesson.title)}",
            f"DESCRIPTION:{_ical_escape(lesson.description)}",
            "END:VEVENT",
        ]
    lines.append("END:VCALENDAR")

    return Response(
        content="\r\n".join(lines) + "\r\n",
        media_type="text/calendar; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="schedule.ics"'},
    )

# ============================================
# ANALYTICS
# ============================================

@router.get("/stats")
def get_stats(
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Progress stats for analytics charts
    """
    from datetime import datetime, timedelta as td

    def student_stats(student_id, tutor_id=None):
        hw_list = crud.get_student_homework(db, student_id=student_id)
        if tutor_id:
            hw_list = [h for h in hw_list if h.tutor_id == tutor_id]
        submitted = graded = 0
        for hw in hw_list:
            sub = crud.get_my_submission(db, hw.id, student_id)
            if sub:
                submitted += 1
                if sub.grade:
                    graded += 1
        goals = crud.get_student_goals(db, student_id=student_id)
        if tutor_id:
            goals = [g for g in goals if g.tutor_id == tutor_id]
        return {
            "homework_assigned": len(hw_list),
            "homework_submitted": submitted,
            "homework_graded": graded,
            "goals_total": len(goals),
            "goals_completed": len([g for g in goals if g.completed]),
        }

    def lessons_by_week(lessons, weeks=8):
        now = datetime.utcnow()
        buckets = []
        for i in range(weeks - 1, -1, -1):
            week_start = now - td(weeks=i, days=now.weekday())
            week_start = week_start.replace(hour=0, minute=0, second=0, microsecond=0)
            week_end = week_start + td(weeks=1)
            count = len([
                l for l in lessons
                if week_start <= l.scheduled_at < week_end and l.status != "cancelled"
            ])
            buckets.append({"week": week_start.strftime("%d.%m"), "lessons": count})
        return buckets

    if current_user.role == "tutor":
        lessons = crud.get_tutor_lessons(db, tutor_id=current_user.id, limit=1000)
        students = crud.get_tutor_students(db, tutor_id=current_user.id)

        # Earnings: charged lessons (completed or missed-but-charged) x student rate
        rates = {s.id: crud.get_rate(db, current_user.id, s.id) or 0 for s in students}
        charged = [l for l in lessons if l.charged]

        def earned(lesson_list):
            return sum(rates.get(l.student_id, 0) for l in lesson_list)

        month_ago = datetime.utcnow() - td(days=30)
        now = datetime.utcnow()
        earnings_by_week = []
        for i in range(7, -1, -1):
            week_start = (now - td(weeks=i, days=now.weekday())).replace(
                hour=0, minute=0, second=0, microsecond=0)
            week_end = week_start + td(weeks=1)
            earnings_by_week.append({
                "week": week_start.strftime("%d.%m"),
                "earned": earned([l for l in charged if week_start <= l.scheduled_at < week_end]),
            })

        return {
            "role": "tutor",
            "lessons_by_week": lessons_by_week(lessons),
            "lessons_completed": len([l for l in lessons if l.status == "completed"]),
            "lessons_scheduled": len([l for l in lessons if l.status == "scheduled"]),
            "lessons_missed": len([l for l in lessons if l.status == "missed"]),
            "earnings_total": earned(charged),
            "earnings_30d": earned([l for l in charged if l.scheduled_at >= month_ago]),
            "earnings_by_week": earnings_by_week,
            "students": [
                {
                    "id": s.id, "full_name": s.full_name,
                    "balance": crud.get_balance(db, current_user.id, s.id) or 0,
                    "rate": rates[s.id],
                    "earned": earned([l for l in charged if l.student_id == s.id]),
                    **student_stats(s.id, tutor_id=current_user.id),
                }
                for s in students
            ],
        }
    else:
        lessons = crud.get_student_lessons(db, student_id=current_user.id, limit=1000)
        return {
            "role": "student",
            "lessons_by_week": lessons_by_week(lessons),
            "lessons_completed": len([l for l in lessons if l.status == "completed"]),
            "lessons_scheduled": len([l for l in lessons if l.status == "scheduled"]),
            **student_stats(current_user.id),
        }
