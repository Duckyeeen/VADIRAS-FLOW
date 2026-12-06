"""Các tuyến API xác thực, xem hồ sơ cá nhân, phòng ban và danh sách thành viên."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.rate_limit import enforce_auth_rate_limit
from app.db.session import get_db_session

from . import service
from .dependencies import get_app_settings, get_current_actor, get_current_user
from .schemas import (
    AccountLoginIn,
    AccountLogoutIn,
    AccountRefreshIn,
    AccountRegisterIn,
    ChangeEmailIn,
    ChangePasswordIn,
    CurrentActorOut,
    DepartmentListResponse,
    EmailVerificationStatusOut,
    GenericAcceptedOut,
    LoginRequest,
    LogoutRequest,
    PasswordResetConfirmIn,
    PasswordResetRequestIn,
    RefreshRequest,
    SwitchContextIn,
    TokenResponse,
    UserContextsOut,
    UserListResponse,
    VerifyEmailIn,
)

router = APIRouter(prefix="/api/v1", tags=["Định danh & Tổ chức"])


@router.post("/auth/login", response_model=TokenResponse, summary="Đăng nhập lấy thẻ JWT")
async def login(
    payload: LoginRequest,
    request: Request,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> TokenResponse:
    """Kiểm tra email hoặc mã nhân sự + mật khẩu và cấp cặp thẻ truy cập/làm mới cho người dùng hợp lệ."""
    enforce_auth_rate_limit(
        request,
        bucket="enterprise_login",
        identifier=payload.email or payload.login_code or "",
    )
    return await service.login_user(
        session,
        email=payload.email,
        login_code=payload.login_code,
        password=payload.password,
        organization_slug=payload.organization_slug,
        settings=settings,
    )


@router.post("/auth/refresh", response_model=TokenResponse, summary="Cấp lại cặp thẻ JWT mới")
async def refresh_tokens(
    payload: RefreshRequest,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> TokenResponse:
    """Xoay vòng thẻ làm mới dùng một lần để nhận thẻ truy cập mới an toàn."""
    return await service.refresh_user_tokens(
        session,
        refresh_token=payload.refresh_token,
        settings=settings,
    )


@router.post(
    "/auth/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Đăng xuất và thu hồi thẻ làm mới",
)
async def logout(
    payload: LogoutRequest,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> None:
    """Thu hồi thẻ làm mới để ngăn việc xin cấp lại thẻ truy cập sau khi đăng xuất."""
    await service.logout_user(
        session,
        refresh_token=payload.refresh_token,
        settings=settings,
    )


@router.get("/auth/me", response_model=CurrentActorOut, summary="Xem hồ sơ tài khoản hiện tại")
async def read_current_user(
    actor: service.AuthenticatedActor = Depends(get_current_actor),
) -> CurrentActorOut:
    """Trả thông tin tổ chức, phòng ban, vai trò và quyền mới nhất của tài khoản đang đăng nhập."""
    return service.actor_to_out(actor)


@router.get("/departments", response_model=DepartmentListResponse, summary="Danh sách phòng ban")
async def list_departments(
    page: int = Query(default=1, ge=1, description="Số trang cần lấy (bắt đầu từ 1)."),
    page_size: int = Query(default=20, ge=1, le=100, description="Số bản ghi tối đa mỗi trang."),
    actor: service.AuthenticatedActor = Depends(get_current_actor),
    session: AsyncSession = Depends(get_db_session),
) -> DepartmentListResponse:
    """Lấy danh sách phòng ban thuộc đúng tổ chức của nhân viên gọi API."""
    return await service.list_departments_for_actor(
        session,
        actor=actor,
        page=page,
        page_size=page_size,
    )


@router.get("/users", response_model=UserListResponse, summary="Danh sách thành viên trong tổ chức")
async def list_users(
    page: int = Query(default=1, ge=1, description="Số trang cần lấy (bắt đầu từ 1)."),
    page_size: int = Query(default=20, ge=1, le=100, description="Số bản ghi tối đa mỗi trang."),
    department_id: str | None = Query(default=None, description="Lọc theo mã phòng ban."),
    user_kind: str | None = Query(default=None, description="Lọc theo loại tài khoản (EMPLOYEE/CUSTOMER_CONTACT)."),
    actor: service.AuthenticatedActor = Depends(get_current_actor),
    session: AsyncSession = Depends(get_db_session),
) -> UserListResponse:
    """Lấy danh sách thành viên trong tổ chức (chỉ Quản lý hoặc Quản trị viên có quyền `users:read`)."""
    return await service.list_users_for_actor(
        session,
        actor=actor,
        page=page,
        page_size=page_size,
        department_id=department_id,
        user_kind=user_kind,
    )


@router.post(
    "/auth/account/register",
    response_model=GenericAcceptedOut,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Đăng ký tài khoản người dùng độc lập (không cần tổ chức)",
)
async def register_account(
    payload: AccountRegisterIn,
    request: Request,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> GenericAcceptedOut:
    """Tạo tài khoản `User` độc lập và gửi email xác minh (không tiết lộ email đã tồn tại)."""
    enforce_auth_rate_limit(request, bucket="account_register", identifier=str(payload.email))
    return await service.register_account_user(
        session,
        full_name=payload.full_name,
        email=str(payload.email),
        password=payload.password,
        settings=settings,
    )


@router.post(
    "/auth/account/login",
    response_model=TokenResponse,
    summary="Đăng nhập cấp tài khoản không cần Membership",
)
async def login_account(
    payload: AccountLoginIn,
    request: Request,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> TokenResponse:
    """Đăng nhập bằng email/mật khẩu để nhận thẻ `scope='user'` phục vụ xác minh và Customer Project."""
    enforce_auth_rate_limit(request, bucket="account_login", identifier=str(payload.email))
    return await service.login_account_user(
        session,
        email=str(payload.email),
        password=payload.password,
        settings=settings,
    )


@router.post(
    "/auth/account/refresh",
    response_model=TokenResponse,
    summary="Xoay vòng thẻ làm mới cấp tài khoản",
)
async def refresh_account(
    payload: AccountRefreshIn,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> TokenResponse:
    """Xoay vòng thẻ làm mới cho phiên cấp tài khoản `User`."""
    return await service.refresh_account_tokens(
        session,
        refresh_token=payload.refresh_token,
        settings=settings,
    )


@router.post(
    "/auth/account/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Đăng xuất phiên cấp tài khoản",
)
async def logout_account(
    payload: AccountLogoutIn,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> None:
    """Thu hồi thẻ làm mới cấp tài khoản `User`."""
    await service.logout_account_user(
        session,
        refresh_token=payload.refresh_token,
        settings=settings,
    )


@router.post(
    "/auth/email-verification/send",
    response_model=EmailVerificationStatusOut,
    summary="Gửi email xác minh cho tài khoản đang đăng nhập",
)
@router.post(
    "/auth/email-verification/resend",
    response_model=EmailVerificationStatusOut,
    summary="Gửi lại email xác minh cho tài khoản đang đăng nhập",
)
async def send_email_verification(
    current_user: service.AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> EmailVerificationStatusOut:
    """Phát hành token xác minh email mới (dùng chung cho Customer, Employee và Personal)."""
    return await service.send_email_verification_for_authenticated_user(
        session,
        current_user=current_user,
        settings=settings,
    )


@router.post(
    "/auth/email-verification/verify",
    response_model=EmailVerificationStatusOut,
    summary="Xác minh địa chỉ email bằng token một lần",
)
async def verify_email(
    payload: VerifyEmailIn,
    request: Request,
    session: AsyncSession = Depends(get_db_session),
) -> EmailVerificationStatusOut:
    """Xác minh địa chỉ email bằng token một lần còn hạn."""
    enforce_auth_rate_limit(request, bucket="email_verify", identifier="verify")
    return await service.verify_email_by_token(session, raw_token=payload.token)


@router.patch(
    "/auth/account/email",
    response_model=EmailVerificationStatusOut,
    summary="Đổi địa chỉ email (yêu cầu xác minh lại email mới)",
)
async def change_email(
    payload: ChangeEmailIn,
    current_user: service.AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> EmailVerificationStatusOut:
    """Cập nhật email mới, đặt lại trạng thái xác minh và gửi token mới."""
    return await service.change_user_email(
        session,
        current_user=current_user,
        new_email=str(payload.new_email),
        current_password=payload.current_password,
        settings=settings,
    )


@router.post(
    "/auth/password-reset/request",
    response_model=GenericAcceptedOut,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Yêu cầu đặt lại mật khẩu",
)
async def request_password_reset(
    payload: PasswordResetRequestIn,
    request: Request,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> GenericAcceptedOut:
    """Gửi hướng dẫn đặt lại mật khẩu (phản hồi trung tính tránh dò email)."""
    enforce_auth_rate_limit(request, bucket="password_reset_req", identifier=str(payload.email))
    return await service.request_password_reset(
        session,
        email=str(payload.email),
        settings=settings,
    )


@router.post(
    "/auth/password-reset/confirm",
    response_model=GenericAcceptedOut,
    summary="Xác nhận đặt lại mật khẩu mới",
)
async def confirm_password_reset(
    payload: PasswordResetConfirmIn,
    request: Request,
    session: AsyncSession = Depends(get_db_session),
) -> GenericAcceptedOut:
    """Đặt mật khẩu mới bằng token một lần và thu hồi toàn bộ phiên cũ."""
    enforce_auth_rate_limit(request, bucket="password_reset_confirm", identifier="confirm")
    return await service.confirm_password_reset(
        session,
        raw_token=payload.token,
        new_password=payload.new_password,
    )


@router.post(
    "/auth/password/change",
    response_model=GenericAcceptedOut,
    summary="Đổi mật khẩu và thu hồi toàn bộ phiên",
)
async def change_password(
    payload: ChangePasswordIn,
    current_user: service.AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> GenericAcceptedOut:
    """Đổi mật khẩu tài khoản hiện tại và thu hồi tất cả refresh token."""
    return await service.change_user_password(
        session,
        current_user=current_user,
        current_password=payload.current_password,
        new_password=payload.new_password,
    )


@router.get(
    "/auth/contexts",
    response_model=UserContextsOut,
    summary="Liệt kê các ngữ cảnh thực tế tài khoản được phép dùng",
)
async def list_contexts(
    current_user: service.AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> UserContextsOut:
    """Trả về Personal workspace, danh sách Membership doanh nghiệp và danh sách Project khách hàng từ CSDL."""
    return await service.get_user_contexts(session, current_user=current_user)


@router.post(
    "/auth/contexts/switch",
    response_model=TokenResponse,
    summary="Chuyển đổi ngữ cảnh làm việc hợp lệ",
)
async def switch_context(
    payload: SwitchContextIn,
    current_user: service.AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> TokenResponse:
    """Phát hành cặp token mới gắn đúng ngữ cảnh đã được xác thực trong CSDL."""
    return await service.switch_user_context(
        session,
        current_user=current_user,
        target_scope=payload.target_scope,
        organization_slug=payload.organization_slug,
        settings=settings,
    )
