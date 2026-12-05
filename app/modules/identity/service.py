"""Tầng xử lý nghiệp vụ cho đăng nhập, xoay vòng thẻ, kiểm tra quyền và cô lập tổ chức."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import sqlalchemy as sa
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.email import EmailSender, OutboundEmail, build_email_sender
from app.core.errors import AppError, AuthenticationError, AuthorizationError, ConflictError
from app.core.security import (
    create_access_token,
    create_personal_token,
    create_refresh_token,
    create_user_token,
    decode_any_access_token,
    decode_token,
    decode_user_token,
    generate_one_time_token,
    hash_password,
    hash_token,
    verify_password,
)

from . import repository
from .models import Department, Membership, MembershipStatus, User, UserKind
from .schemas import (
    ContextCustomerProjectOut,
    ContextEnterpriseOut,
    ContextPersonalOut,
    CurrentActorOut,
    DepartmentListResponse,
    DepartmentOut,
    EmailVerificationStatusOut,
    GenericAcceptedOut,
    PaginationMeta,
    TokenResponse,
    UserContextsOut,
    UserListItemOut,
    UserListResponse,
)


@dataclass(frozen=True, slots=True)
class AuthenticatedActor:
    """Thông tin đầy đủ của người dùng đang thao tác trong ngữ cảnh doanh nghiệp (`Membership`)."""

    user_id: str
    membership_id: str
    organization_id: str
    organization_slug: str
    email: str
    full_name: str
    user_kind: str
    customer_account_ref: str | None
    department: Department | None
    roles: frozenset[str]
    permissions: frozenset[str]
    email_verified_at: datetime | None = None
    organization_code: str | None = None
    employee_code: str | None = None


@dataclass(frozen=True, slots=True)
class AuthenticatedUser:
    """Thông tin tài khoản `User` đã xác thực độc lập ngữ cảnh tổ chức/Membership."""

    user_id: str
    email: str
    full_name: str
    email_verified_at: datetime | None
    token_scope: str
    organization_id: str | None = None
    membership_id: str | None = None
    workspace_id: str | None = None


def _normalize_utc(dt: datetime) -> datetime:
    """Chuẩn hóa đối tượng thời gian về múi giờ UTC để so sánh an toàn trên cả SQLite và PostgreSQL."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _to_department_out(dept: Department | None) -> DepartmentOut | None:
    """Chuyển đổi bản ghi bảng `Department` sang khuôn mẫu đầu ra an toàn."""
    if dept is None:
        return None
    return DepartmentOut(
        id=dept.id,
        organization_id=dept.organization_id,
        code=dept.code,
        short_code=dept.short_code,
        name=dept.name,
        description=dept.description,
        is_active=dept.is_active,
    )


def require_permission(actor: AuthenticatedActor, permission_code: str) -> None:
    """Kiểm tra người dùng hiện tại có sở hữu quyền cụ thể hay không.

    Ném `AuthorizationError` (mã HTTP 403) nếu thiếu quyền.
    """
    if permission_code not in actor.permissions:
        raise AuthorizationError(
            f"Tài khoản không có quyền `{permission_code}` để thực hiện thao tác này.",
            code="PERMISSION_DENIED",
        )


def require_employee(actor: AuthenticatedActor) -> None:
    """Đảm bảo chỉ nhân viên nội bộ mới được truy cập dữ liệu quản trị nội bộ."""
    if actor.user_kind != UserKind.EMPLOYEE.value:
        raise AuthorizationError(
            "Tài khoản khách hàng không được phép truy cập thông tin nội bộ của tổ chức.",
            code="INTERNAL_ONLY_RESOURCE",
        )


def require_same_organization(actor: AuthenticatedActor, target_organization_id: str) -> None:
    """Chặn mọi hành vi đọc hoặc ghi dữ liệu thuộc tổ chức khác."""
    if actor.organization_id != target_organization_id:
        raise AuthorizationError(
            "Không được phép truy cập dữ liệu ngoài tổ chức của bạn.",
            code="CROSS_ORGANIZATION_FORBIDDEN",
        )


def parse_enterprise_login_code(login_code: str) -> tuple[str, str, str]:
    """Tách chuỗi mã đăng nhập `<MÃ_CÔNG_TY>-<MÃ_PHÒNG_BAN>-<MÃ_NHÂN_VIÊN>` thành 3 thành phần chuẩn hóa.

    Ví dụ: `VDR-E-0002` -> `("VDR", "E", "0002")`.
    Ném `AuthenticationError` nếu sai định dạng 3 phần ngăn cách bởi dấu `-`.
    """
    parts = [segment.strip().upper() for segment in login_code.strip().split("-")]
    if len(parts) != 3 or any(not p for p in parts):
        raise AuthenticationError(
            "Mã đăng nhập phải đúng định dạng <MÃ_CÔNG_TY>-<MÃ_PHÒNG_BAN>-<MÃ_NHÂN_VIÊN> (ví dụ: VDR-E-0002).",
            code="INVALID_LOGIN_CODE_FORMAT",
        )
    return parts[0], parts[1], parts[2]


