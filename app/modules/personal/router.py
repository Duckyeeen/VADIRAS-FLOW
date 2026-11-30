"""API đăng ký, đăng nhập và hồ sơ Personal độc lập với tổ chức."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.db.session import get_db_session
from app.modules.identity.dependencies import get_app_settings
from app.modules.identity.schemas import TokenResponse

from . import service
from .dependencies import get_current_personal_actor
from .schemas import (
    PersonalLoginIn,
    PersonalLogoutIn,
    PersonalMeOut,
    PersonalRefreshIn,
    PersonalRegisterIn,
    personal_actor_out,
)
from .service import PersonalActor

router = APIRouter(prefix="/api/v1", tags=["Tài khoản Personal"])


@router.post(
    "/auth/personal/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Tạo tài khoản Personal và workspace riêng",
)
async def register_personal(
    payload: PersonalRegisterIn,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> TokenResponse:
    return await service.register_personal(
        session,
        full_name=payload.full_name,
        email=str(payload.email),
        password=payload.password,
        settings=settings,
    )


@router.post("/auth/personal/login", response_model=TokenResponse, summary="Đăng nhập Personal")
async def login_personal(
    payload: PersonalLoginIn,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> TokenResponse:
    return await service.login_personal(
        session,
        email=str(payload.email),
        password=payload.password,
        settings=settings,
    )


@router.post("/auth/personal/refresh", response_model=TokenResponse, summary="Xoay vòng phiên Personal")
async def refresh_personal(
    payload: PersonalRefreshIn,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> TokenResponse:
    return await service.refresh_personal(session, refresh_token=payload.refresh_token, settings=settings)


@router.post(
    "/auth/personal/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Thu hồi phiên Personal",
)
async def logout_personal(
    payload: PersonalLogoutIn,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> Response:
    await service.logout_personal(session, refresh_token=payload.refresh_token, settings=settings)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/personal/me", response_model=PersonalMeOut, summary="Hồ sơ và workspace Personal hiện tại")
async def read_personal_me(
    actor: PersonalActor = Depends(get_current_personal_actor),
) -> PersonalMeOut:
    return personal_actor_out(actor)
