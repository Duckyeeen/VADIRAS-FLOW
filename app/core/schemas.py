"""Khuôn mẫu dữ liệu Pydantic gốc dùng chung cho toàn bộ các phân hệ API và quy trình."""

from __future__ import annotations

import re
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict

_EMAIL_LOCAL_RE = re.compile(r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$")
_EMAIL_LABEL_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$")


def validate_email_address(value: str) -> str:
    """Chuẩn hóa và kiểm tra cú pháp email (cho phép tên miền `.local` dùng trong seed/kiểm thử nội bộ)."""
    normalized = value.strip().lower()
    if len(normalized) < 3 or len(normalized) > 254 or "@" not in normalized:
        raise ValueError("Invalid email address")
    parts = normalized.split("@")
    if len(parts) != 2:
        raise ValueError("Invalid email address")
    local, domain = parts
    if (
        not local
        or len(local) > 64
        or local.startswith(".")
        or local.endswith(".")
        or ".." in local
        or not _EMAIL_LOCAL_RE.match(local)
    ):
        raise ValueError("Invalid email address")
    if not domain or len(domain) > 253 or "." not in domain:
        raise ValueError("Invalid email address")
    labels = domain.split(".")
    if len(labels) < 2 or any(not _EMAIL_LABEL_RE.match(lbl) for lbl in labels):
        raise ValueError("Invalid email address")
    return normalized


EmailAddressStr = Annotated[str, AfterValidator(validate_email_address)]


class ContractModel(BaseModel):
    """Mô hình dữ liệu gốc: chặn các trường lạ không khai báo và tự động cắt khoảng trắng dư ở đầu/cuối chuỗi."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
