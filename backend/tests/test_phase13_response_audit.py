from datetime import datetime, timezone

from fastapi.testclient import TestClient

from app.database import SessionLocal
from app.main import app
from app.models import AuditLog

client = TestClient(app)


def test_response_audit_board_returns_metrics_and_items() -> None:
    session = SessionLocal()
    try:
        created_at = datetime.now(timezone.utc).replace(tzinfo=None)
        session.add_all(
            [
                AuditLog(
                    event_type="authentication_denied",
                    method="GET",
                    path="/api/v1/auth-test",
                    status_code=401,
                    details="Missing bearer token",
                    created_at=created_at,
                ),
                AuditLog(
                    event_type="http_request",
                    method="GET",
                    path="/api/v1/error-test",
                    status_code=500,
                    details="Internal server error",
                    created_at=created_at,
                ),
            ]
        )
        session.commit()
        expected_auth_denials = session.query(AuditLog).filter(
            AuditLog.event_type == "authentication_denied"
        ).count()
        expected_application_errors = session.query(AuditLog).filter(
            AuditLog.status_code >= 400,
            AuditLog.event_type != "authentication_denied",
        ).count()
    finally:
        session.close()

    response = client.get("/api/v1/operations/response-audit")

    assert response.status_code == 200
    payload = response.json()
    assert payload["title"]
    assert isinstance(payload["metrics"], list)
    assert isinstance(payload["items"], list)
    assert len(payload["metrics"]) == 3
    metrics = {metric["label"]: metric["value"] for metric in payload["metrics"]}
    assert metrics["Authentication denials"] == str(expected_auth_denials)
    assert metrics["Application errors"] == str(expected_application_errors)
    assert payload["items"]
    assert " " in payload["items"][0]["metric"]
    assert all(item["confidence"] is None for item in payload["items"])
