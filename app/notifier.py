"""Cầu nối gửi thông báo kèm che giấu dữ liệu nhạy cảm ủy quyền sang `app.adapters.notifier`."""

from app.adapters.notifier import send_notification

__all__ = ["send_notification"]
