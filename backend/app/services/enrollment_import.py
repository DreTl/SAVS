import csv
import io

from ..extensions import db
from ..models import Enrollment, Student
from ..validators import validate_registration_number


NAME_HEADERS = ("full_name", "name", "student_name")
REG_HEADERS = ("registration_number", "reg", "registration", "reg_no")


def _normalize_header(value):
    return (value or "").strip().lower().replace(" ", "_")


def _pick_field(row, candidates):
    for key, value in row.items():
        if _normalize_header(key) in candidates:
            return (value or "").strip()
    return ""


def import_course_enrollments(course, rows):
    created = 0
    enrolled = 0
    already_enrolled = 0
    errors = []

    for index, row in enumerate(rows, start=2):
        if not any((value or "").strip() for value in row.values()):
            continue

        registration_raw = _pick_field(row, REG_HEADERS)
        name = _pick_field(row, NAME_HEADERS)

        if not registration_raw:
            errors.append({"row": index, "message": "Missing registration_number"})
            continue

        try:
            registration_number = validate_registration_number(registration_raw)
        except ValueError as error:
            errors.append({"row": index, "message": str(error)})
            continue

        if not name:
            errors.append({"row": index, "message": "Missing full_name"})
            continue

        student = Student.query.filter(
            db.func.upper(Student.registration_number) == registration_number
        ).first()

        if not student:
            student = Student(registration_number=registration_number, name=name)
            db.session.add(student)
            db.session.flush()
            created += 1
        elif student.name != name:
            student.name = name

        existing = Enrollment.query.filter_by(
            student_id=student.id, course_id=course.id
        ).first()
        if existing:
            already_enrolled += 1
            continue

        db.session.add(Enrollment(student_id=student.id, course_id=course.id))
        enrolled += 1

    db.session.commit()
    return {
        "created": created,
        "enrolled": enrolled,
        "already_enrolled": already_enrolled,
        "errors": errors,
        "total_processed": created + enrolled + already_enrolled + len(errors),
    }


def parse_csv_upload(file_storage):
    raw = file_storage.read()
    if not raw:
        raise ValueError("Uploaded file is empty")

    text = raw.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise ValueError("CSV must include a header row")

    normalized_fields = {_normalize_header(field) for field in reader.fieldnames}
    if not normalized_fields.intersection(REG_HEADERS):
        raise ValueError("CSV must include a registration_number column")
    if not normalized_fields.intersection(NAME_HEADERS):
        raise ValueError("CSV must include a full_name (or name) column")

    rows = list(reader)
    if not rows:
        raise ValueError("CSV file has no data rows")

    return rows
