"""Tầng nghiệp vụ xác thực Personal, hồ sơ, lịch sử riêng tư và quyền riêng tư xuất/xóa dữ liệu."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import sqlalchemy as sa
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.email import EmailSender
from app.core.errors import AuthenticationError, ConflictError, NotFoundError
from app.core.security import (
    create_personal_token,
    decode_personal_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.modules.identity.models import Membership, MembershipStatus, User
from app.modules.identity.schemas import GenericAcceptedOut, PaginationMeta, TokenResponse
from app.modules.identity.service import issue_email_verification_for_user
from app.modules.projects.models import ProjectMember, ProjectMemberStatus
from app.modules.requests.models import HumanTask, Request
from app.modules.workflows.models import WorkflowDefinition, WorkflowRun

from .dependencies import PersonalActor
from .models import (
    PersonalActivityEvent,
    PersonalDataExport,
    PersonalExportStatus,
    PersonalRefreshTokenSession,
    PersonalWorkspace,
)
from .schemas import (
    PersonalDataExportOut,
    PersonalDeleteRequestOut,
    PersonalHistoryEventOut,
    PersonalHistoryResponse,
    PersonalMeOut,
    PersonalWorkspaceOut,
    UpdatePersonalWorkspaceIn,
)


def _utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def personal_actor_to_out(actor: PersonalActor) -> PersonalMeOut:
    return PersonalMeOut(
        user_id=actor.user_id,
        email=actor.email,
        full_name=actor.full_name,
        email_verified=actor.email_verified_at is not None,
        email_verified_at=actor.email_verified_at,
        workspace=PersonalWorkspaceOut(
            id=actor.workspace_id,
            name=actor.workspace_name,
            is_active=True,
            settings=actor.workspace_settings,
        ),
    )


async def record_personal_activity(
    session: AsyncSession,
    *,
    workspace_id: str,
    user_id: str,
    event_type: str,
    resource_type: str,
    resource_id: str,
    summary: str,
    metadata: dict | None = None,
) -> None:
    """Ghi một sự kiện hoạt động riêng tư thuộc `PersonalWorkspace`."""
    session.add(
        PersonalActivityEvent(
            workspace_id=workspace_id,
            user_id=user_id,
            event_type=event_type.strip().upper(),
            resource_type=resource_type,
            resource_id=resource_id,
            summary=summary[:500],
            metadata_json=dict(metadata or {}),
            occurred_at=datetime.now(timezone.utc),
        )
    )


async def _issue_personal_tokens(
    session: AsyncSession,
    *,
    user: User,
    workspace: PersonalWorkspace,
    settings: Settings,
) -> TokenResponse:
    access, _, _ = create_personal_token(
        user_id=user.id,
        workspace_id=workspace.id,
        token_type="access",
        settings=settings,
    )
    refresh, jti, expires_at = create_personal_token(
        user_id=user.id,
        workspace_id=workspace.id,
        token_type="refresh",
        settings=settings,
    )
    session.add(
        PersonalRefreshTokenSession(
            user_id=user.id,
            workspace_id=workspace.id,
            jti=jti,
            token_hash=hash_token(refresh),
            expires_at=expires_at,
        )
    )
    await session.flush()
    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        expires_in_seconds=settings.jwt_access_token_expire_minutes * 60,
    )


async def register_personal(
    session: AsyncSession,
    *,
    full_name: str,
    email: str,
    password: str,
    settings: Settings,
    email_sender: EmailSender | None = None,
) -> GenericAcceptedOut:
    """Đăng ký tự phục vụ Personal (tạo User + PersonalWorkspace + token xác minh; không lộ email trùng)."""
    normalized_email = email.strip().lower()
    existing_user = (
        await session.execute(sa.select(User).where(sa.func.lower(User.email) == normalized_email))
    ).scalar_one_or_none()

    if existing_user is None:
        user = User(
            email=normalized_email,
            full_name=full_name.strip(),
            password_hash=hash_password(password),
            is_active=True,
            email_verified_at=(
                datetime.now(timezone.utc) if settings.demo_auto_verify_email else None
            ),
        )
        session.add(user)
        try:
            await session.flush()
            workspace = PersonalWorkspace(
                user_id=user.id,
                name=f"Không gian của {user.full_name}",
                settings_json={},
                is_active=True,
            )
            session.add(workspace)
            await session.flush()
            if not settings.demo_auto_verify_email:
                await issue_email_verification_for_user(
                    session,
                    user=user,
                    settings=settings,
                    email_sender=email_sender,
                    enforce_cooldown=False,
                )
            await record_personal_activity(
                session,
                workspace_id=workspace.id,
                user_id=user.id,
                event_type="PERSONAL_REGISTERED",
                resource_type="personal_workspace",
                resource_id=workspace.id,
                summary="Khởi tạo tài khoản và không gian Personal.",
            )
            await session.commit()
        except IntegrityError:
            await session.rollback()
    elif existing_user.is_active and existing_user.email_verified_at is None:
        try:
            await issue_email_verification_for_user(
                session,
                user=existing_user,
                settings=settings,
                email_sender=email_sender,
                enforce_cooldown=True,
            )
            await session.commit()
        except Exception:
            await session.rollback()

    return GenericAcceptedOut(
        accepted=True,
        message="Nếu email hợp lệ và chưa được xác minh, hướng dẫn xác minh tài khoản đã được gửi tới hộp thư của bạn.",
    )


async def login_personal(
    session: AsyncSession,
    *,
    email: str,
    password: str,
    settings: Settings,
) -> TokenResponse:
    """Đăng nhập Personal chỉ bằng email + mật khẩu, không yêu cầu tổ chức hay `Membership`."""
    normalized_email = email.strip().lower()
    row = (
        await session.execute(
            sa.select(User, PersonalWorkspace)
            .join(PersonalWorkspace, PersonalWorkspace.user_id == User.id)
            .where(sa.func.lower(User.email) == normalized_email)
        )
    ).one_or_none()
    if row is None:
        raise AuthenticationError("Email hoặc mật khẩu không chính xác.", code="INVALID_CREDENTIALS")

    user, workspace = row
    if not user.is_active or not workspace.is_active or not verify_password(password, user.password_hash):
        raise AuthenticationError("Email hoặc mật khẩu không chính xác.", code="INVALID_CREDENTIALS")

    tokens = await _issue_personal_tokens(session, user=user, workspace=workspace, settings=settings)
    await session.commit()
    return tokens


async def refresh_personal(
    session: AsyncSession,
    *,
    refresh_token: str,
    settings: Settings,
) -> TokenResponse:
    """Xoay vòng thẻ làm mới Personal và thu hồi toàn bộ phiên nếu phát hiện dùng lại thẻ cũ."""
    payload = decode_personal_token(refresh_token, expected_type="refresh", settings=settings)
    user_id = str(payload["sub"])
    workspace_id = str(payload["pwid"])
    jti = str(payload["jti"])

    token_session = (
        await session.execute(
            sa.select(PersonalRefreshTokenSession).where(
                PersonalRefreshTokenSession.jti == jti,
                PersonalRefreshTokenSession.user_id == user_id,
                PersonalRefreshTokenSession.workspace_id == workspace_id,
            )
        )
    ).scalar_one_or_none()
    if token_session is None or token_session.token_hash != hash_token(refresh_token):
        raise AuthenticationError("Phiên làm mới Personal không hợp lệ.", code="INVALID_REFRESH_TOKEN")

    now = datetime.now(timezone.utc)
    if token_session.revoked_at is not None:
        await session.execute(
            sa.update(PersonalRefreshTokenSession)
            .where(
                PersonalRefreshTokenSession.user_id == user_id,
                PersonalRefreshTokenSession.workspace_id == workspace_id,
                PersonalRefreshTokenSession.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )
        await session.commit()
        raise AuthenticationError("Thẻ làm mới đã bị dùng lại. Toàn bộ phiên đã bị thu hồi.", code="REFRESH_TOKEN_REUSED")

    if _utc(token_session.expires_at) <= now:
        raise AuthenticationError("Thẻ làm mới Personal đã hết hạn.", code="REFRESH_TOKEN_EXPIRED")

    row = (
        await session.execute(
            sa.select(User, PersonalWorkspace)
            .join(PersonalWorkspace, PersonalWorkspace.user_id == User.id)
            .where(User.id == user_id, PersonalWorkspace.id == workspace_id)
        )
    ).one_or_none()
    if row is None or not row[0].is_active or not row[1].is_active:
        raise AuthenticationError("Tài khoản Personal không còn hoạt động.", code="ACTOR_INACTIVE")

    user, workspace = row
    tokens = await _issue_personal_tokens(session, user=user, workspace=workspace, settings=settings)
    token_session.revoked_at = now
    token_session.replaced_by_jti = str(
        decode_personal_token(tokens.refresh_token, expected_type="refresh", settings=settings)["jti"]
    )
    await session.commit()
    return tokens


async def logout_personal(
    session: AsyncSession,
    *,
    refresh_token: str,
    settings: Settings,
) -> None:
    payload = decode_personal_token(refresh_token, expected_type="refresh", settings=settings)
    rec = (
        await session.execute(
            sa.select(PersonalRefreshTokenSession).where(
                PersonalRefreshTokenSession.jti == str(payload["jti"]),
                PersonalRefreshTokenSession.user_id == str(payload["sub"]),
                PersonalRefreshTokenSession.workspace_id == str(payload["pwid"]),
            )
        )
    ).scalar_one_or_none()
    if rec is not None and rec.revoked_at is None:
        rec.revoked_at = datetime.now(timezone.utc)
        await session.commit()


async def logout_all_personal(
    session: AsyncSession,
    *,
    actor: PersonalActor,
) -> None:
    now = datetime.now(timezone.utc)
    await session.execute(
        sa.update(PersonalRefreshTokenSession)
        .where(
            PersonalRefreshTokenSession.user_id == actor.user_id,
            PersonalRefreshTokenSession.workspace_id == actor.workspace_id,
            PersonalRefreshTokenSession.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )
    await session.commit()


async def update_personal_workspace(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    payload: UpdatePersonalWorkspaceIn,
) -> PersonalMeOut:
    row = (
        await session.execute(
            sa.select(User, PersonalWorkspace)
            .join(PersonalWorkspace, PersonalWorkspace.user_id == User.id)
            .where(User.id == actor.user_id, PersonalWorkspace.id == actor.workspace_id)
        )
    ).one_or_none()
    if row is None:
        raise NotFoundError("Không tìm thấy không gian Personal.", code="NOT_FOUND")
    user, workspace = row

    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.workspace_name is not None:
        workspace.name = payload.workspace_name.strip()
    if payload.settings is not None:
        workspace.settings_json = dict(payload.settings)

    await session.commit()
    await session.refresh(user)
    await session.refresh(workspace)
    return PersonalMeOut(
        user_id=user.id,
        email=user.email,
        full_name=user.full_name,
        email_verified=user.email_verified_at is not None,
        email_verified_at=user.email_verified_at,
        workspace=PersonalWorkspaceOut(
            id=workspace.id,
            name=workspace.name,
            is_active=workspace.is_active,
            settings=dict(workspace.settings_json or {}),
        ),
    )


async def list_personal_history(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    page: int,
    page_size: int,
) -> PersonalHistoryResponse:
    """Tra cứu lịch sử hoạt động chỉ trong `PersonalWorkspace` hiện tại (tuyệt đối không đọc `audit_logs` tổ chức)."""
    filters = [
        PersonalActivityEvent.workspace_id == actor.workspace_id,
        PersonalActivityEvent.user_id == actor.user_id,
    ]
    total = int(
        (await session.execute(sa.select(sa.func.count()).select_from(PersonalActivityEvent).where(*filters))).scalar_one()
    )
    rows = (
        await session.execute(
            sa.select(PersonalActivityEvent)
            .where(*filters)
            .order_by(PersonalActivityEvent.occurred_at.desc(), PersonalActivityEvent.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).scalars().all()
    return PersonalHistoryResponse(
        personal_workspace_id=actor.workspace_id,
        items=[
            PersonalHistoryEventOut(
                id=r.id,
                event_type=r.event_type,
                resource_type=r.resource_type,
                resource_id=r.resource_id,
                summary=r.summary,
                metadata=dict(r.metadata_json or {}),
                occurred_at=r.occurred_at,
            )
            for r in rows
        ],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


async def create_personal_data_export(
    session: AsyncSession,
    *,
    actor: PersonalActor,
) -> PersonalDataExportOut:
    """Xuất toàn bộ dữ liệu cá nhân gắn `personal_workspace_id` (tuyệt đối không lẫn dữ liệu Business/Customer)."""
    reqs = (
        await session.execute(
            sa.select(Request).where(
                Request.personal_workspace_id == actor.workspace_id,
                Request.organization_id.is_(None),
            )
        )
    ).scalars().all()
    tasks = (
        await session.execute(
            sa.select(HumanTask).where(
                HumanTask.personal_workspace_id == actor.workspace_id,
                HumanTask.organization_id.is_(None),
            )
        )
    ).scalars().all()
    wfs = (
        await session.execute(
            sa.select(WorkflowDefinition).where(
                WorkflowDefinition.personal_workspace_id == actor.workspace_id,
                WorkflowDefinition.organization_id.is_(None),
            )
        )
    ).scalars().all()
    runs = (
        await session.execute(
            sa.select(WorkflowRun).where(
                WorkflowRun.personal_workspace_id == actor.workspace_id,
                WorkflowRun.organization_id.is_(None),
            )
        )
    ).scalars().all()
    events = (
        await session.execute(
            sa.select(PersonalActivityEvent).where(PersonalActivityEvent.workspace_id == actor.workspace_id)
        )
    ).scalars().all()

    now = datetime.now(timezone.utc)
    bundle = {
        "user": {
            "user_id": actor.user_id,
            "email": actor.email,
            "full_name": actor.full_name,
            "email_verified_at": actor.email_verified_at.isoformat() if actor.email_verified_at else None,
        },
        "workspace": {
            "workspace_id": actor.workspace_id,
            "name": actor.workspace_name,
        },
        "requests": [
            {"id": r.id, "request_number": r.request_number, "title": r.title, "status": r.status}
            for r in reqs
        ],
        "tasks": [{"id": t.id, "title": t.title, "status": t.status} for t in tasks],
        "workflows": [{"id": w.id, "code": w.code, "name": w.name} for w in wfs],
        "workflow_runs": [{"id": r.id, "status": r.status, "request_id": r.request_id} for r in runs],
        "activity_events": [
            {"id": e.id, "event_type": e.event_type, "summary": e.summary, "occurred_at": e.occurred_at.isoformat()}
            for e in events
        ],
    }
    export_row = PersonalDataExport(
        user_id=actor.user_id,
        workspace_id=actor.workspace_id,
        status=PersonalExportStatus.READY.value,
        bundle_json=bundle,
        expires_at=now + timedelta(days=7),
    )
    session.add(export_row)
    await session.flush()
    await record_personal_activity(
        session,
        workspace_id=actor.workspace_id,
        user_id=actor.user_id,
        event_type="PERSONAL_DATA_EXPORTED",
        resource_type="personal_data_export",
        resource_id=export_row.id,
        summary="Xuất gói dữ liệu không gian cá nhân.",
    )
    await session.commit()
    await session.refresh(export_row)
    return PersonalDataExportOut(
        id=export_row.id,
        personal_workspace_id=export_row.workspace_id,
        status=export_row.status,
        expires_at=export_row.expires_at,
        bundle=dict(export_row.bundle_json or {}),
        created_at=export_row.created_at,
    )


async def get_personal_data_export(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    export_id: str,
) -> PersonalDataExportOut:
    row = (
        await session.execute(
            sa.select(PersonalDataExport).where(
                PersonalDataExport.id == export_id,
                PersonalDataExport.workspace_id == actor.workspace_id,
                PersonalDataExport.user_id == actor.user_id,
            )
        )
    ).scalar_one_or_none()
    if row is None:
        raise NotFoundError("Không tìm thấy gói xuất dữ liệu.", code="NOT_FOUND")
    return PersonalDataExportOut(
        id=row.id,
        personal_workspace_id=row.workspace_id,
        status=row.status,
        expires_at=row.expires_at,
        bundle=dict(row.bundle_json or {}),
        created_at=row.created_at,
    )


async def request_personal_deletion(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    confirm_phrase: str,
    settings: Settings,
) -> PersonalDeleteRequestOut:
    """Đóng không gian Personal theo chính sách retention, bảo toàn Business/Customer nếu có."""
    if confirm_phrase.strip().upper() != "DELETE":
        raise ConflictError("Vui lòng nhập xác nhận `DELETE` để đóng không gian Personal.", code="CONFIRMATION_REQUIRED")

    now = datetime.now(timezone.utc)
    purge_at = now + timedelta(days=settings.personal_deletion_retention_days)

    workspace = (
        await session.execute(
            sa.select(PersonalWorkspace).where(
                PersonalWorkspace.id == actor.workspace_id,
                PersonalWorkspace.user_id == actor.user_id,
            )
        )
    ).scalar_one_or_none()
    if workspace is None:
        raise NotFoundError("Không tìm thấy không gian Personal.", code="NOT_FOUND")

    workspace.is_active = False
    workspace.deletion_requested_at = now
    workspace.scheduled_purge_at = purge_at

    await session.execute(
        sa.update(PersonalRefreshTokenSession)
        .where(
            PersonalRefreshTokenSession.user_id == actor.user_id,
            PersonalRefreshTokenSession.workspace_id == actor.workspace_id,
            PersonalRefreshTokenSession.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )

    # Kiểm tra xem cùng User có còn ngữ cảnh Business hoặc Customer đang hoạt động không
    active_mem_count = int(
        (
            await session.execute(
                sa.select(sa.func.count())
                .select_from(Membership)
                .where(Membership.user_id == actor.user_id, Membership.status == MembershipStatus.ACTIVE.value)
            )
        ).scalar_one()
    )
    active_pm_count = int(
        (
            await session.execute(
                sa.select(sa.func.count())
                .select_from(ProjectMember)
                .where(ProjectMember.user_id == actor.user_id, ProjectMember.status == ProjectMemberStatus.ACTIVE.value)
            )
        ).scalar_one()
    )

    preserved_account = (active_mem_count + active_pm_count) > 0
    if not preserved_account:
        user = (await session.execute(sa.select(User).where(User.id == actor.user_id))).scalar_one_or_none()
        if user is not None:
            user.is_active = False

    await record_personal_activity(
        session,
        workspace_id=actor.workspace_id,
        user_id=actor.user_id,
        event_type="PERSONAL_DELETION_REQUESTED",
        resource_type="personal_workspace",
        resource_id=actor.workspace_id,
        summary="Yêu cầu đóng và xóa không gian Personal theo chính sách lưu trữ.",
        metadata={"user_account_preserved": preserved_account},
    )
    await session.commit()

    return PersonalDeleteRequestOut(
        personal_workspace_id=actor.workspace_id,
        workspace_deactivated=True,
        user_account_preserved=preserved_account,
        deletion_requested_at=now,
        scheduled_purge_at=purge_at,
        message=(
            "Đã đóng không gian Personal và thu hồi phiên; tài khoản Business/Customer vẫn được bảo toàn."
            if preserved_account
            else "Đã đóng không gian Personal, thu hồi toàn bộ phiên và đưa tài khoản vào hàng đợi xóa theo chính sách lưu trữ."
        ),
    )
