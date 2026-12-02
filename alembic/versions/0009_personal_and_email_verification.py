"""Bổ sung xác minh email, khôi phục mật khẩu, phiên tài khoản và không gian Personal.

Mã bản nâng cấp: 0009_personal_and_email_verification
Kế thừa từ: 0008_memory_and_observability
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0009_personal_and_email_verification"
down_revision: str | tuple[str, ...] | None = "0008_memory_and_observability"
branch_labels: str | tuple[str, ...] | None = None
depends_on: str | tuple[str, ...] | None = None

JSON_TYPE = sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql")


def upgrade() -> None:
    """Thêm cột xác minh email và 7 bảng phục vụ tài khoản độc lập + không gian Personal."""
    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(sa.Column("email_verified_at", sa.DateTime(timezone=True), nullable=True))

    op.create_table(
        "email_verification_tokens",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="fk_email_verification_tokens_user_id_users", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_email_verification_tokens"),
        sa.UniqueConstraint("token_hash", name="uq_email_verification_tokens_token_hash"),
    )
    op.create_index("ix_email_verification_tokens_user_id", "email_verification_tokens", ["user_id"])
    op.create_index("ix_email_verification_tokens_email", "email_verification_tokens", ["email"])
    op.create_index("ix_email_verification_tokens_token_hash", "email_verification_tokens", ["token_hash"], unique=True)

    op.create_table(
        "password_reset_tokens",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="fk_password_reset_tokens_user_id_users", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_password_reset_tokens"),
        sa.UniqueConstraint("token_hash", name="uq_password_reset_tokens_token_hash"),
    )
    op.create_index("ix_password_reset_tokens_user_id", "password_reset_tokens", ["user_id"])
    op.create_index("ix_password_reset_tokens_token_hash", "password_reset_tokens", ["token_hash"], unique=True)

    op.create_table(
        "user_refresh_token_sessions",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("jti", sa.String(length=64), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("replaced_by_jti", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="fk_user_refresh_token_sessions_user_id_users", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_user_refresh_token_sessions"),
        sa.UniqueConstraint("token_hash", name="uq_user_refresh_token_sessions_token_hash"),
    )
    op.create_index("ix_user_refresh_token_sessions_user_id", "user_refresh_token_sessions", ["user_id"])
    op.create_index("ix_user_refresh_token_sessions_jti", "user_refresh_token_sessions", ["jti"], unique=True)

    op.create_table(
        "personal_workspaces",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("settings_json", JSON_TYPE, nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("deletion_requested_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("scheduled_purge_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="fk_personal_workspaces_user_id_users", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_personal_workspaces"),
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
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="fk_personal_refresh_token_sessions_user_id_users", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["workspace_id"], ["personal_workspaces.id"], name="fk_personal_refresh_token_sessions_workspace_id_personal_workspaces", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_personal_refresh_token_sessions"),
        sa.UniqueConstraint("token_hash", name="uq_personal_refresh_token_sessions_token_hash"),
    )
    op.create_index("ix_personal_refresh_token_sessions_user_id", "personal_refresh_token_sessions", ["user_id"])
    op.create_index("ix_personal_refresh_token_sessions_workspace_id", "personal_refresh_token_sessions", ["workspace_id"])
    op.create_index("ix_personal_refresh_token_sessions_jti", "personal_refresh_token_sessions", ["jti"], unique=True)

    op.create_table(
        "personal_data_exports",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("workspace_id", sa.String(length=36), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("bundle_json", JSON_TYPE, nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="fk_personal_data_exports_user_id_users", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["workspace_id"], ["personal_workspaces.id"], name="fk_personal_data_exports_workspace_id_personal_workspaces", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_personal_data_exports"),
    )
    op.create_index("ix_personal_data_exports_user_id", "personal_data_exports", ["user_id"])
    op.create_index("ix_personal_data_exports_workspace_id", "personal_data_exports", ["workspace_id"])

    op.create_table(
        "personal_activity_events",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("workspace_id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("event_type", sa.String(length=64), nullable=False),
        sa.Column("resource_type", sa.String(length=64), nullable=False),
        sa.Column("resource_id", sa.String(length=64), nullable=False),
        sa.Column("summary", sa.String(length=500), nullable=False),
        sa.Column("metadata_json", JSON_TYPE, nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="fk_personal_activity_events_user_id_users", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["workspace_id"], ["personal_workspaces.id"], name="fk_personal_activity_events_workspace_id_personal_workspaces", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_personal_activity_events"),
    )
    op.create_index("ix_personal_activity_events_workspace_id", "personal_activity_events", ["workspace_id"])
    op.create_index("ix_personal_activity_events_user_id", "personal_activity_events", ["user_id"])
    op.create_index("ix_personal_activity_events_event_type", "personal_activity_events", ["event_type"])
    op.create_index("ix_personal_activity_events_occurred_at", "personal_activity_events", ["occurred_at"])


def downgrade() -> None:
    """Gỡ bỏ 7 bảng và cột `users.email_verified_at` của bản nâng cấp 0009."""
    op.drop_table("personal_activity_events")
    op.drop_table("personal_data_exports")
    op.drop_table("personal_refresh_token_sessions")
    op.drop_table("personal_workspaces")
    op.drop_table("user_refresh_token_sessions")
    op.drop_table("password_reset_tokens")
    op.drop_table("email_verification_tokens")
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_column("email_verified_at")
