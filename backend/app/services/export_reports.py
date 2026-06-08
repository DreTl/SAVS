import csv
import io
from datetime import datetime

from openpyxl import Workbook
from openpyxl.styles import Font
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from ..models import (
    AttendanceRecord,
    AttendanceSession,
    Course,
    Enrollment,
    FraudAlert,
    Lecture,
)


def _course_scope(course_id, lecturer_id):
    course = Course.query.filter_by(id=course_id, lecturer_id=lecturer_id).first()
    if not course:
        return None, [], [], []

    lectures = Lecture.query.filter_by(course_id=course.id).all()
    lecture_ids = [lecture.id for lecture in lectures]
    if not lecture_ids:
        return course, lectures, [], []

    sessions = AttendanceSession.query.filter(
        AttendanceSession.lecture_id.in_(lecture_ids)
    ).all()
    session_ids = [session.id for session in sessions]
    records = []
    if session_ids:
        records = AttendanceRecord.query.filter(
            AttendanceRecord.session_id.in_(session_ids)
        ).all()

    return course, lectures, sessions, records


def compute_course_analytics(course_id, lecturer_id):
    course, _lectures, sessions, records = _course_scope(course_id, lecturer_id)
    if not course:
        return None

    enrolled = Enrollment.query.filter_by(course_id=course.id).count()
    enrolled_ids = {
        enrollment.student_id
        for enrollment in Enrollment.query.filter_by(course_id=course.id).all()
    }

    students_present = {record.student_id for record in records if record.status == "present"}
    students_checked_in = {record.student_id for record in records}

    total_sessions = len(sessions)
    total_check_ins = len(records)
    present_count = sum(1 for record in records if record.status == "present")
    partial_count = sum(1 for record in records if record.status == "partial")
    flagged_count = sum(1 for record in records if record.status == "flagged")

    session_ids = [session.id for session in sessions]
    fraud_alerts = 0
    if session_ids:
        fraud_alerts = FraudAlert.query.filter(
            FraudAlert.session_id.in_(session_ids),
            FraudAlert.resolved.is_(False),
        ).count()

    attendance_rate = round((len(students_present) / enrolled) * 100, 1) if enrolled else 0.0
    participation_rate = round((len(students_checked_in) / enrolled) * 100, 1) if enrolled else 0.0
    verification_success_rate = (
        round((present_count / total_check_ins) * 100, 1) if total_check_ins else 0.0
    )
    average_class_participation = (
        round(total_check_ins / total_sessions, 1) if total_sessions else 0.0
    )

    return {
        "course_id": course.id,
        "course_code": course.code,
        "course_name": course.name,
        "enrolled_students": enrolled,
        "total_sessions": total_sessions,
        "total_check_ins": total_check_ins,
        "present_count": present_count,
        "partial_count": partial_count,
        "flagged_count": flagged_count,
        "fraud_alerts": fraud_alerts,
        "attendance_rate": attendance_rate,
        "participation_rate": participation_rate,
        "verification_success_rate": verification_success_rate,
        "average_class_participation": average_class_participation,
        "students_present": len(students_present),
        "students_checked_in": len(students_checked_in),
        "enrolled_not_checked_in": max(enrolled - len(students_checked_in & enrolled_ids), 0),
    }


def compute_lecturer_analytics(lecturer_id, course_id=None):
    if course_id:
        analytics = compute_course_analytics(course_id, lecturer_id)
        if not analytics:
            return None
        return {**analytics, "scope": "course"}

    courses = Course.query.filter_by(lecturer_id=lecturer_id).all()
    if not courses:
        return {
            "scope": "all",
            "enrolled_students": 0,
            "total_sessions": 0,
            "total_check_ins": 0,
            "present_count": 0,
            "partial_count": 0,
            "flagged_count": 0,
            "fraud_alerts": 0,
            "attendance_rate": 0.0,
            "participation_rate": 0.0,
            "verification_success_rate": 0.0,
            "average_class_participation": 0.0,
        }

    totals = {
        "enrolled_students": 0,
        "total_sessions": 0,
        "total_check_ins": 0,
        "present_count": 0,
        "partial_count": 0,
        "flagged_count": 0,
        "fraud_alerts": 0,
        "students_present": 0,
        "students_checked_in": 0,
        "enrolled_not_checked_in": 0,
    }
    rate_samples = []

    for course in courses:
        analytics = compute_course_analytics(course.id, lecturer_id)
        if not analytics:
            continue
        for key in totals:
            totals[key] += analytics.get(key, 0)
        rate_samples.append(analytics)

    count = len(rate_samples) or 1
    return {
        "scope": "all",
        **totals,
        "attendance_rate": round(sum(item["attendance_rate"] for item in rate_samples) / count, 1),
        "participation_rate": round(sum(item["participation_rate"] for item in rate_samples) / count, 1),
        "verification_success_rate": round(
            sum(item["verification_success_rate"] for item in rate_samples) / count, 1
        ),
        "average_class_participation": round(
            sum(item["average_class_participation"] for item in rate_samples) / count, 1
        ),
    }


