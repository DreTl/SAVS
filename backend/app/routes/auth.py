import re

from flask import Blueprint, jsonify, request
from flask_jwt_extended import create_access_token, get_jwt_identity, jwt_required

from ..extensions import db
from ..models import AttendanceSession, Course, Enrollment, Lecture, Student, User
from ..validators import validate_registration_number

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")
students_bp = Blueprint("students", __name__, url_prefix="/api/students")
courses_bp = Blueprint("courses", __name__, url_prefix="/api/courses")

EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
USERNAME_PATTERN = re.compile(r"^[a-zA-Z0-9_]{3,30}$")


def course_dict(course, include_lecture_count=False):
    data = {
        "id": course.id,
        "code": course.code,
        "name": course.name,
        "lecturer_name": course.lecturer.full_name or course.lecturer.username,
    }
    if include_lecture_count:
        data["lecture_count"] = len(course.lectures)
        data["student_count"] = len(course.enrollments)
    return data


def lecture_dict(lecture, include_session=False):
    data = {
        "id": lecture.id,
        "title": lecture.title,
        "course_id": lecture.course_id,
        "course_code": lecture.course.code,
        "course_name": lecture.course.name,
        "start_time": lecture.start_time.isoformat(),
    }
    if include_session:
        active = (
            AttendanceSession.query.filter_by(lecture_id=lecture.id, is_active=True)
            .order_by(AttendanceSession.created_at.desc())
            .first()
        )
        data["has_active_session"] = bool(active and not active.is_expired)
        data["active_session_id"] = active.id if active and active.is_active else None
    return data


def student_dict(student, include_courses=False, lecturer_id=None):
    data = {
        "id": student.id,
        "registration_number": student.registration_number,
        "name": student.name,
        "department": student.department,
        "phone_number": student.phone_number,
    }
    if include_courses:
        enrollments = student.enrollments
        if lecturer_id is not None:
            enrollments = [
                enrollment for enrollment in enrollments
                if enrollment.course.lecturer_id == lecturer_id
            ]
        data["courses"] = [
            {
                "id": enrollment.course.id,
                "code": enrollment.course.code,
                "name": enrollment.course.name,
            }
            for enrollment in enrollments
        ]
    return data


def get_owned_lecture(course_id, lecture_id, user_id):
    return Lecture.query.filter_by(
        id=lecture_id, course_id=course_id, lecturer_id=user_id
    ).first()


def get_owned_course(course_id, user_id):
    return Course.query.filter_by(id=course_id, lecturer_id=user_id).first()


def lecturer_can_access_student(user_id, student_id):
    return (
        Enrollment.query.join(Course)
        .filter(Course.lecturer_id == user_id, Enrollment.student_id == student_id)
        .first()
        is not None
    )


def students_for_lecturer_query(user_id):
    return (
        Student.query.join(Enrollment)
        .join(Course)
        .filter(Course.lecturer_id == user_id)
        .distinct()
    )


@auth_bp.post("/register")
def register():
    data = request.get_json() or {}
    username = data.get("username", "").strip()
    email = data.get("email", "").strip().lower()
    password = data.get("password", "")
    full_name = data.get("full_name", "").strip()

    if not all([username, email, password, full_name]):
        return jsonify({"message": "Name, username, email, and password are required"}), 400

    if len(password) < 6:
        return jsonify({"message": "Password must be at least 6 characters"}), 400

    if not USERNAME_PATTERN.match(username):
        return jsonify({"message": "Username must be 3-30 characters and use letters, numbers, or _"}), 400

    if not EMAIL_PATTERN.match(email):
        return jsonify({"message": "Enter a valid email address"}), 400

    if User.query.filter_by(username=username).first():
        return jsonify({"message": "Username already taken"}), 409

    if User.query.filter_by(email=email).first():
        return jsonify({"message": "Email already registered"}), 409

    user = User(
        username=username,
        email=email,
        full_name=full_name,
        role="lecturer",
    )
    user.set_password(password)
    db.session.add(user)
    db.session.commit()

    token = create_access_token(
        identity=str(user.id),
        additional_claims={"role": user.role, "username": user.username},
    )
    return jsonify(
        {
            "access_token": token,
            "user": {
                "id": user.id,
                "username": user.username,
                "full_name": user.full_name,
                "role": user.role,
                "email": user.email,
            },
        }
    ), 201


