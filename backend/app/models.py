import secrets
import string
from datetime import datetime, timedelta

from werkzeug.security import check_password_hash, generate_password_hash

from .extensions import db


def utcnow():
    return datetime.utcnow()


def generate_pin():
    return f"{secrets.randbelow(10000):04d}"


def generate_code(length=5):
    alphabet = string.ascii_uppercase + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(length))


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False, index=True)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(256), nullable=False)
    role = db.Column(db.String(20), default="lecturer", nullable=False)
    full_name = db.Column(db.String(120), default="")
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    courses = db.relationship(
        "Course",
        backref="lecturer",
        lazy=True,
        cascade="all, delete-orphan",
    )

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)


class Student(db.Model):
    __tablename__ = "students"

    id = db.Column(db.Integer, primary_key=True)
    registration_number = db.Column(db.String(50), unique=True, nullable=False, index=True)
    name = db.Column(db.String(200), nullable=False)
    department = db.Column(db.String(200), default="")
    phone_number = db.Column(db.String(20), default="")
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    records = db.relationship(
        "AttendanceRecord",
        backref="student",
        lazy=True,
        cascade="all, delete-orphan",
    )
    enrollments = db.relationship(
        "Enrollment",
        backref="student",
        lazy=True,
        cascade="all, delete-orphan",
    )


class Course(db.Model):
    __tablename__ = "courses"

    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(20), unique=True, nullable=False, index=True)
    name = db.Column(db.String(200), nullable=False)
    lecturer_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    lectures = db.relationship(
        "Lecture",
        backref="course",
        lazy=True,
        cascade="all, delete-orphan",
    )
    enrollments = db.relationship(
        "Enrollment",
        backref="course",
        lazy=True,
        cascade="all, delete-orphan",
    )


class Enrollment(db.Model):
    __tablename__ = "enrollments"
    __table_args__ = (
        db.UniqueConstraint("student_id", "course_id", name="uq_enrollment_student_course"),
        db.Index("ix_enrollments_course_id", "course_id"),
    )

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(
        db.Integer,
        db.ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
    )
    course_id = db.Column(
        db.Integer,
        db.ForeignKey("courses.id", ondelete="CASCADE"),
        nullable=False,
    )
    enrolled_at = db.Column(db.DateTime, default=utcnow, nullable=False)