async def login_user(
    session: AsyncSession,
    *,
    email: str | None = None,
    login_code: str | None = None,
    password: str,
    organization_slug: str | None = None,
    settings: Settings,
) -> TokenResponse:
    """Xác thực tài khoản bằng email hoặc mã tổ chức-phòng ban-nhân viên và phát hành cặp thẻ JWT.

    Các bước xử lý:
    1. Nếu đăng nhập bằng `login_code` (VD: `VDR-E-0002`), tách 3 mã và tra cứu thành viên khớp
       đồng thời `Organization.org_code`, `Department.short_code` và `Membership.employee_code`.
    2. Nếu đăng nhập bằng `email`, tìm tài khoản theo email và lọc tư cách thành viên đang hoạt động.
    3. Đối chiếu mật khẩu bằng Argon2id và kiểm tra tài khoản cùng tư cách thành viên đang `ACTIVE`.
    4. Cấp cặp thẻ `access_token` và `refresh_token` (quyền hạn vẫn nạp từ CSDL theo RBAC).
    """
    if login_code:
        org_code, dept_short_code, emp_code = parse_enterprise_login_code(login_code)
        membership = await repository.get_active_membership_by_login_code(
            session,
            org_code=org_code,
            dept_short_code=dept_short_code,
            employee_code=emp_code,
        )
        if membership is None or membership.user is None:
            raise AuthenticationError(
                "Mã đăng nhập doanh nghiệp hoặc mật khẩu không chính xác.",
                code="INVALID_CREDENTIALS",
            )
        user = membership.user
        if not user.is_active or not verify_password(password, user.password_hash):
            raise AuthenticationError(
                "Mã đăng nhập doanh nghiệp hoặc mật khẩu không chính xác.",
                code="INVALID_CREDENTIALS",
            )
        if membership.status != MembershipStatus.ACTIVE.value:
            raise AuthenticationError(
                "Tài khoản chưa có tư cách thành viên hoạt động trong tổ chức.",
                code="MEMBERSHIP_INACTIVE",
            )
    else:
        if not email:
            raise AuthenticationError("Vui lòng nhập email hoặc mã đăng nhập.", code="INVALID_CREDENTIALS")
        user = await repository.get_user_by_email(session, email)
        if user is None or not user.is_active or not verify_password(password, user.password_hash):
            raise AuthenticationError("Email hoặc mật khẩu không chính xác.", code="INVALID_CREDENTIALS")

        memberships = await repository.get_active_membership_for_login(
            session,
            user_id=user.id,
            organization_slug=organization_slug,
        )
        if not memberships:
            raise AuthenticationError(
                "Tài khoản chưa có tư cách thành viên hoạt động trong tổ chức.",
                code="MEMBERSHIP_INACTIVE",
            )
        if len(memberships) > 1 and not organization_slug:
            raise AuthenticationError(
                "Tài khoản thuộc nhiều tổ chức, vui lòng chỉ định mã tổ chức khi đăng nhập.",
                code="ORGANIZATION_REQUIRED",
            )

        membership = memberships[0]
    access_token, _, _ = create_access_token(
        user_id=user.id,
        organization_id=membership.organization_id,
        membership_id=membership.id,
        user_kind=membership.user_kind,
        settings=settings,
    )
    refresh_token, refresh_jti, refresh_exp = create_refresh_token(
        user_id=user.id,
        organization_id=membership.organization_id,
        membership_id=membership.id,
        settings=settings,
    )
    await repository.create_refresh_session(
        session,
        organization_id=membership.organization_id,
        membership_id=membership.id,
        jti=refresh_jti,
        token_hash=hash_token(refresh_token),
        expires_at=refresh_exp,
    )
    await session.commit()

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in_seconds=settings.jwt_access_token_expire_minutes * 60,
    )


