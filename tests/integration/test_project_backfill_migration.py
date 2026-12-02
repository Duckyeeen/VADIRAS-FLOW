"""Kiểm thử backfill idempotent dữ liệu Customer cũ sang Project mặc định và Project cách ly."""

from __future__ import annotations

import asyncio
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command

from app.core.security import hash_password
from app.db.session import create_engine_and_session_factory
from app.modules.identity.models import Membership, MembershipStatus, Organization, User, UserKind
from app.modules.projects.models import Project, ProjectKind, ProjectMember
from app.modules.requests.models import Request
from scripts.audit_customer_projects import collect_customer_project_audit
from scripts.backfill_customer_projects import run_customer_project_backfill
from tests.conftest import build_alembic_config

# Các cột do migration chạy sau 0011 bổ sung vào bảng định danh (xem `0012_org_dept_employee_codes`)
_POST_0011_SHIM_COLUMNS: tuple[tuple[str, str, str], ...] = (
    ("organizations", "org_code", "VARCHAR(16)"),
    ("departments", "short_code", "VARCHAR(4)"),
    ("memberships", "employee_code", "VARCHAR(32)"),
)


@pytest.mark.asyncio
async def test_backfill_legacy_customer_and_quarantine_idempotency(tmp_path: Path) -> None:
    db_file = tmp_path / "backfill_test.db"
    database_url = f"sqlite+aiosqlite:///{db_file.as_posix()}"
    cfg = build_alembic_config(database_url)

    # 1. Nâng cấp tới pha 0010 (project_id còn nullable) và nạp dữ liệu cũ trước backfill
    await asyncio.to_thread(command.upgrade, cfg, "0010_projects_and_dual_scope")

    engine, session_factory = create_engine_and_session_factory(database_url)
    # ORM đã ánh xạ các cột của migration sau 0011 (`0012_org_dept_employee_codes`).
    # Tạm thêm các cột này để ORM ghi/đọc được ở pha 0010, rồi gỡ trước khi `upgrade head`.
    async with engine.begin() as conn:
        for table, column, col_type in _POST_0011_SHIM_COLUMNS:
            await conn.execute(sa.text(f"ALTER TABLE {table} ADD COLUMN {column} {col_type}"))
    try:
        async with session_factory() as session:
            org = Organization(slug="legacy-org", name="Legacy Org", is_active=True)
            session.add(org)
            await session.flush()

            pw = hash_password("MatKhauTest#2026")
            emp = User(email="emp@legacy.local", full_name="Emp", password_hash=pw)
            cust = User(email="cust@legacy.local", full_name="Cust", password_hash=pw)
            session.add_all([emp, cust])
            await session.flush()

            mem_emp = Membership(
                organization_id=org.id,
                user_id=emp.id,
                user_kind=UserKind.EMPLOYEE.value,
                status=MembershipStatus.ACTIVE.value,
            )
            mem_cust = Membership(
                organization_id=org.id,
                user_id=cust.id,
                user_kind=UserKind.CUSTOMER_CONTACT.value,
                customer_account_ref="CUST-OLD-99",
                status=MembershipStatus.ACTIVE.value,
            )
            session.add_all([mem_emp, mem_cust])
            await session.flush()

            # 1 request của khách hàng cũ, 1 request thiếu customer_account_ref (chưa có project_id)
            req_cust = Request(
                organization_id=org.id,
                project_id=None,
                request_number="REQ-000001",
                title="Yêu cầu khách hàng cũ",
                description="Dữ liệu cũ cần backfill.",
                sanitized_description="Dữ liệu cũ cần backfill.",
                request_type="SERVICE_REQUEST",
                status="OPEN",
                requester_membership_id=mem_cust.id,
                requester_kind=UserKind.CUSTOMER_CONTACT.value,
                customer_account_ref="CUST-OLD-99",
                content_hash="h1",
                created_by_user_id=cust.id,
                updated_by_user_id=cust.id,
            )
            req_missing_ref = Request(
                organization_id=org.id,
                project_id=None,
                request_number="REQ-000002",
                title="Yêu cầu thiếu customer_account_ref",
                description="Phải đưa vào project cách ly nội bộ.",
                sanitized_description="Phải đưa vào project cách ly nội bộ.",
                request_type="INTERNAL_TASK",
                status="OPEN",
                requester_membership_id=mem_emp.id,
                requester_kind=UserKind.EMPLOYEE.value,
                customer_account_ref=None,
                content_hash="h2",
                created_by_user_id=emp.id,
                updated_by_user_id=emp.id,
            )
            session.add_all([req_cust, req_missing_ref])
            await session.commit()

            before_audit = await collect_customer_project_audit(session)
            assert before_audit.requests_missing_project == 2
            assert before_audit.requests_missing_customer_ref == 1

            # 2. Chạy backfill lần 1 và lần 2 (idempotent)
            report1 = await run_customer_project_backfill(session)
            assert report1.projects_created == 1
            assert report1.quarantine_projects_created == 1
            assert report1.requests_assigned == 2
            assert report1.project_members_created == 1
            assert report1.remaining_unassigned_org_requests == 0

            report2 = await run_customer_project_backfill(session)
            assert report2.projects_created == 0
            assert report2.quarantine_projects_created == 0
            assert report2.requests_assigned == 0
            assert report2.project_members_created == 0

            # Kiểm tra project cách ly không có bất kỳ ProjectMember nào
            q_prj = (
                await session.execute(
                    sa.select(Project).where(
                        Project.organization_id == org.id,
                        Project.project_kind == ProjectKind.INTERNAL_QUARANTINE.value,
                    )
                )
            ).scalar_one()
            q_members = (
                await session.execute(sa.select(ProjectMember).where(ProjectMember.project_id == q_prj.id))
            ).scalars().all()
            assert q_members == []

            # Không cấp thêm Membership EMPLOYEE cho Customer cũ
            cust_mems = (
                await session.execute(sa.select(Membership).where(Membership.user_id == cust.id))
            ).scalars().all()
            assert len(cust_mems) == 1
            assert cust_mems[0].user_kind == UserKind.CUSTOMER_CONTACT.value
        async with engine.begin() as conn:
            for table, column, _ in _POST_0011_SHIM_COLUMNS:
                await conn.execute(sa.text(f"ALTER TABLE {table} DROP COLUMN {column}"))
    finally:
        await engine.dispose()

    # 3. Tiếp tục chạy `upgrade head` (0011) phải thành công sau khi đã backfill
    await asyncio.to_thread(command.upgrade, cfg, "head")
