import os
import secrets
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[2] / ".env", override=False)

_DEVELOPMENT_SECRET = secrets.token_urlsafe(48)
_CONFIGURED_JWT_SECRET = os.getenv("JWT_SECRET_KEY") or os.getenv("SECRET_KEY")
_JWT_SECRET_DEFAULT = (
    _CONFIGURED_JWT_SECRET
    if _CONFIGURED_JWT_SECRET is not None
    else (_DEVELOPMENT_SECRET if os.getenv("APP_ENV", "development") != "production" else "")
)


def _default_database_url() -> str:
    project_root = Path(__file__).resolve().parents[1]
    return f"sqlite:///{(project_root / 'crowdguard.db').as_posix()}"


@dataclass(frozen=True)
class Settings:
    app_name: str = "CrowdGuard AI"
    environment: str = os.getenv("APP_ENV", "development")
    database_url: str = os.getenv("DATABASE_URL", _default_database_url())
    redis_url: str = os.getenv("REDIS_URL", "redis://localhost:6379/0")
    qdrant_url: str = os.getenv("QDRANT_URL", "http://localhost:6333")
    embedding_model: str = os.getenv("EMBEDDING_MODEL", "BAAI/bge-small-en-v1.5")
    secret_key: str = os.getenv("SECRET_KEY") or _DEVELOPMENT_SECRET
    jwt_secret_key: str = _JWT_SECRET_DEFAULT
    jwt_algorithm: str = os.getenv("JWT_ALGORITHM", "HS256")
    jwt_expire_minutes: int = int(os.getenv("JWT_EXPIRE_MINUTES", "60"))
    allowed_origins: str = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000")
    max_upload_bytes: int = int(os.getenv("MAX_UPLOAD_BYTES", str(250 * 1024 * 1024)))
    yolo_model_path: str | None = os.getenv("YOLO_MODEL_PATH")
    fire_smoke_model_path: str | None = os.getenv("FIRE_SMOKE_MODEL_PATH")
    weapon_detector_model_path: str | None = os.getenv("WEAPON_DETECTOR_MODEL_PATH")
    debug: bool = os.getenv("DEBUG", "false").lower() == "true"
    allow_stub_detection: bool = os.getenv("CROWDGUARD_ALLOW_STUB_DETECTION", "false").lower() == "true"
    require_auth: bool = os.getenv("REQUIRE_AUTH", "true").lower() == "true"
    auto_create_schema: bool = os.getenv("AUTO_CREATE_SCHEMA", "true").lower() == "true"

    def validate(self) -> None:
        if self.jwt_algorithm != "HS256":
            raise RuntimeError("Only the HS256 JWT algorithm is supported")
        if self.environment == "production":
            if not self.jwt_secret_key or len(self.jwt_secret_key) < 32:
                raise RuntimeError("JWT_SECRET_KEY must be configured with at least 32 characters in production")
            if self.debug:
                raise RuntimeError("DEBUG must be false in production")
            if self.database_url.startswith("sqlite"):
                raise RuntimeError("Production deployments require PostgreSQL; SQLite is development-only")
            if self.auto_create_schema:
                raise RuntimeError("AUTO_CREATE_SCHEMA must be false in production; apply Alembic migrations")
        if self.jwt_expire_minutes < 1:
            raise RuntimeError("JWT_EXPIRE_MINUTES must be a positive integer")
        if self.jwt_expire_minutes > 1440:
            raise RuntimeError("JWT_EXPIRE_MINUTES cannot exceed 24 hours")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
