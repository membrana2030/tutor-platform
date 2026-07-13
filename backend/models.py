from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey, Boolean, Table
from sqlalchemy.orm import relationship
from datetime import datetime
from database import Base

# Association table for tutor-student relationship
tutor_student = Table(
    'tutor_student',
    Base.metadata,
    Column('tutor_id', Integer, ForeignKey('users.id'), primary_key=True),
    Column('student_id', Integer, ForeignKey('users.id'), primary_key=True),
    Column('created_at', DateTime, default=datetime.utcnow),
    # Prepaid lessons balance for this tutor-student pair
    Column('lessons_paid', Integer, default=0),
    # Persistent shared Excalidraw board link for this pair
    Column('board_link', String, nullable=True),
    # Price per lesson (what this student pays this tutor)
    Column('lesson_rate', Integer, default=0)
)

# Association table for homework-student assignment
homework_assignments = Table(
    'homework_assignments',
    Base.metadata,
    Column('homework_id', Integer, ForeignKey('homework.id'), primary_key=True),
    Column('student_id', Integer, ForeignKey('users.id'), primary_key=True),
    Column('assigned_at', DateTime, default=datetime.utcnow)
)

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True)
    email = Column(String, unique=True, index=True)
    password_hash = Column(String)
    full_name = Column(String)
    role = Column(String)  # "tutor" or "student"
    invite_code = Column(String, unique=True, nullable=True)  # for tutors to invite students
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships - tutor's students
    students = relationship(
        "User",
        secondary=tutor_student,
        primaryjoin=id == tutor_student.c.tutor_id,
        secondaryjoin=id == tutor_student.c.student_id,
        backref="tutors"
    )

    # Lessons as student
    lessons_as_student = relationship("Lesson", foreign_keys="Lesson.student_id", back_populates="student")
    # Lessons as tutor
    lessons_as_tutor = relationship("Lesson", foreign_keys="Lesson.tutor_id", back_populates="tutor")

    homework_submissions = relationship("HomeworkSubmission", back_populates="student")
    goals = relationship("Goal", foreign_keys="Goal.student_id", back_populates="student")

    # Messages sent
    sent_messages = relationship("Message", foreign_keys="Message.sender_id", back_populates="sender")
    # Messages received
    received_messages = relationship("Message", foreign_keys="Message.recipient_id", back_populates="recipient")

class Lesson(Base):
    __tablename__ = "lessons"

    id = Column(Integer, primary_key=True, index=True)
    tutor_id = Column(Integer, ForeignKey("users.id"))
    student_id = Column(Integer, ForeignKey("users.id"))
    title = Column(String)
    description = Column(Text)
    scheduled_at = Column(DateTime)
    duration_minutes = Column(Integer, default=60)
    status = Column(String, default="scheduled")  # scheduled, completed, cancelled, missed
    # True when the lesson consumed one prepaid lesson (counts toward earnings)
    charged = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Recurring lesson support
    is_recurring = Column(Boolean, default=False)
    recurring_group_id = Column(String, nullable=True)  # Group ID for recurring lessons
    day_of_week = Column(Integer, nullable=True)  # 0-6 for Mon-Sun

    # Relationships
    tutor = relationship("User", foreign_keys=[tutor_id], back_populates="lessons_as_tutor")
    student = relationship("User", foreign_keys=[student_id], back_populates="lessons_as_student")
    board_sessions = relationship("BoardSession", back_populates="lesson")

class BoardSession(Base):
    __tablename__ = "board_sessions"

    id = Column(Integer, primary_key=True, index=True)
    lesson_id = Column(Integer, ForeignKey("lessons.id"))
    content = Column(Text)  # JSON data of board content
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    lesson = relationship("Lesson", back_populates="board_sessions")

class Homework(Base):
    __tablename__ = "homework"

    id = Column(Integer, primary_key=True, index=True)
    tutor_id = Column(Integer, ForeignKey("users.id"))
    title = Column(String)
    description = Column(Text)
    due_date = Column(DateTime)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    tutor = relationship("User", foreign_keys=[tutor_id])
    submissions = relationship("HomeworkSubmission", back_populates="homework")
    # Students assigned to this homework
    assigned_students = relationship(
        "User",
        secondary=homework_assignments,
        backref="assigned_homework"
    )

class HomeworkSubmission(Base):
    __tablename__ = "homework_submissions"

    id = Column(Integer, primary_key=True, index=True)
    homework_id = Column(Integer, ForeignKey("homework.id"))
    student_id = Column(Integer, ForeignKey("users.id"))
    content = Column(Text)
    submitted_at = Column(DateTime, default=datetime.utcnow)
    grade = Column(String, nullable=True)
    feedback = Column(Text, nullable=True)

    # Relationships
    homework = relationship("Homework", back_populates="submissions")
    student = relationship("User", back_populates="homework_submissions")

class Goal(Base):
    __tablename__ = "goals"

    id = Column(Integer, primary_key=True, index=True)
    tutor_id = Column(Integer, ForeignKey("users.id"))
    student_id = Column(Integer, ForeignKey("users.id"))
    title = Column(String)
    description = Column(Text)
    target_date = Column(DateTime, nullable=True)
    completed = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    tutor = relationship("User", foreign_keys=[tutor_id], overlaps="goals")
    student = relationship("User", foreign_keys=[student_id], back_populates="goals", overlaps="tutor")

class Attachment(Base):
    """File attached either to a homework (by tutor) or to a submission (by student)"""
    __tablename__ = "attachments"

    id = Column(Integer, primary_key=True, index=True)
    uploader_id = Column(Integer, ForeignKey("users.id"))
    homework_id = Column(Integer, ForeignKey("homework.id"), nullable=True)
    submission_id = Column(Integer, ForeignKey("homework_submissions.id"), nullable=True)
    stored_name = Column(String)  # uuid name on disk
    original_name = Column(String)
    content_type = Column(String)
    size = Column(Integer)
    created_at = Column(DateTime, default=datetime.utcnow)

class StudentNote(Base):
    """Private tutor's note about a student (never shown to the student)"""
    __tablename__ = "student_notes"

    id = Column(Integer, primary_key=True, index=True)
    tutor_id = Column(Integer, ForeignKey("users.id"))
    student_id = Column(Integer, ForeignKey("users.id"))
    content = Column(Text, default="")
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True)
    sender_id = Column(Integer, ForeignKey("users.id"))
    recipient_id = Column(Integer, ForeignKey("users.id"))
    content = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)
    read = Column(Boolean, default=False)

    # Relationships
    sender = relationship("User", foreign_keys=[sender_id], back_populates="sent_messages")
    recipient = relationship("User", foreign_keys=[recipient_id], back_populates="received_messages")
