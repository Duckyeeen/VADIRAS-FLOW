"""Cầu nối kiểm soát quy tắc cố định và phê duyệt ủy quyền sang `app.adapters.guardian`."""

from app.adapters.guardian import evaluate_actions

__all__ = ["evaluate_actions"]