def build_course_export_rows(course_id, lecturer_id):
    course, _lectures, sessions, records = _course_scope(course_id, lecturer_id)
    if not course:
        return None, []

    session_map = {session.id: session for session in sessions}
    rows = []
    for record in sorted(records, key=lambda item: item.check_in_time):
        session = session_map.get(record.session_id)
        if not session:
            continue
        rows.append(
            {
                "course_code": course.code,
                "course_name": course.name,
                "lecture_title": session.lecture.title,
                "session_date": session.created_at.strftime("%Y-%m-%d %H:%M"),
                "registration_number": record.student.registration_number,
                "student_name": record.student.name,
                "status": record.status,
                "verification_score": round(record.verification_score, 2),
                "check_in_method": record.check_in_method,
                "check_in_time": record.check_in_time.strftime("%Y-%m-%d %H:%M:%S"),
            }
        )
    return course, rows


EXPORT_HEADERS = [
    "course_code",
    "course_name",
    "lecture_title",
    "session_date",
    "registration_number",
    "student_name",
    "status",
    "verification_score",
    "check_in_method",
    "check_in_time",
]

EXPORT_LABELS = [
    "Course Code",
    "Course Name",
    "Lecture",
    "Session Date",
    "Registration Number",
    "Student Name",
    "Status",
    "Verification Score",
    "Check-In Method",
    "Check-In Time",
]


def export_course_csv(course_id, lecturer_id):
    course, rows = build_course_export_rows(course_id, lecturer_id)
    if not course:
        return None, None

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(EXPORT_LABELS)
    for row in rows:
        writer.writerow([row[key] for key in EXPORT_HEADERS])

    filename = f"{course.code}_attendance_{datetime.utcnow().strftime('%Y%m%d')}.csv"
    return filename, buffer.getvalue()


def export_course_xlsx(course_id, lecturer_id):
    course, rows = build_course_export_rows(course_id, lecturer_id)
    if not course:
        return None, None

    analytics = compute_course_analytics(course_id, lecturer_id)
    workbook = Workbook()
    summary = workbook.active
    summary.title = "Summary"
    summary.append(["SAVS Attendance Report"])
    summary.append(["Course", f"{course.code} — {course.name}"])
    summary.append(["Generated", datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC")])
    summary.append([])
    summary.append(["Metric", "Value"])
    summary.append(["Enrolled Students", analytics["enrolled_students"]])
    summary.append(["Attendance Rate (%)", analytics["attendance_rate"]])
    summary.append(["Verification Success Rate (%)", analytics["verification_success_rate"]])
    summary.append(["Average Class Participation", analytics["average_class_participation"]])
    summary.append(["Fraud Alerts", analytics["fraud_alerts"]])
    summary["A1"].font = Font(bold=True)

    sheet = workbook.create_sheet("Attendance Records")
    sheet.append(EXPORT_LABELS)
    for row in rows:
        sheet.append([row[key] for key in EXPORT_HEADERS])

    buffer = io.BytesIO()
    workbook.save(buffer)
    buffer.seek(0)
    filename = f"{course.code}_attendance_{datetime.utcnow().strftime('%Y%m%d')}.xlsx"
    return filename, buffer.getvalue()


def export_course_pdf(course_id, lecturer_id):
    course, rows = build_course_export_rows(course_id, lecturer_id)
    if not course:
        return None, None

    analytics = compute_course_analytics(course_id, lecturer_id)
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=landscape(A4))
    styles = getSampleStyleSheet()
    story = [
        Paragraph(f"SAVS Attendance Report — {course.code}", styles["Title"]),
        Paragraph(course.name, styles["Heading2"]),
        Spacer(1, 12),
        Paragraph(
            f"Attendance rate: {analytics['attendance_rate']}% | "
            f"Verification success: {analytics['verification_success_rate']}% | "
            f"Avg participation: {analytics['average_class_participation']} | "
            f"Fraud alerts: {analytics['fraud_alerts']}",
            styles["Normal"],
        ),
        Spacer(1, 16),
    ]

    table_data = [EXPORT_LABELS]
    for row in rows[:200]:
        table_data.append([str(row[key]) for key in EXPORT_HEADERS])

    if not rows:
        table_data.append(["No attendance records yet", "", "", "", "", "", "", "", "", ""])

    table = Table(table_data, repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#14b8a6")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.25, colors.grey),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.whitesmoke, colors.lightgrey]),
            ]
        )
    )
    story.append(table)
    doc.build(story)

    buffer.seek(0)
    filename = f"{course.code}_attendance_{datetime.utcnow().strftime('%Y%m%d')}.pdf"
    return filename, buffer.getvalue()
