from datetime import timedelta

from flask import Blueprint, jsonify, make_response, request
from flask_jwt_extended import jwt_required, get_jwt_identity

from ..extensions import db
from ..models import (
    AttendanceRecord,
    AttendanceSession,
    Course,
    FraudAlert,
    Lecture,
    Student,
    User,
    VerificationPrompt,
    VerificationResponse,
    utcnow,
)
from ..services import find_active_session, finalize_session_records, normalize, perform_checkin
from ..services import (
    build_record_timeline,
    compute_lecturer_analytics,
    export_course_csv,
    export_course_pdf,
    export_course_xlsx,
    fraud_alert_payload,
    group_fraud_alerts,
)
from ..validators import validate_registration_number


def lookup_student(raw_registration):
    try:
        reg = validate_registration_number(raw_registration)
    except ValueError as e:
        return None, str(e)
    student = Student.query.filter(
        db.func.upper(Student.registration_number) == reg
    ).first()
    if not student:
        return None, "Registration number not found"
    return student, None

attendance_bp = Blueprint("attendance", __name__, url_prefix="/api/attendance")


def session_dict(session, include_pin=True):
    course = session.lecture.course
    lecturer = session.lecture.lecturer
    data = {
        "id": session.id,
        "lecture_title": session.lecture.title,
        "course_code": course.code,
        "course_name": course.name,
        "lecturer_name": lecturer.full_name or lecturer.username,
        "challenge_code": session.challenge_code,
        "challenge_question": session.challenge_question,
        "is_active": session.is_active,
        "is_expired": session.is_expired,
        "expires_at": session.expires_at.isoformat(),
        "check_in_count": len(session.records),
    }
    if include_pin:
        data["session_pin"] = session.session_pin
    return data


def record_dict(record):
    return {
        "id": record.id,
        "student": {
            "registration_number": record.student.registration_number,
            "name": record.student.name,
        },
        "check_in_method": record.check_in_method,
        "check_in_time": record.check_in_time.isoformat(),
        "verification_score": record.verification_score,
        "status": record.status,
        "timeline": build_record_timeline(record),
    }


@attendance_bp.get("/lectures")
@jwt_required()
def list_lectures():
    user_id = int(get_jwt_identity())
    course_id = request.args.get("course_id", type=int)
    query = Lecture.query.filter_by(lecturer_id=user_id)
    if course_id:
        query = query.filter_by(course_id=course_id)
    lectures = query.order_by(Lecture.start_time.desc()).all()
    return jsonify(
        [
            {
                "id": l.id,
                "title": l.title,
                "course_id": l.course_id,
                "course_code": l.course.code,
                "course_name": l.course.name,
                "start_time": l.start_time.isoformat(),
            }
            for l in lectures
        ]
    )


@attendance_bp.post("/lectures")
@jwt_required()
def create_lecture():
    """Legacy endpoint — prefer POST /api/courses/<id>/lectures."""
    user_id = int(get_jwt_identity())
    data = request.get_json() or {}
    course_id = data.get("course_id")
    course = Course.query.filter_by(id=course_id, lecturer_id=user_id).first()
    if not course:
        return jsonify({"message": "Course not found"}), 404

    lecture = Lecture(
        course_id=course.id,
        lecturer_id=user_id,
        title=data.get("title", "Untitled Lecture"),
    )
    db.session.add(lecture)
    db.session.commit()
    return jsonify({"id": lecture.id, "title": lecture.title, "course_id": course.id}), 201


@attendance_bp.post("/lectures/<int:lecture_id>/start-session")
@jwt_required()
def start_session(lecture_id):
    user_id = int(get_jwt_identity())
    lecture = Lecture.query.filter_by(id=lecture_id, lecturer_id=user_id).first_or_404()
    data = request.get_json() or {}

    AttendanceSession.query.filter_by(lecture_id=lecture_id, is_active=True).update(
        {"is_active": False}
    )

    from ..models import generate_pin
    from ..config import Config

    session = AttendanceSession(
        lecture_id=lecture.id,
        challenge_question=data.get(
            "challenge_question", "Enter the 4-digit PIN shown on the board"
        ),
        expires_at=utcnow() + timedelta(minutes=Config.SESSION_PIN_EXPIRY_MINUTES),
    )
    db.session.add(session)
    db.session.commit()
    return jsonify(session_dict(session)), 201


