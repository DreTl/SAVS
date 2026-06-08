import os
import warnings
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
DEFAULT_DB_PATH = BACKEND_DIR / "app" / "savs.db"
MIN_SECRET_LENGTH = 32
WEAK_SECRET_MARKERS = ("dev-secret", "jwt-dev-secret", "change-me", "production-secret")

load_dotenv(ROOT_DIR / ".env")
load_dotenv(BACKEND_DIR / ".env")


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-change-in-production")
    SQLALCHEMY_DATABASE_URI = os.getenv(
        "DATABASE_URL",
        f"sqlite:///{DEFAULT_DB_PATH}",
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        "pool_pre_ping": True,
    }
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "jwt-dev-secret-change-in-production")
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=8)
    SESSION_PIN_EXPIRY_MINUTES = int(os.getenv("SESSION_PIN_EXPIRY_MINUTES", "5"))
    VERIFICATION_EXPIRY_SECONDS = int(os.getenv("VERIFICATION_EXPIRY_SECONDS", "120"))
    MIN_VERIFICATION_SCORE = float(os.getenv("MIN_VERIFICATION_SCORE", "0.6"))
    SEED_DEMO_DATA = os.getenv("SEED_DEMO_DATA", "false").lower() in ("1", "true", "yes")


def _is_weak_secret(value):
    if not value or len(value) < MIN_SECRET_LENGTH:
        return True
    lowered = value.lower()
    return any(marker in lowered for marker in WEAK_SECRET_MARKERS)


def validate_production_config(app):
    if os.getenv("FLASK_DEBUG", "false").lower() in ("1", "true", "yes"):
        return

    using_postgres = app.config["SQLALCHEMY_DATABASE_URI"].startswith("postgresql")
    if not using_postgres:
        warnings.warn(
            "Production deployments should use PostgreSQL (DATABASE_URL=postgresql://...). "
            "Run: docker compose up -d",
            stacklevel=2,
        )

    if _is_weak_secret(app.config.get("SECRET_KEY")):
        warnings.warn(
            "SECRET_KEY should be at least 32 random characters. "
            "Generate one with: openssl rand -hex 32",
            stacklevel=2,
        )

    if _is_weak_secret(app.config.get("JWT_SECRET_KEY")):
        warnings.warn(
            "JWT_SECRET_KEY should be at least 32 random characters. "
            "Generate one with: openssl rand -hex 32",
            stacklevel=2,
        )
