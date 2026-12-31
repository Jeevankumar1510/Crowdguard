from fastapi.testclient import TestClient

from app.auth import hash_password, verify_password
from app.database import SessionLocal
from app.main import app, settings
from app.models import User


def test_password_hash_is_salted_and_verified() -> None:
    first_hash = hash_password("Correct Horse Battery 9!")
    second_hash = hash_password("Correct Horse Battery 9!")
    assert first_hash != second_hash
    assert verify_password("Correct Horse Battery 9!", first_hash)
    assert not verify_password("incorrect password", first_hash)


def test_protected_api_requires_login_and_sets_http_only_cookie() -> None:
    session = SessionLocal()
    password = "Correct Horse Battery 9!"
    try:
        session.add(
            User(
                username="security-test",
                password_hash=hash_password(password),
                role="admin",
                is_active=True,
            )
        )
        session.commit()
    finally:
        session.close()

    original_auth = settings.require_auth
    object.__setattr__(settings, "require_auth", True)
    try:
        with TestClient(app) as client:
            denied = client.get(
                "/api/v1/cameras",
                headers={"Origin": "http://localhost:3000"},
            )
            assert denied.status_code == 401
            assert denied.headers["x-frame-options"] == "DENY"
            assert denied.headers["access-control-allow-origin"] == "http://localhost:3000"
            assert denied.headers["access-control-allow-credentials"] == "true"

            login = client.post(
                "/api/v1/auth/login",
                json={"username": "security-test", "password": password},
            )
            assert login.status_code == 200
            assert "token" not in login.json()
            cookie = login.cookies.get("crowdguard_access_token")
            assert cookie
            assert "httponly" in login.headers["set-cookie"].lower()

            allowed = client.get("/api/v1/cameras")
            assert allowed.status_code == 200
            audit_entries = client.get("/api/v1/security/audit-log")
            assert audit_entries.status_code == 200
            assert any(entry["path"] == "/api/v1/cameras" for entry in audit_entries.json())
            client.post("/api/v1/auth/logout")
            assert client.get("/api/v1/cameras").status_code == 401
    finally:
        object.__setattr__(settings, "require_auth", original_auth)
