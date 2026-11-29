"""Cầu nối tạo phiếu công việc trên hệ thống ngoài ủy quyền sang `app.adapters.ticket_connector`."""

from app.adapters.ticket_connector import create_ticket

__all__ = ["create_ticket"]
