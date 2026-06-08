"""Database initialization, migrations, and optional demo seeding."""

from sqlalchemy import event
from sqlalchemy.engine import Engine

from .extensions import db


@event.listens_for(Engine, "connect")
def _set_sqlite_pragma(dbapi_connection, _connection_record):
    if dbapi_connection.__class__.__module__ == "sqlite3":
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


def prepare_database(app):
    """Apply migrations, legacy fixes, and optional demo seed."""
    from flask_migrate import upgrade

    with app.app_context():
        upgrade()
        upgrade_legacy_registration_numbers()

        if app.config.get("SEED_DEMO_DATA"):
            seed_demo_data()


def init_database(app):
    """Backward-compatible alias."""
    prepare_database(app)


def upgrade_legacy_registration_numbers():
    """Migrate legacy registration IDs to BCS/XXXXX/XXXX/(DT|DF) format."""
    from .models import Student

    legacy_map = {
        "REG001": "BCS/20241/0001/DT",
        "REG002": "BCS/20241/0002/DT",
        "REG003": "BCS/20241/0003/DF",
        "REG004": "BCS/20241/0004/DT",
        "REG005": "BCS/20241/0005/DF",
        "BCS/2024/001/DT": "BCS/20241/0001/DT",
        "BCS/2024/002/DT": "BCS/20241/0002/DT",
        "BCS/2024/003/DT": "BCS/20241/0003/DF",
        "BCS/2024/004/DT": "BCS/20241/0004/DT",
        "BCS/2024/005/DT": "BCS/20241/0005/DF",
    }
    changed = False
    for old, new in legacy_map.items():
        student = Student.query.filter_by(registration_number=old).first()
        if student:
            student.registration_number = new
            changed = True
    if changed:
        db.session.commit()


def seed_demo_data():
    from .models import Course, Enrollment, Student, User

    if User.query.filter_by(username="lecturer").first():
        return

    lecturer = User(
        username="lecturer",
        email="lecturer@university.edu",
        role="lecturer",
        full_name="Dr. Amara Smith",
    )
    lecturer.set_password("lecturer123")
    db.session.add(lecturer)
    db.session.flush()

    course = Course(code="CS101", name="Introduction to Computing", lecturer_id=lecturer.id)
    db.session.add(course)
    db.session.flush()

    students = [
        ("BCS/20241/0001/DT", "Alice Johnson", "Computer Science", "08011111111"),
        ("BCS/20241/0002/DT", "Bob Williams", "Computer Science", "08022222222"),
        ("BCS/20241/0003/DF", "Carol Davis", "Information Technology", "08033333333"),
        ("BCS/20241/0004/DT", "David Brown", "Computer Science", "08044444444"),
        ("BCS/20241/0005/DF", "Eve Martinez", "Information Technology", "08055555555"),
    ]
    for reg, name, dept, phone in students:
        student = Student(
            registration_number=reg,
            name=name,
            department=dept,
            phone_number=phone,
        )
        db.session.add(student)
        db.session.flush()
        db.session.add(Enrollment(student_id=student.id, course_id=course.id))

    db.session.commit()


def register_cli(app):
    @app.cli.command("seed-demo")
    def seed_demo_command():
        """Load demo lecturer, course, students, and enrollments."""
        seed_demo_data()
        print("Demo data seeded.")

    @app.cli.command("db-status")
    def db_status_command():
        """Print table row counts for quick diagnostics."""
        from .models import (
            AttendanceRecord,
            AttendanceSession,
            Course,
            Enrollment,
            FraudAlert,
            Lecture,
            Student,
            User,
            VerificationPrompt,
            VerificationResponse,
        )

        models = [
            User,
            Student,
            Course,
            Enrollment,
            Lecture,
            AttendanceSession,
            AttendanceRecord,
            VerificationPrompt,
            VerificationResponse,
            FraudAlert,
        ]
        for model in models:
            print(f"{model.__tablename__}: {model.query.count()}")
