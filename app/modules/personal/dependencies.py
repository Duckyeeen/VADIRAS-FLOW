"""Phụ thuộc FastAPI xác thực không gian Personal và trạng thái xác minh email."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

import sqlalchemy as sa
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.errors import AuthenticationError, AuthorizationError, NotFoundError
from app.core.security import decode_personal_token
from app.db.session import get_db_session
from app.modules.identity.dependencies import get_app_settings
from app.modules.identity.models import User

from .models import PersonalWorkspace

_bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True, slots=True)
class PersonalActor:
    """Thông tin chủ sở hữu không gian Personal đã xác thực từ CSDL."""

    user_id: str
    workspace_id: str
    email: str
    full_name: str
    workspace_name: str
    workspace_settings: dict
    email_verified_at: datetime | None


async def resolve_personal_actor(
    session: AsyncSession,
    *,
    access_token: str,
    settings: Settings,
) -> PersonalActor:
    payload = decode_personal_token(access_token, expected_type="access", settings=settings)
    row = (
        await session.execute(
            sa.select(User, PersonalWorkspace)
            .join(PersonalWorkspace, PersonalWorkspace.user_id == User.id)
            .where(
                User.id == str(payload["sub"]),
                PersonalWorkspace.id == str(payload["pwid"]),
            )
        )
    ).one_or_none()
    if row is None:
        raise AuthenticationError("Tài khoản Personal không còn hoạt động.", code="ACTOR_INACTIVE")
    user, workspace = row
    if not user.is_active or not workspace.is_active:
        raise AuthenticationError("Tài khoản hoặc không gian Personal đã bị khóa.", code="ACTOR_INACTIVE")

    return PersonalActor(
        user_id=user.id,
        workspace_id=workspace.id,
        email=user.email,
        full_name=user.full_name,
        workspace_name=workspace.name,
        workspace_settings=dict(workspace.settings_json or {}),
        email_verified_at=user.email_verified_at,
    )


async def get_current_personal_actor(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalActor:
    """Xác thực Bearer token phạm vi `personal` và nạp `PersonalWorkspace` từ DB."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise AuthenticationError("Thiếu thẻ xác thực Personal.", code="MISSING_TOKEN")
    settings = get_app_settings(request)
    return await resolve_personal_actor(
        session,
        access_token=credentials.credentials,
        settings=settings,
    )


async def require_verified_personal_actor(
    actor: PersonalActor = Depends(get_current_personal_actor),
) -> PersonalActor:
    """Chặn các thao tác nghiệp vụ Personal nếu email chưa được xác minh."""
    if actor.email_verified_at is None:
        raise AuthorizationError(
            "Vui lòng xác minh địa chỉ email trước khi sử dụng tính năng này.",
            code="EMAIL_VERIFICATION_REQUIRED",
        )
    return actor


def assert_attachment_personal_scope(
    *,
    attachment_personal_workspace_id: str | None,
    attachment_organization_id: str | None,
    actor: PersonalActor,
) -> None:
    """Bảo vệ phạm vi Personal cho tầng tệp đính kèm / signed URL / object storage tương lai."""
    if attachment_organization_id is not None or attachment_personal_workspace_id != actor.workspace_id:
        raise NotFoundError("Không tìm thấy tệp đính kèm trong không gian cá nhân.", code="NOT_FOUND")