class Lecture(db.Model):
    __tablename__ = "lectures"
    __table_args__ = (db.Index("ix_lectures_course_id", "course_id"),)

    id = db.Column(db.Integer, primary_key=True)
    course_id = db.Column(
        db.Integer,
        db.ForeignKey("courses.id", ondelete="CASCADE"),
        nullable=False,
    )
    lecturer_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title = db.Column(db.String(200), nullable=False)
    start_time = db.Column(db.DateTime, default=utcnow, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    lecturer = db.relationship("User", backref="lectures")
    sessions = db.relationship(
        "AttendanceSession",
        backref="lecture",
        lazy=True,
        cascade="all, delete-orphan",
    )


class AttendanceSession(db.Model):
    __tablename__ = "attendance_sessions"
    __table_args__ = (db.Index("ix_sessions_lecture_active", "lecture_id", "is_active"),)

    id = db.Column(db.Integer, primary_key=True)
    lecture_id = db.Column(
        db.Integer,
        db.ForeignKey("lectures.id", ondelete="CASCADE"),
        nullable=False,
    )
    session_pin = db.Column(db.String(4), default=generate_pin, nullable=False)
    challenge_code = db.Column(db.String(10), default=generate_code, nullable=False)
    challenge_question = db.Column(db.Text, default="Enter the PIN shown in class")
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    records = db.relationship(
        "AttendanceRecord",
        backref="session",
        lazy=True,
        cascade="all, delete-orphan",
    )
    prompts = db.relationship(
        "VerificationPrompt",
        backref="session",
        lazy=True,
        cascade="all, delete-orphan",
    )
    alerts = db.relationship(
        "FraudAlert",
        backref="session",
        lazy=True,
        cascade="all, delete-orphan",
    )

    @property
    def is_expired(self):
        return utcnow() > self.expires_at

    @property
    def course_code(self):
        return self.lecture.course.code if self.lecture and self.lecture.course else ""

    def refresh_pin(self, minutes=5):
        self.session_pin = generate_pin()
        self.challenge_code = generate_code()
        self.expires_at = utcnow() + timedelta(minutes=minutes)


class AttendanceRecord(db.Model):
    __tablename__ = "attendance_records"
    __table_args__ = (
        db.UniqueConstraint("student_id", "session_id", name="uq_attendance_student_session"),
        db.Index("ix_attendance_records_session_id", "session_id"),
    )

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(
        db.Integer,
        db.ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
    )
    session_id = db.Column(
        db.Integer,
        db.ForeignKey("attendance_sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    check_in_method = db.Column(db.String(20), default="web", nullable=False)
    check_in_time = db.Column(db.DateTime, default=utcnow, nullable=False)
    verification_score = db.Column(db.Float, default=0.0, nullable=False)
    status = db.Column(db.String(20), default="partial", nullable=False)
    device_fingerprint = db.Column(db.String(128), default="")

    responses = db.relationship(
        "VerificationResponse",
        backref="record",
        lazy=True,
        cascade="all, delete-orphan",
    )

    def update_score(self, min_score=None):
        from flask import current_app

        if min_score is None:
            min_score = current_app.config.get("MIN_VERIFICATION_SCORE", 0.6)

        prompts = VerificationPrompt.query.filter_by(session_id=self.session_id).all()
        if not prompts:
            self.verification_score = 1.0
        else:
            correct = sum(1 for response in self.responses if response.is_correct)
            self.verification_score = correct / len(prompts)

        if self.verification_score >= min_score:
            self.status = "present"
        elif self.verification_score > 0:
            self.status = "partial"
        else:
            self.status = "partial"


class VerificationPrompt(db.Model):
    __tablename__ = "verification_prompts"
    __table_args__ = (db.Index("ix_verification_prompts_session_id", "session_id"),)

    id = db.Column(db.Integer, primary_key=True)
    session_id = db.Column(
        db.Integer,
        db.ForeignKey("attendance_sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    prompt_text = db.Column(db.Text, nullable=False)
    correct_answer = db.Column(db.String(200), nullable=False)
    prompt_type = db.Column(db.String(20), default="question", nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False)
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    responses = db.relationship(
        "VerificationResponse",
        backref="prompt",
        lazy=True,
        cascade="all, delete-orphan",
    )


class VerificationResponse(db.Model):
    __tablename__ = "verification_responses"
    __table_args__ = (
        db.UniqueConstraint("record_id", "prompt_id", name="uq_verification_record_prompt"),
    )

    id = db.Column(db.Integer, primary_key=True)
    record_id = db.Column(
        db.Integer,
        db.ForeignKey("attendance_records.id", ondelete="CASCADE"),
        nullable=False,
    )
    prompt_id = db.Column(
        db.Integer,
        db.ForeignKey("verification_prompts.id", ondelete="CASCADE"),
        nullable=False,
    )
    answer = db.Column(db.String(500), default="")
    is_correct = db.Column(db.Boolean, default=False, nullable=False)
    responded_at = db.Column(db.DateTime, default=utcnow, nullable=False)


class FraudAlert(db.Model):
    __tablename__ = "fraud_alerts"
    __table_args__ = (db.Index("ix_fraud_alerts_session_id", "session_id"),)

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(
        db.Integer,
        db.ForeignKey("students.id", ondelete="SET NULL"),
        nullable=True,
    )
    session_id = db.Column(
        db.Integer,
        db.ForeignKey("attendance_sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    alert_type = db.Column(db.String(30), nullable=False)
    description = db.Column(db.Text, nullable=False)
    severity = db.Column(db.String(10), default="medium", nullable=False)
    resolved = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    student = db.relationship("Student", backref="fraud_alerts")
