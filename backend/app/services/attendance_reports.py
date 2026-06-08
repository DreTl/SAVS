from ..models import AttendanceRecord, FraudAlert, VerificationPrompt

ALERT_LABELS = {
    "shared_device": "Shared Device",
    "simultaneous": "Simultaneous Submission",
    "failed_verification": "Failed Verification",
}


def build_record_timeline(record):
    prompts = VerificationPrompt.query.filter_by(session_id=record.session_id).all()
    responses = sorted(record.responses, key=lambda item: item.responded_at)

    timeline = [
        {
            "stage": "checked_in",
            "label": "Checked In",
            "completed": True,
            "time": record.check_in_time.isoformat(),
        }
    ]

    verification_completed = False
    verification_time = None
    if prompts:
        if responses:
            verification_time = responses[-1].responded_at.isoformat()
            verification_completed = len(responses) >= len(prompts)
        timeline.append(
            {
                "stage": "verification",
                "label": "Verification Completed",
                "completed": verification_completed,
                "time": verification_time,
            }
        )
    else:
        timeline.append(
            {
                "stage": "verification",
                "label": "Verification Completed",
                "completed": True,
                "time": record.check_in_time.isoformat(),
            }
        )
        verification_completed = True
        verification_time = record.check_in_time.isoformat()

    present_completed = record.status in ("present", "flagged")
    present_time = None
    if record.status == "present":
        if verification_time and verification_completed:
            present_time = verification_time
        else:
            present_time = record.check_in_time.isoformat()
    elif record.status == "flagged":
        present_time = verification_time or record.check_in_time.isoformat()

    timeline.append(
        {
            "stage": "present",
            "label": "Present" if record.status != "flagged" else "Flagged",
            "completed": present_completed,
            "time": present_time if present_completed else None,
        }
    )

    return timeline


def related_students_for_alert(alert):
    students = []

    if alert.alert_type == "shared_device" and alert.student_id:
        record = AttendanceRecord.query.filter_by(
            student_id=alert.student_id, session_id=alert.session_id
        ).first()
        if record and record.device_fingerprint:
            matches = AttendanceRecord.query.filter_by(
                session_id=alert.session_id,
                device_fingerprint=record.device_fingerprint,
            ).all()
            students = [
                {
                    "id": match.student.id,
                    "name": match.student.name,
                    "registration_number": match.student.registration_number,
                }
                for match in matches
            ]
    elif alert.alert_type == "simultaneous":
        records = (
            AttendanceRecord.query.filter_by(session_id=alert.session_id)
            .order_by(AttendanceRecord.check_in_time)
            .all()
        )
        from collections import defaultdict

        buckets = defaultdict(list)
        for record in records:
            key = record.check_in_time.replace(microsecond=0)
            buckets[key].append(record)

        for group in buckets.values():
            if len(group) >= 3:
                students = [
                    {
                        "id": record.student.id,
                        "name": record.student.name,
                        "registration_number": record.student.registration_number,
                    }
                    for record in group
                ]
                break
    elif alert.student:
        students = [
            {
                "id": alert.student.id,
                "name": alert.student.name,
                "registration_number": alert.student.registration_number,
            }
        ]

    return students


def fraud_alert_payload(alert):
    students = related_students_for_alert(alert)
    primary = alert.student
    return {
        "id": alert.id,
        "alert_type": alert.alert_type,
        "alert_label": ALERT_LABELS.get(alert.alert_type, alert.alert_type.replace("_", " ").title()),
        "description": alert.description,
        "severity": alert.severity,
        "session_id": alert.session_id,
        "course_code": alert.session.lecture.course.code if alert.session else "",
        "course_name": alert.session.lecture.course.name if alert.session else "",
        "lecture_title": alert.session.lecture.title if alert.session else "",
        "student_name": primary.name if primary else "",
        "registration_number": primary.registration_number if primary else "",
        "students": students,
        "created_at": alert.created_at.isoformat(),
    }


def group_fraud_alerts(alerts):
    grouped = {}
    for alert in alerts:
        payload = fraud_alert_payload(alert)
        student_keys = tuple(sorted(student["registration_number"] for student in payload["students"]))
        group_key = (alert.alert_type, alert.session_id, student_keys or (alert.id,))

        if group_key not in grouped:
            grouped[group_key] = {
                **payload,
                "ids": [alert.id],
            }
        else:
            grouped[group_key]["ids"].append(alert.id)

    return list(grouped.values())
