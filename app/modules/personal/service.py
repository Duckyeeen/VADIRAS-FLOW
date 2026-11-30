"""Xác thực Personal và nạp actor/workspace không phụ thuộc Membership."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone

import sqlalchemy as sa
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.errors import AppError, AuthenticationError, ConflictError
from app.core.security import (
    create_personal_token,
    decode_personal_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.modules.identity.models import User
from app.modules.identity.schemas import TokenResponse

from .models import PersonalRefreshTokenSession, PersonalWorkspace


@dataclass(frozen=True, slots=True)
class PersonalActor:
    user_id: str
    workspace_id: str
    email: str
    full_name: str
    workspace_name: str


def _utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


async def _issue_tokens(
    session: AsyncSession,
    *,
    user: User,
    workspace: PersonalWorkspace,
    settings: Settings,
) -> TokenResponse:
    access, _, _ = create_personal_token(
        user_id=user.id,
        workspace_id=workspace.id,
        token_type="access",
        settings=settings,
    )
    refresh, jti, expires_at = create_personal_token(
        user_id=user.id,
        workspace_id=workspace.id,
        token_type="refresh",
        settings=settings,
    )
    session.add(
        PersonalRefreshTokenSession(
            user_id=user.id,
            workspace_id=workspace.id,
            jti=jti,
            token_hash=hash_token(refresh),
            expires_at=expires_at,
        )
    )
    await session.flush()
    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        expires_in_seconds=settings.jwt_access_token_expire_minutes * 60,
    )


async def register_personal(
    session: AsyncSession,
    *,
    full_name: str,
    email: str,
    password: str,
    settings: Settings,
) -> TokenResponse:
    if settings.app_env.strip().lower() in {"prod", "production"}:
        raise AppError(
            code="PERSONAL_SIGNUP_UNAVAILABLE",
            message="Đăng ký Personal đang chờ cấu hình xác minh email.",
            status_code=503,
        )

    normalized_email = email.strip().lower()
    existing = await session.execute(sa.select(User.id).where(User.email == normalized_email))
    if existing.scalar_one_or_none() is not None:
        raise ConflictError(
            "Email đã được sử dụng. Hãy đăng nhập hoặc dùng chức năng khôi phục tài khoản.",
            code="EMAIL_ALREADY_REGISTERED",
        )

    user = User(
        email=normalized_email,
        full_name=full_name.strip(),
        password_hash=hash_password(password),
        is_active=True,
    )
    session.add(user)
    try:
        await session.flush()
        workspace = PersonalWorkspace(user_id=user.id, name=f"Không gian của {user.full_name}")
        session.add(workspace)
        await session.flush()
        tokens = await _issue_tokens(session, user=user, workspace=workspace, settings=settings)
        await session.commit()
        return tokens
    except IntegrityError as exc:
        await session.rollback()
        raise ConflictError(
            "Email đã được sử dụng. Hãy đăng nhập hoặc dùng chức năng khôi phục tài khoản.",
            code="EMAIL_ALREADY_REGISTERED",
        ) from exc


async def login_personal(
    session: AsyncSession,
    *,
    email: str,
    password: str,
    settings: Settings,
) -> TokenResponse:
    normalized_email = email.strip().lower()
    result = await session.execute(
        sa.select(User, PersonalWorkspace)
        .join(PersonalWorkspace, PersonalWorkspace.user_id == User.id)
        .where(User.email == normalized_email)
    )
    row = result.one_or_none()
    if row is None:
        raise AuthenticationError("Email hoặc mật khẩu không chính xác.", code="INVALID_CREDENTIALS")
    user, workspace = row
    if not user.is_active or not workspace.is_active or not verify_password(password, user.password_hash):
        raise AuthenticationError("Email hoặc mật khẩu không chính xác.", code="INVALID_CREDENTIALS")

    tokens = await _issue_tokens(session, user=user, workspace=workspace, settings=settings)
    await session.commit()
    return tokens


async def refresh_personal(
    session: AsyncSession,
    *,
    refresh_token: str,
    settings: Settings,
) -> TokenResponse:
    payload = decode_personal_token(refresh_token, expected_type="refresh", settings=settings)
    user_id = str(payload["sub"])
    workspace_id = str(payload["pwid"])
    jti = str(payload["jti"])
    result = await session.execute(
        sa.select(PersonalRefreshTokenSession).where(
            PersonalRefreshTokenSession.jti == jti,
            PersonalRefreshTokenSession.user_id == user_id,
            PersonalRefreshTokenSession.workspace_id == workspace_id,
        )
    )
    token_session = result.scalar_one_or_none()
    if token_session is None or token_session.token_hash != hash_token(refresh_token):
        raise AuthenticationError("Phiên làm mới không hợp lệ.", code="INVALID_REFRESH_TOKEN")

    if token_session.revoked_at is not None:
        await session.execute(
            sa.update(PersonalRefreshTokenSession)
            .where(
                PersonalRefreshTokenSession.user_id == user_id,
                PersonalRefreshTokenSession.workspace_id == workspace_id,
                PersonalRefreshTokenSession.revoked_at.is_(None),
            )
            .values(revoked_at=datetime.now(timezone.utc))
        )
        await session.commit()
        raise AuthenticationError("Phiên đã bị sử dụng lại; các phiên Personal đã được thu hồi.", code="REFRESH_TOKEN_REUSED")

    if _utc(token_session.expires_at) <= datetime.now(timezone.utc):
        raise AuthenticationError("Phiên làm mới đã hết hạn.", code="REFRESH_TOKEN_EXPIRED")

    result = await session.execute(
        sa.select(User, PersonalWorkspace)
        .join(PersonalWorkspace, PersonalWorkspace.user_id == User.id)
        .where(User.id == user_id, PersonalWorkspace.id == workspace_id)
    )
    row = result.one_or_none()
    if row is None:
        raise AuthenticationError("Tài khoản Personal không còn hoạt động.", code="ACTOR_INACTIVE")
    user, workspace = row
    if not user.is_active or not workspace.is_active:
        raise AuthenticationError("Tài khoản Personal không còn hoạt động.", code="ACTOR_INACTIVE")

    tokens = await _issue_tokens(session, user=user, workspace=workspace, settings=settings)
    token_session.revoked_at = datetime.now(timezone.utc)
    token_session.replaced_by_jti = decode_personal_token(
        tokens.refresh_token, expected_type="refresh", settings=settings
    )["jti"]
    await session.commit()
    return tokens


async def logout_personal(
    session: AsyncSession,
    *,
    refresh_token: str,
    settings: Settings,
) -> None:
    payload = decode_personal_token(refresh_token, expected_type="refresh", settings=settings)
    result = await session.execute(
        sa.select(PersonalRefreshTokenSession).where(
            PersonalRefreshTokenSession.jti == str(payload["jti"]),
            PersonalRefreshTokenSession.user_id == str(payload["sub"]),
            PersonalRefreshTokenSession.workspace_id == str(payload["pwid"]),
        )
    )
    token_session = result.scalar_one_or_none()
    if token_session is not None and token_session.revoked_at is None:
        token_session.revoked_at = datetime.now(timezone.utc)
        await session.commit()


async def resolve_personal_actor(
    session: AsyncSession,
    *,
    access_token: str,
    settings: Settings,
) -> PersonalActor:
    payload = decode_personal_token(access_token, expected_type="access", settings=settings)
    result = await session.execute(
        sa.select(User, PersonalWorkspace)
        .join(PersonalWorkspace, PersonalWorkspace.user_id == User.id)
        .where(
            User.id == str(payload["sub"]),
            PersonalWorkspace.id == str(payload["pwid"]),
        )
    )
    row = result.one_or_none()
    if row is None:
        raise AuthenticationError("Tài khoản Personal không còn hoạt động.", code="ACTOR_INACTIVE")
    user, workspace = row
    if not user.is_active or not workspace.is_active:
        raise AuthenticationError("Tài khoản Personal không còn hoạt động.", code="ACTOR_INACTIVE")
    return PersonalActor(
        user_id=user.id,
        workspace_id=workspace.id,
        email=user.email,
        full_name=user.full_name,
        workspace_name=workspace.name,
    )
