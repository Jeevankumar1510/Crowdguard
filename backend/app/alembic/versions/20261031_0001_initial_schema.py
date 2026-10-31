"""Create the initial CrowdGuard database schema.

Revision ID: 20261031_0001
Revises:
Create Date: 2026-10-31
"""

from alembic import op
import sqlalchemy as sa

revision = "20261031_0001"
down_revision = None
branch_labels = None
depends_on = None


def _has_table(table_name: str) -> bool:
    return sa.inspect(op.get_bind()).has_table(table_name)


def _ensure_index(name: str, table: str, columns: list[str], unique: bool = False) -> None:
    indexes = {index["name"] for index in sa.inspect(op.get_bind()).get_indexes(table)}
    if name not in indexes:
        op.create_index(name, table, columns, unique=unique)


def upgrade() -> None:
    if not _has_table("users"):
        op.create_table(
            "users",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("username", sa.String(length=128), nullable=False),
            sa.Column("password_hash", sa.String(length=255), nullable=False),
            sa.Column("role", sa.String(length=32), nullable=False, server_default="admin"),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        )
    _ensure_index("ix_users_id", "users", ["id"])
    _ensure_index("ix_users_username", "users", ["username"], unique=True)

    if not _has_table("audit_logs"):
        op.create_table(
            "audit_logs",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("event_type", sa.String(length=64), nullable=False),
            sa.Column("method", sa.String(length=16), nullable=False),
            sa.Column("path", sa.String(length=255), nullable=False),
            sa.Column("status_code", sa.Integer(), nullable=False, server_default="200"),
            sa.Column("user", sa.String(length=128), nullable=True),
            sa.Column("details", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )
    for column in ("id", "event_type", "method", "path", "status_code", "user"):
        _ensure_index(f"ix_audit_logs_{column}", "audit_logs", [column])

    if not _has_table("cameras"):
        op.create_table(
            "cameras",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("name", sa.String(length=128), nullable=False),
            sa.Column("site", sa.String(length=128), nullable=False),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="online"),
            sa.Column("occupancy", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("health_score", sa.Integer(), nullable=False, server_default="100"),
        )
    _ensure_index("ix_cameras_id", "cameras", ["id"])

    if not _has_table("videos"):
        op.create_table(
            "videos",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("camera_id", sa.Integer(), nullable=False),
            sa.Column("file_name", sa.String(length=255), nullable=False),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="queued"),
            sa.Column("processing_duration_seconds", sa.Float(), nullable=False, server_default="0"),
        )
    _ensure_index("ix_videos_id", "videos", ["id"])

    if not _has_table("incidents"):
        op.create_table(
            "incidents",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("severity", sa.String(length=32), nullable=False, server_default="medium"),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="new"),
            sa.Column("source", sa.String(length=128), nullable=False, server_default="vision"),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("notes", sa.Text(), nullable=True),
        )
    _ensure_index("ix_incidents_id", "incidents", ["id"])

    if not _has_table("workflow_runs"):
        op.create_table(
            "workflow_runs",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("workflow_name", sa.String(length=128), nullable=False),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="pending"),
            sa.Column("details", sa.Text(), nullable=True),
        )
    _ensure_index("ix_workflow_runs_id", "workflow_runs", ["id"])

    if not _has_table("safety_documents"):
        op.create_table(
            "safety_documents",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("source", sa.String(length=128), nullable=False, server_default="manual"),
            sa.Column("checksum", sa.String(length=128), nullable=False),
        )
    _ensure_index("ix_safety_documents_id", "safety_documents", ["id"])


def downgrade() -> None:
    for table in (
        "safety_documents",
        "workflow_runs",
        "incidents",
        "videos",
        "cameras",
        "audit_logs",
        "users",
    ):
        op.drop_table(table)