@auth_bp.post("/login")
def login():
    data = request.get_json() or {}
    username = data.get("username", "").strip()
    password = data.get("password", "")

    user = User.query.filter_by(username=username).first()
    if not user or not user.check_password(password):
        return jsonify({"message": "Invalid credentials"}), 401

    token = create_access_token(
        identity=str(user.id),
        additional_claims={"role": user.role, "username": user.username},
    )
    return jsonify(
        {
            "access_token": token,
            "user": {
                "id": user.id,
                "username": user.username,
                "full_name": user.full_name,
                "role": user.role,
                "email": user.email,
            },
        }
    )


@auth_bp.get("/me")
@jwt_required()
def me():
    user = db.session.get(User, int(get_jwt_identity()))
    if not user:
        return jsonify({"message": "Not found"}), 404
    return jsonify(
        {
            "id": user.id,
            "username": user.username,
            "full_name": user.full_name,
            "role": user.role,
            "email": user.email,
        }
    )


@courses_bp.get("")
@jwt_required()
def list_courses():
    user_id = int(get_jwt_identity())
    courses = Course.query.filter_by(lecturer_id=user_id).order_by(Course.code).all()
    return jsonify([course_dict(c, include_lecture_count=True) for c in courses])


@courses_bp.post("")
@jwt_required()
def create_course():
    user_id = int(get_jwt_identity())
    data = request.get_json() or {}
    code = data.get("code", "").strip().upper()
    name = data.get("name", "").strip()

    if not code or not name:
        return jsonify({"message": "Course code and name are required"}), 400

    if Course.query.filter_by(code=code).first():
        return jsonify({"message": "Course code already exists"}), 409

    course = Course(code=code, name=name, lecturer_id=user_id)
    db.session.add(course)
    db.session.commit()
    return jsonify(course_dict(course, include_lecture_count=True)), 201


@courses_bp.get("/<int:course_id>")
@jwt_required()
def get_course(course_id):
    user_id = int(get_jwt_identity())
    course = get_owned_course(course_id, user_id)
    if not course:
        return jsonify({"message": "Course not found"}), 404
    return jsonify(course_dict(course, include_lecture_count=True))


@courses_bp.get("/<int:course_id>/students")
@jwt_required()
def list_course_students(course_id):
    user_id = int(get_jwt_identity())
    course = get_owned_course(course_id, user_id)
    if not course:
        return jsonify({"message": "Course not found"}), 404

    students = (
        Student.query.join(Enrollment)
        .filter(Enrollment.course_id == course.id)
        .order_by(Student.registration_number)
        .all()
    )
    return jsonify([student_dict(student) for student in students])


@courses_bp.post("/<int:course_id>/enrollments")
@jwt_required()
def enroll_student(course_id):
    user_id = int(get_jwt_identity())
    course = get_owned_course(course_id, user_id)
    if not course:
        return jsonify({"message": "Course not found"}), 404

    data = request.get_json() or {}
    student_id = data.get("student_id")
    registration_number = data.get("registration_number", "").strip()

    if student_id:
        student = db.session.get(Student, student_id)
    elif registration_number:
        try:
            reg = validate_registration_number(registration_number)
        except ValueError as error:
            return jsonify({"message": str(error)}), 400
        student = Student.query.filter(
            db.func.upper(Student.registration_number) == reg
        ).first()
        if not student:
            name = data.get("name", "").strip()
            if not name:
                return jsonify(
                    {"message": "Student not found. Provide name to create a new student."}
                ), 404
            student = Student(
                registration_number=reg,
                name=name,
                department=data.get("department", "").strip(),
                phone_number=data.get("phone_number", "").strip(),
            )
            db.session.add(student)
            db.session.flush()
    else:
        return jsonify({"message": "student_id or registration_number is required"}), 400

    if not student:
        return jsonify({"message": "Student not found"}), 404

    existing = Enrollment.query.filter_by(student_id=student.id, course_id=course.id).first()
    if existing:
        return jsonify({"message": "Student is already enrolled in this course"}), 409

    enrollment = Enrollment(student_id=student.id, course_id=course.id)
    db.session.add(enrollment)
    db.session.commit()
    return jsonify({"message": "Student enrolled", "student": student_dict(student)}), 201