async def refresh_user_tokens(
    session: AsyncSession,
    *,
    refresh_token: str,
    settings: Settings,
) -> TokenResponse:
    """Xoay vòng thẻ làm mới để cấp cặp thẻ mới an toàn và chống dùng lại thẻ cũ.

    Các bước bảo mật:
    1. Giải mã thẻ làm mới và kiểm tra loại thẻ phải là `refresh`.
    2. Tìm bản ghi phiên trong CSDL và đối chiếu mã băm SHA-256.
    3. Nếu phát hiện thẻ đã từng bị thu hồi (`revoked_at` khác rỗng) -> nghi ngờ bị đánh cắp,
       hệ thống thu hồi ngay toàn bộ phiên còn lại của thành viên đó và từ chối cấp thẻ mới.
    4. Kiểm tra tài khoản, tư cách thành viên và tổ chức vẫn đang hoạt động.
    5. Thu hồi thẻ cũ, ghi vết `replaced_by_jti` và phát hành cặp thẻ mới.
    """
    payload = decode_token(refresh_token, expected_type="refresh", settings=settings)
    jti = str(payload["jti"])
    org_id = str(payload["org_id"])
    membership_id = str(payload["mid"])

    session_record = await repository.get_refresh_session_by_jti(
        session,
        jti=jti,
        organization_id=org_id,
    )
    if session_record is None or session_record.token_hash != hash_token(refresh_token):
        raise AuthenticationError("Phiên làm mới không tồn tại hoặc không hợp lệ.", code="INVALID_REFRESH_TOKEN")

    if session_record.revoked_at is not None:
        # Phát hiện dùng lại thẻ cũ đã xoay vòng -> thu hồi toàn bộ phiên để bảo vệ tài khoản
        await repository.revoke_all_refresh_sessions_for_membership(
            session,
            membership_id=membership_id,
            organization_id=org_id,
        )
        await session.commit()
        raise AuthenticationError(
            "Thẻ làm mới đã bị sử dụng hoặc thu hồi. Toàn bộ phiên đã được đóng để bảo vệ tài khoản.",
            code="REFRESH_TOKEN_REUSED",
        )

    if _normalize_utc(session_record.expires_at) <= datetime.now(timezone.utc):
        raise AuthenticationError("Thẻ làm mới đã hết hạn.", code="REFRESH_TOKEN_EXPIRED")

    membership = await repository.get_membership_with_context(
        session,
        membership_id=membership_id,
        organization_id=org_id,
    )
    if (
        membership is None
        or membership.status != MembershipStatus.ACTIVE.value
        or not membership.user.is_active
        or not membership.organization.is_active
    ):
        raise AuthenticationError("Tài khoản hoặc tư cách thành viên không còn hoạt động.", code="ACTOR_INACTIVE")

    new_access, _, _ = create_access_token(
        user_id=membership.user_id,
        organization_id=membership.organization_id,
        membership_id=membership.id,
        user_kind=membership.user_kind,
        settings=settings,
    )
    new_refresh, new_jti, new_exp = create_refresh_token(
        user_id=membership.user_id,
        organization_id=membership.organization_id,
        membership_id=membership.id,
        settings=settings,
    )

    session_record.revoked_at = datetime.now(timezone.utc)
    session_record.replaced_by_jti = new_jti
    await repository.create_refresh_session(
        session,
        organization_id=membership.organization_id,
        membership_id=membership.id,
        jti=new_jti,
        token_hash=hash_token(new_refresh),
        expires_at=new_exp,
    )
    await session.commit()

    return TokenResponse(
        access_token=new_access,
        refresh_token=new_refresh,
        expires_in_seconds=settings.jwt_access_token_expire_minutes * 60,
    )


async def logout_user(
    session: AsyncSession,
    *,
    refresh_token: str,
    settings: Settings,
) -> None:
    """Đăng xuất và vô hiệu hóa thẻ làm mới tương ứng trong cơ sở dữ liệu."""
    payload = decode_token(refresh_token, expected_type="refresh", settings=settings)
    session_record = await repository.get_refresh_session_by_jti(
        session,
        jti=str(payload["jti"]),
        organization_id=str(payload["org_id"]),
    )
    if session_record is not None and session_record.revoked_at is None:
        session_record.revoked_at = datetime.now(timezone.utc)
        await session.commit()


async def resolve_current_actor(
    session: AsyncSession,
    *,
    access_token: str,
    settings: Settings,
) -> AuthenticatedActor:
    """Giải mã thẻ truy cập và nạp mới hoàn toàn hồ sơ + quyền hạn từ cơ sở dữ liệu.

    Không bao giờ tin vào quyền cũ ghi trong token; nếu tài khoản vừa bị khóa hoặc
    vừa bị gỡ vai trò trong CSDL, lời gọi tiếp theo sẽ phản ánh ngay lập tức.
    """
    payload = decode_token(access_token, expected_type="access", settings=settings)
    membership_id = str(payload["mid"])
    org_id = str(payload["org_id"])
    user_id = str(payload["sub"])

    membership = await repository.get_membership_with_context(
        session,
        membership_id=membership_id,
        organization_id=org_id,
    )
    if (
        membership is None
        or membership.user_id != user_id
        or membership.status != MembershipStatus.ACTIVE.value
        or not membership.user.is_active
        or not membership.organization.is_active
    ):
        raise AuthenticationError("Tài khoản hoặc phiên thành viên không còn hiệu lực.", code="ACTOR_INACTIVE")

    roles, permissions = await repository.get_roles_and_permissions_for_membership(
        session,
        membership_id=membership.id,
        organization_id=membership.organization_id,
    )
    return AuthenticatedActor(
        user_id=membership.user.id,
        membership_id=membership.id,
        organization_id=membership.organization_id,
        organization_slug=membership.organization.slug,
        organization_code=membership.organization.org_code,
        employee_code=membership.employee_code,
        email=membership.user.email,
        full_name=membership.user.full_name,
        user_kind=membership.user_kind,
        customer_account_ref=membership.customer_account_ref,
        department=membership.department,
        roles=frozenset(roles),
        permissions=frozenset(permissions),
        email_verified_at=membership.user.email_verified_at,
    )


