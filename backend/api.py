from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from datetime import timedelta
import crud
import schemas
import auth
import database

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

    return {"lessons": lessons}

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
    Get homework (tutor sees their created homework, student sees assigned homework)
    """
    if current_user.role == "tutor":
        homework = crud.get_tutor_homework(db, tutor_id=current_user.id)
    else:
        homework = crud.get_student_homework(db, student_id=current_user.id)

    return {"homework": homework}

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

    success = crud.delete_homework(db, homework_id=homework_id, tutor_id=current_user.id)
    if not success:
        raise HTTPException(status_code=404, detail="Homework not found")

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
    current_user = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Cancel a specific lesson
    """
    lesson = crud.cancel_lesson(db, lesson_id=lesson_id)
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found")

    # Check permission
    if lesson.tutor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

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
