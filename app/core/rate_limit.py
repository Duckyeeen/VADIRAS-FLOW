"""Bộ giới hạn tần suất theo cửa sổ trượt (Sliding Window) chống brute-force các tuyến xác thực."""

from __future__ import annotations

from collections import defaultdict, deque
import threading
import time

from fastapi import Request

from app.core.config import Settings
from app.core.errors import AppError


class SlidingWindowRateLimiter:
    """Bộ đếm cửa sổ trượt an toàn luồng, gắn riêng trên từng thực thể ứng dụng (`app.state`)."""

    def __init__(self, *, max_attempts: int = 10, window_seconds: int = 60) -> None:
        self._max_attempts = max(1, max_attempts)
        self._window_seconds = max(1, window_seconds)
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check_and_consume(self, key: str, *, now: float | None = None) -> tuple[bool, int]:
        """Kiểm tra và ghi nhận một lượt yêu cầu; trả về `(cho_phep, so_luot_con_lai)`."""
        current = now if now is not None else time.monotonic()
        cutoff = current - float(self._window_seconds)
        with self._lock:
            dq = self._buckets[key]
            while dq and dq[0] <= cutoff:
                dq.popleft()
            if len(dq) >= self._max_attempts:
                return False, 0
            dq.append(current)
            return True, max(0, self._max_attempts - len(dq))

    def clear(self) -> None:
        """Xóa toàn bộ bộ đếm (dùng khi kiểm thử)."""
        with self._lock:
            self._buckets.clear()


def _extract_client_ip(request: Request) -> str:
    forwarded = request.headers.get("X-Forwarded-For", "").split(",")[0].strip()
    if forwarded:
        return forwarded
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def enforce_auth_rate_limit(
    request: Request,
    *,
    bucket: str,
    identifier: str = "",
) -> None:
    """Cưỡng chế giới hạn tần suất cho các tuyến đăng nhập, đăng ký, xác minh và đặt lại mật khẩu."""
    settings: Settings | None = getattr(request.app.state, "settings", None)
    if settings is not None and not settings.auth_rate_limit_enabled:
        return

    limiter: SlidingWindowRateLimiter | None = getattr(request.app.state, "auth_rate_limiter", None)
    if limiter is None:
        max_attempts = settings.auth_rate_limit_max_attempts if settings else 10
        window_seconds = settings.auth_rate_limit_window_seconds if settings else 60
        limiter = SlidingWindowRateLimiter(max_attempts=max_attempts, window_seconds=window_seconds)
        request.app.state.auth_rate_limiter = limiter

    ip = _extract_client_ip(request)
    ident = identifier.strip().lower() or "-"
    key = f"{bucket}:{ip}:{ident}"
    allowed, _ = limiter.check_and_consume(key)
    if not allowed:
        raise AppError(
            code="AUTH_RATE_LIMITED",
            message="Quá nhiều yêu cầu xác thực trong thời gian ngắn, vui lòng thử lại sau.",
            status_code=429,
        )
