"""Cầu nối kiểm tra hợp lệ, ẩn thông tin nhạy cảm và chống trùng lặp ủy quyền sang `app.adapters.validator`."""

from app.adapters.validator import validate_and_sanitize

__all__ = ["validate_and_sanitize"]