@courses_bp.delete("/<int:course_id>/enrollments/<int:student_id>")
@jwt_required()
def unenroll_student(course_id, student_id):
    user_id = int(get_jwt_identity())
    course = get_owned_course(course_id, user_id)
    if not course:
        return jsonify({"message": "Course not found"}), 404

    enrollment = Enrollment.query.filter_by(course_id=course.id, student_id=student_id).first()
    if not enrollment:
        return jsonify({"message": "Enrollment not found"}), 404

    db.session.delete(enrollment)
    db.session.commit()
    return jsonify({"message": "Student removed from course"})


@courses_bp.post("/<int:course_id>/enrollments/import")
@jwt_required()
def import_course_enrollments(course_id):
    from ..services import import_course_enrollments, parse_csv_upload

    user_id = int(get_jwt_identity())
    course = get_owned_course(course_id, user_id)
    if not course:
        return jsonify({"message": "Course not found"}), 404

    upload = request.files.get("file")
    if not upload:
        return jsonify({"message": "CSV file is required"}), 400

    try:
        rows = parse_csv_upload(upload)
        result = import_course_enrollments(course, rows)
    except ValueError as error:
        return jsonify({"message": str(error)}), 400

    return jsonify(result), 201


@courses_bp.get("/<int:course_id>/lectures")
@jwt_required()
def list_course_lectures(course_id):
    user_id = int(get_jwt_identity())
    course = get_owned_course(course_id, user_id)
    if not course:
        return jsonify({"message": "Course not found"}), 404

    lectures = (
        Lecture.query.filter_by(course_id=course.id, lecturer_id=user_id)
        .order_by(Lecture.start_time.desc())
        .all()
    )
    return jsonify([lecture_dict(lecture, include_session=True) for lecture in lectures])


@courses_bp.put("/<int:course_id>/lectures/<int:lecture_id>")
@jwt_required()
def update_course_lecture(course_id, lecture_id):
    user_id = int(get_jwt_identity())
    if not get_owned_course(course_id, user_id):
        return jsonify({"message": "Course not found"}), 404

    lecture = get_owned_lecture(course_id, lecture_id, user_id)
    if not lecture:
        return jsonify({"message": "Lecture not found"}), 404

    data = request.get_json() or {}
    title = data.get("title", "").strip()
    if not title:
        return jsonify({"message": "Lecture title is required"}), 400

    lecture.title = title
    db.session.commit()
    return jsonify(lecture_dict(lecture, include_session=True))


@courses_bp.delete("/<int:course_id>/lectures/<int:lecture_id>")
@jwt_required()
def delete_course_lecture(course_id, lecture_id):
    user_id = int(get_jwt_identity())
    if not get_owned_course(course_id, user_id):
        return jsonify({"message": "Course not found"}), 404

    lecture = get_owned_lecture(course_id, lecture_id, user_id)
    if not lecture:
        return jsonify({"message": "Lecture not found"}), 404

    active = AttendanceSession.query.filter_by(lecture_id=lecture.id, is_active=True).first()
    if active:
        return jsonify({"message": "End the active session before deleting this lecture"}), 400

    db.session.delete(lecture)
    db.session.commit()
    return jsonify({"message": "Lecture deleted"})


