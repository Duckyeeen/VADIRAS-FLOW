"""Khuôn mẫu dữ liệu vào/ra đã kiểm tra chặt chẽ cho phân hệ Định danh và Tổ chức."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import Field, model_validator

from app.core.schemas import ContractModel, EmailAddressStr


class LoginRequest(ContractModel):
    """Dữ liệu đầu vào khi đăng nhập bằng email hoặc mã tổ chức-phòng ban-nhân viên (`VDR-E-0002`)."""

    email: str | None = Field(default=None, min_length=3, max_length=254)
    login_code: str | None = Field(default=None, min_length=3, max_length=64)
    password: str = Field(min_length=1, max_length=256)
    organization_slug: str | None = Field(default=None, min_length=1, max_length=100)

    @model_validator(mode="after")
    def require_email_or_login_code(self) -> LoginRequest:
        if not self.email and not self.login_code:
            raise ValueError("Vui lòng cung cấp địa chỉ email hoặc mã đăng nhập nhân sự (login_code).")
        return self


class RefreshRequest(ContractModel):
    """Dữ liệu đầu vào khi xin cấp lại cặp thẻ truy cập mới."""

    refresh_token: str = Field(min_length=20, max_length=4096)


class LogoutRequest(ContractModel):
    """Dữ liệu đầu vào khi đăng xuất và thu hồi thẻ làm mới."""

    refresh_token: str = Field(min_length=20, max_length=4096)


class TokenResponse(ContractModel):
    """Cặp thẻ truy cập trả về sau khi đăng nhập hoặc xoay vòng phiên thành công."""

    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in_seconds: int


class DepartmentOut(ContractModel):
    """Thông tin hiển thị của một phòng ban trong tổ chức."""

    id: str
    organization_id: str
    code: str
    short_code: str | None = None
    name: str
    description: str
    is_active: bool


class CurrentActorOut(ContractModel):
    """Hồ sơ đầy đủ của tài khoản đang đăng nhập (tuyệt đối không chứa mật khẩu)."""

    user_id: str
    membership_id: str
    organization_id: str
    organization_slug: str
    organization_code: str | None = None
    employee_code: str | None = None
    login_code: str | None = None
    email: str
    full_name: str
    user_kind: str
    customer_account_ref: str | None
    department: DepartmentOut | None
    roles: list[str]
    permissions: list[str]
    email_verified: bool = False
    email_verified_at: datetime | None = None


class UserListItemOut(ContractModel):
    """Thông tin một thành viên khi Quản lý hoặc Quản trị viên tra cứu danh sách."""

    user_id: str
    membership_id: str
    organization_id: str
    email: str
    full_name: str
    user_kind: str
    employee_code: str | None = None
    status: str
    department: DepartmentOut | None
    roles: list[str]


class PaginationMeta(ContractModel):
    """Thông tin phân trang chuẩn cho các danh sách kết quả."""

    page: int
    page_size: int
    total: int


class DepartmentListResponse(ContractModel):
    """Phản hồi danh sách phòng ban thuộc tổ chức của người gọi."""

    items: list[DepartmentOut]
    pagination: PaginationMeta


class UserListResponse(ContractModel):
    """Phản hồi danh sách người dùng có phân trang thuộc tổ chức của người gọi."""

    items: list[UserListItemOut]
    pagination: PaginationMeta


class AccountRegisterIn(ContractModel):
    """Đăng ký tài khoản `User` độc lập (không tự động tạo tổ chức hay Membership)."""

    full_name: str = Field(min_length=2, max_length=200)
    email: EmailAddressStr
    password: str = Field(min_length=12, max_length=256)


class AccountLoginIn(ContractModel):
    """Đăng nhập cấp tài khoản `User` không cần `organization_slug`."""

    email: EmailAddressStr
    password: str = Field(min_length=1, max_length=256)


class AccountRefreshIn(ContractModel):
    """Xoay vòng thẻ làm mới cấp tài khoản `User`."""

    refresh_token: str = Field(min_length=20, max_length=4096)


class AccountLogoutIn(ContractModel):
    """Thu hồi thẻ làm mới cấp tài khoản `User`."""

    refresh_token: str = Field(min_length=20, max_length=4096)


class VerifyEmailIn(ContractModel):
    """Dữ liệu xác minh email bằng token dùng một lần."""

    token: str = Field(min_length=16, max_length=512)


class EmailVerificationStatusOut(ContractModel):
    """Kết quả trạng thái xác minh email của tài khoản."""

    user_id: str
    email: str
    email_verified: bool
    email_verified_at: datetime | None
    message: str


class GenericAcceptedOut(ContractModel):
    """Phản hồi trung tính tránh tiết lộ trạng thái tồn tại của email."""

    accepted: bool = True
    message: str


class ChangeEmailIn(ContractModel):
    """Đổi địa chỉ email (sẽ đặt lại trạng thái xác minh email về chưa xác minh)."""

    new_email: EmailAddressStr
    current_password: str = Field(min_length=1, max_length=256)


class PasswordResetRequestIn(ContractModel):
    """Yêu cầu gửi liên kết đặt lại mật khẩu."""

    email: EmailAddressStr


class PasswordResetConfirmIn(ContractModel):
    """Xác nhận đặt lại mật khẩu bằng token dùng một lần."""

    token: str = Field(min_length=16, max_length=512)
    new_password: str = Field(min_length=12, max_length=256)


class ChangePasswordIn(ContractModel):
    """Đổi mật khẩu khi đang đăng nhập (thu hồi toàn bộ phiên cũ)."""

    current_password: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=12, max_length=256)


class ContextPersonalOut(ContractModel):
    """Ngữ cảnh không gian Personal khả dụng của tài khoản."""

    workspace_id: str
    name: str


class ContextEnterpriseOut(ContractModel):
    """Ngữ cảnh thành viên doanh nghiệp khả dụng của tài khoản."""

    organization_id: str
    organization_slug: str
    organization_name: str
    membership_id: str
    user_kind: str
    roles: list[str]


class ContextCustomerProjectOut(ContractModel):
    """Ngữ cảnh dự án khách hàng khả dụng của tài khoản."""

    project_id: str
    project_code: str
    project_name: str
    organization_id: str
    organization_name: str
    project_role: str


class UserContextsOut(ContractModel):
    """Danh sách toàn bộ ngữ cảnh thực tế trong CSDL mà người dùng được phép sử dụng."""

    user_id: str
    email: str
    full_name: str
    email_verified: bool
    email_verified_at: datetime | None
    active_scope: str
    personal_workspace: ContextPersonalOut | None
    organizations: list[ContextEnterpriseOut]
    customer_projects: list[ContextCustomerProjectOut]


class SwitchContextIn(ContractModel):
    """Chuyển đổi ngữ cảnh làm việc hợp lệ và phát hành cặp token tương ứng."""

    target_scope: Literal["personal", "enterprise", "user"]
    organization_slug: str | None = Field(default=None, min_length=1, max_length=100)
