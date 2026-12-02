"""Tầng truy vấn cơ sở dữ liệu cho phân hệ Định danh, Tổ chức và Phân quyền."""

from __future__ import annotations

from datetime import datetime, timezone

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from .models import (
    Department,
    EmailVerificationToken,
    Membership,
    MembershipRole,
    MembershipStatus,
    Organization,
    PasswordResetToken,
    Permission,
    RefreshTokenSession,
    Role,
    RolePermission,
    User,
    UserRefreshTokenSession,
)


async def get_user_by_email(session: AsyncSession, email: str) -> User | None:
    """Tìm tài khoản người dùng theo địa chỉ email (chuẩn hóa chữ thường).

    Đầu vào: phiên làm việc CSDL và địa chỉ email.
    Đầu ra: đối tượng `User` hoặc `None` nếu không tồn tại.
    """
    normalized_email = email.strip().lower()
    stmt = sa.select(User).where(sa.func.lower(User.email) == normalized_email)
    result = await session.execute(stmt)
    return result.scalar_one_or_none()


async def get_active_membership_for_login(
    session: AsyncSession,
    *,
    user_id: str,
    organization_slug: str | None = None,
) -> list[Membership]:
    """Lấy danh sách tư cách thành viên đang hoạt động của một người dùng khi đăng nhập.

    Nếu có `organization_slug`, lọc đúng tổ chức đó để tránh lẫn lộn giữa nhiều tổ chức.
    """
    stmt = (
        sa.select(Membership)
        .join(Organization, Organization.id == Membership.organization_id)
        .options(
            selectinload(Membership.organization),
            selectinload(Membership.department),
            selectinload(Membership.user),
        )
        .where(
            Membership.user_id == user_id,
            Membership.status == MembershipStatus.ACTIVE.value,
            Organization.is_active.is_(True),
        )
    )
    if organization_slug:
        stmt = stmt.where(Organization.slug == organization_slug.strip().lower())
    result = await session.execute(stmt)
    return list(result.scalars().all())


async def get_active_membership_by_login_code(
    session: AsyncSession,
    *,
    org_code: str,
    dept_short_code: str,
    employee_code: str,
) -> Membership | None:
    """Tra cứu thành viên đang hoạt động theo bộ 3 mã: tổ chức, phòng ban 1 ký tự và mã nhân viên.

    Mã đăng nhập chỉ dùng để định danh tài khoản; toàn bộ vai trò và quyền hạn vẫn được nạp
    trực tiếp từ các bảng phân quyền trong cơ sở dữ liệu sau khi xác thực mật khẩu.
    """
    stmt = (
        sa.select(Membership)
        .join(Organization, Organization.id == Membership.organization_id)
        .join(Department, Department.id == Membership.department_id)
        .join(User, User.id == Membership.user_id)
        .options(
            selectinload(Membership.organization),
            selectinload(Membership.department),
            selectinload(Membership.user),
        )
        .where(
            sa.func.upper(Organization.org_code) == org_code.strip().upper(),
            sa.func.upper(Department.short_code) == dept_short_code.strip().upper(),
            sa.func.upper(Membership.employee_code) == employee_code.strip().upper(),
            Organization.is_active.is_(True),
            Department.is_active.is_(True),
        )
    )
    result = await session.execute(stmt)
    return result.scalar_one_or_none()


async def get_membership_with_context(
    session: AsyncSession,
    *,
    membership_id: str,
    organization_id: str,
) -> Membership | None:
    """Nạp đầy đủ thông tin hiện hành của thành viên, người dùng, tổ chức và phòng ban.

    Luôn kiểm tra đồng thời cả `membership_id` và `organization_id` để cô lập chặt theo tổ chức.
    """
    stmt = (
        sa.select(Membership)
        .options(
            selectinload(Membership.user),
            selectinload(Membership.organization),
            selectinload(Membership.department),
        )
        .where(
            Membership.id == membership_id,
            Membership.organization_id == organization_id,
        )
    )
    result = await session.execute(stmt)
    return result.scalar_one_or_none()


