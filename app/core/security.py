"""Các hàm bảo mật cốt lõi: băm mật khẩu Argon2id, tạo/kiểm tra thẻ JWT và chữ ký HMAC."""

from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

import jwt
from argon2 import PasswordHasher, Type
from argon2.exceptions import InvalidHashError, VerifyMismatchError

from .config import Settings
from .errors import AuthenticationError

# Khởi tạo bộ băm mật khẩu dùng thuật toán Argon2id theo khuyến nghị bảo mật hiện hành
_password_hasher = PasswordHasher(type=Type.ID)


def hash_password(plain_password: str) -> str:
    """Chuyển mật khẩu dạng văn bản thuần sang chuỗi băm an toàn bằng thuật toán Argon2id.

    Đầu vào: `plain_password` không được rỗng.
    Đầu ra: chuỗi băm Argon2id có chứa muối ngẫu nhiên riêng cho mỗi lần gọi.
    """
    if not plain_password:
        raise ValueError("Mật khẩu không được để trống.")
    return _password_hasher.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Đối chiếu mật khẩu người dùng nhập với chuỗi băm Argon2id đã lưu trong cơ sở dữ liệu.

    Đầu vào: `plain_password` (mật khẩu thô) và `password_hash` (chuỗi băm lưu trữ).
    Đầu ra: `True` nếu khớp hoàn toàn, `False` nếu sai hoặc chuỗi băm hỏng định dạng.
    """
    if not plain_password or not password_hash:
        return False
    try:
        return _password_hasher.verify(password_hash, plain_password)
    except (VerifyMismatchError, InvalidHashError):
        return False


def hash_token(raw_token: str) -> str:
    """Tính mã băm SHA-256 của thẻ dùng một lần hoặc thẻ làm mới trước khi lưu xuống cơ sở dữ liệu.

    Việc chỉ lưu mã băm giúp ngay cả khi dữ liệu bảng phiên hoặc bảng xác minh bị lộ
    cũng không thể dùng trực tiếp để chiếm quyền hoặc xác minh giả.
    """
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_one_time_token() -> tuple[str, str]:
    """Sinh cặp `(token_thô, mã_băm_sha256)` dùng một lần cho xác minh email hoặc đặt lại mật khẩu."""
    raw = secrets.token_urlsafe(32)
    return raw, hash_token(raw)


def create_access_token(
    *,
    user_id: str,
    organization_id: str,
    membership_id: str,
    user_kind: str,
    settings: Settings,
    expires_delta: timedelta | None = None,
) -> tuple[str, str, datetime]:
    """Tạo thẻ truy cập JWT ngắn hạn cho ngữ cảnh doanh nghiệp (`scope='enterprise'`)."""
    now = datetime.now(timezone.utc)
    expire_at = now + (expires_delta or timedelta(minutes=settings.jwt_access_token_expire_minutes))
    jti = str(uuid4())
    payload: dict[str, Any] = {
        "sub": user_id,
        "org_id": organization_id,
        "mid": membership_id,
        "kind": user_kind,
        "scope": "enterprise",
        "type": "access",
        "jti": jti,
        "iss": settings.jwt_issuer,
        "aud": settings.jwt_audience,
        "iat": int(now.timestamp()),
        "exp": int(expire_at.timestamp()),
    }
    token = jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
    return token, jti, expire_at


def create_refresh_token(
    *,
    user_id: str,
    organization_id: str,
    membership_id: str,
    settings: Settings,
    expires_delta: timedelta | None = None,
) -> tuple[str, str, datetime]:
    """Tạo thẻ làm mới JWT dùng một lần cho phiên đăng nhập doanh nghiệp."""
    now = datetime.now(timezone.utc)
    expire_at = now + (expires_delta or timedelta(days=settings.jwt_refresh_token_expire_days))
    jti = str(uuid4())
    payload: dict[str, Any] = {
        "sub": user_id,
        "org_id": organization_id,
        "mid": membership_id,
        "scope": "enterprise",
        "type": "refresh",
        "jti": jti,
        "iss": settings.jwt_issuer,
        "aud": settings.jwt_audience,
        "iat": int(now.timestamp()),
        "exp": int(expire_at.timestamp()),
    }
    token = jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
    return token, jti, expire_at


def decode_token(token: str, *, expected_type: str, settings: Settings) -> dict[str, Any]:
    """Giải mã và kiểm tra thẻ JWT thuộc phạm vi tổ chức doanh nghiệp (`enterprise`)."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
            issuer=settings.jwt_issuer,
            audience=settings.jwt_audience,
            options={"require": ["sub", "org_id", "mid", "jti", "exp", "iss", "aud", "type"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise AuthenticationError("Phiên đăng nhập đã hết hạn.", code="TOKEN_EXPIRED") from exc
    except jwt.InvalidTokenError as exc:
        raise AuthenticationError("Thẻ xác thực không hợp lệ.", code="INVALID_TOKEN") from exc

    scope = payload.get("scope")
    if scope not in (None, "enterprise"):
        raise AuthenticationError("Phạm vi thẻ xác thực không phù hợp.", code="INVALID_TOKEN_SCOPE")
    if payload.get("type") != expected_type:
        raise AuthenticationError("Loại thẻ xác thực không phù hợp.", code="INVALID_TOKEN_TYPE")
    return payload


def create_personal_token(
    *,
    user_id: str,
    workspace_id: str,
    token_type: str,
    settings: Settings,
    expires_delta: timedelta | None = None,
) -> tuple[str, str, datetime]:
    """Tạo thẻ JWT riêng cho không gian `Personal` (không gắn `organization_id` hay `membership_id`)."""
    now = datetime.now(timezone.utc)
    default_ttl = (
        timedelta(minutes=settings.jwt_access_token_expire_minutes)
        if token_type == "access"
        else timedelta(days=settings.jwt_refresh_token_expire_days)
    )
    expire_at = now + (expires_delta or default_ttl)
    jti = str(uuid4())
    payload: dict[str, Any] = {
        "sub": user_id,
        "pwid": workspace_id,
        "scope": "personal",
        "type": token_type,
        "jti": jti,
        "iss": settings.jwt_issuer,
        "aud": settings.jwt_audience,
        "iat": int(now.timestamp()),
        "exp": int(expire_at.timestamp()),
    }
    token = jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
    return token, jti, expire_at


def decode_personal_token(token: str, *, expected_type: str, settings: Settings) -> dict[str, Any]:
    """Giải mã và bắt buộc thẻ JWT phải có phạm vi `personal` hợp lệ."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
            issuer=settings.jwt_issuer,
            audience=settings.jwt_audience,
            options={"require": ["sub", "pwid", "scope", "type", "jti", "exp", "iss", "aud"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise AuthenticationError("Phiên đăng nhập đã hết hạn.", code="TOKEN_EXPIRED") from exc
    except jwt.InvalidTokenError as exc:
        raise AuthenticationError("Thẻ xác thực không hợp lệ.", code="INVALID_TOKEN") from exc

    if payload.get("scope") != "personal":
        raise AuthenticationError("Phạm vi thẻ xác thực không phù hợp.", code="INVALID_TOKEN_SCOPE")
    if payload.get("type") != expected_type:
        raise AuthenticationError("Loại thẻ xác thực không phù hợp.", code="INVALID_TOKEN_TYPE")
    return payload


def create_user_token(
    *,
    user_id: str,
    token_type: str,
    settings: Settings,
    expires_delta: timedelta | None = None,
) -> tuple[str, str, datetime]:
    """Tạo thẻ JWT cấp tài khoản `User` độc lập tổ chức (dùng cho Customer/Account chưa có Membership)."""
    now = datetime.now(timezone.utc)
    default_ttl = (
        timedelta(minutes=settings.jwt_access_token_expire_minutes)
        if token_type == "access"
        else timedelta(days=settings.jwt_refresh_token_expire_days)
    )
    expire_at = now + (expires_delta or default_ttl)
    jti = str(uuid4())
    payload: dict[str, Any] = {
        "sub": user_id,
        "scope": "user",
        "type": token_type,
        "jti": jti,
        "iss": settings.jwt_issuer,
        "aud": settings.jwt_audience,
        "iat": int(now.timestamp()),
        "exp": int(expire_at.timestamp()),
    }
    token = jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
    return token, jti, expire_at


def decode_user_token(token: str, *, expected_type: str, settings: Settings) -> dict[str, Any]:
    """Giải mã thẻ JWT cấp tài khoản `User` (`scope='user'`)."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
            issuer=settings.jwt_issuer,
            audience=settings.jwt_audience,
            options={"require": ["sub", "scope", "type", "jti", "exp", "iss", "aud"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise AuthenticationError("Phiên đăng nhập đã hết hạn.", code="TOKEN_EXPIRED") from exc
    except jwt.InvalidTokenError as exc:
        raise AuthenticationError("Thẻ xác thực không hợp lệ.", code="INVALID_TOKEN") from exc

    if payload.get("scope") != "user":
        raise AuthenticationError("Phạm vi thẻ xác thực không phù hợp.", code="INVALID_TOKEN_SCOPE")
    if payload.get("type") != expected_type:
        raise AuthenticationError("Loại thẻ xác thực không phù hợp.", code="INVALID_TOKEN_TYPE")
    return payload


def decode_any_access_token(token: str, *, settings: Settings) -> tuple[dict[str, Any], str]:
    """Giải mã thẻ truy cập (`type='access'`) thuộc một trong ba phạm vi `enterprise`, `personal` hoặc `user`."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
            issuer=settings.jwt_issuer,
            audience=settings.jwt_audience,
            options={"require": ["sub", "jti", "exp", "iss", "aud", "type"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise AuthenticationError("Phiên đăng nhập đã hết hạn.", code="TOKEN_EXPIRED") from exc
    except jwt.InvalidTokenError as exc:
        raise AuthenticationError("Thẻ xác thực không hợp lệ.", code="INVALID_TOKEN") from exc

    if payload.get("type") != "access":
        raise AuthenticationError("Loại thẻ xác thực không phù hợp.", code="INVALID_TOKEN_TYPE")

    scope = str(payload.get("scope") or ("enterprise" if "org_id" in payload and "mid" in payload else ""))
    if scope == "enterprise":
        if not payload.get("org_id") or not payload.get("mid"):
            raise AuthenticationError("Thẻ xác thực doanh nghiệp thiếu ngữ cảnh thành viên.", code="INVALID_TOKEN")
        return payload, "enterprise"
    if scope == "personal":
        if not payload.get("pwid"):
            raise AuthenticationError("Thẻ xác thực cá nhân thiếu mã không gian.", code="INVALID_TOKEN")
        return payload, "personal"
    if scope == "user":
        return payload, "user"
    raise AuthenticationError("Phạm vi thẻ xác thực không hợp lệ.", code="INVALID_TOKEN_SCOPE")


def verify_hmac_sha256(raw_body: bytes, signature_header: str | None, secret: str) -> bool:
    """Kiểm tra chữ ký HMAC-SHA256 của thông điệp gửi đến (ví dụ Webhook GitHub).

    Sử dụng phép so sánh có thời gian thực thi cố định (`hmac.compare_digest`) để tránh
    lỗ hổng suy đoán từng ký tự theo thời gian phản hồi.
    """
    if not signature_header or not secret:
        return False
    expected_prefix = "sha256="
    if not signature_header.startswith(expected_prefix):
        return False
    expected_digest = expected_prefix + hmac.new(
        secret.encode("utf-8"),
        raw_body,
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected_digest, signature_header)
