# Smart Attendance Verification System (SAVS)

Lecture-based attendance verification without smartphones, QR codes, GPS, or biometrics.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React.js, Tailwind CSS, Bootstrap 5 |
| Backend | Flask, Flask-JWT-Extended, SQLAlchemy, Flask-Migrate |
| Database | SQLite (dev) / PostgreSQL (production via Docker) |

## Student Check-In

1. **Quick Check-In** — Registration number + course code + 4-digit PIN (shown by lecturer)
2. **Assisted Check-In** — Lecturer marks student present on the platform when they have no device

## Lecturer workflow

1. **Register once** — one account for all courses
2. **Dashboard** — add courses (CS101, MTH201, …)
3. **Open a course** — manage **Students**, **Attendance**, and **Reports**
4. **Students tab** — add, edit, remove, or CSV-import enrolled students
5. **Attendance tab** — manage lectures and run live PIN sessions
6. **Reports tab** — analytics, fraud alerts, and export (CSV / Excel / PDF)

Students check in using the course code and PIN displayed during the session.

## Quick Start

### Backend

```bash
cd ~/SAVS
source venv/bin/activate
cd backend
python run.py
```

### Frontend

```bash
cd ~/SAVS/frontend
npm install
npm run dev
```

Open http://127.0.0.1:5173

## Database

SAVS uses **10 relational tables** managed with SQLAlchemy and **Alembic migrations** (Flask-Migrate):

| Table | Purpose |
|-------|---------|
| `users` | Lecturer accounts |
| `students` | Student registry (registration number, name, department) |
| `courses` | Courses owned by lecturers |
| `enrollments` | Which students belong to which courses |
| `lectures` | Scheduled lectures per course |
| `attendance_sessions` | Live PIN sessions for a lecture |
| `attendance_records` | Student check-ins (web or assisted) |
| `verification_prompts` | Live verification questions during a session |
| `verification_responses` | Student answers to prompts |
| `fraud_alerts` | Shared-device and simultaneous check-in alerts |

**Key rules enforced in the database layer:**
- One enrollment per student per course (unique constraint)
- One check-in per student per session (unique constraint)
- Students must be enrolled in a course before they can check in
- Foreign keys with cascade deletes keep related data consistent

### Local development (SQLite)

```bash
cd ~/SAVS
source venv/bin/activate
cd backend
export FLASK_APP=run:app
flask db upgrade          # apply migrations
python run.py             # starts API (no demo data by default)
flask db-status           # print row counts per table
```

Database file: `backend/app/savs.db` (created automatically).

### Getting started as a lecturer

1. Open http://127.0.0.1:5173/lecturer/register
2. Create your account (stored permanently in the database)
3. Sign in and add your courses, students, and lectures

Demo seed data is **disabled by default**. To load sample data for testing only:

```bash
SEED_DEMO_DATA=true flask seed-demo
```

### Production (PostgreSQL + Docker)

```bash
docker compose up --build
```

The backend entrypoint waits for PostgreSQL, runs `flask db upgrade`, then starts the API on port 5000.

Copy `.env.example` to `.env` to override secrets and `DATABASE_URL`.

Set `SEED_DEMO_DATA=true` only if you want optional sample lecturer/students for demos.

### Production deployment checklist

1. **Use PostgreSQL** (not SQLite):

```bash
docker compose up -d
```

2. **Set strong secrets** in `.env` (32+ random characters each):

```bash
openssl rand -hex 32   # use output for SECRET_KEY and JWT_SECRET_KEY
```

3. Copy `.env.example` to `.env` and set:

```env
DATABASE_URL=postgresql://savs:savs@db:5432/savs
SECRET_KEY=<64-char-hex-from-openssl>
JWT_SECRET_KEY=<64-char-hex-from-openssl>
SEED_DEMO_DATA=false
```

The backend warns on startup if weak secrets or SQLite are detected outside debug mode.

### Course reports & export

Each course **Reports** tab shows:

| Metric | Description |
|--------|-------------|
| Attendance rate | % of enrolled students marked present |
| Verification success rate | % of check-ins fully verified |
| Fraud alerts | Open suspicious-activity alerts |
| Avg class participation | Check-ins per session |

Lecturers can download attendance records as **CSV**, **Excel (.xlsx)**, or **PDF**.

## Pop-Up Messages

- Lecturer login / registration → **successfully login** / **successfully created**
- Student check-in (web or assisted) → **successfully submitted**