async def get_roles_and_permissions_for_membership(
    session: AsyncSession,
    *,
    membership_id: str,
    organization_id: str,
) -> tuple[list[str], list[str]]:
    """Truy vấn danh sách mã vai trò và mã quyền mới nhất từ cơ sở dữ liệu.

    Hàm này chạy độc lập với nội dung thẻ JWT để đảm bảo mọi thay đổi thu hồi quyền
    có hiệu lực ngay lập tức.
    """
    roles_stmt = (
        sa.select(Role.code)
        .join(MembershipRole, MembershipRole.role_id == Role.id)
        .where(
            MembershipRole.membership_id == membership_id,
            Role.organization_id == organization_id,
        )
        .order_by(Role.code)
    )
    role_rows = (await session.execute(roles_stmt)).scalars().all()

    perms_stmt = (
        sa.select(sa.distinct(Permission.code))
        .join(RolePermission, RolePermission.permission_id == Permission.id)
        .join(Role, Role.id == RolePermission.role_id)
        .join(MembershipRole, MembershipRole.role_id == Role.id)
        .where(
            MembershipRole.membership_id == membership_id,
            Role.organization_id == organization_id,
        )
        .order_by(Permission.code)
    )
    perm_rows = (await session.execute(perms_stmt)).scalars().all()
    return list(role_rows), list(perm_rows)


async def create_refresh_session(
    session: AsyncSession,
    *,
    organization_id: str,
    membership_id: str,
    jti: str,
    token_hash: str,
    expires_at: datetime,
) -> RefreshTokenSession:
    """Lưu bản ghi phiên thẻ làm mới mới vào cơ sở dữ liệu."""
    record = RefreshTokenSession(
        organization_id=organization_id,
        membership_id=membership_id,
        jti=jti,
        token_hash=token_hash,
        expires_at=expires_at,
    )
    session.add(record)
    await session.flush()
    return record


async def get_refresh_session_by_jti(
    session: AsyncSession,
    *,
    jti: str,
    organization_id: str,
) -> RefreshTokenSession | None:
    """Tìm phiên thẻ làm mới theo mã `jti` trong đúng phạm vi tổ chức."""
    stmt = sa.select(RefreshTokenSession).where(
        RefreshTokenSession.jti == jti,
        RefreshTokenSession.organization_id == organization_id,
    )
    result = await session.execute(stmt)
    return result.scalar_one_or_none()


