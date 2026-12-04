"""Tầng truy vấn cơ sở dữ liệu cho Dự án, Thành viên Dự án và Lời mời."""

from __future__ import annotations

from datetime import datetime

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.modules.identity.models import Organization

from .models import (
    Project,
    ProjectInvitation,
    ProjectInvitationStatus,
    ProjectKind,
    ProjectMember,
    ProjectMemberStatus,
    ProjectStatus,
)


async def get_project_by_id_in_org(
    session: AsyncSession,
    *,
    organization_id: str,
    project_id: str,
) -> Project | None:
    stmt = sa.select(Project).where(
        Project.id == project_id,
        Project.organization_id == organization_id,
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def get_project_by_code_in_org(
    session: AsyncSession,
    *,
    organization_id: str,
    code: str,
) -> Project | None:
    stmt = sa.select(Project).where(
        Project.organization_id == organization_id,
        Project.code == code,
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def list_projects_in_org(
    session: AsyncSession,
    *,
    organization_id: str,
    page: int,
    page_size: int,
    status: str | None = None,
    customer_account_ref: str | None = None,
) -> tuple[list[Project], int]:
    filters: list[sa.ColumnElement[bool]] = [Project.organization_id == organization_id]
    if status:
        filters.append(Project.status == status.strip().upper())
    if customer_account_ref:
        filters.append(Project.customer_account_ref == customer_account_ref.strip())

    total = int((await session.execute(sa.select(sa.func.count()).select_from(Project).where(*filters))).scalar_one())
    stmt = (
        sa.select(Project)
        .where(*filters)
        .order_by(Project.created_at.desc(), Project.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return list((await session.execute(stmt)).scalars().all()), total


async def count_any_project_members(session: AsyncSession, *, project_id: str) -> int:
    stmt = sa.select(sa.func.count()).select_from(ProjectMember).where(ProjectMember.project_id == project_id)
    return int((await session.execute(stmt)).scalar_one())


async def list_project_invitations(
    session: AsyncSession,
    *,
    organization_id: str,
    project_id: str,
    page: int,
    page_size: int,
    status: str | None = None,
) -> tuple[list[ProjectInvitation], int]:
    filters: list[sa.ColumnElement[bool]] = [
        ProjectInvitation.organization_id == organization_id,
        ProjectInvitation.project_id == project_id,
    ]
    if status:
        filters.append(ProjectInvitation.status == status.strip().lower())

    total = int(
        (await session.execute(sa.select(sa.func.count()).select_from(ProjectInvitation).where(*filters))).scalar_one()
    )
    stmt = (
        sa.select(ProjectInvitation)
        .where(*filters)
        .order_by(ProjectInvitation.created_at.desc(), ProjectInvitation.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return list((await session.execute(stmt)).scalars().all()), total


async def get_invitation_by_id_in_org(
    session: AsyncSession,
    *,
    organization_id: str,
    project_id: str,
    invitation_id: str,
) -> ProjectInvitation | None:
    stmt = sa.select(ProjectInvitation).where(
        ProjectInvitation.id == invitation_id,
        ProjectInvitation.project_id == project_id,
        ProjectInvitation.organization_id == organization_id,
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def get_pending_invitation_for_email(
    session: AsyncSession,
    *,
    project_id: str,
    invited_email: str,
) -> ProjectInvitation | None:
    stmt = sa.select(ProjectInvitation).where(
        ProjectInvitation.project_id == project_id,
        ProjectInvitation.invited_email == invited_email,
        ProjectInvitation.status == ProjectInvitationStatus.PENDING.value,
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def expire_stale_pending_invitations(
    session: AsyncSession,
    *,
    project_id: str,
    invited_email: str,
    now: datetime,
) -> None:
    stmt = (
        sa.update(ProjectInvitation)
        .where(
            ProjectInvitation.project_id == project_id,
            ProjectInvitation.invited_email == invited_email,
            ProjectInvitation.status == ProjectInvitationStatus.PENDING.value,
            ProjectInvitation.expires_at <= now,
        )
        .values(status=ProjectInvitationStatus.EXPIRED.value, updated_at=now)
    )
    await session.execute(stmt)


async def list_project_members(
    session: AsyncSession,
    *,
    organization_id: str,
    project_id: str,
    page: int,
    page_size: int,
    status: str | None = None,
) -> tuple[list[ProjectMember], int]:
    filters: list[sa.ColumnElement[bool]] = [
        ProjectMember.organization_id == organization_id,
        ProjectMember.project_id == project_id,
    ]
    if status:
        filters.append(ProjectMember.status == status.strip().upper())

    total = int((await session.execute(sa.select(sa.func.count()).select_from(ProjectMember).where(*filters))).scalar_one())
    stmt = (
        sa.select(ProjectMember)
        .options(selectinload(ProjectMember.user))
        .where(*filters)
        .order_by(ProjectMember.joined_at.asc(), ProjectMember.id.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return list((await session.execute(stmt)).scalars().all()), total


async def get_project_member_by_id(
    session: AsyncSession,
    *,
    organization_id: str,
    project_id: str,
    member_id: str,
) -> ProjectMember | None:
    stmt = (
        sa.select(ProjectMember)
        .options(selectinload(ProjectMember.user))
        .where(
            ProjectMember.id == member_id,
            ProjectMember.project_id == project_id,
            ProjectMember.organization_id == organization_id,
        )
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def get_project_member_by_user(
    session: AsyncSession,
    *,
    project_id: str,
    user_id: str,
) -> ProjectMember | None:
    stmt = sa.select(ProjectMember).where(
        ProjectMember.project_id == project_id,
        ProjectMember.user_id == user_id,
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def list_pending_invitations_for_verified_email(
    session: AsyncSession,
    *,
    normalized_email: str,
    now: datetime,
) -> list[tuple[ProjectInvitation, Project, Organization]]:
    stmt = (
        sa.select(ProjectInvitation, Project, Organization)
        .join(Project, Project.id == ProjectInvitation.project_id)
        .join(Organization, Organization.id == Project.organization_id)
        .where(
            ProjectInvitation.invited_email == normalized_email,
            ProjectInvitation.status == ProjectInvitationStatus.PENDING.value,
            ProjectInvitation.expires_at > now,
            Project.status == ProjectStatus.ACTIVE.value,
            Project.project_kind == ProjectKind.CUSTOMER_PROJECT.value,
            Organization.is_active.is_(True),
        )
        .order_by(ProjectInvitation.created_at.desc())
    )
    return list((await session.execute(stmt)).all())


async def get_invitation_with_project_by_id(
    session: AsyncSession,
    *,
    invitation_id: str,
) -> tuple[ProjectInvitation, Project, Organization] | None:
    stmt = (
        sa.select(ProjectInvitation, Project, Organization)
        .join(Project, Project.id == ProjectInvitation.project_id)
        .join(Organization, Organization.id == Project.organization_id)
        .where(ProjectInvitation.id == invitation_id)
    )
    return (await session.execute(stmt)).one_or_none()


async def list_active_projects_for_customer_user(
    session: AsyncSession,
    *,
    user_id: str,
) -> list[tuple[ProjectMember, Project, Organization]]:
    stmt = (
        sa.select(ProjectMember, Project, Organization)
        .join(Project, Project.id == ProjectMember.project_id)
        .join(Organization, Organization.id == Project.organization_id)
        .where(
            ProjectMember.user_id == user_id,
            ProjectMember.status == ProjectMemberStatus.ACTIVE.value,
            Project.status == ProjectStatus.ACTIVE.value,
            Project.project_kind == ProjectKind.CUSTOMER_PROJECT.value,
            Organization.is_active.is_(True),
        )
        .order_by(Project.created_at.desc())
    )
    return list((await session.execute(stmt)).all())


async def ensure_internal_quarantine_project(
    session: AsyncSession,
    *,
    organization_id: str,
    created_by_user_id: str,
) -> Project:
    """Bảo đảm mỗi tổ chức có đúng một project cách ly nội bộ (`INTERNAL_QUARANTINE`)."""
    existing = await get_project_by_code_in_org(
        session,
        organization_id=organization_id,
        code="__INTERNAL_QUARANTINE__",
    )
    if existing is not None:
        return existing

    project = Project(
        organization_id=organization_id,
        code="__INTERNAL_QUARANTINE__",
        name="Dự án cách ly nội bộ",
        description="Lưu các yêu cầu nội bộ hoặc chưa gán khách hàng; không cho phép mời Customer.",
        customer_account_ref="__INTERNAL_QUARANTINE__",
        project_kind=ProjectKind.INTERNAL_QUARANTINE.value,
        status=ProjectStatus.ACTIVE.value,
        created_by_user_id=created_by_user_id,
    )
    session.add(project)
    await session.flush()
    return project
