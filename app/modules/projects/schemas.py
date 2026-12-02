"""Khuôn mẫu dữ liệu vào/ra cho phân hệ Project, Invitation, Member và Customer Workspace."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import Field

from app.core.schemas import ContractModel, EmailAddressStr
from app.modules.identity.schemas import PaginationMeta
from app.modules.requests.models import ImpactLevel, PriorityLevel, RequestType

from .models import ProjectMemberRole


class CreateProjectIn(ContractModel):
    """Dữ liệu tạo mới một dự án khách hàng từ phía Business."""

    code: str = Field(min_length=2, max_length=64)
    name: str = Field(min_length=2, max_length=200)
    description: str = Field(default="", max_length=5_000)
    customer_account_ref: str = Field(min_length=1, max_length=128)


class UpdateProjectIn(ContractModel):
    """Dữ liệu cập nhật thông tin dự án từ phía Business."""

    name: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=5_000)
    customer_account_ref: str | None = Field(default=None, min_length=1, max_length=128)


class ProjectOut(ContractModel):
    """Thông tin chi tiết dự án trả cho Business hoặc Customer tham gia."""

    id: str
    organization_id: str
    code: str
    name: str
    description: str
    customer_account_ref: str
    project_kind: str
    status: str
    closed_at: datetime | None
    created_at: datetime
    updated_at: datetime


class ProjectListResponse(ContractModel):
    """Danh sách dự án có phân trang."""

    items: list[ProjectOut]
    pagination: PaginationMeta


class CreateInvitationIn(ContractModel):
    """Dữ liệu mời thành viên Customer vào dự án qua email."""

    invited_email: EmailAddressStr
    role: ProjectMemberRole = ProjectMemberRole.CUSTOMER_MEMBER
    expires_in_hours: int = Field(default=168, ge=1, le=2160)


class ProjectInvitationOut(ContractModel):
    """Thông tin một lời mời tham gia dự án."""

    id: str
    organization_id: str
    project_id: str
    invited_email: str
    role: str
    status: str
    expires_at: datetime
    seen_at: datetime | None
    responded_at: datetime | None
    revoked_at: datetime | None
    created_at: datetime


class InvitationListResponse(ContractModel):
    """Danh sách lời mời của một dự án phía Business."""

    items: list[ProjectInvitationOut]
    pagination: PaginationMeta


class ProjectMemberOut(ContractModel):
    """Thông tin thành viên Customer đang hoặc từng tham gia dự án."""

    id: str
    organization_id: str
    project_id: str
    user_id: str
    email: str
    full_name: str
    role: str
    status: str
    joined_at: datetime
    removed_at: datetime | None


class ProjectMemberListResponse(ContractModel):
    """Danh sách thành viên dự án có phân trang."""

    items: list[ProjectMemberOut]
    pagination: PaginationMeta


class CustomerInvitationNotificationOut(ContractModel):
    """Thông báo lời mời hiển thị cho Customer sau đăng nhập (chỉ khi email đã xác minh khớp)."""

    id: str
    project_id: str
    project_code: str
    project_name: str
    organization_id: str
    organization_name: str
    invited_email: str
    role: str
    status: str
    expires_at: datetime
    seen_at: datetime | None
    created_at: datetime


class CustomerNotificationListResponse(ContractModel):
    """Danh sách thông báo lời mời của Customer kèm trạng thái xác minh email."""

    email_verified: bool
    verification_required: bool
    items: list[CustomerInvitationNotificationOut]


class CustomerInvitationActionOut(ContractModel):
    """Kết quả phản hồi lời mời của Customer (chấp nhận / từ chối / đánh dấu đã xem)."""

    invitation_id: str
    project_id: str
    status: str
    project_member_id: str | None = None
    seen_at: datetime | None = None
    responded_at: datetime | None = None


class CustomerProjectSummaryOut(ContractModel):
    """Thông tin tóm tắt một dự án mà Customer đang là thành viên ACTIVE."""

    project_id: str
    project_code: str
    project_name: str
    description: str
    organization_id: str
    organization_name: str
    project_role: str
    status: str
    joined_at: datetime


class CustomerProjectListResponse(ContractModel):
    """Danh sách dự án Customer đang tham gia."""

    items: list[CustomerProjectSummaryOut]


class CustomerCreateRequestIn(ContractModel):
    """Dữ liệu tạo yêu cầu trong Project Workspace (tuyệt đối không nhận `org_id` hay `customer_account_ref`)."""

    title: str = Field(min_length=3, max_length=300)
    description: str = Field(min_length=5, max_length=20_000)
    request_type: str = Field(default=RequestType.SERVICE_REQUEST.value, min_length=2, max_length=64)
    priority: PriorityLevel = PriorityLevel.P3_MEDIUM
    impact: ImpactLevel = ImpactLevel.MEDIUM
    urgency: ImpactLevel = ImpactLevel.MEDIUM
    due_at: datetime | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class CustomerCreateMessageIn(ContractModel):
    """Dữ liệu gửi bình luận công khai với khách hàng trong Project Workspace."""

    body: str = Field(min_length=1, max_length=10_000)


class CustomerClarificationIn(ContractModel):
    """Dữ liệu gửi câu trả lời làm rõ từ khách hàng trong Project Workspace."""

    answer: str = Field(min_length=1, max_length=10_000)
