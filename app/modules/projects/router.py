"""Các tuyến API quản lý Project phía Business và Thông báo/Workspace phía Customer."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Header, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db_session
from app.modules.identity.dependencies import get_current_actor, get_current_user
from app.modules.identity.service import AuthenticatedActor, AuthenticatedUser
from app.modules.requests.schemas import (
    RequestCustomerOut,
    RequestListResponse,
    RequestMessageOut,
)
from app.modules.verification.schemas import RequestVerificationResponse

from . import service
from .dependencies import ProjectScope, get_current_project_scope
from .models import ProjectStatus
from .schemas import (
    CreateInvitationIn,
    CreateProjectIn,
    CustomerClarificationIn,
    CustomerCreateMessageIn,
    CustomerCreateRequestIn,
    CustomerInvitationActionOut,
    CustomerNotificationListResponse,
    CustomerProjectListResponse,
    InvitationListResponse,
    ProjectInvitationOut,
    ProjectListResponse,
    ProjectMemberListResponse,
    ProjectMemberOut,
    ProjectOut,
    UpdateProjectIn,
)

router = APIRouter(prefix="/api/v1", tags=["Dự án Business & Customer"])


# ---------------------------------------------------------------------------
# Business Projects / Invitations / Members
# ---------------------------------------------------------------------------


@router.get("/business/projects", response_model=ProjectListResponse, summary="Danh sách dự án của doanh nghiệp")
async def list_business_projects(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    status_filter: str | None = Query(default=None, alias="status"),
    customer_account_ref: str | None = Query(default=None),
    actor: AuthenticatedActor = Depends(get_current_actor),
    session: AsyncSession = Depends(get_db_session),
) -> ProjectListResponse:
    return await service.list_business_projects(
        session,
        actor=actor,
        page=page,
        page_size=page_size,
        status=status_filter,
        customer_account_ref=customer_account_ref,
    )


@router.post(
    "/business/projects",
    response_model=ProjectOut,
    status_code=status.HTTP_201_CREATED,
    summary="Tạo dự án khách hàng mới",
)
async def create_business_project(
    payload: CreateProjectIn,
    actor: AuthenticatedActor = Depends(get_current_actor),
    session: AsyncSession = Depends(get_db_session),
) -> ProjectOut:
    return await service.create_business_project(session, actor=actor, payload=payload)


@router.get("/business/projects/{project_id}", response_model=ProjectOut, summary="Chi tiết dự án")
async def get_business_project(
    project_id: str,
    actor: AuthenticatedActor = Depends(get_current_actor),
    session: AsyncSession = Depends(get_db_session),
) -> ProjectOut:
    return await service.get_business_project(session, actor=actor, project_id=project_id)


@router.patch("/business/projects/{project_id}", response_model=ProjectOut, summary="Cập nhật thông tin dự án")
async def update_business_project(
    project_id: str,
    payload: UpdateProjectIn,
    actor: AuthenticatedActor = Depends(get_current_actor),
    session: AsyncSession = Depends(get_db_session),
) -> ProjectOut:
    return await service.update_business_project(
        session,
        actor=actor,
        project_id=project_id,
        payload=payload,
    )


@router.post("/business/projects/{project_id}/close", response_model=ProjectOut, summary="Đóng dự án")
async def close_business_project(
    project_id: str,
    actor: AuthenticatedActor = Depends(get_current_actor),
    session: AsyncSession = Depends(get_db_session),
) -> ProjectOut:
    return await service.transition_business_project_status(
        session,
        actor=actor,
        project_id=project_id,
        target_status=ProjectStatus.CLOSED,
    )


@router.post("/business/projects/{project_id}/archive", response_model=ProjectOut, summary="Lưu trữ dự án")
async def archive_business_project(
    project_id: str,
    actor: AuthenticatedActor = Depends(get_current_actor),
    session: AsyncSession = Depends(get_db_session),
) -> ProjectOut:
    return await service.transition_business_project_status(
        session,
        actor=actor,
        project_id=project_id,
        target_status=ProjectStatus.ARCHIVED,
    )


@router.get(
    "/business/projects/{project_id}/invitations",
    response_model=InvitationListResponse,
    summary="Danh sách lời mời của dự án",
)
async def list_project_invitations(
    project_id: str,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    status_filter: str | None = Query(default=None, alias="status"),
    actor: AuthenticatedActor = Depends(get_current_actor),
    session: AsyncSession = Depends(get_db_session),
) -> InvitationListResponse:
    return await service.list_business_project_invitations(
        session,
        actor=actor,
        project_id=project_id,
        page=page,
        page_size=page_size,
        status=status_filter,
    )


@router.post(
    "/business/projects/{project_id}/invitations",
    response_model=ProjectInvitationOut,
    status_code=status.HTTP_201_CREATED,
    summary="Tạo hoặc gia hạn lời mời Customer vào dự án",
)
async def create_project_invitation(
    project_id: str,
    payload: CreateInvitationIn,
    actor: AuthenticatedActor = Depends(get_current_actor),
    session: AsyncSession = Depends(get_db_session),
) -> ProjectInvitationOut:
    return await service.create_or_extend_business_invitation(
        session,
        actor=actor,
        project_id=project_id,
        payload=payload,
    )


@router.post(
    "/business/projects/{project_id}/invitations/{invitation_id}/revoke",
    response_model=ProjectInvitationOut,
    summary="Thu hồi lời mời đang chờ",
)
async def revoke_project_invitation(
    project_id: str,
    invitation_id: str,
    actor: AuthenticatedActor = Depends(get_current_actor),
    session: AsyncSession = Depends(get_db_session),
) -> ProjectInvitationOut:
    return await service.revoke_business_invitation(
        session,
        actor=actor,
        project_id=project_id,
        invitation_id=invitation_id,
    )


@router.get(
    "/business/projects/{project_id}/members",
    response_model=ProjectMemberListResponse,
    summary="Danh sách thành viên Customer của dự án",
)
async def list_project_members(
    project_id: str,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    status_filter: str | None = Query(default=None, alias="status"),
    actor: AuthenticatedActor = Depends(get_current_actor),
    session: AsyncSession = Depends(get_db_session),
) -> ProjectMemberListResponse:
    return await service.list_business_project_members(
        session,
        actor=actor,
        project_id=project_id,
        page=page,
        page_size=page_size,
        status=status_filter,
    )


@router.delete(
    "/business/projects/{project_id}/members/{member_id}",
    response_model=ProjectMemberOut,
    summary="Gỡ thành viên Customer khỏi dự án",
)
async def remove_project_member(
    project_id: str,
    member_id: str,
    actor: AuthenticatedActor = Depends(get_current_actor),
    session: AsyncSession = Depends(get_db_session),
) -> ProjectMemberOut:
    return await service.remove_business_project_member(
        session,
        actor=actor,
        project_id=project_id,
        member_id=member_id,
    )


# ---------------------------------------------------------------------------
# Customer Notifications & Invitation Response
# ---------------------------------------------------------------------------


@router.get(
    "/customer/invitations",
    response_model=CustomerNotificationListResponse,
    summary="Thông báo lời mời vào dự án (chỉ sau đăng nhập theo email đã xác minh)",
)
async def list_customer_invitations(
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> CustomerNotificationListResponse:
    return await service.list_customer_invitation_notifications(session, current_user=current_user)


@router.post(
    "/customer/invitations/{invitation_id}/seen",
    response_model=CustomerInvitationActionOut,
    summary="Đánh dấu đã xem lời mời",
)
async def mark_invitation_seen(
    invitation_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> CustomerInvitationActionOut:
    return await service.mark_customer_invitation_seen(
        session,
        current_user=current_user,
        invitation_id=invitation_id,
    )


@router.post(
    "/customer/invitations/{invitation_id}/accept",
    response_model=CustomerInvitationActionOut,
    summary="Chấp nhận lời mời tham gia dự án",
)
async def accept_invitation(
    invitation_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> CustomerInvitationActionOut:
    return await service.accept_customer_invitation(
        session,
        current_user=current_user,
        invitation_id=invitation_id,
    )


@router.post(
    "/customer/invitations/{invitation_id}/decline",
    response_model=CustomerInvitationActionOut,
    summary="Từ chối lời mời tham gia dự án",
)
async def decline_invitation(
    invitation_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> CustomerInvitationActionOut:
    return await service.decline_customer_invitation(
        session,
        current_user=current_user,
        invitation_id=invitation_id,
    )


# ---------------------------------------------------------------------------
# Customer Project Workspace
# ---------------------------------------------------------------------------


@router.get(
    "/customer/projects",
    response_model=CustomerProjectListResponse,
    summary="Danh sách dự án Customer đã tham gia",
)
async def list_customer_projects(
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> CustomerProjectListResponse:
    return await service.list_customer_projects(session, current_user=current_user)


@router.get(
    "/customer/projects/{project_id}/requests",
    response_model=RequestListResponse,
    summary="Danh sách yêu cầu trong dự án của Customer",
)
async def list_project_requests(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    status_filter: str | None = Query(default=None, alias="status"),
    request_type: str | None = Query(default=None),
    scope: ProjectScope = Depends(get_current_project_scope),
    session: AsyncSession = Depends(get_db_session),
) -> RequestListResponse:
    return await service.list_customer_project_requests(
        session,
        scope=scope,
        page=page,
        page_size=page_size,
        status=status_filter,
        request_type=request_type,
    )


@router.post(
    "/customer/projects/{project_id}/requests",
    response_model=RequestCustomerOut,
    status_code=status.HTTP_201_CREATED,
    summary="Tạo yêu cầu mới trong dự án của Customer",
)
async def create_project_request(
    payload: CustomerCreateRequestIn,
    response: Response,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    scope: ProjectScope = Depends(get_current_project_scope),
    session: AsyncSession = Depends(get_db_session),
) -> RequestCustomerOut:
    result, created = await service.create_customer_project_request(
        session,
        scope=scope,
        payload=payload,
        idempotency_key=idempotency_key,
    )
    response.status_code = status.HTTP_201_CREATED if created else status.HTTP_200_OK
    return result


@router.get(
    "/customer/projects/{project_id}/requests/{request_id}",
    response_model=RequestCustomerOut,
    summary="Xem chi tiết yêu cầu trong dự án của Customer",
)
async def get_project_request_detail(
    request_id: str,
    scope: ProjectScope = Depends(get_current_project_scope),
    session: AsyncSession = Depends(get_db_session),
) -> RequestCustomerOut:
    return await service.get_customer_project_request_detail(
        session,
        scope=scope,
        request_id=request_id,
    )


@router.post(
    "/customer/projects/{project_id}/requests/{request_id}/messages",
    response_model=RequestMessageOut,
    status_code=status.HTTP_201_CREATED,
    summary="Gửi bình luận công khai trong dự án của Customer",
)
async def add_project_request_message(
    request_id: str,
    payload: CustomerCreateMessageIn,
    scope: ProjectScope = Depends(get_current_project_scope),
    session: AsyncSession = Depends(get_db_session),
) -> RequestMessageOut:
    return await service.add_customer_project_message(
        session,
        scope=scope,
        request_id=request_id,
        payload=payload,
    )


@router.post(
    "/customer/projects/{project_id}/requests/{request_id}/clarifications",
    response_model=RequestCustomerOut,
    summary="Gửi bổ sung làm rõ trong dự án của Customer",
)
async def submit_project_request_clarification(
    request_id: str,
    payload: CustomerClarificationIn,
    scope: ProjectScope = Depends(get_current_project_scope),
    session: AsyncSession = Depends(get_db_session),
) -> RequestCustomerOut:
    return await service.submit_customer_project_clarification(
        session,
        scope=scope,
        request_id=request_id,
        payload=payload,
    )


@router.get(
    "/customer/projects/{project_id}/requests/{request_id}/verification",
    response_model=RequestVerificationResponse,
    summary="Xem kết quả xác minh của yêu cầu trong dự án (chỉ bằng chứng CUSTOMER_VISIBLE)",
)
async def get_project_request_verification(
    request_id: str,
    scope: ProjectScope = Depends(get_current_project_scope),
    session: AsyncSession = Depends(get_db_session),
) -> RequestVerificationResponse:
    return await service.get_customer_project_request_verification(
        session,
        scope=scope,
        request_id=request_id,
    )
