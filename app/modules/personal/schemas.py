"""Khuôn mẫu API cho đăng ký, xác thực và hồ sơ Personal."""

from __future__ import annotations

from pydantic import EmailStr, Field

from app.core.schemas import ContractModel
from app.modules.identity.schemas import TokenResponse

from .service import PersonalActor


class PersonalRegisterIn(ContractModel):
    full_name: str = Field(min_length=2, max_length=200)
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)


class PersonalLoginIn(ContractModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class PersonalRefreshIn(ContractModel):
    refresh_token: str = Field(min_length=20, max_length=4096)


class PersonalLogoutIn(ContractModel):
    refresh_token: str = Field(min_length=20, max_length=4096)


class PersonalWorkspaceOut(ContractModel):
    id: str
    name: str
    is_active: bool


class PersonalMeOut(ContractModel):
    account_type: str = "PERSONAL"
    user_id: str
    email: EmailStr
    full_name: str
    workspace: PersonalWorkspaceOut


def personal_actor_out(actor: PersonalActor) -> PersonalMeOut:
    return PersonalMeOut(
        user_id=actor.user_id,
        email=actor.email,
        full_name=actor.full_name,
        workspace=PersonalWorkspaceOut(
            id=actor.workspace_id,
            name=actor.workspace_name,
            is_active=True,
        ),
    )


__all__ = [
    "PersonalLoginIn",
    "PersonalLogoutIn",
    "PersonalMeOut",
    "PersonalRefreshIn",
    "PersonalRegisterIn",
    "PersonalWorkspaceOut",
    "TokenResponse",
    "personal_actor_out",
]
