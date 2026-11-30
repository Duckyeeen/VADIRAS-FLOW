"""Thêm workspace và phiên refresh độc lập cho tài khoản Personal.

Revision ID: 0009_personal_workspaces
Revises: 0008_memory_and_observability
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision: str = "0009_personal_workspaces"
down_revision: str | None = "0008_memory_and_observability"
branch_labels: str | tuple[str, ...] | None = None
depends_on: str | tuple[str, ...] | None = None


def upgrade() -> None:
    op.create_table(
        "personal_workspaces",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", name="uq_personal_workspaces_user_id"),
    )
    op.create_index("ix_personal_workspaces_user_id", "personal_workspaces", ["user_id"])

    op.create_table(
        "personal_refresh_token_sessions",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("workspace_id", sa.String(length=36), nullable=False),
        sa.Column("jti", sa.String(length=64), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("replaced_by_jti", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["workspace_id"], ["personal_workspaces.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("jti", name="uq_personal_refresh_token_sessions_jti"),
        sa.UniqueConstraint("token_hash", name="uq_personal_refresh_token_sessions_token_hash"),
    )
    op.create_index(
        "ix_personal_refresh_token_sessions_user_id",
        "personal_refresh_token_sessions",
        ["user_id"],
    )
    op.create_index(
        "ix_personal_refresh_token_sessions_workspace_id",
        "personal_refresh_token_sessions",
        ["workspace_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_personal_refresh_token_sessions_workspace_id",
        table_name="personal_refresh_token_sessions",
    )
    op.drop_index(
        "ix_personal_refresh_token_sessions_user_id",
        table_name="personal_refresh_token_sessions",
    )
    op.drop_table("personal_refresh_token_sessions")
    op.drop_index("ix_personal_workspaces_user_id", table_name="personal_workspaces")
    op.drop_table("personal_workspaces")