async def resolve_current_user(
    session: AsyncSession,
    *,
    access_token: str,
    settings: Settings,
) -> AuthenticatedUser:
    """Giải mã mọi loại access token hợp lệ (`enterprise`, `personal`, `user`) và nạp hồ sơ `User`."""
    payload, resolved_scope = decode_any_access_token(access_token, settings=settings)
    user_id = str(payload["sub"])
    user = await repository.get_user_by_id(session, user_id)
    if user is None or not user.is_active:
        raise AuthenticationError("Tài khoản không tồn tại hoặc đã bị vô hiệu hóa.", code="ACTOR_INACTIVE")

    return AuthenticatedUser(
        user_id=user.id,
        email=user.email,
        full_name=user.full_name,
        email_verified_at=user.email_verified_at,
        token_scope=resolved_scope,
        organization_id=str(payload["org_id"]) if payload.get("org_id") else None,
        membership_id=str(payload["mid"]) if payload.get("mid") else None,
        workspace_id=str(payload["pwid"]) if payload.get("pwid") else None,
    )


def actor_to_out(actor: AuthenticatedActor) -> CurrentActorOut:
    """Chuyển thông tin người dùng hiện tại sang khuôn mẫu phản hồi API an toàn."""
    computed_login_code: str | None = None
    if actor.organization_code and actor.department and actor.department.short_code and actor.employee_code:
        computed_login_code = f"{actor.organization_code}-{actor.department.short_code}-{actor.employee_code}"
    return CurrentActorOut(
        user_id=actor.user_id,
        membership_id=actor.membership_id,
        organization_id=actor.organization_id,
        organization_slug=actor.organization_slug,
        organization_code=actor.organization_code,
        employee_code=actor.employee_code,
        login_code=computed_login_code,
        email=actor.email,
        full_name=actor.full_name,
        user_kind=actor.user_kind,
        customer_account_ref=actor.customer_account_ref,
        department=_to_department_out(actor.department),
        roles=sorted(actor.roles),
        permissions=sorted(actor.permissions),
        email_verified=actor.email_verified_at is not None,
        email_verified_at=actor.email_verified_at,
    )


