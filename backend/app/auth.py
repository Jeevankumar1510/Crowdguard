from __future__ import annotations

import base64
import hashlib
import hmac
import os
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import get_settings

settings = get_settings()
security = HTTPBearer(auto_error=False)
_PASSWORD_ITERATIONS = 600_000


class AuthError(Exception):
    pass


def hash_password(password: str) -> str:
    if len(password) < 12:
        raise ValueError("Password must contain at least 12 characters")
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, _PASSWORD_ITERATIONS)
    return "pbkdf2_sha256${}${}${}".format(
        _PASSWORD_ITERATIONS,
        base64.urlsafe_b64encode(salt).decode("ascii"),
        base64.urlsafe_b64encode(digest).decode("ascii"),
    )


def verify_password(password: str, password_hash: str) -> bool:
    try:
        algorithm, iterations, salt, expected = password_hash.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        decoded_salt = base64.urlsafe_b64decode(salt.encode("ascii"))
        decoded_expected = base64.urlsafe_b64decode(expected.encode("ascii"))
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), decoded_salt, int(iterations))
        return hmac.compare_digest(actual, decoded_expected)
    except (ValueError, TypeError):
        return False


def create_token(subject: str, extra_claims: dict[str, Any] | None = None) -> str:
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": subject,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.jwt_expire_minutes)).timestamp()),
        "type": "access",
    }
    if extra_claims:
        payload.update(extra_claims)
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_token(token: str) -> dict[str, Any]:
    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
        if payload.get("type") != "access" or not payload.get("sub"):
            raise AuthError("Invalid access token")
        return payload
    except jwt.PyJWTError as exc:
        raise AuthError("Invalid or expired token") from exc


def authenticate_token(token: str) -> dict[str, Any]:
    payload = decode_token(token)
    from app.database import SessionLocal
    from app.models import User

    session = SessionLocal()
    try:
        user = session.query(User).filter(User.username == payload["sub"]).first()
        if user is None or not user.is_active:
            raise AuthError("User is inactive or no longer exists")
        payload["role"] = user.role
        return payload
    finally:
        session.close()


def require_auth(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
) -> dict[str, Any]:
    if not settings.require_auth:
        return {"sub": "local-dev", "scope": "internal"}
    token = credentials.credentials if credentials is not None else request.cookies.get("crowdguard_access_token")
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    try:
        return authenticate_token(token)
    except AuthError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