@attendance_bp.get("/lectures/<int:lecture_id>/active-session")
@jwt_required()
def get_active_session(lecture_id):
    user_id = int(get_jwt_identity())
    lecture = Lecture.query.filter_by(id=lecture_id, lecturer_id=user_id).first_or_404()
    session = (
        AttendanceSession.query.filter_by(lecture_id=lecture.id, is_active=True)
        .order_by(AttendanceSession.created_at.desc())
        .first()
    )
    if not session or session.is_expired:
        return jsonify({"active": False, "session": None})
    return jsonify({"active": True, "session": session_dict(session)})


@attendance_bp.get("/sessions/<int:session_id>/display")
def session_display(session_id):
    session = AttendanceSession.query.get_or_404(session_id)
    if not session.is_active:
        return jsonify({"message": "Session inactive"}), 404
    return jsonify(session_dict(session, include_pin=True))


@attendance_bp.get("/sessions/active")
def active_sessions():
    """Public list of active sessions — helps students pick the right course."""
    sessions = (
        AttendanceSession.query.filter_by(is_active=True)
        .join(Lecture)
        .join(Course)
        .all()
    )
    return jsonify(
        [
            {
                "course_code": s.lecture.course.code,
                "course_name": s.lecture.course.name,
                "lecturer_name": s.lecture.lecturer.full_name or s.lecture.lecturer.username,
                "lecture_title": s.lecture.title,
                "expires_at": s.expires_at.isoformat(),
            }
            for s in sessions
            if not s.is_expired
        ]
    )


@attendance_bp.post("/sessions/<int:session_id>/refresh")
@jwt_required()
def refresh_session(session_id):
    user_id = int(get_jwt_identity())
    session = (
        AttendanceSession.query.join(Lecture)
        .filter(AttendanceSession.id == session_id, Lecture.lecturer_id == user_id)
        .first_or_404()
    )
    from ..config import Config

    session.refresh_pin(minutes=Config.SESSION_PIN_EXPIRY_MINUTES)
    data = request.get_json() or {}
    if data.get("challenge_question"):
        session.challenge_question = data["challenge_question"]
    db.session.commit()
    return jsonify(session_dict(session))


@attendance_bp.post("/sessions/<int:session_id>/end")
@jwt_required()
def end_session(session_id):
    user_id = int(get_jwt_identity())
    session = (
        AttendanceSession.query.join(Lecture)
        .filter(AttendanceSession.id == session_id, Lecture.lecturer_id == user_id)
        .first_or_404()
    )
    session.is_active = False
    finalize_session_records(session)
    db.session.commit()
    return jsonify({"message": "Session ended"})


@attendance_bp.post("/quick-checkin")
def quick_checkin():
    """
    Ultra-simple check-in: registration_number + course_code + session_pin.
    """
    data = request.get_json() or {}
    reg = data.get("registration_number", "").strip()
    course_code = data.get("course_code", "").strip()
    pin = data.get("session_pin", "").strip()
    method = data.get("method", "web")
    fingerprint = data.get("device_fingerprint", "")

    if not all([reg, course_code, pin]):
        return jsonify({"message": "Registration number, course code, and PIN are required"}), 400

    student, error = lookup_student(reg)
    if error:
        status = 404 if error == "Registration number not found" else 400
        return jsonify({"message": error}), status

    session = find_active_session(course_code, pin)
    if not session:
        return jsonify({"message": "No active session for this course and PIN"}), 404

    try:
        record = perform_checkin(student, session, method=method, device_fingerprint=fingerprint)
    except ValueError as e:
        return jsonify({"message": str(e)}), 400

    return jsonify(
        {
            "message": "SUCCESSFULLY SUBMITTED",
            "record": record_dict(record),
        }
    ), 201


