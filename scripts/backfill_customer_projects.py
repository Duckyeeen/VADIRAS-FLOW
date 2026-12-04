"""Kịch bản backfill idempotent chuyển dữ liệu Customer cũ sang Project và ProjectMember."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import datetime, timezone
import re
from uuid import uuid4

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.session import create_engine_and_session_factory
from app.modules.identity.models import Membership, UserKind
from app.modules.projects.models import (
    Project,
    ProjectKind,
    ProjectMember,
    ProjectMemberRole,
    ProjectMemberStatus,
    ProjectStatus,
)
from app.modules.requests.models import Request


@dataclass(frozen=True, slots=True)
class BackfillReport:
    projects_created: int
    quarantine_projects_created: int
    requests_assigned: int
    project_members_created: int
    remaining_unassigned_org_requests: int


def _slug_code(raw: str) -> str:
    cleaned = re.sub(r"[^A-Z0-9]+", "-", raw.strip().upper()).strip("-")
    return (cleaned or "CUSTOMER")[:40]


async def run_customer_project_backfill(session: AsyncSession) -> BackfillReport:
    """Thực thi backfill lặp lại an toàn (idempotent) và trả về báo cáo số liệu trước/sau."""
    now = datetime.now(timezone.utc)
    projects_created = 0
    quarantine_created = 0
    requests_assigned = 0
    members_created = 0

    # 1. Tìm owner mặc định cho từng tổ chức
    async def _org_owner_id(org_id: str) -> str | None:
        emp = (
            await session.execute(
                sa.select(Membership.user_id)
                .where(Membership.organization_id == org_id, Membership.user_kind == UserKind.EMPLOYEE.value)
                .order_by(Membership.created_at.asc())
                .limit(1)
            )
        ).scalar_one_or_none()
        if emp is not None:
            return emp
        return (
            await session.execute(
                sa.select(Membership.user_id)
                .where(Membership.organization_id == org_id)
                .order_by(Membership.created_at.asc())
                .limit(1)
            )
        ).scalar_one_or_none()

    async def _get_or_create_project(
        org_id: str,
        code: str,
        name: str,
        cref: str,
        pkind: str,
        owner_uid: str,
    ) -> Project:
        nonlocal projects_created, quarantine_created
        existing = (
            await session.execute(
                sa.select(Project).where(Project.organization_id == org_id, Project.code == code)
            )
        ).scalar_one_or_none()
        if existing is not None:
            return existing
        prj = Project(
            id=str(uuid4()),
            organization_id=org_id,
            code=code,
            name=name,
            description="Dự án tạo tự động bởi backfill dữ liệu cũ.",
            customer_account_ref=cref,
            project_kind=pkind,
            status=ProjectStatus.ACTIVE.value,
            created_by_user_id=owner_uid,
        )
        session.add(prj)
        await session.flush()
        if pkind == ProjectKind.INTERNAL_QUARANTINE.value:
            quarantine_created += 1
        else:
            projects_created += 1
        return prj

    # 2. Gán request thiếu project_id vào project mặc định theo (org_id, customer_account_ref) hoặc project cách ly
    unassigned_reqs = list(
        (
            await session.execute(
                sa.select(Request).where(Request.organization_id.is_not(None), Request.project_id.is_(None))
            )
        )
        .scalars()
        .all()
    )
    for req in unassigned_reqs:
        assert req.organization_id is not None
        owner_uid = await _org_owner_id(req.organization_id) or req.created_by_user_id
        cref = (req.customer_account_ref or "").strip()
        if cref:
            code = f"LEGACY-{_slug_code(cref)}"[:64]
            prj = await _get_or_create_project(
                req.organization_id,
                code,
                f"Dự án mặc định ({cref})",
                cref,
                ProjectKind.CUSTOMER_PROJECT.value,
                owner_uid,
            )
        else:
            prj = await _get_or_create_project(
                req.organization_id,
                "__INTERNAL_QUARANTINE__",
                "Dự án cách ly nội bộ",
                "__INTERNAL_QUARANTINE__",
                ProjectKind.INTERNAL_QUARANTINE.value,
                owner_uid,
            )
        req.project_id = prj.id
        if req.requester_user_id is None:
            req.requester_user_id = req.created_by_user_id
        requests_assigned += 1

    # 3. Tạo ProjectMember cho CUSTOMER_CONTACT cũ (tuyệt đối không tạo thêm Membership nội bộ)
    legacy_customers = list(
        (
            await session.execute(
                sa.select(Membership).where(
                    Membership.user_kind == UserKind.CUSTOMER_CONTACT.value,
                    Membership.customer_account_ref.is_not(None),
                )
            )
        )
        .scalars()
        .all()
    )
    for mem in legacy_customers:
        cref = (mem.customer_account_ref or "").strip()
        if not cref:
            continue
        owner_uid = await _org_owner_id(mem.organization_id) or mem.user_id
        code = f"LEGACY-{_slug_code(cref)}"[:64]
        prj = await _get_or_create_project(
            mem.organization_id,
            code,
            f"Dự án mặc định ({cref})",
            cref,
            ProjectKind.CUSTOMER_PROJECT.value,
            owner_uid,
        )
        pm_exists = (
            await session.execute(
                sa.select(ProjectMember).where(
                    ProjectMember.project_id == prj.id,
                    ProjectMember.user_id == mem.user_id,
                )
            )
        ).scalar_one_or_none()
        if pm_exists is None:
            session.add(
                ProjectMember(
                    organization_id=mem.organization_id,
                    project_id=prj.id,
                    user_id=mem.user_id,
                    role=ProjectMemberRole.CUSTOMER_MEMBER.value,
                    status=ProjectMemberStatus.ACTIVE.value,
                    joined_at=now,
                    invited_by_user_id=owner_uid,
                )
            )
            members_created += 1

    await session.commit()

    remaining = int(
        (
            await session.execute(
                sa.select(sa.func.count())
                .select_from(Request)
                .where(Request.organization_id.is_not(None), Request.project_id.is_(None))
            )
        ).scalar_one()
    )
    return BackfillReport(
        projects_created=projects_created,
        quarantine_projects_created=quarantine_created,
        requests_assigned=requests_assigned,
        project_members_created=members_created,
        remaining_unassigned_org_requests=remaining,
    )


async def _main() -> None:
    settings = get_settings()
    engine, session_factory = create_engine_and_session_factory(settings.database_url)
    try:
        async with session_factory() as session:
            report = await run_customer_project_backfill(session)
        print(report)
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(_main())