@courses_bp.post("/<int:course_id>/lectures")
@jwt_required()
def create_course_lecture(course_id):
    user_id = int(get_jwt_identity())
    course = get_owned_course(course_id, user_id)
    if not course:
        return jsonify({"message": "Course not found"}), 404

    data = request.get_json() or {}
    title = data.get("title", "").strip()
    if not title:
        return jsonify({"message": "Lecture title is required"}), 400

    lecture = Lecture(course_id=course.id, lecturer_id=user_id, title=title)
    db.session.add(lecture)
    db.session.commit()
    return jsonify(lecture_dict(lecture, include_session=True)), 201


@courses_bp.get("/<int:course_id>/lectures/<int:lecture_id>")
@jwt_required()
def get_course_lecture(course_id, lecture_id):
    user_id = int(get_jwt_identity())
    if not get_owned_course(course_id, user_id):
        return jsonify({"message": "Course not found"}), 404

    lecture = get_owned_lecture(course_id, lecture_id, user_id)
    if not lecture:
        return jsonify({"message": "Lecture not found"}), 404

    return jsonify(lecture_dict(lecture, include_session=True))


@students_bp.get("")
@jwt_required()
def list_students():
    user_id = int(get_jwt_identity())
    course_id = request.args.get("course_id", type=int)

    if course_id:
        course = get_owned_course(course_id, user_id)
        if not course:
            return jsonify({"message": "Course not found"}), 404
        query = (
            Student.query.join(Enrollment)
            .filter(Enrollment.course_id == course.id)
        )
    else:
        query = students_for_lecturer_query(user_id)

    students = query.order_by(Student.registration_number).all()
    return jsonify([student_dict(student) for student in students])


@students_bp.post("")
@jwt_required()
def create_student():
    data = request.get_json() or {}
    name = data.get("name", "").strip()
    department = data.get("department", "").strip()
    phone_number = data.get("phone_number", "").strip()

    try:
        registration_number = validate_registration_number(data.get("registration_number", ""))
    except ValueError as error:
        return jsonify({"message": str(error)}), 400

    if not name:
        return jsonify({"message": "Student name is required"}), 400

    if Student.query.filter(
        db.func.upper(Student.registration_number) == registration_number
    ).first():
        return jsonify({"message": "Registration number already exists"}), 409

    student = Student(
        registration_number=registration_number,
        name=name,
        department=department,
        phone_number=phone_number,
    )
    db.session.add(student)
    db.session.commit()
    return jsonify(student_dict(student)), 201


@students_bp.get("/<int:student_id>")
@jwt_required()
def get_student(student_id):
    user_id = int(get_jwt_identity())
    student = db.session.get(Student, student_id)
    if not student or not lecturer_can_access_student(user_id, student_id):
        return jsonify({"message": "Student not found"}), 404
    return jsonify(student_dict(student, include_courses=True, lecturer_id=user_id))


@students_bp.put("/<int:student_id>")
@jwt_required()
def update_student(student_id):
    user_id = int(get_jwt_identity())
    student = db.session.get(Student, student_id)
    if not student or not lecturer_can_access_student(user_id, student_id):
        return jsonify({"message": "Student not found"}), 404

    data = request.get_json() or {}
    if "name" in data:
        name = data.get("name", "").strip()
        if not name:
            return jsonify({"message": "Student name cannot be empty"}), 400
        student.name = name
    if "department" in data:
        student.department = data.get("department", "").strip()
    if "phone_number" in data:
        student.phone_number = data.get("phone_number", "").strip()

    db.session.commit()
    return jsonify(student_dict(student))


@students_bp.delete("/<int:student_id>")
@jwt_required()
def delete_student(student_id):
    user_id = int(get_jwt_identity())
    student = db.session.get(Student, student_id)
    if not student or not lecturer_can_access_student(user_id, student_id):
        return jsonify({"message": "Student not found"}), 404

    db.session.delete(student)
    db.session.commit()
    return jsonify({"message": "Student deleted"})