@attendance_bp.post("/sessions/<int:session_id>/lecturer-checkin")
@jwt_required()
def lecturer_assisted_checkin(session_id):
    """Lecturer marks a student present when they have zero device access."""
    user_id = int(get_jwt_identity())
    session = (
        AttendanceSession.query.join(Lecture)
        .filter(AttendanceSession.id == session_id, Lecture.lecturer_id == user_id)
        .first_or_404()
    )
    data = request.get_json() or {}
    reg = data.get("registration_number", "")

    student, error = lookup_student(reg)
    if error:
        status = 404 if error == "Registration number not found" else 400
        return jsonify({"message": error}), status

    try:
        record = perform_checkin(student, session, method="lecturer_assisted")
    except ValueError as e:
        return jsonify({"message": str(e)}), 400

    return jsonify(
        {
            "message": "SUCCESSFULLY SUBMITTED",
            "record": record_dict(record),
        }
    ), 201


@attendance_bp.get("/sessions/<int:session_id>/records")
@jwt_required()
def session_records(session_id):
    user_id = int(get_jwt_identity())
    session = (
        AttendanceSession.query.join(Lecture)
        .filter(AttendanceSession.id == session_id, Lecture.lecturer_id == user_id)
        .first_or_404()
    )
    return jsonify([record_dict(r) for r in session.records])


@attendance_bp.post("/sessions/<int:session_id>/prompts")
@jwt_required()
def create_prompt(session_id):
    user_id = int(get_jwt_identity())
    session = (
        AttendanceSession.query.join(Lecture)
        .filter(AttendanceSession.id == session_id, Lecture.lecturer_id == user_id)
        .first_or_404()
    )
    data = request.get_json() or {}
    from ..config import Config

    prompt = VerificationPrompt(
        session_id=session.id,
        prompt_text=data["prompt_text"],
        correct_answer=data["correct_answer"],
        prompt_type=data.get("prompt_type", "question"),
        expires_at=utcnow() + timedelta(seconds=Config.VERIFICATION_EXPIRY_SECONDS),
    )
    db.session.add(prompt)
    db.session.commit()
    return jsonify(
        {
            "id": prompt.id,
            "prompt_text": prompt.prompt_text,
            "expires_at": prompt.expires_at.isoformat(),
        }
    ), 201


@attendance_bp.get("/sessions/<int:session_id>/prompts")
def active_prompts(session_id):
    prompts = VerificationPrompt.query.filter(
        VerificationPrompt.session_id == session_id,
        VerificationPrompt.is_active.is_(True),
        VerificationPrompt.expires_at > utcnow(),
    ).all()
    return jsonify(
        [{"id": p.id, "prompt_text": p.prompt_text, "expires_at": p.expires_at.isoformat()} for p in prompts]
    )


@attendance_bp.post("/sessions/<int:session_id>/verify")
def submit_verification(session_id):
    data = request.get_json() or {}
    reg = data.get("registration_number", "")

    student, error = lookup_student(reg)
    if error:
        status = 404 if error == "Registration number not found" else 400
        return jsonify({"message": error}), status

    prompt_id = data.get("prompt_id")
    answer = data.get("answer", "")

    record = AttendanceRecord.query.filter_by(student_id=student.id, session_id=session_id).first()
    if not record:
        return jsonify({"message": "Check in first before verification"}), 400

    prompt = VerificationPrompt.query.filter_by(id=prompt_id, session_id=session_id).first()
    if not prompt or prompt.expires_at < utcnow():
        return jsonify({"message": "Prompt expired or not found"}), 404

    if VerificationResponse.query.filter_by(record_id=record.id, prompt_id=prompt.id).first():
        return jsonify({"message": "Already answered"}), 400

    is_correct = normalize(answer) == normalize(prompt.correct_answer)
    response = VerificationResponse(
        record_id=record.id, prompt_id=prompt.id, answer=answer, is_correct=is_correct
    )
    db.session.add(response)
    record.update_score()
    db.session.commit()

    prompts = VerificationPrompt.query.filter_by(session_id=session_id).count()
    responses_count = VerificationResponse.query.filter_by(record_id=record.id).count()
    if prompts and responses_count >= prompts and record.status == "partial":
        exists = FraudAlert.query.filter_by(
            session_id=session_id,
            alert_type="failed_verification",
            student_id=student.id,
        ).first()
        if not exists:
            db.session.add(
                FraudAlert(
                    student_id=student.id,
                    session_id=session_id,
                    alert_type="failed_verification",
                    description="Student completed verification but did not meet the attendance threshold",
                    severity="medium",
                )
            )
            db.session.commit()

    return jsonify(
        {
            "is_correct": is_correct,
            "verification_score": record.verification_score,
            "status": record.status,
        }
    )


