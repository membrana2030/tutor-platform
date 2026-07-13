from pydantic import BaseModel, EmailStr
from datetime import datetime
from typing import Optional, List

# User schemas
class UserBase(BaseModel):
    username: str
    email: EmailStr
    full_name: str
    role: str  # "tutor" or "student"

class UserCreate(UserBase):
    password: str

class UserLogin(BaseModel):
    username: str
    password: str

class User(UserBase):
    id: int
    invite_code: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True

# Lesson schemas
class LessonBase(BaseModel):
    title: str
    description: Optional[str] = None
    scheduled_at: datetime
    duration_minutes: int = 60

class LessonCreate(LessonBase):
    student_id: int
    is_recurring: bool = False
    weeks_ahead: int = 1  # How many weeks ahead to create recurring lessons

class Lesson(LessonBase):
    id: int
    tutor_id: int
    student_id: int
    status: str
    created_at: datetime
    is_recurring: bool = False
    recurring_group_id: Optional[str] = None
    day_of_week: Optional[int] = None

    class Config:
        from_attributes = True

# Homework schemas
class HomeworkBase(BaseModel):
    title: str
    description: str
    due_date: datetime

class HomeworkCreate(HomeworkBase):
    student_ids: List[int]  # List of student IDs to assign homework to

class Homework(HomeworkBase):
    id: int
    tutor_id: int
    created_at: datetime

    class Config:
        from_attributes = True

# Goal schemas
class GoalBase(BaseModel):
    title: str
    description: str
    target_date: Optional[datetime] = None

class GoalCreate(GoalBase):
    student_id: int

class Goal(GoalBase):
    id: int
    tutor_id: int
    student_id: int
    completed: bool
    created_at: datetime

    class Config:
        from_attributes = True

# Submission schemas
class SubmissionCreate(BaseModel):
    content: str

class SubmissionGrade(BaseModel):
    grade: str
    feedback: Optional[str] = None

class Attachment(BaseModel):
    id: int
    original_name: str
    size: int

    class Config:
        from_attributes = True

class Submission(BaseModel):
    id: int
    homework_id: int
    student_id: int
    content: str
    submitted_at: datetime
    grade: Optional[str] = None
    feedback: Optional[str] = None

    class Config:
        from_attributes = True

# Note schemas
class NoteUpdate(BaseModel):
    content: str

# Balance schemas
class BalanceAdjust(BaseModel):
    delta: int

class RateUpdate(BaseModel):
    rate: int  # price per lesson

# Message schemas
class MessageBase(BaseModel):
    content: str

class MessageCreate(MessageBase):
    recipient_id: int

class Message(MessageBase):
    id: int
    sender_id: int
    recipient_id: int
    read: bool
    created_at: datetime

    class Config:
        from_attributes = True
