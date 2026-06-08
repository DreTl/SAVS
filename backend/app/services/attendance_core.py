from flask import current_app

from ..extensions import db
from ..models import AttendanceRecord, AttendanceSession, Course, Enrollment, FraudAlert, Lecture


def normalize(value):
    return (value or "").strip().lower()


def find_active_session(course_code, session_pin):
    return (
        AttendanceSession.query.join(Lecture)
        .join(Course)
        .filter(
            AttendanceSession.is_active.is_(True),
            AttendanceSession.session_pin == session_pin.strip(),
            db.func.upper(Course.code) == course_code.strip().upper(),
        )
        .first()
    )


def is_enrolled(student_id, course_id):
    return (
        Enrollment.query.filter_by(student_id=student_id, course_id=course_id).first()
        is not None
    )


def perform_checkin(student, session, method="web", device_fingerprint=""):
    if session.is_expired:
        raise ValueError("Session PIN has expired. Ask your lecturer for the new PIN.")

    course_id = session.lecture.course_id
    if not is_enrolled(student.id, course_id):
        raise ValueError("You are not enrolled in this course.")

    existing = AttendanceRecord.query.filter_by(
        student_id=student.id, session_id=session.id
    ).first()
    if existing:
        raise ValueError("You have already checked in for this session.")

    record = AttendanceRecord(
        student_id=student.id,
        session_id=session.id,
        check_in_method=method,
        device_fingerprint=device_fingerprint,
        status="partial",
        verification_score=0.0,
    )
    db.session.add(record)
    db.session.commit()

    check_shared_device(session.id, device_fingerprint, student.id)
    check_simultaneous(session.id)
    return record


def check_shared_device(session_id, fingerprint, student_id):
    if not fingerprint:
        return
    others = AttendanceRecord.query.filter(
        AttendanceRecord.session_id == session_id,
        AttendanceRecord.device_fingerprint == fingerprint,
        AttendanceRecord.student_id != student_id,
    ).count()
    if others:
        exists = FraudAlert.query.filter_by(
            session_id=session_id,
            alert_type="shared_device",
            student_id=student_id,
        ).first()
        if not exists:
            db.session.add(
                FraudAlert(
                    student_id=student_id,
                    session_id=session_id,
                    alert_type="shared_device",
                    description="Multiple students checked in from the same device",
                    severity="high",
                )
            )
        AttendanceRecord.query.filter_by(
            student_id=student_id, session_id=session_id
        ).update({"status": "flagged"})
        db.session.commit()


def check_simultaneous(session_id):
    from collections import defaultdict

    records = (
        AttendanceRecord.query.filter_by(session_id=session_id)
        .order_by(AttendanceRecord.check_in_time)
        .all()
    )
    buckets = defaultdict(list)
    for record in records:
        key = record.check_in_time.replace(microsecond=0)
        buckets[key].append(record)

    for ts, group in buckets.items():
        if len(group) >= 3:
            exists = FraudAlert.query.filter_by(
                session_id=session_id, alert_type="simultaneous"
            ).first()
            if not exists:
                db.session.add(
                    FraudAlert(
                        session_id=session_id,
                        alert_type="simultaneous",
                        description=f"{len(group)} check-ins at {ts.isoformat()}",
                        severity="medium",
                    )
                )
                db.session.commit()


def finalize_session_records(session):
    min_score = current_app.config.get("MIN_VERIFICATION_SCORE", 0.6)
    for record in session.records:
        record.update_score(min_score=min_score)