@attendance_bp.get("/stats")
@jwt_required()
def stats():
    user_id = int(get_jwt_identity())
    course_id = request.args.get("course_id", type=int)
    analytics = compute_lecturer_analytics(user_id, course_id)
    if course_id and not analytics:
        return jsonify({"message": "Course not found"}), 404
    return jsonify(analytics)


@attendance_bp.get("/analytics")
@jwt_required()
def analytics():
    user_id = int(get_jwt_identity())
    course_id = request.args.get("course_id", type=int)
    data = compute_lecturer_analytics(user_id, course_id)
    if course_id and not data:
        return jsonify({"message": "Course not found"}), 404
    return jsonify(data)


@attendance_bp.get("/courses/<int:course_id>/export")
@jwt_required()
def export_course_report(course_id):
    user_id = int(get_jwt_identity())
    export_format = request.args.get("format", "csv").lower()

    if export_format == "csv":
        filename, content = export_course_csv(course_id, user_id)
        if not filename:
            return jsonify({"message": "Course not found"}), 404
        response = make_response(content)
        response.headers["Content-Type"] = "text/csv; charset=utf-8"
    elif export_format in ("xlsx", "excel"):
        filename, content = export_course_xlsx(course_id, user_id)
        if not filename:
            return jsonify({"message": "Course not found"}), 404
        response = make_response(content)
        response.headers["Content-Type"] = (
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )
    elif export_format == "pdf":
        filename, content = export_course_pdf(course_id, user_id)
        if not filename:
            return jsonify({"message": "Course not found"}), 404
        response = make_response(content)
        response.headers["Content-Type"] = "application/pdf"
    else:
        return jsonify({"message": "Supported formats: csv, xlsx, pdf"}), 400

    response.headers["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response


@attendance_bp.get("/fraud-alerts")
@jwt_required()
def fraud_alerts():
    user_id = int(get_jwt_identity())
    course_id = request.args.get("course_id", type=int)
    grouped = request.args.get("grouped", "false").lower() in ("1", "true", "yes")

    query = (
        FraudAlert.query.join(AttendanceSession)
        .join(Lecture)
        .filter(Lecture.lecturer_id == user_id, FraudAlert.resolved.is_(False))
    )
    if course_id:
        query = query.filter(Lecture.course_id == course_id)

    alerts = query.order_by(FraudAlert.created_at.desc()).all()

    if grouped:
        return jsonify(group_fraud_alerts(alerts))

    return jsonify([fraud_alert_payload(alert) for alert in alerts])


@attendance_bp.post("/fraud-alerts/<int:alert_id>/resolve")
@jwt_required()
def resolve_alert(alert_id):
    user_id = int(get_jwt_identity())
    resolve_group = request.args.get("group", "false").lower() in ("1", "true", "yes")
    alert_ids = request.get_json(silent=True) or {}
    ids = alert_ids.get("ids") if resolve_group else [alert_id]

    if not ids:
        ids = [alert_id]

    resolved = 0
    for current_id in ids:
        alert = (
            FraudAlert.query.join(AttendanceSession)
            .join(Lecture)
            .filter(FraudAlert.id == current_id, Lecture.lecturer_id == user_id)
            .first()
        )
        if alert:
            alert.resolved = True
            resolved += 1

    db.session.commit()
    return jsonify({"message": "Resolved", "resolved": resolved})
