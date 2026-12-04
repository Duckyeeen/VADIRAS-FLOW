"""Các bảng cơ sở dữ liệu cho Dự án Khách hàng, Thành viên Dự án và Lời mời tham gia Dự án."""

from __future__ import annotations

from datetime import datetime
from enum import Enum

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.db.mixins import OrgScopedMixin, TimestampMixin, UUIDPrimaryKeyMixin


class ProjectKind(str, Enum):
    """Phân loại dự án: dự án khách hàng thông thường hoặc dự án cách ly nội bộ."""

    CUSTOMER_PROJECT = "CUSTOMER_PROJECT"
    INTERNAL_QUARANTINE = "INTERNAL_QUARANTINE"


class ProjectStatus(str, Enum):
    """Trạng thái hoạt động của dự án."""

    ACTIVE = "ACTIVE"
    CLOSED = "CLOSED"
    ARCHIVED = "ARCHIVED"


class ProjectMemberRole(str, Enum):
    """Vai trò thành viên phía khách hàng trong phạm vi một dự án."""

    CUSTOMER_ADMIN = "CUSTOMER_ADMIN"
    CUSTOMER_MEMBER = "CUSTOMER_MEMBER"
    CUSTOMER_VIEWER = "CUSTOMER_VIEWER"


class ProjectMemberStatus(str, Enum):
    """Trạng thái thành viên dự án."""

    ACTIVE = "ACTIVE"
    REMOVED = "REMOVED"


class ProjectInvitationStatus(str, Enum):
    """Trạng thái vòng đời của một lời mời tham gia dự án."""

    PENDING = "pending"
    ACCEPTED = "accepted"
    DECLINED = "declined"
    REVOKED = "revoked"
    EXPIRED = "expired"


class Project(UUIDPrimaryKeyMixin, OrgScopedMixin, TimestampMixin, Base):
    """Dự án thuộc một tổ chức và gắn cố định với một mã tài khoản khách hàng (`customer_account_ref`)."""

    __tablename__ = "projects"
    __table_args__ = (
        sa.UniqueConstraint("organization_id", "code", name="uq_projects_org_code"),
    )

    code: Mapped[str] = mapped_column(sa.String(64), nullable=False)
    name: Mapped[str] = mapped_column(sa.String(200), nullable=False)
    description: Mapped[str] = mapped_column(sa.Text, default="", nullable=False)
    customer_account_ref: Mapped[str] = mapped_column(sa.String(128), nullable=False, index=True)
    project_kind: Mapped[str] = mapped_column(
        sa.String(32),
        default=ProjectKind.CUSTOMER_PROJECT.value,
        nullable=False,
        index=True,
    )
    status: Mapped[str] = mapped_column(
        sa.String(32),
        default=ProjectStatus.ACTIVE.value,
        nullable=False,
        index=True,
    )
    created_by_user_id: Mapped[str] = mapped_column(
        sa.String(36),
        sa.ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    closed_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True), nullable=True)

    organization = relationship("Organization")
    members: Mapped[list[ProjectMember]] = relationship("ProjectMember", back_populates="project")


class ProjectMember(UUIDPrimaryKeyMixin, OrgScopedMixin, TimestampMixin, Base):
    """Quan hệ thành viên dự án dành riêng cho Customer (không tạo `Membership` cấp tổ chức)."""

    __tablename__ = "project_members"
    __table_args__ = (
        sa.UniqueConstraint("project_id", "user_id", name="uq_project_members_project_user"),
    )

    project_id: Mapped[str] = mapped_column(
        sa.String(36),
        sa.ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[str] = mapped_column(
        sa.String(36),
        sa.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role: Mapped[str] = mapped_column(
        sa.String(32),
        default=ProjectMemberRole.CUSTOMER_MEMBER.value,
        nullable=False,
    )
    status: Mapped[str] = mapped_column(
        sa.String(32),
        default=ProjectMemberStatus.ACTIVE.value,
        nullable=False,
        index=True,
    )
    joined_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), nullable=False)
    removed_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True), nullable=True)
    invited_by_user_id: Mapped[str | None] = mapped_column(
        sa.String(36),
        sa.ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    project: Mapped[Project] = relationship("Project", back_populates="members")
    user = relationship("User", foreign_keys=[user_id])


class ProjectInvitation(UUIDPrimaryKeyMixin, OrgScopedMixin, TimestampMixin, Base):
    """Lời mời tham gia dự án gửi tới một địa chỉ email đã chuẩn hóa `trim().lower()`."""

    __tablename__ = "project_invitations"
    __table_args__ = (
        sa.Index(
            "uq_project_invitations_pending_email",
            "project_id",
            "invited_email",
            unique=True,
            sqlite_where=sa.text("status = 'pending'"),
            postgresql_where=sa.text("status = 'pending'"),
        ),
    )

    project_id: Mapped[str] = mapped_column(
        sa.String(36),
        sa.ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    invited_email: Mapped[str] = mapped_column(sa.String(254), nullable=False, index=True)
    role: Mapped[str] = mapped_column(
        sa.String(32),
        default=ProjectMemberRole.CUSTOMER_MEMBER.value,
        nullable=False,
    )
    status: Mapped[str] = mapped_column(
        sa.String(32),
        default=ProjectInvitationStatus.PENDING.value,
        nullable=False,
        index=True,
    )
    invited_by_user_id: Mapped[str | None] = mapped_column(
        sa.String(36),
        sa.ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    expires_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), nullable=False)
    seen_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True), nullable=True)
    responded_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True), nullable=True)
    responded_by_user_id: Mapped[str | None] = mapped_column(
        sa.String(36),
        sa.ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    revoked_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True), nullable=True)
    revoked_by_user_id: Mapped[str | None] = mapped_column(
        sa.String(36),
        sa.ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    project: Mapped[Project] = relationship("Project")
