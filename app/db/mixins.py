"""Các nhóm cột dùng chung cho bảng dữ liệu: khóa chính UUID, dấu thời gian và mã tổ chức."""

from __future__ import annotations

from collections.abc import Callable, Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import datetime, timezone
import random
from uuid import UUID, uuid4

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column

_DETERMINISTIC_UUID_GEN: ContextVar[Callable[[], str] | None] = ContextVar(
    "_DETERMINISTIC_UUID_GEN",
    default=None,
)


def _next_uuid() -> str:
    """Sinh UUID mặc định; dùng bộ sinh tất định khi đang khởi tạo dữ liệu demo serverless."""
    gen = _DETERMINISTIC_UUID_GEN.get()
    if gen is not None:
        return gen()
    return str(uuid4())


@contextmanager
def deterministic_uuid_scope(seed: int = 20260401) -> Iterator[None]:
    """Bật bộ sinh UUID tất định trong phạm vi hiện tại để mọi instance serverless có chung ID demo."""
    rng = random.Random(seed)

    def _gen() -> str:
        # Đặt các bit phiên bản v4 & biến thể RFC 4122 cho chuỗi UUID hợp lệ chuẩn
        raw = rng.getrandbits(128)
        raw = (raw & ~(0xF << 76)) | (4 << 76)
        raw = (raw & ~(0x3 << 62)) | (2 << 62)
        return str(UUID(int=raw))

    token = _DETERMINISTIC_UUID_GEN.set(_gen)
    try:
        yield
    finally:
        _DETERMINISTIC_UUID_GEN.reset(token)


def utc_now() -> datetime:
    """Trả về thời điểm hiện tại theo chuẩn múi giờ UTC."""
    return datetime.now(timezone.utc)


class UUIDPrimaryKeyMixin:
    """Bổ sung cột khóa chính `id` dạng chuỗi UUID dài 36 ký tự."""

    id: Mapped[str] = mapped_column(
        sa.String(36),
        primary_key=True,
        default=_next_uuid,
    )


class TimestampMixin:
    """Bổ sung cặp cột `created_at` và `updated_at` có múi giờ UTC."""

    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
        nullable=False,
    )


class OrgScopedMixin:
    """Bắt buộc gắn mã tổ chức `organization_id` có chỉ mục để cô lập dữ liệu từng tổ chức."""

    organization_id: Mapped[str] = mapped_column(
        sa.String(36),
        sa.ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )


class DualScopeMixin:
    """Hỗ trợ dữ liệu thuộc đúng một chủ sở hữu: tổ chức (`organization_id`) hoặc cá nhân (`personal_workspace_id`)."""

    organization_id: Mapped[str | None] = mapped_column(
        sa.String(36),
        sa.ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    personal_workspace_id: Mapped[str | None] = mapped_column(
        sa.String(36),
        sa.ForeignKey("personal_workspaces.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
