"""Tầng xử lý nghiệp vụ cho tiếp nhận yêu cầu, tách dữ liệu khách hàng và quản lý tác vụ con người."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import Settings, get_settings
from app.core.errors import AuthorizationError, ConflictError, NotFoundError
from app.modules.identity.models import Department, Membership, User, UserKind
from app.modules.identity.schemas import PaginationMeta
from app.modules.identity.service import AuthenticatedActor, require_employee, require_permission

from . import intake, repository
from .models import (
    HumanTask,
    HumanTaskStatus,
    MessageKind,
    Request,
    RequestMessage,
    RequestStatus,
    VisibilityLevel,
)
from .schemas import (
    BlockHumanTaskIn,
    ClarificationIn,
    CompleteHumanTaskIn,
    CreateHumanTaskIn,
    CreateMessageIn,
    CreateRequestIn,
    HumanTaskListResponse,
    HumanTaskOut,
    RequestCustomerOut,
    RequestInternalOut,
    RequestListResponse,
    RequestMessageOut,
    UpdateRequestIn,
)


def _is_customer(actor: AuthenticatedActor) -> bool:
    """Kiểm tra người đang gọi API có phải là tài khoản liên hệ khách hàng hay không."""
    return actor.user_kind == UserKind.CUSTOMER_CONTACT.value


def _ensure_legacy_customer_allowed(actor: AuthenticatedActor, settings: Settings | None) -> None:
    """Chặn đường truy cập Customer cũ theo `customer_account_ref` khi đã bật chuyển sang Project scope."""
    if not _is_customer(actor):
        return
    active_settings = settings or get_settings()
    if active_settings.customer_project_scope_enforced and not active_settings.legacy_customer_ref_fallback_enabled:
        raise AuthorizationError(
            "Vui lòng sử dụng không gian dự án `/api/v1/customer/projects/{project_id}/...`.",
            code="LEGACY_CUSTOMER_ENDPOINT_DISABLED",
        )


def _ensure_request_accessible(actor: AuthenticatedActor, req: Request) -> None:
    """Kiểm tra quyền xem chi tiết một yêu cầu cụ thể theo tổ chức và vai trò.

    Quy tắc cô lập dữ liệu:
    1. Phải trùng tổ chức (`organization_id`).
    2. Nếu là khách hàng (`CUSTOMER_CONTACT`): chỉ được phép xem yêu cầu do chính mình gửi
       hoặc thuộc cùng mã tài khoản khách hàng (`customer_account_ref`).
    3. Nếu là nhân viên nhưng không có quyền `requests:read_all`: chỉ xem được yêu cầu mình tạo.
    """
    if req.organization_id != actor.organization_id:
        raise NotFoundError("Không tìm thấy yêu cầu trong tổ chức của bạn.", code="REQUEST_NOT_FOUND")

    if _is_customer(actor):
        same_requester = req.requester_membership_id == actor.membership_id
        same_account = (
            actor.customer_account_ref is not None
            and req.customer_account_ref == actor.customer_account_ref
        )
        if not (same_requester or same_account):
            raise AuthorizationError(
                "Khách hàng không được phép xem yêu cầu của khách hàng khác hoặc yêu cầu nội bộ.",
                code="CUSTOMER_ISOLATION_DENIED",
            )
        return

    if "requests:read_all" not in actor.permissions:
        require_permission(actor, "requests:read_own")
        if req.requester_membership_id != actor.membership_id:
            raise AuthorizationError(
                "Bạn chỉ được phép xem các yêu cầu do chính mình tạo.",
                code="REQUEST_ACCESS_DENIED",
            )


@dataclass(frozen=True, slots=True)
class _RequestIdentityLookup:
    """Bảng tra cứu nhanh thông tin nhân sự và phòng ban để hiển thị trên hồ sơ yêu cầu."""

    memberships_by_id: dict[str, Membership]
    users_by_id: dict[str, User]
    departments_by_id: dict[str, Department]


async def _build_request_identity_lookup(
    session: AsyncSession,
    requests: list[Request],
    extra_messages: list[RequestMessage] | None = None,
) -> _RequestIdentityLookup:
    """Nạp theo lô thông tin nhân sự gửi yêu cầu, người bình luận và phòng ban liên quan."""
    membership_ids: set[str] = set()
    user_ids: set[str] = set()
    department_ids: set[str] = set()

    for req in requests:
        if req.requester_membership_id:
            membership_ids.add(req.requester_membership_id)
        if req.requester_user_id:
            user_ids.add(req.requester_user_id)
        if req.created_by_user_id:
            user_ids.add(req.created_by_user_id)
        if req.department_id:
            department_ids.add(req.department_id)
        for msg in req.messages or []:
            if msg.author_membership_id:
                membership_ids.add(msg.author_membership_id)
            if msg.author_user_id:
                user_ids.add(msg.author_user_id)

    for msg in extra_messages or []:
        if msg.author_membership_id:
            membership_ids.add(msg.author_membership_id)
        if msg.author_user_id:
            user_ids.add(msg.author_user_id)

    memberships_by_id: dict[str, Membership] = {}
    users_by_id: dict[str, User] = {}
    departments_by_id: dict[str, Department] = {}

    if membership_ids:
        mem_rows = (
            await session.execute(
                sa.select(Membership)
                .options(
                    selectinload(Membership.user),
                    selectinload(Membership.department),
                    selectinload(Membership.organization),
                )
                .where(Membership.id.in_(membership_ids))
            )
        ).scalars().all()
        for mem in mem_rows:
            memberships_by_id[mem.id] = mem
            if mem.user is not None:
                users_by_id[mem.user.id] = mem.user

    missing_user_ids = user_ids - set(users_by_id.keys())
    if missing_user_ids:
        user_rows = (
            await session.execute(sa.select(User).where(User.id.in_(missing_user_ids)))
        ).scalars().all()
        for usr in user_rows:
            users_by_id[usr.id] = usr

    if department_ids:
        dept_rows = (
            await session.execute(sa.select(Department).where(Department.id.in_(department_ids)))
        ).scalars().all()
        for dept in dept_rows:
            departments_by_id[dept.id] = dept

    return _RequestIdentityLookup(
        memberships_by_id=memberships_by_id,
        users_by_id=users_by_id,
        departments_by_id=departments_by_id,
    )


def _to_message_out(
    message: RequestMessage,
    *,
    identity_lookup: _RequestIdentityLookup | None = None,
) -> RequestMessageOut:
    """Chuyển bản ghi tin nhắn sang khuôn mẫu phản hồi API kèm tên và phòng ban người gửi."""
    author_name: str | None = None
    author_department_name: str | None = None

    if identity_lookup is not None:
        mem = (
            identity_lookup.memberships_by_id.get(message.author_membership_id)
            if message.author_membership_id
            else None
        )
        if mem is not None:
            author_name = mem.user.full_name if mem.user is not None else None
            if mem.department is not None:
                author_department_name = mem.department.name
            elif mem.user_kind == UserKind.CUSTOMER_CONTACT.value:
                author_department_name = "Khách hàng"
        elif message.author_user_id:
            usr = identity_lookup.users_by_id.get(message.author_user_id)
            if usr is not None:
                author_name = usr.full_name
                if message.visibility == VisibilityLevel.CUSTOMER_VISIBLE.value:
                    author_department_name = "Khách hàng dự án"

    return RequestMessageOut(
        id=message.id,
        request_id=message.request_id,
        author_membership_id=message.author_membership_id,
        author_user_id=message.author_user_id,
        author_name=author_name,
        author_department_name=author_department_name,
        body=message.body,
        visibility=message.visibility,
        message_kind=message.message_kind,
        created_at=message.created_at,
    )


def _to_human_task_out(task: HumanTask) -> HumanTaskOut:
    """Chuyển bản ghi đầu việc con người sang khuôn mẫu phản hồi API."""
    return HumanTaskOut(
        id=task.id,
        organization_id=task.organization_id,
        request_id=task.request_id,
        workflow_run_id=task.workflow_run_id,
        department_id=task.department_id,
        assignee_membership_id=task.assignee_membership_id,
        title=task.title,
        instructions=task.instructions,
        status=task.status,
        visibility=task.visibility,
        due_at=task.due_at,
        completion_note=task.completion_note,
        evidence=dict(task.evidence_json or {}),
        blocked_reason=task.blocked_reason,
        completed_at=task.completed_at,
        created_at=task.created_at,
        updated_at=task.updated_at,
    )


def serialize_request_for_actor(
    actor: AuthenticatedActor,
    req: Request,
    *,
    messages: list[RequestMessage] | None = None,
    tasks: list[HumanTask] | None = None,
    identity_lookup: _RequestIdentityLookup | None = None,
) -> RequestCustomerOut | RequestInternalOut:
    """Chọn bộ chuyển đổi đầu ra an toàn tùy theo người xem là khách hàng hay nhân viên.

    Nếu người gọi là `CUSTOMER_CONTACT`, hàm lọc bỏ hoàn toàn tin nhắn `INTERNAL_ONLY`
    và trả về `RequestCustomerOut` (không chứa dữ liệu nội bộ).
    """
    source_messages = messages if messages is not None else list(req.messages)
    if _is_customer(actor):
        visible_messages = [
            _to_message_out(msg, identity_lookup=identity_lookup)
            for msg in source_messages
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

    requester_name: str | None = None
    requester_department_code: str | None = None
    requester_department_name: str | None = None
    requester_login_code: str | None = None
    department_code: str | None = None
    department_name: str | None = None

    if identity_lookup is not None:
        if req.department_id:
            target_dept = identity_lookup.departments_by_id.get(req.department_id)
            if target_dept is not None:
                department_code = target_dept.code
                department_name = target_dept.name

        req_mem = (
            identity_lookup.memberships_by_id.get(req.requester_membership_id)
            if req.requester_membership_id
            else None
        )
        if req_mem is not None:
            req_user = req_mem.user
            req_dept = req_mem.department
            requester_name = req_user.full_name if req_user is not None else None
            if req_dept is not None:
                requester_department_code = req_dept.code
                requester_department_name = req_dept.name
            elif req_mem.user_kind == UserKind.CUSTOMER_CONTACT.value:
                requester_department_name = "Khách hàng"

            if (
                req_mem.organization is not None
                and req_mem.organization.org_code
                and req_dept is not None
                and req_dept.short_code
                and req_mem.employee_code
            ):
                requester_login_code = (
                    f"{req_mem.organization.org_code}-{req_dept.short_code}-{req_mem.employee_code}"
                )
            else:
                requester_login_code = (
                    req_mem.employee_code
                    or req_mem.customer_account_ref
                    or (req_user.email if req_user is not None else None)
                )
        else:
            lookup_uid = req.requester_user_id or req.created_by_user_id
            req_user = identity_lookup.users_by_id.get(lookup_uid) if lookup_uid else None
            if req_user is not None:
                requester_name = req_user.full_name
            if req.requester_kind in {"CUSTOMER", UserKind.CUSTOMER_CONTACT.value} or req.requester_project_member_id:
                requester_department_name = "Khách hàng dự án"
                if requester_login_code is None and req_user is not None:
                    requester_login_code = req_user.email

    source_tasks = tasks if tasks is not None else list(req.human_tasks)
    return RequestInternalOut(
        id=req.id,
        organization_id=req.organization_id or "",
        project_id=req.project_id,
        request_number=req.request_number,
        title=req.title,
        description=req.description,
        sanitized_description=req.sanitized_description,
        pii_redactions=list(req.pii_redactions_json or []),
        injection_flags=list(req.injection_flags_json or []),
        request_type=req.request_type,
        source=req.source,
        status=req.status,
        business_outcome=req.business_outcome,
        priority=req.priority,
        impact=req.impact,
        urgency=req.urgency,
        requester_membership_id=req.requester_membership_id,
        requester_user_id=req.requester_user_id,
        requester_project_member_id=req.requester_project_member_id,
        requester_name=requester_name,
        requester_department_code=requester_department_code,
        requester_department_name=requester_department_name,
        requester_login_code=requester_login_code,
        requester_kind=req.requester_kind,
        customer_account_ref=req.customer_account_ref,
        department_id=req.department_id,
        department_code=department_code,
        department_name=department_name,
        proposed_departments=list(req.proposed_departments_json or []),
        due_at=req.due_at,
        content_hash=req.content_hash,
        metadata=dict(req.metadata_json or {}),
        created_at=req.created_at,
        updated_at=req.updated_at,
        messages=[
            _to_message_out(msg, identity_lookup=identity_lookup) for msg in source_messages
        ],
        human_tasks=[_to_human_task_out(task) for task in source_tasks],
    )


async def create_request(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    payload: CreateRequestIn,
    idempotency_key: str | None = None,
    settings: Settings | None = None,
) -> tuple[RequestCustomerOut | RequestInternalOut, bool]:
    """Tiếp nhận, chuẩn hóa và lưu yêu cầu mới kèm cơ chế chống tạo trùng lặp."""
    _ensure_legacy_customer_allowed(actor, settings)
    require_permission(actor, "requests:create")
    cleaned_key = idempotency_key.strip()[:128] if idempotency_key and idempotency_key.strip() else None

    if cleaned_key:
        existing = await repository.get_request_by_idempotency_key(
            session,
            organization_id=actor.organization_id,
            idempotency_key=cleaned_key,
        )
        if existing is not None:
            _ensure_request_accessible(actor, existing)
            lookup = await _build_request_identity_lookup(session, [existing])
            return serialize_request_for_actor(actor, existing, identity_lookup=lookup), False

    from app.modules.projects import repository as projects_repo
    from app.modules.projects.models import Project, ProjectKind, ProjectStatus

    target_project: Project | None = None
    customer_ref = actor.customer_account_ref
    if payload.project_id is not None:
        target_project = await projects_repo.get_project_by_id_in_org(
            session,
            organization_id=actor.organization_id,
            project_id=payload.project_id,
        )
        if target_project is None:
            raise NotFoundError("Không tìm thấy dự án trong tổ chức.", code="NOT_FOUND")
        if target_project.status != ProjectStatus.ACTIVE.value:
            raise ConflictError("Dự án không ở trạng thái hoạt động.", code="PROJECT_UNAVAILABLE")
        if target_project.project_kind == ProjectKind.CUSTOMER_PROJECT.value:
            customer_ref = target_project.customer_account_ref
    elif _is_customer(actor) and actor.customer_account_ref:
        safe_code = f"LEGACY-{actor.customer_account_ref.strip().upper()}"[:64]
        target_project = await projects_repo.get_project_by_code_in_org(
            session,
            organization_id=actor.organization_id,
            code=safe_code,
        )
        if target_project is None:
            target_project = Project(
                organization_id=actor.organization_id,
                code=safe_code,
                name=f"Dự án mặc định ({actor.customer_account_ref})",
                description="Dự án tương thích cho yêu cầu khách hàng cũ.",
                customer_account_ref=actor.customer_account_ref,
                project_kind=ProjectKind.CUSTOMER_PROJECT.value,
                status=ProjectStatus.ACTIVE.value,
                created_by_user_id=actor.user_id,
            )
            session.add(target_project)
            await session.flush()
    else:
        target_project = await projects_repo.ensure_internal_quarantine_project(
            session,
            organization_id=actor.organization_id,
            created_by_user_id=actor.user_id,
        )

    normalized_type = payload.request_type.strip().upper()
    sanitized_desc, pii_redactions = intake.redact_pii(payload.description)
    injection_flags = intake.detect_prompt_injection_signals(f"{payload.title}\n{payload.description}")
    content_hash = intake.compute_content_hash(
        organization_id=actor.organization_id,
        requester_membership_id=actor.membership_id,
        request_type=normalized_type,
        title=payload.title,
        description=payload.description,
    )

    suggested_dept_code = payload.department_code or intake.suggest_default_department_code(normalized_type)
    department = await repository.get_department_by_code(
        session,
        organization_id=actor.organization_id,
        code=suggested_dept_code,
    )
    if payload.department_code and department is None:
        raise NotFoundError(
            f"Không tìm thấy phòng ban `{payload.department_code}` trong tổ chức.",
            code="DEPARTMENT_NOT_FOUND",
        )

    request_number = await repository.generate_next_request_number(
        session,
        organization_id=actor.organization_id,
    )
    req = Request(
        organization_id=actor.organization_id,
        project_id=target_project.id,
        request_number=request_number,
        title=payload.title,
        description=payload.description,
        sanitized_description=sanitized_desc,
        pii_redactions_json=pii_redactions,
        injection_flags_json=injection_flags,
        request_type=normalized_type,
        source=payload.source.value,
        status=RequestStatus.OPEN.value,
        priority=payload.priority.value,
        impact=payload.impact.value,
        urgency=payload.urgency.value,
        requester_membership_id=actor.membership_id,
        requester_user_id=actor.user_id,
        requester_kind=actor.user_kind,
        customer_account_ref=customer_ref,
        department_id=department.id if department is not None else None,
        proposed_departments_json=[department.code] if department is not None else [],
        due_at=payload.due_at,
        idempotency_key=cleaned_key,
        content_hash=content_hash,
        metadata_json=payload.metadata,
        created_by_user_id=actor.user_id,
        updated_by_user_id=actor.user_id,
    )
    session.add(req)
    await session.flush()

    await repository.add_participant_if_missing(
        session,
        organization_id=actor.organization_id,
        request_id=req.id,
        membership_id=actor.membership_id,
        user_id=actor.user_id,
        participant_role="REQUESTER",
    )
    await session.commit()

    created_req = await repository.get_request_by_id(
        session,
        organization_id=actor.organization_id,
        request_id=req.id,
    )
    assert created_req is not None
    lookup = await _build_request_identity_lookup(session, [created_req])
    return serialize_request_for_actor(actor, created_req, identity_lookup=lookup), True


async def list_requests_for_actor(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    page: int,
    page_size: int,
    request_type: str | None = None,
    status: str | None = None,
    department_id: str | None = None,
    priority: str | None = None,
    settings: Settings | None = None,
) -> RequestListResponse:
    """Lấy danh sách yêu cầu đã lọc chặt theo tổ chức và quyền xem của người gọi."""
    _ensure_legacy_customer_allowed(actor, settings)
    only_requester_id: str | None = None
    customer_ref: str | None = None

    if _is_customer(actor):
        require_permission(actor, "requests:read_own")
        only_requester_id = actor.membership_id
        customer_ref = actor.customer_account_ref
    elif "requests:read_all" not in actor.permissions:
        require_permission(actor, "requests:read_own")
        only_requester_id = actor.membership_id

    rows, total = await repository.list_requests(
        session,
        organization_id=actor.organization_id,
        page=page,
        page_size=page_size,
        only_requester_membership_id=only_requester_id,
        customer_account_ref=customer_ref,
        request_type=request_type,
        status=status,
        department_id=department_id,
        priority=priority,
    )
    lookup = await _build_request_identity_lookup(session, rows)
    return RequestListResponse(
        items=[serialize_request_for_actor(actor, row, identity_lookup=lookup) for row in rows],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


async def get_request_detail_for_actor(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    request_id: str,
    settings: Settings | None = None,
) -> RequestCustomerOut | RequestInternalOut:
    """Xem chi tiết một yêu cầu (tự động lọc tin nhắn và trường nội bộ nếu là khách hàng)."""
    _ensure_legacy_customer_allowed(actor, settings)
    req = await repository.get_request_by_id(
        session,
        organization_id=actor.organization_id,
        request_id=request_id,
    )
    if req is None:
        raise NotFoundError("Không tìm thấy yêu cầu.", code="REQUEST_NOT_FOUND")
    _ensure_request_accessible(actor, req)
    lookup = await _build_request_identity_lookup(session, [req])
    return serialize_request_for_actor(actor, req, identity_lookup=lookup)


async def update_request_for_actor(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    request_id: str,
    payload: UpdateRequestIn,
) -> RequestInternalOut:
    """Cập nhật thông tin điều phối yêu cầu (chỉ nhân viên có quyền `requests:update`)."""
    require_employee(actor)
    require_permission(actor, "requests:update")

    req = await repository.get_request_by_id(
        session,
        organization_id=actor.organization_id,
        request_id=request_id,
    )
    if req is None:
        raise NotFoundError("Không tìm thấy yêu cầu.", code="REQUEST_NOT_FOUND")

    if payload.title is not None:
        req.title = payload.title
    if payload.status is not None:
        req.status = payload.status.value
    if payload.priority is not None:
        req.priority = payload.priority.value
    if payload.impact is not None:
        req.impact = payload.impact.value
    if payload.urgency is not None:
        req.urgency = payload.urgency.value
    if payload.due_at is not None:
        req.due_at = payload.due_at
    if payload.department_code is not None:
        dept = await repository.get_department_by_code(
            session,
            organization_id=actor.organization_id,
            code=payload.department_code,
        )
        if dept is None:
            raise NotFoundError(
                f"Không tìm thấy phòng ban `{payload.department_code}` trong tổ chức.",
                code="DEPARTMENT_NOT_FOUND",
            )
        req.department_id = dept.id

    req.updated_by_user_id = actor.user_id
    await session.commit()

    refreshed = await repository.get_request_by_id(
        session,
        organization_id=actor.organization_id,
        request_id=req.id,
    )
    assert refreshed is not None
    lookup = await _build_request_identity_lookup(session, [refreshed])
    result = serialize_request_for_actor(actor, refreshed, identity_lookup=lookup)
    assert isinstance(result, RequestInternalOut)
    return result


async def add_message_to_request(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    request_id: str,
    payload: CreateMessageIn,
    settings: Settings | None = None,
) -> RequestMessageOut:
    """Thêm tin nhắn trao đổi vào yêu cầu kèm kiểm soát phân tách hiển thị khách hàng/nội bộ."""
    _ensure_legacy_customer_allowed(actor, settings)
    req = await repository.get_request_by_id(
        session,
        organization_id=actor.organization_id,
        request_id=request_id,
    )
    if req is None:
        raise NotFoundError("Không tìm thấy yêu cầu.", code="REQUEST_NOT_FOUND")
    _ensure_request_accessible(actor, req)

    if _is_customer(actor) and payload.visibility != VisibilityLevel.CUSTOMER_VISIBLE:
        raise AuthorizationError(
            "Khách hàng không thể tạo ghi chú nội bộ.",
            code="CUSTOMER_CANNOT_POST_INTERNAL_NOTE",
        )

    msg = RequestMessage(
        organization_id=actor.organization_id,
        request_id=req.id,
        author_membership_id=actor.membership_id,
        author_user_id=actor.user_id,
        body=payload.body,
        visibility=payload.visibility.value,
        message_kind=payload.message_kind.value,
    )
    session.add(msg)
    await session.commit()
    await session.refresh(msg)
    lookup = await _build_request_identity_lookup(session, [], extra_messages=[msg])
    return _to_message_out(msg, identity_lookup=lookup)


async def submit_clarification_answer(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    request_id: str,
    payload: ClarificationIn,
    settings: Settings | None = None,
) -> RequestCustomerOut | RequestInternalOut:
    """Gửi câu trả lời làm rõ thông tin và chuyển yêu cầu từ `NEEDS_INFORMATION` về `OPEN`."""
    _ensure_legacy_customer_allowed(actor, settings)
    req = await repository.get_request_by_id(
        session,
        organization_id=actor.organization_id,
        request_id=request_id,
    )
    if req is None:
        raise NotFoundError("Không tìm thấy yêu cầu.", code="REQUEST_NOT_FOUND")
    _ensure_request_accessible(actor, req)

    visibility = (
        VisibilityLevel.CUSTOMER_VISIBLE.value
        if _is_customer(actor)
        else payload.visibility.value
    )
    msg = RequestMessage(
        organization_id=actor.organization_id,
        request_id=req.id,
        author_membership_id=actor.membership_id,
        author_user_id=actor.user_id,
        body=payload.answer,
        visibility=visibility,
        message_kind=MessageKind.CLARIFICATION_ANSWER.value,
    )
    session.add(msg)

    if req.status == RequestStatus.NEEDS_INFORMATION.value:
        req.status = RequestStatus.OPEN.value
        req.updated_by_user_id = actor.user_id

    await session.commit()
    refreshed = await repository.get_request_by_id(
        session,
        organization_id=actor.organization_id,
        request_id=req.id,
    )
    assert refreshed is not None
    lookup = await _build_request_identity_lookup(session, [refreshed])
    return serialize_request_for_actor(actor, refreshed, identity_lookup=lookup)


async def create_human_task_for_request(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    request_id: str,
    payload: CreateHumanTaskIn,
) -> HumanTaskOut:
    """Tạo đầu việc giao cho nhân viên trong tổ chức (khách hàng không thể tạo hoặc xem)."""
    require_employee(actor)
    require_permission(actor, "tasks:manage")

    req = await repository.get_request_by_id(
        session,
        organization_id=actor.organization_id,
        request_id=request_id,
    )
    if req is None:
        raise NotFoundError("Không tìm thấy yêu cầu.", code="REQUEST_NOT_FOUND")

    department_id = req.department_id
    if payload.department_code is not None:
        dept = await repository.get_department_by_code(
            session,
            organization_id=actor.organization_id,
            code=payload.department_code,
        )
        if dept is None:
            raise NotFoundError(
                f"Không tìm thấy phòng ban `{payload.department_code}` trong tổ chức.",
                code="DEPARTMENT_NOT_FOUND",
            )
        department_id = dept.id

    if payload.assignee_membership_id is not None:
        assignee = await repository.get_membership_in_org(
            session,
            organization_id=actor.organization_id,
            membership_id=payload.assignee_membership_id,
        )
        if assignee is None or assignee.user_kind != UserKind.EMPLOYEE.value:
            raise NotFoundError(
                "Không tìm thấy nhân viên được giao việc trong tổ chức.",
                code="ASSIGNEE_NOT_FOUND",
            )

    task = HumanTask(
        organization_id=actor.organization_id,
        request_id=req.id,
        department_id=department_id,
        assignee_membership_id=payload.assignee_membership_id,
        title=payload.title,
        instructions=payload.instructions,
        status=HumanTaskStatus.OPEN.value,
        visibility=VisibilityLevel.INTERNAL_ONLY.value,
        due_at=payload.due_at,
    )
    session.add(task)
    await session.commit()
    await session.refresh(task)
    return _to_human_task_out(task)


async def list_human_tasks_for_actor(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    page: int,
    page_size: int,
    status: str | None = None,
    department_id: str | None = None,
    request_id: str | None = None,
) -> HumanTaskListResponse:
    """Liệt kê các đầu việc con người thuộc phạm vi tổ chức của nhân viên gọi API."""
    require_employee(actor)
    require_permission(actor, "tasks:read")

    rows, total = await repository.list_human_tasks(
        session,
        organization_id=actor.organization_id,
        page=page,
        page_size=page_size,
        status=status,
        department_id=department_id,
        request_id=request_id,
    )
    return HumanTaskListResponse(
        items=[_to_human_task_out(row) for row in rows],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


async def get_human_task_for_actor(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    task_id: str,
) -> HumanTaskOut:
    """Xem chi tiết một đầu việc con người (chỉ nhân viên nội bộ có quyền `tasks:read`)."""
    require_employee(actor)
    require_permission(actor, "tasks:read")

    task = await repository.get_human_task_by_id(
        session,
        organization_id=actor.organization_id,
        task_id=task_id,
    )
    if task is None:
        raise NotFoundError("Không tìm thấy đầu việc yêu cầu.", code="TASK_NOT_FOUND")
    return _to_human_task_out(task)


async def claim_human_task_for_actor(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    task_id: str,
) -> HumanTaskOut:
    """Nhân viên nhận xử lý đầu việc đang mở hoặc đang gỡ vướng mắc."""
    require_employee(actor)
    require_permission(actor, "tasks:manage")

    task = await repository.get_human_task_by_id(
        session,
        organization_id=actor.organization_id,
        task_id=task_id,
    )
    if task is None:
        raise NotFoundError("Không tìm thấy đầu việc yêu cầu.", code="TASK_NOT_FOUND")
    if task.status not in {HumanTaskStatus.OPEN.value, HumanTaskStatus.BLOCKED.value}:
        raise ConflictError(
            f"Không thể nhận xử lý đầu việc đang ở trạng thái `{task.status}`.",
            code="INVALID_TASK_TRANSITION",
        )

    task.assignee_membership_id = actor.membership_id
    task.status = HumanTaskStatus.CLAIMED.value
    task.blocked_reason = None
    await session.commit()
    await session.refresh(task)
    return _to_human_task_out(task)


async def complete_human_task_for_actor(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    task_id: str,
    payload: CompleteHumanTaskIn,
) -> HumanTaskOut:
    """Đánh dấu hoàn tất đầu việc kèm ghi chú kết quả và bằng chứng."""
    require_employee(actor)
    require_permission(actor, "tasks:manage")

    task = await repository.get_human_task_by_id(
        session,
        organization_id=actor.organization_id,
        task_id=task_id,
    )
    if task is None:
        raise NotFoundError("Không tìm thấy đầu việc yêu cầu.", code="TASK_NOT_FOUND")
    if task.status not in {HumanTaskStatus.OPEN.value, HumanTaskStatus.CLAIMED.value}:
        raise ConflictError(
            f"Không thể hoàn tất đầu việc đang ở trạng thái `{task.status}`.",
            code="INVALID_TASK_TRANSITION",
        )

    task.assignee_membership_id = task.assignee_membership_id or actor.membership_id
    task.status = HumanTaskStatus.COMPLETED.value
    task.completion_note = payload.completion_note
    task.evidence_json = payload.evidence
    task.completed_at = datetime.now(timezone.utc)
    await session.commit()
    await session.refresh(task)
    return _to_human_task_out(task)


async def block_human_task_for_actor(
    session: AsyncSession,
    *,
    actor: AuthenticatedActor,
    task_id: str,
    payload: BlockHumanTaskIn,
) -> HumanTaskOut:
    """Báo cáo vướng mắc khiến đầu việc tạm thời chưa thể tiếp tục."""
    require_employee(actor)
    require_permission(actor, "tasks:manage")

    task = await repository.get_human_task_by_id(
        session,
        organization_id=actor.organization_id,
        task_id=task_id,
    )
    if task is None:
        raise NotFoundError("Không tìm thấy đầu việc yêu cầu.", code="TASK_NOT_FOUND")
    if task.status in {HumanTaskStatus.COMPLETED.value, HumanTaskStatus.CANCELLED.value}:
        raise ConflictError(
            f"Không thể báo vướng mắc khi đầu việc đã `{task.status}`.",
            code="INVALID_TASK_TRANSITION",
        )

    task.status = HumanTaskStatus.BLOCKED.value
    task.blocked_reason = payload.blocked_reason
    await session.commit()
    await session.refresh(task)
    return _to_human_task_out(task)
