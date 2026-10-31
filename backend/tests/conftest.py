import os
from pathlib import Path

TEST_DATABASE = Path(__file__).resolve().parents[1] / "test_crowdguard.db"
if TEST_DATABASE.exists():
    TEST_DATABASE.unlink()

os.environ["APP_ENV"] = "test"
os.environ["REQUIRE_AUTH"] = "false"
os.environ["AUTO_CREATE_SCHEMA"] = "true"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DATABASE.as_posix()}"
os.environ["JWT_SECRET_KEY"] = "test-only-signing-key-with-adequate-length"
os.environ["ADMIN_USERNAME"] = ""
os.environ["ADMIN_PASSWORD"] = ""

from app.database import Base, engine  # noqa: E402
from app import models  # noqa: E402,F401

Base.metadata.create_all(bind=engine)


def pytest_sessionfinish(session, exitstatus):
    engine.dispose()
    if TEST_DATABASE.exists():
        TEST_DATABASE.unlink()
