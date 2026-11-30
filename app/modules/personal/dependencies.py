"""Dependency xác thực actor Personal bằng token có scope riêng."""

from __future__ import annotations

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.errors import AuthenticationError
from app.db.session import get_db_session
from app.modules.identity.dependencies import get_app_settings

from .service import PersonalActor, resolve_personal_actor

_bearer = HTTPBearer(auto_error=False)


async def get_current_personal_actor(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> PersonalActor:
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise AuthenticationError("Thiếu thẻ xác thực Personal.", code="MISSING_TOKEN")
    return await resolve_personal_actor(session, access_token=credentials.credentials, settings=settings)
