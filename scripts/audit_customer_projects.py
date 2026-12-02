"""Kiểm kê số liệu dữ liệu Customer cũ trước khi chạy backfill sang mô hình Project."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.session import create_engine_and_session_factory


@dataclass(frozen=True, slots=True)
class AuditSummary:
    total_requests: int
    requests_missing_project: int
    requests_missing_customer_ref: int
    distinct_org_customer_pairs: int
    legacy_customer_memberships: int
    quarantine_projects: int


async def collect_customer_project_audit(session: AsyncSession) -> AuditSummary:
    """Thu thập số liệu thống kê phục vụ nghiệm thu Giai đoạn 0 và đối chiếu sau backfill."""
    total_reqs = int((await session.execute(sa.text("SELECT COUNT(*) FROM requests"))).scalar_one())
    missing_prj = int(
        (await session.execute(sa.text("SELECT COUNT(*) FROM requests WHERE organization_id IS NOT NULL AND project_id IS NULL"))).scalar_one()
    )
    missing_ref = int(
        (
            await session.execute(
                sa.text(
                    "SELECT COUNT(*) FROM requests WHERE organization_id IS NOT NULL "
                    "AND (customer_account_ref IS NULL OR TRIM(customer_account_ref) = '')"
                )
            )
        ).scalar_one()
    )
    pairs = int(
        (
            await session.execute(
                sa.text(
                    "SELECT COUNT(*) FROM ("
                    "  SELECT DISTINCT organization_id, customer_account_ref FROM requests "
                    "  WHERE organization_id IS NOT NULL AND customer_account_ref IS NOT NULL AND TRIM(customer_account_ref) != ''"
                    ") t"
                )
            )
        ).scalar_one()
    )
    cust_members = int(
        (
            await session.execute(
                sa.text("SELECT COUNT(*) FROM memberships WHERE user_kind = 'CUSTOMER_CONTACT'")
            )
        ).scalar_one()
    )
    quarantine_projects = int(
        (
            await session.execute(
                sa.text("SELECT COUNT(*) FROM projects WHERE project_kind = 'INTERNAL_QUARANTINE'")
            )
        ).scalar_one()
    )
    return AuditSummary(
        total_requests=total_reqs,
        requests_missing_project=missing_prj,
        requests_missing_customer_ref=missing_ref,
        distinct_org_customer_pairs=pairs,
        legacy_customer_memberships=cust_members,
        quarantine_projects=quarantine_projects,
    )


async def _main() -> None:
    settings = get_settings()
    engine, session_factory = create_engine_and_session_factory(settings.database_url)
    try:
        async with session_factory() as session:
            summary = await collect_customer_project_audit(session)
        print(summary)
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(_main())
