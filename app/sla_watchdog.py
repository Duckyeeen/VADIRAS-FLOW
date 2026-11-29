"""Cầu nối đánh giá thời hạn cam kết xử lý (SLA) ủy quyền sang `app.adapters.sla_watchdog`."""

from app.adapters.sla_watchdog import evaluate_sla

__all__ = ["evaluate_sla"]
