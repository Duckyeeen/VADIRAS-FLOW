"""Các bảng cơ sở dữ liệu cho không gian cá nhân (`PersonalWorkspace`), phiên, xuất dữ liệu và lịch sử."""

from __future__ import annotations

from datetime import datetime
from enum import Enum

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, JSONType
from app.db.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class PersonalExportStatus(str, Enum):
    """Trạng thái gói xuất dữ liệu cá nhân."""

    PENDING = "PENDING"
    READY = "READY"
    EXPIRED = "EXPIRED"


class PersonalWorkspace(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Không gian cá nhân riêng tư gắn với một tài khoản `User`, không cần tổ chức hay `Membership`."""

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
    settings_json: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    is_active: Mapped[bool] = mapped_column(
        sa.Boolean,
        default=True,
        server_default=sa.true(),
        nullable=False,
    )
    deletion_requested_at: Mapped[datetime | None] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=True,
    )
    scheduled_purge_at: Mapped[datetime | None] = mapped_column(
        sa.DateTime(timezone=True),
        nullable=True,
    )

    user = relationship("User")


class PersonalRefreshTokenSession(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Phiên thẻ làm mới JWT dành riêng cho không gian Personal (không có `organization_id`)."""

    __tablename__ = "personal_refresh_token_sessions"

    user_id: Mapped[str] = mapped_column(
        sa.String(36),
        sa.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    workspace_id: Mapped[str] = mapped_column(
        sa.String(36),
        sa.ForeignKey("personal_workspaces.id", name="fk_personal_refresh_sessions_ws_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    jti: Mapped[str] = mapped_column(sa.String(64), unique=True, nullable=False, index=True)
    token_hash: Mapped[str] = mapped_column(sa.String(64), unique=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True), nullable=True)
    replaced_by_jti: Mapped[str | None] = mapped_column(sa.String(64), nullable=True)


class PersonalDataExport(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bản ghi yêu cầu xuất dữ liệu cá nhân (tuyệt đối chỉ chứa dữ liệu `personal_workspace_id`)."""

    __tablename__ = "personal_data_exports"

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
    status: Mapped[str] = mapped_column(
        sa.String(32),
        default=PersonalExportStatus.READY.value,
        nullable=False,
    )
    bundle_json: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), nullable=False)


class PersonalActivityEvent(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Nhật ký hoạt động riêng tư trong `PersonalWorkspace` (tách biệt hoàn toàn khỏi `audit_logs` doanh nghiệp)."""

    __tablename__ = "personal_activity_events"

    workspace_id: Mapped[str] = mapped_column(
        sa.String(36),
        sa.ForeignKey("personal_workspaces.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[str] = mapped_column(
        sa.String(36),
        sa.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    event_type: Mapped[str] = mapped_column(sa.String(64), nullable=False, index=True)
    resource_type: Mapped[str] = mapped_column(sa.String(64), nullable=False)
    resource_id: Mapped[str] = mapped_column(sa.String(64), nullable=False)
    summary: Mapped[str] = mapped_column(sa.String(500), nullable=False)
    metadata_json: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), nullable=False, index=True)