async def list_departments_for_actor(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    page: int,
    page_size: int,
) -> DepartmentListResponse:
    """Trả danh sách phòng ban thuộc đúng tổ chức của nhân viên gọi API."""
    require_employee(actor)
    require_permission(actor, "departments:read")
    items, total = await repository.list_departments_by_org(
        session,
        organization_id=actor.organization_id,
        page=page,
        page_size=page_size,
    )
    return DepartmentListResponse(
        items=[_to_department_out(dept) for dept in items if dept is not None],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


async def list_users_for_actor(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    page: int,
    page_size: int,
    department_id: str | None = None,
    user_kind: str | None = None,
) -> UserListResponse:
    """Trả danh sách thành viên thuộc tổ chức của người gọi (chỉ dành cho Quản lý/Quản trị)."""
    require_employee(actor)
    require_permission(actor, "users:read")
    rows, total = await repository.list_memberships_by_org(
        session,
        organization_id=actor.organization_id,
        page=page,
        page_size=page_size,
        department_id=department_id,
        user_kind=user_kind,
    )
    items = [
        UserListItemOut(
            user_id=membership.user.id,
            membership_id=membership.id,
            organization_id=membership.organization_id,
            email=membership.user.email,
            full_name=membership.user.full_name,
            user_kind=membership.user_kind,
            employee_code=membership.employee_code,
            status=membership.status,
            department=_to_department_out(membership.department),
            roles=role_codes,
        )
        for membership, role_codes in rows
    ]
    return UserListResponse(
        items=items,
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


async def issue_email_verification_for_user(
    session: AsyncSession,
    *,
    user: User,
    settings: Settings,
    email_sender: EmailSender | None = None,
    enforce_cooldown: bool = True,
) -> None:
    """Tạo token xác minh email dùng một lần (lưu SHA-256) và gửi email không ghi token thô ra log."""
    now = datetime.now(timezone.utc)
    if enforce_cooldown and settings.email_verification_resend_cooldown_seconds > 0:
        latest = await repository.get_latest_verification_token_for_user(session, user_id=user.id)
        if latest is not None:
            elapsed = (now - _normalize_utc(latest.sent_at)).total_seconds()
            if elapsed < settings.email_verification_resend_cooldown_seconds:
                raise AppError(
                    code="EMAIL_VERIFICATION_RATE_LIMITED",
                    message="Vui lòng chờ trước khi yêu cầu gửi lại email xác minh.",
                    status_code=429,
                )

    await repository.invalidate_unused_verification_tokens(session, user_id=user.id, now=now)
    raw_token, token_hash = generate_one_time_token()
    expires_at = now + timedelta(hours=settings.email_verification_expire_hours)
    await repository.create_email_verification_token(
        session,
        user_id=user.id,
        email=user.email,
        token_hash=token_hash,
        expires_at=expires_at,
        sent_at=now,
    )
    sender = email_sender or build_email_sender(settings)
    verify_url = f"{settings.email_verification_url_base}?token={raw_token}"
    await sender.send_email(
        OutboundEmail(
            to_email=user.email,
            subject="Xác minh địa chỉ email tài khoản VADIRAS FLOW",
            text_body=(
                f"Xin chào {user.full_name},\n\n"
                f"Vui lòng xác minh địa chỉ email của bạn qua liên kết dùng một lần sau:\n{verify_url}\n\n"
                f"Liên kết có hiệu lực trong {settings.email_verification_expire_hours} giờ."
            ),
            template="email_verification",
            token=raw_token,
        )
    )


async def register_account_user(
    session: AsyncSession,
    *,
    full_name: str,
    email: str,
    password: str,
    settings: Settings,
    email_sender: EmailSender | None = None,
) -> GenericAcceptedOut:
    """Đăng ký tài khoản `User` độc lập (không lộ email đã tồn tại qua mã phản hồi)."""
    normalized_email = email.strip().lower()
    existing = await repository.get_user_by_email(session, normalized_email)
    if existing is None:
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
            if not settings.demo_auto_verify_email:
                await issue_email_verification_for_user(
                    session,
                    user=user,
                    settings=settings,
                    email_sender=email_sender,
                    enforce_cooldown=False,
                )
            await session.commit()
        except IntegrityError:
            await session.rollback()
    elif existing.is_active and existing.email_verified_at is None:
        # Không gửi lỗi trùng email; phát hành lại nếu chưa xác minh và không vướng cooldown
        try:
            await issue_email_verification_for_user(
                session,
                user=existing,
                settings=settings,
                email_sender=email_sender,
                enforce_cooldown=True,
            )
            await session.commit()
        except AppError:
            await session.rollback()

    return GenericAcceptedOut(
        accepted=True,
        message="Nếu email hợp lệ và chưa được xác minh, hệ thống đã gửi hướng dẫn xác minh tới hộp thư của bạn.",
    )


async def _issue_user_tokens(
    session: AsyncSession,
    *,
    user: User,
    settings: Settings,
) -> TokenResponse:
    access, _, _ = create_user_token(user_id=user.id, token_type="access", settings=settings)
    refresh, jti, exp = create_user_token(user_id=user.id, token_type="refresh", settings=settings)
    await repository.create_user_refresh_session(
        session,
        user_id=user.id,
        jti=jti,
        token_hash=hash_token(refresh),
        expires_at=exp,
    )
    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        expires_in_seconds=settings.jwt_access_token_expire_minutes * 60,
    )


async def login_account_user(
    session: AsyncSession,
    *,
    email: str,
    password: str,
    settings: Settings,
) -> TokenResponse:
    """Đăng nhập cấp tài khoản `User` không yêu cầu `Membership` hay `organization_slug`."""
    user = await repository.get_user_by_email(session, email)
    if user is None or not user.is_active or not verify_password(password, user.password_hash):
        raise AuthenticationError("Email hoặc mật khẩu không chính xác.", code="INVALID_CREDENTIALS")
    tokens = await _issue_user_tokens(session, user=user, settings=settings)
    await session.commit()
    return tokens


async def refresh_account_tokens(
    session: AsyncSession,
    *,
    refresh_token: str,
    settings: Settings,
) -> TokenResponse:
    """Xoay vòng thẻ làm mới cấp tài khoản `User` và phát hiện dùng lại thẻ cũ."""
    payload = decode_user_token(refresh_token, expected_type="refresh", settings=settings)
    jti = str(payload["jti"])
    user_id = str(payload["sub"])

    rec = await repository.get_user_refresh_session_by_jti(session, jti=jti)
    if rec is None or rec.user_id != user_id or rec.token_hash != hash_token(refresh_token):
        raise AuthenticationError("Phiên làm mới không tồn tại hoặc không hợp lệ.", code="INVALID_REFRESH_TOKEN")

    if rec.revoked_at is not None:
        await repository.revoke_all_user_refresh_sessions(session, user_id=user_id)
        await session.commit()
        raise AuthenticationError(
            "Thẻ làm mới đã bị sử dụng hoặc thu hồi. Toàn bộ phiên đã được đóng.",
            code="REFRESH_TOKEN_REUSED",
        )

    if _normalize_utc(rec.expires_at) <= datetime.now(timezone.utc):
        raise AuthenticationError("Thẻ làm mới đã hết hạn.", code="REFRESH_TOKEN_EXPIRED")

    user = await repository.get_user_by_id(session, user_id)
    if user is None or not user.is_active:
        raise AuthenticationError("Tài khoản không còn hoạt động.", code="ACTOR_INACTIVE")

    tokens = await _issue_user_tokens(session, user=user, settings=settings)
    rec.revoked_at = datetime.now(timezone.utc)
    rec.replaced_by_jti = str(decode_user_token(tokens.refresh_token, expected_type="refresh", settings=settings)["jti"])
    await session.commit()
    return tokens


async def logout_account_user(
    session: AsyncSession,
    *,
    refresh_token: str,
    settings: Settings,
) -> None:
    """Thu hồi thẻ làm mới cấp tài khoản `User`."""
    payload = decode_user_token(refresh_token, expected_type="refresh", settings=settings)
    rec = await repository.get_user_refresh_session_by_jti(session, jti=str(payload["jti"]))
    if rec is not None and rec.user_id == str(payload["sub"]) and rec.revoked_at is None:
        rec.revoked_at = datetime.now(timezone.utc)
        await session.commit()


async def send_email_verification_for_authenticated_user(
    session: AsyncSession,
    *,
    current_user: AuthenticatedUser,
    settings: Settings,
    email_sender: EmailSender | None = None,
) -> EmailVerificationStatusOut:
    """Gửi hoặc gửi lại email xác minh cho người dùng đang đăng nhập."""
    user = await repository.get_user_by_id(session, current_user.user_id)
    if user is None or not user.is_active:
        raise AuthenticationError("Tài khoản không còn hoạt động.", code="ACTOR_INACTIVE")

    if user.email_verified_at is not None:
        return EmailVerificationStatusOut(
            user_id=user.id,
            email=user.email,
            email_verified=True,
            email_verified_at=user.email_verified_at,
            message="Địa chỉ email của bạn đã được xác minh trước đó.",
        )

    await issue_email_verification_for_user(
        session,
        user=user,
        settings=settings,
        email_sender=email_sender,
        enforce_cooldown=True,
    )
    await session.commit()
    return EmailVerificationStatusOut(
        user_id=user.id,
        email=user.email,
        email_verified=False,
        email_verified_at=None,
        message="Đã gửi hướng dẫn xác minh tới địa chỉ email của bạn.",
    )


async def verify_email_by_token(
    session: AsyncSession,
    *,
    raw_token: str,
) -> EmailVerificationStatusOut:
    """Xác minh email bằng token dùng một lần, có hạn và khớp đúng địa chỉ email hiện tại."""
    token_hash = hash_token(raw_token.strip())
    record = await repository.get_verification_token_by_hash(session, token_hash)
    if record is None:
        raise AppError(
            code="EMAIL_VERIFICATION_TOKEN_INVALID",
            message="Liên kết xác minh email không hợp lệ.",
            status_code=400,
        )
    if record.used_at is not None:
        raise AppError(
            code="EMAIL_VERIFICATION_TOKEN_USED",
            message="Liên kết xác minh email đã được sử dụng.",
            status_code=409,
        )

    now = datetime.now(timezone.utc)
    if _normalize_utc(record.expires_at) <= now:
        raise AppError(
            code="EMAIL_VERIFICATION_TOKEN_EXPIRED",
            message="Liên kết xác minh email đã hết hạn.",
            status_code=400,
        )

    user = await repository.get_user_by_id(session, record.user_id)
    if user is None or not user.is_active or user.email.strip().lower() != record.email.strip().lower():
        raise AppError(
            code="EMAIL_VERIFICATION_TOKEN_INVALID",
            message="Liên kết xác minh không còn khớp với địa chỉ email hiện tại.",
            status_code=400,
        )

    # Cập nhật có điều kiện để chống tái sử dụng đồng thời
    update_res = await session.execute(
        sa.update(repository.EmailVerificationToken)
        .where(
            repository.EmailVerificationToken.id == record.id,
            repository.EmailVerificationToken.used_at.is_(None),
        )
        .values(used_at=now)
    )
    if update_res.rowcount != 1:
        await session.rollback()
        raise AppError(
            code="EMAIL_VERIFICATION_TOKEN_USED",
            message="Liên kết xác minh email đã được sử dụng.",
            status_code=409,
        )

    if user.email_verified_at is None:
        user.email_verified_at = now
    await repository.invalidate_unused_verification_tokens(session, user_id=user.id, now=now)
    await session.commit()
    return EmailVerificationStatusOut(
        user_id=user.id,
        email=user.email,
        email_verified=True,
        email_verified_at=user.email_verified_at,
        message="Xác minh địa chỉ email thành công.",
    )


async def change_user_email(
    session: AsyncSession,
    *,
    current_user: AuthenticatedUser,
    new_email: str,
    current_password: str,
    settings: Settings,
    email_sender: EmailSender | None = None,
) -> EmailVerificationStatusOut:
    """Đổi địa chỉ email của tài khoản và buộc xác minh lại email mới."""
    user = await repository.get_user_by_id(session, current_user.user_id)
    if user is None or not user.is_active:
        raise AuthenticationError("Tài khoản không còn hoạt động.", code="ACTOR_INACTIVE")
    if not verify_password(current_password, user.password_hash):
        raise AuthenticationError("Mật khẩu hiện tại không chính xác.", code="INVALID_CREDENTIALS")

    normalized_new = new_email.strip().lower()
    if normalized_new == user.email.strip().lower():
        raise ConflictError("Email mới trùng với email hiện tại.", code="EMAIL_UNCHANGED")

    existing = await repository.get_user_by_email(session, normalized_new)
    if existing is not None and existing.id != user.id:
        raise ConflictError("Địa chỉ email này không khả dụng.", code="EMAIL_UNAVAILABLE")

    now = datetime.now(timezone.utc)
    user.email = normalized_new
    user.email_verified_at = None
    await repository.invalidate_unused_verification_tokens(session, user_id=user.id, now=now)
    await issue_email_verification_for_user(
        session,
        user=user,
        settings=settings,
        email_sender=email_sender,
        enforce_cooldown=False,
    )
    await session.commit()
    return EmailVerificationStatusOut(
        user_id=user.id,
        email=user.email,
        email_verified=False,
        email_verified_at=None,
        message="Đã cập nhật email mới. Vui lòng xác minh lại địa chỉ email mới.",
    )


async def request_password_reset(
    session: AsyncSession,
    *,
    email: str,
    settings: Settings,
    email_sender: EmailSender | None = None,
) -> GenericAcceptedOut:
    """Yêu cầu đặt lại mật khẩu (phản hồi trung tính để tránh lộ email tồn tại)."""
    user = await repository.get_user_by_email(session, email)
    if user is not None and user.is_active:
        now = datetime.now(timezone.utc)
        await repository.invalidate_unused_password_reset_tokens(session, user_id=user.id, now=now)
        raw_token, token_hash = generate_one_time_token()
        expires_at = now + timedelta(minutes=settings.password_reset_expire_minutes)
        await repository.create_password_reset_token(
            session,
            user_id=user.id,
            token_hash=token_hash,
            expires_at=expires_at,
        )
        sender = email_sender or build_email_sender(settings)
        reset_url = f"{settings.password_reset_url_base}?token={raw_token}"
        await sender.send_email(
            OutboundEmail(
                to_email=user.email,
                subject="Đặt lại mật khẩu tài khoản VADIRAS FLOW",
                text_body=(
                    f"Xin chào {user.full_name},\n\n"
                    f"Sử dụng liên kết dùng một lần sau để đặt lại mật khẩu:\n{reset_url}\n\n"
                    f"Liên kết có hiệu lực trong {settings.password_reset_expire_minutes} phút."
                ),
                template="password_reset",
                token=raw_token,
            )
        )
        await session.commit()

    return GenericAcceptedOut(
        accepted=True,
        message="Nếu địa chỉ email hợp lệ tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi.",
    )


async def confirm_password_reset(
    session: AsyncSession,
    *,
    raw_token: str,
    new_password: str,
) -> GenericAcceptedOut:
    """Xác nhận đặt lại mật khẩu bằng token dùng một lần và thu hồi toàn bộ phiên cũ."""
    record = await repository.get_password_reset_token_by_hash(session, hash_token(raw_token.strip()))
    if record is None:
        raise AppError(
            code="PASSWORD_RESET_TOKEN_INVALID",
            message="Liên kết đặt lại mật khẩu không hợp lệ.",
            status_code=400,
        )
    if record.used_at is not None:
        raise AppError(
            code="PASSWORD_RESET_TOKEN_USED",
            message="Liên kết đặt lại mật khẩu đã được sử dụng.",
            status_code=409,
        )

    now = datetime.now(timezone.utc)
    if _normalize_utc(record.expires_at) <= now:
        raise AppError(
            code="PASSWORD_RESET_TOKEN_EXPIRED",
            message="Liên kết đặt lại mật khẩu đã hết hạn.",
            status_code=400,
        )

    user = await repository.get_user_by_id(session, record.user_id)
    if user is None or not user.is_active:
        raise AppError(
            code="PASSWORD_RESET_TOKEN_INVALID",
            message="Tài khoản không còn hoạt động.",
            status_code=400,
        )

    update_res = await session.execute(
        sa.update(repository.PasswordResetToken)
        .where(
            repository.PasswordResetToken.id == record.id,
            repository.PasswordResetToken.used_at.is_(None),
        )
        .values(used_at=now)
    )
    if update_res.rowcount != 1:
        await session.rollback()
        raise AppError(
            code="PASSWORD_RESET_TOKEN_USED",
            message="Liên kết đặt lại mật khẩu đã được sử dụng.",
            status_code=409,
        )

    user.password_hash = hash_password(new_password)
    await repository.revoke_all_sessions_across_contexts(session, user_id=user.id)
    await session.commit()
    return GenericAcceptedOut(accepted=True, message="Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.")


async def change_user_password(
    session: AsyncSession,
    *,
    current_user: AuthenticatedUser,
    current_password: str,
    new_password: str,
) -> GenericAcceptedOut:
    """Đổi mật khẩu khi đang đăng nhập và thu hồi toàn bộ phiên trên tất cả ngữ cảnh."""
    user = await repository.get_user_by_id(session, current_user.user_id)
    if user is None or not user.is_active:
        raise AuthenticationError("Tài khoản không còn hoạt động.", code="ACTOR_INACTIVE")
    if not verify_password(current_password, user.password_hash):
        raise AuthenticationError("Mật khẩu hiện tại không chính xác.", code="INVALID_CREDENTIALS")

    user.password_hash = hash_password(new_password)
    await repository.revoke_all_sessions_across_contexts(session, user_id=user.id)
    await session.commit()
    return GenericAcceptedOut(accepted=True, message="Đổi mật khẩu thành công. Toàn bộ phiên cũ đã được thu hồi.")


async def get_user_contexts(
    session: AsyncSession,
    *,
    current_user: AuthenticatedUser,
) -> UserContextsOut:
    """Lấy danh sách các ngữ cảnh thực tế trong CSDL mà người dùng hiện tại được phép sử dụng."""
    personal_ws = await repository.get_user_active_personal_workspace(session, current_user.user_id)
    memberships = await repository.get_active_membership_for_login(session, user_id=current_user.user_id)
    org_contexts: list[ContextEnterpriseOut] = []
    for membership in memberships:
        roles, _ = await repository.get_roles_and_permissions_for_membership(
            session,
            membership_id=membership.id,
            organization_id=membership.organization_id,
        )
        org_contexts.append(
            ContextEnterpriseOut(
                organization_id=membership.organization_id,
                organization_slug=membership.organization.slug,
                organization_name=membership.organization.name,
                membership_id=membership.id,
                user_kind=membership.user_kind,
                roles=roles,
            )
        )

    project_rows = await repository.list_user_active_project_contexts(session, current_user.user_id)
    project_contexts = [
        ContextCustomerProjectOut(
            project_id=project.id,
            project_code=project.code,
            project_name=project.name,
            organization_id=org.id,
            organization_name=org.name,
            project_role=pm.role,
        )
        for pm, project, org in project_rows
    ]

    return UserContextsOut(
        user_id=current_user.user_id,
        email=current_user.email,
        full_name=current_user.full_name,
        email_verified=current_user.email_verified_at is not None,
        email_verified_at=current_user.email_verified_at,
        active_scope=current_user.token_scope,
        personal_workspace=(
            ContextPersonalOut(workspace_id=personal_ws.id, name=personal_ws.name)
            if personal_ws is not None
            else None
        ),
        organizations=org_contexts,
        customer_projects=project_contexts,
    )


async def switch_user_context(
    session: AsyncSession,
    *,
    current_user: AuthenticatedUser,
    target_scope: str,
    organization_slug: str | None,
    settings: Settings,
) -> TokenResponse:
    """Chuyển đổi sang ngữ cảnh hợp lệ đã được cấp quyền trong CSDL và phát hành token tương ứng."""
    from app.modules.personal.models import PersonalRefreshTokenSession

    user = await repository.get_user_by_id(session, current_user.user_id)
    if user is None or not user.is_active:
        raise AuthenticationError("Tài khoản không còn hoạt động.", code="ACTOR_INACTIVE")

    if target_scope == "personal":
        ws = await repository.get_user_active_personal_workspace(session, user.id)
        if ws is None:
            raise AuthorizationError("Tài khoản chưa có không gian Personal hoạt động.", code="CONTEXT_NOT_AVAILABLE")
        access, _, _ = create_personal_token(
            user_id=user.id,
            workspace_id=ws.id,
            token_type="access",
            settings=settings,
        )
        refresh, jti, exp = create_personal_token(
            user_id=user.id,
            workspace_id=ws.id,
            token_type="refresh",
            settings=settings,
        )
        session.add(
            PersonalRefreshTokenSession(
                user_id=user.id,
                workspace_id=ws.id,
                jti=jti,
                token_hash=hash_token(refresh),
                expires_at=exp,
            )
        )
        await session.commit()
        return TokenResponse(
            access_token=access,
            refresh_token=refresh,
            expires_in_seconds=settings.jwt_access_token_expire_minutes * 60,
        )

    if target_scope == "enterprise":
        memberships = await repository.get_active_membership_for_login(
            session,
            user_id=user.id,
            organization_slug=organization_slug,
        )
        if not memberships:
            raise AuthorizationError(
                "Tài khoản không có tư cách thành viên hoạt động tại tổ chức được chọn.",
                code="CONTEXT_NOT_AVAILABLE",
            )
        if len(memberships) > 1 and not organization_slug:
            raise AuthenticationError(
                "Tài khoản thuộc nhiều tổ chức, vui lòng chỉ định `organization_slug`.",
                code="ORGANIZATION_REQUIRED",
            )
        membership = memberships[0]
        access, _, _ = create_access_token(
            user_id=user.id,
            organization_id=membership.organization_id,
            membership_id=membership.id,
            user_kind=membership.user_kind,
            settings=settings,
        )
        refresh, jti, exp = create_refresh_token(
            user_id=user.id,
            organization_id=membership.organization_id,
            membership_id=membership.id,
            settings=settings,
        )
        await repository.create_refresh_session(
            session,
            organization_id=membership.organization_id,
            membership_id=membership.id,
            jti=jti,
            token_hash=hash_token(refresh),
            expires_at=exp,
        )
        await session.commit()
        return TokenResponse(
            access_token=access,
            refresh_token=refresh,
            expires_in_seconds=settings.jwt_access_token_expire_minutes * 60,
        )

    tokens = await _issue_user_tokens(session, user=user, settings=settings)
    await session.commit()
    return tokens
