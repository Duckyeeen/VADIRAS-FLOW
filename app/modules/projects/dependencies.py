"""Phụ thuộc FastAPI cưỡng chế phạm vi `ProjectScope` cho không gian làm việc khách hàng."""

from __future__ import annotations

from dataclasses import dataclass

import sqlalchemy as sa
from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError
from app.db.session import get_db_session
from app.modules.identity.dependencies import get_current_user
from app.modules.identity.models import Organization
from app.modules.identity.service import AuthenticatedUser

from .models import Project, ProjectKind, ProjectMember, ProjectMemberStatus, ProjectStatus


@dataclass(frozen=True, slots=True)
class ProjectScope:
    """Phạm vi dự án đã xác thực từ CSDL (tuyệt đối không nhận `org_id` hay `customer_account_ref` từ client)."""

    user_id: str
    user_email: str
    project_member_id: str
    project_id: str
    organization_id: str
    customer_account_ref: str
    project_role: str


async def get_current_project_scope(
    project_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> ProjectScope:
    """Xác thực user -> kiểm tra `ProjectMember` ACTIVE -> kiểm tra `Project` ACTIVE -> trả scope từ DB.

    Trả về `404 NOT_FOUND` nếu người dùng không thuộc project hoặc project đã đóng/lưu trữ,
    nhằm ngăn rò rỉ thông tin về sự tồn tại của project hay yêu cầu.
    """
    stmt = (
        sa.select(ProjectMember, Project)
        .join(Project, Project.id == ProjectMember.project_id)
        .join(Organization, Organization.id == Project.organization_id)
        .where(
            Project.id == project_id,
            Project.status == ProjectStatus.ACTIVE.value,
            Project.project_kind == ProjectKind.CUSTOMER_PROJECT.value,
            Organization.is_active.is_(True),
            ProjectMember.project_id == project_id,
            ProjectMember.user_id == current_user.user_id,
            ProjectMember.status == ProjectMemberStatus.ACTIVE.value,
        )
    )
    row = (await session.execute(stmt)).one_or_none()
    if row is None:
        raise NotFoundError("Không tìm thấy dự án hoặc bạn không có quyền truy cập.", code="NOT_FOUND")

    member, project = row
    return ProjectScope(
        user_id=current_user.user_id,
        user_email=current_user.email,
        project_member_id=member.id,
        project_id=project.id,
        organization_id=project.organization_id,
        customer_account_ref=project.customer_account_ref,
        project_role=member.role,
    )


def assert_attachment_project_scope(
    *,
    attachment_organization_id: str | None,
    request_project_id: str | None,
    scope: ProjectScope,
) -> None:
    """Hàm bảo vệ phạm vi project cho tầng tệp đính kèm / signed URL / object storage tương lai."""
    if attachment_organization_id != scope.organization_id or request_project_id != scope.project_id:
        raise NotFoundError("Không tìm thấy tệp đính kèm trong dự án.", code="NOT_FOUND")
