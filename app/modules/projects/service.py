"""Tầng xử lý nghiệp vụ cho Dự án Khách hàng, Lời mời và Không gian làm việc theo Project."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import sqlalchemy as sa
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AuthorizationError, ConflictError, NotFoundError
from app.modules.identity.models import Organization
from app.modules.identity.schemas import PaginationMeta
from app.modules.identity.service import (
    AuthenticatedActor,
    AuthenticatedUser,
    require_employee,
    require_permission,
)
from app.modules.requests import intake
from app.modules.requests import repository as request_repo
from app.modules.requests.models import (
    MessageKind,
    Request,
    RequestMessage,
    RequestParticipant,
    RequestSource,
    RequestStatus,
    VisibilityLevel,
)
from app.modules.requests.schemas import (
    RequestCustomerOut,
    RequestListResponse,
    RequestMessageOut,
)
from app.modules.requests.service import _to_message_out
from app.modules.verification import repository as verification_repo
from app.modules.verification.schemas import RequestVerificationResponse
from app.modules.verification.service import _to_ver_run_out

from . import repository
from .dependencies import ProjectScope
from .models import (
    Project,
    ProjectInvitation,
    ProjectInvitationStatus,
    ProjectKind,
    ProjectMember,
    ProjectMemberRole,
    ProjectMemberStatus,
    ProjectStatus,
)
from .schemas import (
    CreateInvitationIn,
    CreateProjectIn,
    CustomerClarificationIn,
    CustomerCreateMessageIn,
    CustomerCreateRequestIn,
    CustomerInvitationActionOut,
    CustomerInvitationNotificationOut,
    CustomerNotificationListResponse,
    CustomerProjectListResponse,
    CustomerProjectSummaryOut,
    InvitationListResponse,
    ProjectInvitationOut,
    ProjectListResponse,
    ProjectMemberListResponse,
    ProjectMemberOut,
    ProjectOut,
    UpdateProjectIn,
)


def _utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _normalize_email(email: str) -> str:
    """Chuẩn hóa email chỉ bằng `trim` + chữ thường; tuyệt đối không chuẩn hóa alias Gmail."""
    return email.strip().lower()


def _to_project_out(project: Project) -> ProjectOut:
    return ProjectOut(
        id=project.id,
        organization_id=project.organization_id,
        code=project.code,
        name=project.name,
        description=project.description,
        customer_account_ref=project.customer_account_ref,
        project_kind=project.project_kind,
        status=project.status,
        closed_at=project.closed_at,
        created_at=project.created_at,
        updated_at=project.updated_at,
    )


def _to_invitation_out(inv: ProjectInvitation) -> ProjectInvitationOut:
    return ProjectInvitationOut(
        id=inv.id,
        organization_id=inv.organization_id,
        project_id=inv.project_id,
        invited_email=inv.invited_email,
        role=inv.role,
        status=inv.status,
        expires_at=inv.expires_at,
        seen_at=inv.seen_at,
        responded_at=inv.responded_at,
        revoked_at=inv.revoked_at,
        created_at=inv.created_at,
    )


def _to_member_out(member: ProjectMember) -> ProjectMemberOut:
    return ProjectMemberOut(
        id=member.id,
        organization_id=member.organization_id,
        project_id=member.project_id,
        user_id=member.user_id,
        email=member.user.email if member.user else "",
        full_name=member.user.full_name if member.user else "",
        role=member.role,
        status=member.status,
        joined_at=member.joined_at,
        removed_at=member.removed_at,
    )


def _serialize_customer_request(req: Request) -> RequestCustomerOut:
    visible_messages = [
        _to_message_out(msg)
        for msg in req.messages
        if msg.visibility == VisibilityLevel.CUSTOMER_VISIBLE.value
    ]
    return RequestCustomerOut(
        id=req.id,
        organization_id=req.organization_id or "",
        project_id=req.project_id,
        request_number=req.request_number,
        title=req.title,
        description=req.description,
        request_type=req.request_type,
        status=req.status,
        business_outcome=req.business_outcome,
        priority=req.priority,
        due_at=req.due_at,
        created_at=req.created_at,
        updated_at=req.updated_at,
        messages=visible_messages,
    )


# ---------------------------------------------------------------------------
# Business Projects / Invitations / Members
# ---------------------------------------------------------------------------


async def list_business_projects(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    page: int,
    page_size: int,
    status: str | None = None,
    customer_account_ref: str | None = None,
) -> ProjectListResponse:
    require_employee(actor)
    if "projects:manage" not in actor.permissions:
        require_permission(actor, "projects:read")

    rows, total = await repository.list_projects_in_org(
        session,
        organization_id=actor.organization_id,
        page=page,
        page_size=page_size,
        status=status,
        customer_account_ref=customer_account_ref,
    )
    return ProjectListResponse(
        items=[_to_project_out(r) for r in rows],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


async def create_business_project(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    payload: CreateProjectIn,
) -> ProjectOut:
    require_employee(actor)
    require_permission(actor, "projects:manage")

    cleaned_code = payload.code.strip().upper()
    cleaned_ref = payload.customer_account_ref.strip()
    if cleaned_code == "__INTERNAL_QUARANTINE__" or cleaned_ref == "__INTERNAL_QUARANTINE__":
        raise ConflictError("Mã dự án hoặc mã khách hàng thuộc vùng dành riêng cho hệ thống.", code="RESERVED_PROJECT_CODE")

    existing = await repository.get_project_by_code_in_org(
        session,
        organization_id=actor.organization_id,
        code=cleaned_code,
    )
    if existing is not None:
        raise ConflictError(f"Mã dự án `{cleaned_code}` đã tồn tại trong tổ chức.", code="PROJECT_CODE_EXISTS")

    project = Project(
        organization_id=actor.organization_id,
        code=cleaned_code,
        name=payload.name.strip(),
        description=payload.description.strip(),
        customer_account_ref=cleaned_ref,
        project_kind=ProjectKind.CUSTOMER_PROJECT.value,
        status=ProjectStatus.ACTIVE.value,
        created_by_user_id=actor.user_id,
    )
    session.add(project)
    await session.commit()
    await session.refresh(project)
    return _to_project_out(project)


async def get_business_project(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    project_id: str,
) -> ProjectOut:
    require_employee(actor)
    if "projects:manage" not in actor.permissions:
        require_permission(actor, "projects:read")

    project = await repository.get_project_by_id_in_org(
        session,
        organization_id=actor.organization_id,
        project_id=project_id,
    )
    if project is None:
        raise NotFoundError("Không tìm thấy dự án.", code="NOT_FOUND")
    return _to_project_out(project)


async def update_business_project(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    project_id: str,
    payload: UpdateProjectIn,
) -> ProjectOut:
    require_employee(actor)
    require_permission(actor, "projects:manage")

    project = await repository.get_project_by_id_in_org(
        session,
        organization_id=actor.organization_id,
        project_id=project_id,
    )
    if project is None:
        raise NotFoundError("Không tìm thấy dự án.", code="NOT_FOUND")
    if project.project_kind == ProjectKind.INTERNAL_QUARANTINE.value:
        raise ConflictError("Không thể chỉnh sửa dự án cách ly nội bộ.", code="PROJECT_UNAVAILABLE")

    if payload.customer_account_ref is not None:
        new_ref = payload.customer_account_ref.strip()
        if new_ref != project.customer_account_ref:
            member_count = await repository.count_any_project_members(session, project_id=project.id)
            if member_count > 0:
                raise ConflictError(
                    "Không thể thay đổi `customer_account_ref` sau khi dự án đã có thành viên.",
                    code="CUSTOMER_REF_IMMUTABLE",
                )
            project.customer_account_ref = new_ref

    if payload.name is not None:
        project.name = payload.name.strip()
    if payload.description is not None:
        project.description = payload.description.strip()

    await session.commit()
    await session.refresh(project)
    return _to_project_out(project)


async def transition_business_project_status(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    project_id: str,
    target_status: ProjectStatus,
) -> ProjectOut:
    require_employee(actor)
    require_permission(actor, "projects:manage")

    project = await repository.get_project_by_id_in_org(
        session,
        organization_id=actor.organization_id,
        project_id=project_id,
    )
    if project is None:
        raise NotFoundError("Không tìm thấy dự án.", code="NOT_FOUND")
    if project.project_kind == ProjectKind.INTERNAL_QUARANTINE.value:
        raise ConflictError("Không thể đóng hoặc lưu trữ dự án cách ly nội bộ.", code="PROJECT_UNAVAILABLE")

    project.status = target_status.value
    project.closed_at = datetime.now(timezone.utc) if target_status in (ProjectStatus.CLOSED, ProjectStatus.ARCHIVED) else None
    await session.commit()
    await session.refresh(project)
    return _to_project_out(project)


async def list_business_project_invitations(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    project_id: str,
    page: int,
    page_size: int,
    status: str | None = None,
) -> InvitationListResponse:
    require_employee(actor)
    if "project_invitations:manage" not in actor.permissions:
        require_permission(actor, "projects:read")

    project = await repository.get_project_by_id_in_org(
        session,
        organization_id=actor.organization_id,
        project_id=project_id,
    )
    if project is None:
        raise NotFoundError("Không tìm thấy dự án.", code="NOT_FOUND")

    rows, total = await repository.list_project_invitations(
        session,
        organization_id=actor.organization_id,
        project_id=project.id,
        page=page,
        page_size=page_size,
        status=status,
    )
    return InvitationListResponse(
        items=[_to_invitation_out(r) for r in rows],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


async def create_or_extend_business_invitation(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    project_id: str,
    payload: CreateInvitationIn,
) -> ProjectInvitationOut:
    """Tạo mới hoặc gia hạn lời mời `pending` trong một transaction, an toàn trước cạnh tranh."""
    require_employee(actor)
    require_permission(actor, "project_invitations:manage")

    project = await repository.get_project_by_id_in_org(
        session,
        organization_id=actor.organization_id,
        project_id=project_id,
    )
    if project is None:
        raise NotFoundError("Không tìm thấy dự án.", code="NOT_FOUND")
    if project.status != ProjectStatus.ACTIVE.value or project.project_kind != ProjectKind.CUSTOMER_PROJECT.value:
        raise ConflictError("Dự án không ở trạng thái hoạt động để mời thành viên.", code="PROJECT_UNAVAILABLE")

    normalized_email = _normalize_email(str(payload.invited_email))
    now = datetime.now(timezone.utc)
    new_expires_at = now + timedelta(hours=payload.expires_in_hours)

    # 1. Hết hạn trước các bản ghi pending đã quá hạn để giải phóng unique partial index
    await repository.expire_stale_pending_invitations(
        session,
        project_id=project.id,
        invited_email=normalized_email,
        now=now,
    )

    existing_pending = await repository.get_pending_invitation_for_email(
        session,
        project_id=project.id,
        invited_email=normalized_email,
    )
    if existing_pending is not None:
        existing_pending.role = payload.role.value
        existing_pending.expires_at = new_expires_at
        existing_pending.invited_by_user_id = actor.user_id
        await session.commit()
        await session.refresh(existing_pending)
        return _to_invitation_out(existing_pending)

    invitation = ProjectInvitation(
        organization_id=actor.organization_id,
        project_id=project.id,
        invited_email=normalized_email,
        role=payload.role.value,
        status=ProjectInvitationStatus.PENDING.value,
        invited_by_user_id=actor.user_id,
        expires_at=new_expires_at,
    )
    try:
        async with session.begin_nested():
            session.add(invitation)
            await session.flush()
        await session.commit()
        await session.refresh(invitation)
        return _to_invitation_out(invitation)
    except IntegrityError:
        # Hai request đồng thời cùng mời một email -> lấy bản ghi pending vừa thắng và gia hạn
        winner = await repository.get_pending_invitation_for_email(
            session,
            project_id=project.id,
            invited_email=normalized_email,
        )
        if winner is None:
            await session.rollback()
            raise ConflictError("Xung đột khi tạo lời mời.", code="INVITATION_CONFLICT")
        winner.role = payload.role.value
        winner.expires_at = new_expires_at
        winner.invited_by_user_id = actor.user_id
        await session.commit()
        await session.refresh(winner)
        return _to_invitation_out(winner)


async def revoke_business_invitation(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    project_id: str,
    invitation_id: str,
) -> ProjectInvitationOut:
    require_employee(actor)
    require_permission(actor, "project_invitations:manage")

    project = await repository.get_project_by_id_in_org(
        session,
        organization_id=actor.organization_id,
        project_id=project_id,
    )
    if project is None:
        raise NotFoundError("Không tìm thấy dự án.", code="NOT_FOUND")

    now = datetime.now(timezone.utc)
    upd = (
        sa.update(ProjectInvitation)
        .where(
            ProjectInvitation.id == invitation_id,
            ProjectInvitation.project_id == project.id,
            ProjectInvitation.organization_id == actor.organization_id,
            ProjectInvitation.status == ProjectInvitationStatus.PENDING.value,
        )
        .values(
            status=ProjectInvitationStatus.REVOKED.value,
            revoked_at=now,
            revoked_by_user_id=actor.user_id,
            updated_at=now,
        )
    )
    res = await session.execute(upd)
    inv = await repository.get_invitation_by_id_in_org(
        session,
        organization_id=actor.organization_id,
        project_id=project.id,
        invitation_id=invitation_id,
    )
    if inv is None:
        await session.rollback()
        raise NotFoundError("Không tìm thấy lời mời.", code="NOT_FOUND")

    if res.rowcount == 0 and inv.status != ProjectInvitationStatus.REVOKED.value:
        await session.rollback()
        raise ConflictError(
            f"Không thể thu hồi lời mời đang ở trạng thái `{inv.status}`.",
            code="INVALID_INVITATION_TRANSITION",
        )

    await session.commit()
    await session.refresh(inv)
    return _to_invitation_out(inv)


async def list_business_project_members(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    project_id: str,
    page: int,
    page_size: int,
    status: str | None = None,
) -> ProjectMemberListResponse:
    require_employee(actor)
    if "project_members:manage" not in actor.permissions:
        require_permission(actor, "projects:read")

    project = await repository.get_project_by_id_in_org(
        session,
        organization_id=actor.organization_id,
        project_id=project_id,
    )
    if project is None:
        raise NotFoundError("Không tìm thấy dự án.", code="NOT_FOUND")

    rows, total = await repository.list_project_members(
        session,
        organization_id=actor.organization_id,
        project_id=project.id,
        page=page,
        page_size=page_size,
        status=status,
    )
    return ProjectMemberListResponse(
        items=[_to_member_out(r) for r in rows],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


async def remove_business_project_member(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    project_id: str,
    member_id: str,
) -> ProjectMemberOut:
    """Gỡ thành viên khỏi dự án (chỉ đổi trạng thái `ProjectMember`, tuyệt đối không xóa `Membership`)."""
    require_employee(actor)
    require_permission(actor, "project_members:manage")

    member = await repository.get_project_member_by_id(
        session,
        organization_id=actor.organization_id,
        project_id=project_id,
        member_id=member_id,
    )
    if member is None:
        raise NotFoundError("Không tìm thấy thành viên dự án.", code="NOT_FOUND")

    if member.status != ProjectMemberStatus.REMOVED.value:
        member.status = ProjectMemberStatus.REMOVED.value
        member.removed_at = datetime.now(timezone.utc)
        await session.commit()
        await session.refresh(member)
    return _to_member_out(member)


# ---------------------------------------------------------------------------
# Customer Notifications & Invitation Responses
# ---------------------------------------------------------------------------


async def list_customer_invitation_notifications(
    session: AsyncSession,
    *,
    current_user: AuthenticatedUser,
) -> CustomerNotificationListResponse:
    """Chỉ liệt kê lời mời khi email đã xác minh; chưa xác minh trả danh sách rỗng + cờ gợi ý."""
    if current_user.email_verified_at is None:
        return CustomerNotificationListResponse(
            email_verified=False,
            verification_required=True,
            items=[],
        )

    now = datetime.now(timezone.utc)
    rows = await repository.list_pending_invitations_for_verified_email(
        session,
        normalized_email=_normalize_email(current_user.email),
        now=now,
    )
    items = [
        CustomerInvitationNotificationOut(
            id=inv.id,
            project_id=project.id,
            project_code=project.code,
            project_name=project.name,
            organization_id=org.id,
            organization_name=org.name,
            invited_email=inv.invited_email,
            role=inv.role,
            status=inv.status,
            expires_at=inv.expires_at,
            seen_at=inv.seen_at,
            created_at=inv.created_at,
        )
        for inv, project, org in rows
    ]
    return CustomerNotificationListResponse(
        email_verified=True,
        verification_required=False,
        items=items,
    )


def _assert_invitation_owned_by_verified_user(
    inv: ProjectInvitation,
    current_user: AuthenticatedUser,
) -> None:
    if current_user.email_verified_at is None:
        raise NotFoundError("Không tìm thấy lời mời.", code="NOT_FOUND")
    if _normalize_email(inv.invited_email) != _normalize_email(current_user.email):
        raise NotFoundError("Không tìm thấy lời mời.", code="NOT_FOUND")


async def mark_customer_invitation_seen(
    session: AsyncSession,
    *,
    current_user: AuthenticatedUser,
    invitation_id: str,
) -> CustomerInvitationActionOut:
    row = await repository.get_invitation_with_project_by_id(session, invitation_id=invitation_id)
    if row is None:
        raise NotFoundError("Không tìm thấy lời mời.", code="NOT_FOUND")
    inv, project, org = row
    _assert_invitation_owned_by_verified_user(inv, current_user)

    now = datetime.now(timezone.utc)
    if inv.status == ProjectInvitationStatus.REVOKED.value:
        raise ConflictError("Lời mời đã bị thu hồi.", code="INVITATION_REVOKED")
    if inv.status == ProjectInvitationStatus.EXPIRED.value or (
        inv.status == ProjectInvitationStatus.PENDING.value and _utc(inv.expires_at) <= now
    ):
        if inv.status == ProjectInvitationStatus.PENDING.value:
            inv.status = ProjectInvitationStatus.EXPIRED.value
            await session.commit()
        raise ConflictError("Lời mời đã hết hạn.", code="INVITATION_EXPIRED")
    if project.status != ProjectStatus.ACTIVE.value or project.project_kind != ProjectKind.CUSTOMER_PROJECT.value or not org.is_active:
        raise ConflictError("Dự án không còn khả dụng.", code="PROJECT_UNAVAILABLE")

    if inv.seen_at is None:
        inv.seen_at = now
        await session.commit()
    return CustomerInvitationActionOut(
        invitation_id=inv.id,
        project_id=inv.project_id,
        status=inv.status,
        seen_at=inv.seen_at,
        responded_at=inv.responded_at,
    )


async def accept_customer_invitation(
    session: AsyncSession,
    *,
    current_user: AuthenticatedUser,
    invitation_id: str,
) -> CustomerInvitationActionOut:
    """Chấp nhận lời mời trong một transaction có kiểm tra điều kiện nguyên tử & tái kích hoạt member."""
    row = await repository.get_invitation_with_project_by_id(session, invitation_id=invitation_id)
    if row is None:
        raise NotFoundError("Không tìm thấy lời mời.", code="NOT_FOUND")
    inv, project, org = row
    _assert_invitation_owned_by_verified_user(inv, current_user)

    now = datetime.now(timezone.utc)
    # 1. Xử lý idempotent khi chính user này đã chấp nhận và project/member còn hoạt động
    if inv.status == ProjectInvitationStatus.ACCEPTED.value and inv.responded_by_user_id == current_user.user_id:
        if project.status != ProjectStatus.ACTIVE.value or not org.is_active:
            raise ConflictError("Dự án đã đóng hoặc lưu trữ.", code="PROJECT_UNAVAILABLE")
        existing_member = await repository.get_project_member_by_user(
            session,
            project_id=project.id,
            user_id=current_user.user_id,
        )
        if existing_member is not None and existing_member.status == ProjectMemberStatus.ACTIVE.value:
            return CustomerInvitationActionOut(
                invitation_id=inv.id,
                project_id=inv.project_id,
                status=inv.status,
                project_member_id=existing_member.id,
                seen_at=inv.seen_at,
                responded_at=inv.responded_at,
            )

    if inv.status == ProjectInvitationStatus.REVOKED.value:
        raise ConflictError("Lời mời đã bị thu hồi.", code="INVITATION_REVOKED")
    if inv.status == ProjectInvitationStatus.EXPIRED.value or (
        inv.status == ProjectInvitationStatus.PENDING.value and _utc(inv.expires_at) <= now
    ):
        if inv.status == ProjectInvitationStatus.PENDING.value:
            inv.status = ProjectInvitationStatus.EXPIRED.value
            await session.commit()
        raise ConflictError("Lời mời đã hết hạn.", code="INVITATION_EXPIRED")
    if project.status != ProjectStatus.ACTIVE.value or project.project_kind != ProjectKind.CUSTOMER_PROJECT.value or not org.is_active:
        raise ConflictError("Dự án đã đóng hoặc lưu trữ.", code="PROJECT_UNAVAILABLE")
    if inv.status == ProjectInvitationStatus.DECLINED.value:
        raise ConflictError("Lời mời này đã bị từ chối trước đó.", code="INVITATION_ALREADY_DECLINED")

    # 2. Cập nhật nguyên tử có điều kiện để chỉ 1 thao tác thắng khi race với revoke/close/accept
    upd = (
        sa.update(ProjectInvitation)
        .where(
            ProjectInvitation.id == inv.id,
            ProjectInvitation.status == ProjectInvitationStatus.PENDING.value,
            ProjectInvitation.expires_at > now,
            ProjectInvitation.project_id == sa.select(Project.id)
            .where(Project.id == project.id, Project.status == ProjectStatus.ACTIVE.value)
            .scalar_subquery(),
        )
        .values(
            status=ProjectInvitationStatus.ACCEPTED.value,
            seen_at=sa.func.coalesce(ProjectInvitation.seen_at, now),
            responded_at=now,
            responded_by_user_id=current_user.user_id,
            updated_at=now,
        )
    )
    res = await session.execute(upd)
    if res.rowcount != 1:
        await session.rollback()
        fresh_row = await repository.get_invitation_with_project_by_id(session, invitation_id=invitation_id)
        if fresh_row is None:
            raise NotFoundError("Không tìm thấy lời mời.", code="NOT_FOUND")
        fresh_inv, fresh_project, _ = fresh_row
        if fresh_inv.status == ProjectInvitationStatus.REVOKED.value:
            raise ConflictError("Lời mời đã bị thu hồi.", code="INVITATION_REVOKED")
        if fresh_project.status != ProjectStatus.ACTIVE.value:
            raise ConflictError("Dự án đã đóng hoặc lưu trữ.", code="PROJECT_UNAVAILABLE")
        if fresh_inv.status == ProjectInvitationStatus.EXPIRED.value or _utc(fresh_inv.expires_at) <= now:
            raise ConflictError("Lời mời đã hết hạn.", code="INVITATION_EXPIRED")
        if fresh_inv.status == ProjectInvitationStatus.ACCEPTED.value and fresh_inv.responded_by_user_id == current_user.user_id:
            member = await repository.get_project_member_by_user(
                session,
                project_id=fresh_project.id,
                user_id=current_user.user_id,
            )
            return CustomerInvitationActionOut(
                invitation_id=fresh_inv.id,
                project_id=fresh_inv.project_id,
                status=fresh_inv.status,
                project_member_id=member.id if member else None,
                seen_at=fresh_inv.seen_at,
                responded_at=fresh_inv.responded_at,
            )
        raise ConflictError("Không thể chấp nhận lời mời do xung đột trạng thái.", code="INVITATION_CONFLICT")

    # 3. Tạo hoặc tái kích hoạt ProjectMember (không tạo Membership cấp tổ chức)
    member = await repository.get_project_member_by_user(
        session,
        project_id=project.id,
        user_id=current_user.user_id,
    )
    if member is None:
        member = ProjectMember(
            organization_id=project.organization_id,
            project_id=project.id,
            user_id=current_user.user_id,
            role=inv.role,
            status=ProjectMemberStatus.ACTIVE.value,
            joined_at=now,
            removed_at=None,
            invited_by_user_id=inv.invited_by_user_id,
        )
        session.add(member)
        await session.flush()
    else:
        member.role = inv.role
        member.status = ProjectMemberStatus.ACTIVE.value
        member.joined_at = now
        member.removed_at = None
        member.invited_by_user_id = inv.invited_by_user_id

    await session.commit()
    await session.refresh(inv)
    return CustomerInvitationActionOut(
        invitation_id=inv.id,
        project_id=inv.project_id,
        status=inv.status,
        project_member_id=member.id,
        seen_at=inv.seen_at,
        responded_at=inv.responded_at,
    )


async def decline_customer_invitation(
    session: AsyncSession,
    *,
    current_user: AuthenticatedUser,
    invitation_id: str,
) -> CustomerInvitationActionOut:
    """Từ chối lời mời (idempotent kể cả khi từ chối lặp hoặc lời mời đã hết hạn)."""
    row = await repository.get_invitation_with_project_by_id(session, invitation_id=invitation_id)
    if row is None:
        raise NotFoundError("Không tìm thấy lời mời.", code="NOT_FOUND")
    inv, _project, _org = row
    _assert_invitation_owned_by_verified_user(inv, current_user)

    now = datetime.now(timezone.utc)
    if inv.status == ProjectInvitationStatus.REVOKED.value:
        raise ConflictError("Lời mời đã bị thu hồi.", code="INVITATION_REVOKED")
    if inv.status == ProjectInvitationStatus.ACCEPTED.value:
        raise ConflictError("Lời mời đã được chấp nhận trước đó.", code="INVITATION_ALREADY_ACCEPTED")

    # Từ chối lặp hoặc từ chối lời mời đã hết hạn -> idempotent, không ném lỗi nghiệp vụ
    if inv.status in (ProjectInvitationStatus.DECLINED.value, ProjectInvitationStatus.EXPIRED.value):
        return CustomerInvitationActionOut(
            invitation_id=inv.id,
            project_id=inv.project_id,
            status=inv.status,
            seen_at=inv.seen_at,
            responded_at=inv.responded_at,
        )

    if inv.status == ProjectInvitationStatus.PENDING.value and _utc(inv.expires_at) <= now:
        inv.status = ProjectInvitationStatus.EXPIRED.value
        inv.seen_at = inv.seen_at or now
        await session.commit()
        return CustomerInvitationActionOut(
            invitation_id=inv.id,
            project_id=inv.project_id,
            status=inv.status,
            seen_at=inv.seen_at,
            responded_at=inv.responded_at,
        )

    inv.status = ProjectInvitationStatus.DECLINED.value
    inv.seen_at = inv.seen_at or now
    inv.responded_at = now
    inv.responded_by_user_id = current_user.user_id
    await session.commit()
    return CustomerInvitationActionOut(
        invitation_id=inv.id,
        project_id=inv.project_id,
        status=inv.status,
        seen_at=inv.seen_at,
        responded_at=inv.responded_at,
    )


# ---------------------------------------------------------------------------
# Customer Project Workspace
# ---------------------------------------------------------------------------


async def list_customer_projects(
    session: AsyncSession,
    *,
    current_user: AuthenticatedUser,
) -> CustomerProjectListResponse:
    rows = await repository.list_active_projects_for_customer_user(session, user_id=current_user.user_id)
    return CustomerProjectListResponse(
        items=[
            CustomerProjectSummaryOut(
                project_id=project.id,
                project_code=project.code,
                project_name=project.name,
                description=project.description,
                organization_id=org.id,
                organization_name=org.name,
                project_role=member.role,
                status=project.status,
                joined_at=member.joined_at,
            )
            for member, project, org in rows
        ]
    )


async def list_customer_project_requests(
    session: AsyncSession,
    *,
    scope: ProjectScope,
    page: int,
    page_size: int,
    status: str | None = None,
    request_type: str | None = None,
) -> RequestListResponse:
    rows, total = await request_repo.list_requests(
        session,
        organization_id=scope.organization_id,
        page=page,
        page_size=page_size,
        project_id=scope.project_id,
        request_type=request_type,
        status=status,
    )
    return RequestListResponse(
        items=[_serialize_customer_request(r) for r in rows],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


def _require_project_write_role(scope: ProjectScope) -> None:
    """Chặn vai trò chỉ xem (`CUSTOMER_VIEWER`) thực hiện các thao tác ghi trong dự án."""
    if scope.project_role == ProjectMemberRole.CUSTOMER_VIEWER.value:
        raise AuthorizationError(
            "Vai trò CUSTOMER_VIEWER chỉ được phép xem, không thể tạo yêu cầu hoặc gửi phản hồi.",
            code="CUSTOMER_VIEWER_READ_ONLY",
        )


async def create_customer_project_request(
    session: AsyncSession,
    *,
    scope: ProjectScope,
    payload: CustomerCreateRequestIn,
    idempotency_key: str | None = None,
) -> tuple[RequestCustomerOut, bool]:
    """Tạo yêu cầu mới gắn chặt vào `project_id`, `organization_id` và `customer_account_ref` từ DB."""
    _require_project_write_role(scope)
    cleaned_key = idempotency_key.strip()[:128] if idempotency_key and idempotency_key.strip() else None
    if cleaned_key:
        existing = await request_repo.get_request_by_idempotency_key(
            session,
            organization_id=scope.organization_id,
            idempotency_key=cleaned_key,
        )
        if existing is not None:
            if existing.project_id != scope.project_id:
                raise NotFoundError("Không tìm thấy yêu cầu trong dự án.", code="NOT_FOUND")
            return _serialize_customer_request(existing), False

    normalized_type = payload.request_type.strip().upper()
    sanitized_desc, pii_redactions = intake.redact_pii(payload.description)
    injection_flags = intake.detect_prompt_injection_signals(f"{payload.title}\n{payload.description}")
    content_hash = intake.compute_content_hash(
        organization_id=scope.organization_id,
        requester_membership_id=scope.project_member_id,
        request_type=normalized_type,
        title=payload.title,
        description=payload.description,
    )
    suggested_dept_code = intake.suggest_default_department_code(normalized_type)
    department = await request_repo.get_department_by_code(
        session,
        organization_id=scope.organization_id,
        code=suggested_dept_code,
    )
    request_number = await request_repo.generate_next_request_number(
        session,
        organization_id=scope.organization_id,
    )
    req = Request(
        organization_id=scope.organization_id,
        project_id=scope.project_id,
        request_number=request_number,
        title=payload.title,
        description=payload.description,
        sanitized_description=sanitized_desc,
        pii_redactions_json=pii_redactions,
        injection_flags_json=injection_flags,
        request_type=normalized_type,
        source=RequestSource.WEB.value,
        status=RequestStatus.OPEN.value,
        priority=payload.priority.value,
        impact=payload.impact.value,
        urgency=payload.urgency.value,
        requester_membership_id=None,
        requester_user_id=scope.user_id,
        requester_project_member_id=scope.project_member_id,
        requester_kind="PROJECT_CUSTOMER",
        customer_account_ref=scope.customer_account_ref,
        department_id=department.id if department is not None else None,
        proposed_departments_json=[department.code] if department is not None else [],
        due_at=payload.due_at,
        idempotency_key=cleaned_key,
        content_hash=content_hash,
        metadata_json=payload.metadata,
        created_by_user_id=scope.user_id,
        updated_by_user_id=scope.user_id,
    )
    session.add(req)
    await session.flush()

    session.add(
        RequestParticipant(
            organization_id=scope.organization_id,
            request_id=req.id,
            membership_id=None,
            user_id=scope.user_id,
            project_member_id=scope.project_member_id,
            participant_role="REQUESTER",
        )
    )
    await session.commit()

    created_req = await request_repo.get_request_by_id(
        session,
        organization_id=scope.organization_id,
        request_id=req.id,
    )
    assert created_req is not None
    return _serialize_customer_request(created_req), True


async def _load_project_request_or_404(
    session: AsyncSession,
    *,
    scope: ProjectScope,
    request_id: str,
) -> Request:
    req = await request_repo.get_request_by_id(
        session,
        organization_id=scope.organization_id,
        request_id=request_id,
    )
    if req is None or req.project_id != scope.project_id:
        raise NotFoundError("Không tìm thấy yêu cầu trong dự án.", code="NOT_FOUND")
    return req


async def get_customer_project_request_detail(
    session: AsyncSession,
    *,
    scope: ProjectScope,
    request_id: str,
) -> RequestCustomerOut:
    req = await _load_project_request_or_404(session, scope=scope, request_id=request_id)
    return _serialize_customer_request(req)


async def add_customer_project_message(
    session: AsyncSession,
    *,
    scope: ProjectScope,
    request_id: str,
    payload: CustomerCreateMessageIn,
) -> RequestMessageOut:
    _require_project_write_role(scope)
    req = await _load_project_request_or_404(session, scope=scope, request_id=request_id)
    msg = RequestMessage(
        organization_id=scope.organization_id,
        request_id=req.id,
        author_membership_id=None,
        author_user_id=scope.user_id,
        author_project_member_id=scope.project_member_id,
        body=payload.body,
        visibility=VisibilityLevel.CUSTOMER_VISIBLE.value,
        message_kind=MessageKind.COMMENT.value,
    )
    session.add(msg)
    await session.commit()
    await session.refresh(msg)
    return _to_message_out(msg)


async def submit_customer_project_clarification(
    session: AsyncSession,
    *,
    scope: ProjectScope,
    request_id: str,
    payload: CustomerClarificationIn,
) -> RequestCustomerOut:
    _require_project_write_role(scope)
    req = await _load_project_request_or_404(session, scope=scope, request_id=request_id)
    msg = RequestMessage(
        organization_id=scope.organization_id,
        request_id=req.id,
        author_membership_id=None,
        author_user_id=scope.user_id,
        author_project_member_id=scope.project_member_id,
        body=payload.answer,
        visibility=VisibilityLevel.CUSTOMER_VISIBLE.value,
        message_kind=MessageKind.CLARIFICATION_ANSWER.value,
    )
    session.add(msg)
    if req.status == RequestStatus.NEEDS_INFORMATION.value:
        req.status = RequestStatus.OPEN.value
        req.updated_by_user_id = scope.user_id
    await session.commit()

    refreshed = await _load_project_request_or_404(session, scope=scope, request_id=req.id)
    return _serialize_customer_request(refreshed)


async def get_customer_project_request_verification(
    session: AsyncSession,
    *,
    scope: ProjectScope,
    request_id: str,
) -> RequestVerificationResponse:
    req = await _load_project_request_or_404(session, scope=scope, request_id=request_id)
    runs = await verification_repo.list_verification_runs_for_request(
        session,
        organization_id=scope.organization_id,
        request_id=req.id,
    )
    return RequestVerificationResponse(
        request_id=req.id,
        business_outcome=req.business_outcome,
        request_status=req.status,
        verification_runs=[_to_ver_run_out(r, customer_only=True) for r in runs],
    )
