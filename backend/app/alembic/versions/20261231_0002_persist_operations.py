"""Persist video jobs, knowledge chunks, dispatch actions, and incident sites.

Revision ID: 20261231_0002
Revises: 20261031_0001
Create Date: 2026-12-31
"""

from alembic import op
import sqlalchemy as sa

revision = "20261231_0002"
down_revision = "20261031_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("cameras") as batch_op:
        batch_op.alter_column("status", server_default="unknown")
        batch_op.alter_column("occupancy", nullable=True)
        batch_op.alter_column("health_score", nullable=True)

    with op.batch_alter_table("incidents") as batch_op:
        batch_op.add_column(
            sa.Column("site", sa.String(length=128), nullable=False, server_default="Unspecified")
        )

    with op.batch_alter_table("safety_documents") as batch_op:
        batch_op.add_column(
            sa.Column(
                "created_at",
                sa.DateTime(),
                nullable=False,
                server_default=sa.func.current_timestamp(),
            )
        )
        batch_op.alter_column(
            "source",
            existing_type=sa.String(length=128),
            type_=sa.String(length=512),
            existing_nullable=False,
        )
        batch_op.create_unique_constraint("uq_safety_documents_title", ["title"])

    op.create_table(
        "video_processing_jobs",
        sa.Column("id", sa.String(length=32), primary_key=True),
        sa.Column("filename", sa.String(length=255), nullable=False),
        sa.Column("original_name", sa.String(length=255), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="queued"),
        sa.Column("progress", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("frames_total", sa.Integer(), nullable=True),
        sa.Column("frames_processed", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column("stored_path", sa.Text(), nullable=True),
        sa.Column("detections", sa.JSON(), nullable=False),
        sa.Column("threat_detections", sa.JSON(), nullable=False),
        sa.Column("processing_mode", sa.String(length=32), nullable=False, server_default="live"),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_video_processing_jobs_status", "video_processing_jobs", ["status"])
    op.create_index("ix_video_processing_jobs_updated_at", "video_processing_jobs", ["updated_at"])

    op.create_table(
        "dispatch_actions",
        sa.Column("id", sa.String(length=128), primary_key=True),
        sa.Column("team", sa.String(length=128), nullable=False),
        sa.Column("task", sa.Text(), nullable=False),
        sa.Column("priority", sa.String(length=32), nullable=False, server_default="medium"),
        sa.Column("eta_minutes", sa.Integer(), nullable=False, server_default="10"),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="assigned"),
        sa.Column("channel", sa.String(length=64), nullable=False, server_default="radio"),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )

    op.create_table(
        "safety_document_chunks",
        sa.Column("id", sa.String(length=32), primary_key=True),
        sa.Column("document_name", sa.String(length=255), nullable=False),
        sa.Column("source_path", sa.String(length=512), nullable=False),
        sa.Column("chunk_index", sa.Integer(), nullable=False),
        sa.Column("section", sa.String(length=128), nullable=False, server_default="overview"),
        sa.Column("page", sa.Integer(), nullable=True),
        sa.Column("text", sa.Text(), nullable=False),
    )
    op.create_index("ix_safety_document_chunks_document_name", "safety_document_chunks", ["document_name"])


def downgrade() -> None:
    op.drop_index("ix_safety_document_chunks_document_name", table_name="safety_document_chunks")
    op.drop_table("safety_document_chunks")
    op.drop_table("dispatch_actions")
    op.drop_index("ix_video_processing_jobs_updated_at", table_name="video_processing_jobs")
    op.drop_index("ix_video_processing_jobs_status", table_name="video_processing_jobs")
    op.drop_table("video_processing_jobs")
    with op.batch_alter_table("safety_documents") as batch_op:
        batch_op.drop_constraint("uq_safety_documents_title", type_="unique")
        batch_op.alter_column(
            "source",
            existing_type=sa.String(length=512),
            type_=sa.String(length=128),
            existing_nullable=False,
        )
        batch_op.drop_column("created_at")
    with op.batch_alter_table("incidents") as batch_op:
        batch_op.drop_column("site")
    with op.batch_alter_table("cameras") as batch_op:
        batch_op.alter_column("occupancy", nullable=False)
        batch_op.alter_column("health_score", nullable=False)