async def revoke_all_refresh_sessions_for_membership(
    session: AsyncSession,
    *,
    membership_id: str,
    organization_id: str,
) -> None:
    """Thu hồi toàn bộ thẻ làm mới còn hiệu lực của thành viên khi phát hiện dấu hiệu dùng lại thẻ cũ."""
    now = datetime.now(timezone.utc)
    stmt = (
        sa.update(RefreshTokenSession)
        .where(
            RefreshTokenSession.membership_id == membership_id,
            RefreshTokenSession.organization_id == organization_id,
            RefreshTokenSession.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )
    await session.execute(stmt)


async def list_departments_by_org(
    session: AsyncSession,
    *,
    organization_id: str,
    page: int,
    page_size: int,
) -> tuple[list[Department], int]:
    """Lấy danh sách phòng ban có phân trang trong phạm vi một tổ chức."""
    base_filter = (Department.organization_id == organization_id, Department.is_active.is_(True))
    count_stmt = sa.select(sa.func.count()).select_from(Department).where(*base_filter)
    total = int((await session.execute(count_stmt)).scalar_one())

    stmt = (
        sa.select(Department)
        .where(*base_filter)
        .order_by(Department.code)
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    items = list((await session.execute(stmt)).scalars().all())
    return items, total


async def list_memberships_by_org(
    session: AsyncSession,
    *,
    organization_id: str,
    page: int,
    page_size: int,
    department_id: str | None = None,
    user_kind: str | None = None,
) -> tuple[list[tuple[Membership, list[str]]], int]:
    """Lấy danh sách thành viên và vai trò tương ứng trong phạm vi một tổ chức."""
    filters: list[sa.ColumnElement[bool]] = [Membership.organization_id == organization_id]
    if department_id:
        filters.append(Membership.department_id == department_id)
    if user_kind:
        filters.append(Membership.user_kind == user_kind)

    count_stmt = sa.select(sa.func.count()).select_from(Membership).where(*filters)
    total = int((await session.execute(count_stmt)).scalar_one())

    stmt = (
        sa.select(Membership)
        .options(
            selectinload(Membership.user),
            selectinload(Membership.department),
        )
        .where(*filters)
        .order_by(Membership.created_at.asc(), Membership.id.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    memberships = list((await session.execute(stmt)).scalars().all())
    if not memberships:
        return [], total

    membership_ids = [m.id for m in memberships]
    role_rows = await session.execute(
        sa.select(MembershipRole.membership_id, Role.code)
        .join(Role, Role.id == MembershipRole.role_id)
        .where(
            MembershipRole.membership_id.in_(membership_ids),
            Role.organization_id == organization_id,
        )
        .order_by(Role.code)
    )
    roles_map: dict[str, list[str]] = {mid: [] for mid in membership_ids}
    for mid, role_code in role_rows.all():
        roles_map[mid].append(role_code)

    return [(m, roles_map.get(m.id, [])) for m in memberships], total


async def get_user_by_id(session: AsyncSession, user_id: str) -> User | None:
    """Tìm tài khoản người dùng theo `user_id`."""
    stmt = sa.select(User).where(User.id == user_id)
    return (await session.execute(stmt)).scalar_one_or_none()


async def get_latest_verification_token_for_user(
    session: AsyncSession,
    *,
    user_id: str,
) -> EmailVerificationToken | None:
    """Lấy bản ghi token xác minh email gần nhất của người dùng để kiểm tra giới hạn gửi lại."""
    stmt = (
        sa.select(EmailVerificationToken)
        .where(EmailVerificationToken.user_id == user_id)
        .order_by(EmailVerificationToken.sent_at.desc(), EmailVerificationToken.created_at.desc())
        .limit(1)
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def invalidate_unused_verification_tokens(
    session: AsyncSession,
    *,
    user_id: str,
    now: datetime,
) -> None:
    """Vô hiệu hóa các token xác minh email chưa dùng trước đó khi phát hành token mới hoặc đổi email."""
    stmt = (
        sa.update(EmailVerificationToken)
        .where(
            EmailVerificationToken.user_id == user_id,
            EmailVerificationToken.used_at.is_(None),
        )
        .values(used_at=now)
    )
    await session.execute(stmt)


async def create_email_verification_token(
    session: AsyncSession,
    *,
    user_id: str,
    email: str,
    token_hash: str,
    expires_at: datetime,
    sent_at: datetime,
) -> EmailVerificationToken:
    """Lưu token xác minh email (đã băm SHA-256) vào cơ sở dữ liệu."""
    record = EmailVerificationToken(
        user_id=user_id,
        email=email.strip().lower(),
        token_hash=token_hash,
        expires_at=expires_at,
        sent_at=sent_at,
    )
    session.add(record)
    await session.flush()
    return record


async def get_verification_token_by_hash(
    session: AsyncSession,
    token_hash: str,
) -> EmailVerificationToken | None:
    """Tìm token xác minh email theo mã băm SHA-256."""
    stmt = sa.select(EmailVerificationToken).where(EmailVerificationToken.token_hash == token_hash)
    return (await session.execute(stmt)).scalar_one_or_none()


async def create_password_reset_token(
    session: AsyncSession,
    *,
    user_id: str,
    token_hash: str,
    expires_at: datetime,
) -> PasswordResetToken:
    """Lưu token đặt lại mật khẩu (đã băm SHA-256) vào cơ sở dữ liệu."""
    record = PasswordResetToken(
        user_id=user_id,
        token_hash=token_hash,
        expires_at=expires_at,
    )
    session.add(record)
    await session.flush()
    return record


async def get_password_reset_token_by_hash(
    session: AsyncSession,
    token_hash: str,
) -> PasswordResetToken | None:
    """Tìm token đặt lại mật khẩu theo mã băm SHA-256."""
    stmt = sa.select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
    return (await session.execute(stmt)).scalar_one_or_none()


async def invalidate_unused_password_reset_tokens(
    session: AsyncSession,
    *,
    user_id: str,
    now: datetime,
) -> None:
    """Đánh dấu hết hiệu lực các token đặt lại mật khẩu chưa dùng của người dùng."""
    stmt = (
        sa.update(PasswordResetToken)
        .where(PasswordResetToken.user_id == user_id, PasswordResetToken.used_at.is_(None))
        .values(used_at=now)
    )
    await session.execute(stmt)


async def create_user_refresh_session(
    session: AsyncSession,
    *,
    user_id: str,
    jti: str,
    token_hash: str,
    expires_at: datetime,
) -> UserRefreshTokenSession:
    """Lưu phiên thẻ làm mới cấp tài khoản `User`."""
    record = UserRefreshTokenSession(
        user_id=user_id,
        jti=jti,
        token_hash=token_hash,
        expires_at=expires_at,
    )
    session.add(record)
    await session.flush()
    return record


async def get_user_refresh_session_by_jti(
    session: AsyncSession,
    *,
    jti: str,
) -> UserRefreshTokenSession | None:
    """Tìm phiên thẻ làm mới cấp tài khoản theo `jti`."""
    stmt = sa.select(UserRefreshTokenSession).where(UserRefreshTokenSession.jti == jti)
    return (await session.execute(stmt)).scalar_one_or_none()


async def revoke_all_user_refresh_sessions(
    session: AsyncSession,
    *,
    user_id: str,
) -> None:
    """Thu hồi toàn bộ phiên làm mới cấp tài khoản của một người dùng."""
    now = datetime.now(timezone.utc)
    stmt = (
        sa.update(UserRefreshTokenSession)
        .where(UserRefreshTokenSession.user_id == user_id, UserRefreshTokenSession.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    await session.execute(stmt)


async def revoke_all_sessions_across_contexts(
    session: AsyncSession,
    *,
    user_id: str,
) -> None:
    """Thu hồi toàn bộ refresh token trên mọi ngữ cảnh (Enterprise, User, Personal) khi đổi/đặt lại mật khẩu."""
    from app.modules.personal.models import PersonalRefreshTokenSession

    now = datetime.now(timezone.utc)
    await revoke_all_user_refresh_sessions(session, user_id=user_id)

    mem_ids_stmt = sa.select(Membership.id).where(Membership.user_id == user_id)
    await session.execute(
        sa.update(RefreshTokenSession)
        .where(
            RefreshTokenSession.membership_id.in_(mem_ids_stmt),
            RefreshTokenSession.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )
    await session.execute(
        sa.update(PersonalRefreshTokenSession)
        .where(
            PersonalRefreshTokenSession.user_id == user_id,
            PersonalRefreshTokenSession.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )


async def get_user_active_personal_workspace(session: AsyncSession, user_id: str):
    """Lấy không gian Personal đang hoạt động của người dùng (nếu có)."""
    from app.modules.personal.models import PersonalWorkspace

    stmt = sa.select(PersonalWorkspace).where(
        PersonalWorkspace.user_id == user_id,
        PersonalWorkspace.is_active.is_(True),
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def list_user_active_project_contexts(session: AsyncSession, user_id: str):
    """Liệt kê các dự án khách hàng đang ACTIVE mà người dùng là ProjectMember ACTIVE."""
    from app.modules.projects.models import (
        Project,
        ProjectKind,
        ProjectMember,
        ProjectMemberStatus,
        ProjectStatus,
    )

    stmt = (
        sa.select(ProjectMember, Project, Organization)
        .join(Project, Project.id == ProjectMember.project_id)
        .join(Organization, Organization.id == Project.organization_id)
        .where(
            ProjectMember.user_id == user_id,
            ProjectMember.status == ProjectMemberStatus.ACTIVE.value,
            Project.status == ProjectStatus.ACTIVE.value,
            Project.project_kind == ProjectKind.CUSTOMER_PROJECT.value,
            Organization.is_active.is_(True),
        )
        .order_by(Project.created_at.desc())
    )
    return list((await session.execute(stmt)).all())
