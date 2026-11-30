"""Các bảng cho workspace Personal và phiên làm mới độc lập với membership."""

from __future__ import annotations

from datetime import datetime

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.db.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class PersonalWorkspace(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Không gian cá nhân do một tài khoản sở hữu, không cần organization/membership."""

    __tablename__ = "personal_workspaces"
    __table_args__ = (
        sa.UniqueConstraint("user_id", name="uq_personal_workspaces_user_id"),
    )

    user_id: Mapped[str] = mapped_column(
        sa.String(36),
        sa.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(sa.String(200), nullable=False)
    is_active: Mapped[bool] = mapped_column(
        sa.Boolean,
        default=True,
        server_default=sa.true(),
        nullable=False,
    )

    user = relationship("User")


class PersonalRefreshTokenSession(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Phiên refresh token Personal; không chứa organization_id hoặc membership_id."""

    __tablename__ = "personal_refresh_token_sessions"

    user_id: Mapped[str] = mapped_column(
        sa.String(36),
        sa.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    workspace_id: Mapped[str] = mapped_column(
        sa.String(36),
        sa.ForeignKey("personal_workspaces.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    jti: Mapped[str] = mapped_column(sa.String(64), unique=True, nullable=False)
    token_hash: Mapped[str] = mapped_column(sa.String(64), unique=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True), nullable=True)
    replaced_by_jti: Mapped[str | None] = mapped_column(sa.String(64), nullable=True)
