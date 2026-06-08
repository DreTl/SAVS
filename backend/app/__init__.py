from flask import Flask

from .config import Config, validate_production_config
from .database import register_cli
from .extensions import cors, db, jwt, migrate
from .routes.attendance import attendance_bp
from .routes.auth import auth_bp, courses_bp, students_bp


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)

    db.init_app(app)
    jwt.init_app(app)
    cors.init_app(app, resources={r"/api/*": {"origins": "*"}})
    migrate.init_app(app, db)

    app.register_blueprint(auth_bp)
    app.register_blueprint(courses_bp)
    app.register_blueprint(students_bp)
    app.register_blueprint(attendance_bp)

    register_cli(app)
    validate_production_config(app)

    @app.get("/api/health")
    def health():
        from sqlalchemy import text

        db_status = "ok"
        try:
            db.session.execute(text("SELECT 1"))
        except Exception:
            db_status = "error"

        return {
            "status": "ok",
            "service": "SAVS Flask API",
            "database": db_status,
        }

    return app


def prepare_database(app):
    """Apply migrations, legacy fixes, and optional demo seed."""
    from .database import prepare_database as _prepare

    _prepare(app)
