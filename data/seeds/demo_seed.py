"""Kịch bản nạp dữ liệu mẫu chạy lại nhiều lần an toàn cho môi trường phát triển cục bộ.

LƯU Ý BẢO MẬT: Toàn bộ mật khẩu mẫu dưới đây CHỈ DÙNG CHO MÔI TRƯỜNG PHÁT TRIỂN
VÀ TRÌNH DIỄN CỤC BỘ, tuyệt đối không sử dụng làm mặc định trên môi trường thật.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
import json
from pathlib import Path

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password
from app.modules.personal import models as _personal_models  # noqa: F401
from app.modules.projects.models import (
    Project,
    ProjectKind,
    ProjectMember,
    ProjectMemberRole,
    ProjectMemberStatus,
    ProjectStatus,
)
from app.modules.identity.models import (
    AgentCapability,
    AgentIdentity,
    Department,
    Membership,
    MembershipRole,
    MembershipStatus,
    Organization,
    Permission,
    Role,
    RolePermission,
    User,
    UserKind,
)
from app.modules.memory.embeddings import DeterministicEmbeddingProvider
from app.modules.memory.models import (
    MemoryClass,
    MemoryItem,
    MemoryReviewStatus,
    MemoryVerificationStatus,
)
from app.modules.observability.models import SlaPolicy
from app.modules.requests import intake
from app.modules.requests.models import (
    ImpactLevel,
    MessageKind,
    PriorityLevel,
    Request,
    RequestMessage,
    RequestParticipant,
    RequestSource,
    RequestStatus,
    RequestType,
    VisibilityLevel,
)
from app.modules.workflows.dsl.schemas import compute_graph_content_hash
from app.modules.workflows.models import (
    WorkflowDefinition,
    WorkflowVersion,
    WorkflowVersionStatus,
)
from app.modules.workflows.validator import validate_workflow_graph

DATA_DIR = Path(__file__).resolve().parents[1]
WORKFLOW_TEMPLATES_DIR = DATA_DIR / "workflow_templates"

# Ánh xạ nhóm phân hệ trong kho tri thức và phiếu lịch sử sang 6 phòng ban mẫu
CATEGORY_TO_DEPT_CODE: dict[str, str] = {
    "Auth": "SECURITY",
    "Reporting": "ENGINEERING",
    "Frontend": "ENGINEERING",
    "Core": "ENGINEERING",
    "Billing": "SUPPORT",
}

# Bộ chính sách cam kết thời hạn xử lý (SLA) mặc định phủ đủ 5 loại yêu cầu và 4 mức ưu tiên
DEMO_SLA_POLICIES: tuple[tuple[str, str, str, str, int, int, float], ...] = (
    ("SLA-INC-P1", "Sự cố nghiêm trọng P1", RequestType.INCIDENT.value, PriorityLevel.P1_CRITICAL.value, 15, 120, 0.75),
    ("SLA-INC-P2", "Sự cố ưu tiên cao P2", RequestType.INCIDENT.value, PriorityLevel.P2_HIGH.value, 30, 240, 0.80),
    ("SLA-CHG-P2", "Yêu cầu thay đổi chuẩn P2", RequestType.CHANGE.value, PriorityLevel.P2_HIGH.value, 60, 480, 0.80),
    ("SLA-SRV-P3", "Yêu cầu dịch vụ tiêu chuẩn P3", RequestType.SERVICE_REQUEST.value, PriorityLevel.P3_MEDIUM.value, 60, 720, 0.80),
    ("SLA-ONB-P2", "Tiếp nhận khách hàng mới P2", RequestType.ONBOARDING.value, PriorityLevel.P2_HIGH.value, 60, 1440, 0.80),
    ("SLA-INT-P3", "Đầu việc nội bộ liên phòng ban P3", RequestType.INTERNAL_TASK.value, PriorityLevel.P3_MEDIUM.value, 120, 1440, 0.85),
    ("SLA-GEN-P4", "Yêu cầu ưu tiên thấp P4", RequestType.SERVICE_REQUEST.value, PriorityLevel.P4_LOW.value, 240, 2880, 0.85),
)

# Mật khẩu chung chỉ dùng để thử nghiệm và trình diễn cục bộ
DEMO_DEV_PASSWORD = "VadirasDemo#2026"
DEMO_ORG_CODE = "VDR"

# 6 phòng ban kèm mã 1 chữ cái tiếng Anh duy nhất: S, E, D, C, P, M
DEMO_DEPARTMENTS = (
    ("SUPPORT", "S", "Hỗ trợ khách hàng", "Tiếp nhận và phân loại yêu cầu từ khách hàng và người dùng."),
    ("ENGINEERING", "E", "Kỹ thuật phần mềm", "Xử lý lỗi hệ thống, sự cố dịch vụ và chỉnh sửa mã nguồn."),
    ("DEVOPS", "D", "Vận hành hạ tầng", "Quản lý cấu hình môi trường, triển khai và độ ổn định hệ thống."),
    ("SECURITY", "C", "An toàn thông tin", "Đánh giá rủi ro bảo mật, quyền truy cập và kiểm toán."),
    ("PRODUCT", "P", "Quản lý sản phẩm", "Điều phối tiếp nhận khách hàng mới và tính năng sản phẩm."),
    ("MANAGEMENT", "M", "Ban quản lý", "Phê duyệt thay đổi rủi ro cao và điều phối liên phòng ban."),
)

DEMO_PERMISSIONS = (
    ("users:read", "Xem danh sách thành viên trong tổ chức"),
    ("departments:read", "Xem danh sách phòng ban trong tổ chức"),
    ("requests:create", "Tạo yêu cầu công việc mới"),
    ("requests:read_all", "Xem toàn bộ yêu cầu thuộc tổ chức"),
    ("requests:read_own", "Xem các yêu cầu thuộc phạm vi của chính mình"),
    ("requests:update", "Cập nhật trạng thái, ưu tiên và phân công yêu cầu"),
    ("tasks:read", "Xem các đầu việc giao cho nhân viên"),
    ("tasks:manage", "Tạo, nhận xử lý, báo vướng mắc và hoàn tất đầu việc"),
    ("workflows:manage", "Thiết kế, kiểm tra và ban hành quy trình"),
    ("approvals:decide", "Phê duyệt hoặc từ chối yêu cầu thay đổi có rủi ro"),
    ("audit:read", "Xem nhật ký kiểm toán và bằng chứng xác minh"),
    ("agents:read", "Xem danh sách trợ lý AI và năng lực được cấp"),
    ("projects:read", "Xem danh sách và chi tiết dự án khách hàng"),
    ("projects:manage", "Tạo, cập nhật, đóng và lưu trữ dự án khách hàng"),
    ("project_invitations:manage", "Tạo, gia hạn và thu hồi lời mời vào dự án"),
    ("project_members:manage", "Xem và gỡ thành viên khách hàng khỏi dự án"),
)

DEMO_ROLES: dict[str, tuple[str, tuple[str, ...]]] = {
    "admin": (
        "Quản trị viên tổ chức",
        tuple(code for code, _ in DEMO_PERMISSIONS),
    ),
    "department_manager": (
        "Quản lý phòng ban",
        (
            "users:read",
            "departments:read",
            "requests:create",
            "requests:read_all",
            "requests:update",
            "tasks:read",
            "tasks:manage",
            "workflows:manage",
            "approvals:decide",
            "agents:read",
            "projects:read",
            "projects:manage",
            "project_invitations:manage",
            "project_members:manage",
        ),
    ),
    "security_auditor": (
        "Chuyên viên bảo mật & kiểm toán",
        (
            "departments:read",
            "requests:read_all",
            "tasks:read",
            "approvals:decide",
            "audit:read",
            "agents:read",
        ),
    ),
    "worker": (
        "Nhân viên xử lý nghiệp vụ",
        (
            "departments:read",
            "requests:create",
            "requests:read_all",
            "requests:update",
            "tasks:read",
            "tasks:manage",
        ),
    ),
    "employee": (
        "Nhân viên gửi yêu cầu",
        ("departments:read", "requests:create", "requests:read_own"),
    ),
    "customer_contact": (
        "Liên hệ khách hàng",
        ("requests:create", "requests:read_own"),
    ),
}

DEMO_USERS = (
    ("admin@vadiras.local", "Nguyễn Quang Minh", "MANAGEMENT", UserKind.EMPLOYEE, None, "0001", "admin"),
    ("manager@vadiras.local", "Trần Đức Anh", "ENGINEERING", UserKind.EMPLOYEE, None, "0002", "department_manager"),
    ("security@vadiras.local", "Phạm Thu Hà", "SECURITY", UserKind.EMPLOYEE, None, "0003", "security_auditor"),
    ("worker@vadiras.local", "Lê Hoàng Nam", "DEVOPS", UserKind.EMPLOYEE, None, "0004", "worker"),
    ("employee@vadiras.local", "Vũ Ngọc Linh", "PRODUCT", UserKind.EMPLOYEE, None, "0005", "employee"),
    ("customer.a@acme.local", "Đặng Quốc Bảo", None, UserKind.CUSTOMER_CONTACT, "CUST-ACME", None, "customer_contact"),
    ("customer.b@globex.local", "Bùi Thanh Thảo", None, UserKind.CUSTOMER_CONTACT, "CUST-GLOBEX", None, "customer_contact"),
)

_LEGACY_DEMO_FULL_NAMES = frozenset(
    {
        "Quản trị Hệ thống Demo",
        "Trưởng nhóm Kỹ thuật",
        "Kiểm toán Bảo mật",
        "Kỹ sư Vận hành",
        "Nhân viên Sản phẩm",
        "Đại diện Khách hàng Acme",
        "Đại diện Khách hàng Globex",
    }
)

DEMO_AGENTS = (
    ("supervisor", "Điều phối viên trưởng", ("swarm:orchestrate", "swarm:resolve_conflicts")),
    ("request_analyst", "Chuyên viên Phân tích Yêu cầu", ("request:classify", "request:extract_entities")),
    ("technical_analyst", "Chuyên viên Kỹ thuật", ("tech:analyze_dependencies", "tech:decompose_tasks")),
    ("operations_analyst", "Chuyên viên Vận hành", ("ops:route_department", "ops:estimate_sla")),
    ("security_risk_analyst", "Chuyên viên Bảo mật & Rủi ro", ("security:scan_risk", "security:check_scope")),
    ("workflow_planner", "Trợ lý Thiết kế Quy trình", ("workflow:propose_dag",)),
    ("critic_reviewer", "Trợ lý Phản biện", ("workflow:critique_plan",)),
    ("executor_worker", "Trợ lý Thực thi", ("connector:execute_scoped_action",)),
    ("verification_worker", "Trợ lý Xác minh", ("verification:read_back_evidence",)),
)


@dataclass(frozen=True, slots=True)
class SeedSummary:
    """Thống kê số lượng bản ghi đã được bảo đảm tồn tại sau khi nạp dữ liệu mẫu."""

    organization_id: str
    departments_count: int
    users_count: int
    agents_count: int
    requests_count: int
    workflows_count: int = 0
    memory_items_count: int = 0
    sla_policies_count: int = 0


async def seed_demo_data(session: AsyncSession) -> SeedSummary:
    """Nạp dữ liệu mẫu cho 1 tổ chức, 6 phòng ban, 7 tài khoản, 9 trợ lý AI và 5 loại yêu cầu.

    Thuật toán chạy lại an toàn: mỗi thực thể đều được kiểm tra bằng khóa tự nhiên
    (mã tổ chức, mã phòng ban, email, khóa chống trùng lặp) trước khi thêm mới,
    do đó có thể chạy nhiều lần liên tiếp mà không sinh dữ liệu trùng.
    """
    # Bước 1: Tạo hoặc lấy tổ chức mẫu duy nhất (kèm mã tổ chức `VDR`)
    org = (
        await session.execute(sa.select(Organization).where(Organization.slug == "vadiras-demo"))
    ).scalar_one_or_none()
    if org is None:
        org = Organization(
            slug="vadiras-demo",
            org_code=DEMO_ORG_CODE,
            name="VADIRAS FLOW Demo Enterprise",
            is_active=True,
            settings_json={"demo_mode": True},
        )
        session.add(org)
        await session.flush()
    elif not org.org_code:
        org.org_code = DEMO_ORG_CODE
        await session.flush()

    # Bước 2: Bảo đảm đủ 6 phòng ban kèm mã 1 chữ cái tiếng Anh (S, E, D, C, P, M)
    dept_map: dict[str, Department] = {}
    for code, short_code, name, desc in DEMO_DEPARTMENTS:
        dept = (
            await session.execute(
                sa.select(Department).where(
                    Department.organization_id == org.id,
                    Department.code == code,
                )
            )
        ).scalar_one_or_none()
        if dept is None:
            dept = Department(
                organization_id=org.id,
                code=code,
                short_code=short_code,
                name=name,
                description=desc,
            )
            session.add(dept)
            await session.flush()
        elif not dept.short_code:
            dept.short_code = short_code
            await session.flush()
        dept_map[code] = dept

    # Bước 3: Bảo đảm danh mục quyền chuẩn
    perm_map: dict[str, Permission] = {}
    for code, desc in DEMO_PERMISSIONS:
        perm = (
            await session.execute(sa.select(Permission).where(Permission.code == code))
        ).scalar_one_or_none()
        if perm is None:
            perm = Permission(code=code, description=desc)
            session.add(perm)
            await session.flush()
        perm_map[code] = perm

    # Bước 4: Bảo đảm 6 vai trò và gán quyền tương ứng
    role_map: dict[str, Role] = {}
    for role_code, (role_name, perm_codes) in DEMO_ROLES.items():
        role = (
            await session.execute(
                sa.select(Role).where(
                    Role.organization_id == org.id,
                    Role.code == role_code,
                )
            )
        ).scalar_one_or_none()
        if role is None:
            role = Role(organization_id=org.id, code=role_code, name=role_name)
            session.add(role)
            await session.flush()
        role_map[role_code] = role

        for p_code in perm_codes:
            perm = perm_map[p_code]
            rp_exists = (
                await session.execute(
                    sa.select(RolePermission).where(
                        RolePermission.role_id == role.id,
                        RolePermission.permission_id == perm.id,
                    )
                )
            ).scalar_one_or_none()
            if rp_exists is None:
                session.add(RolePermission(role_id=role.id, permission_id=perm.id))

    # Bước 5: Tạo 7 tài khoản thử nghiệm cục bộ và liên kết thành viên (kèm mã nhân viên 0001..0005)
    membership_by_email: dict[str, Membership] = {}
    shared_pw_hash = hash_password(DEMO_DEV_PASSWORD)
    for email, full_name, dept_code, user_kind, customer_ref, employee_code, role_code in DEMO_USERS:
        user = (
            await session.execute(sa.select(User).where(User.email == email))
        ).scalar_one_or_none()
        if user is None:
            user = User(
                email=email,
                full_name=full_name,
                password_hash=shared_pw_hash,
                is_active=True,
                email_verified_at=datetime.now(timezone.utc),
            )
            session.add(user)
            await session.flush()
        else:
            if user.email_verified_at is None:
                user.email_verified_at = datetime.now(timezone.utc)
            if user.full_name in _LEGACY_DEMO_FULL_NAMES and user.full_name != full_name:
                user.full_name = full_name
            await session.flush()

        membership = (
            await session.execute(
                sa.select(Membership).where(
                    Membership.organization_id == org.id,
                    Membership.user_id == user.id,
                )
            )
        ).scalar_one_or_none()
        if membership is None:
            membership = Membership(
                organization_id=org.id,
                user_id=user.id,
                department_id=dept_map[dept_code].id if dept_code else None,
                user_kind=user_kind.value,
                customer_account_ref=customer_ref,
                employee_code=employee_code,
                status=MembershipStatus.ACTIVE.value,
            )
            session.add(membership)
            await session.flush()
        elif employee_code and not membership.employee_code:
            membership.employee_code = employee_code
            await session.flush()

        role = role_map[role_code]
        mr_exists = (
            await session.execute(
                sa.select(MembershipRole).where(
                    MembershipRole.membership_id == membership.id,
                    MembershipRole.role_id == role.id,
                )
            )
        ).scalar_one_or_none()
        if mr_exists is None:
            session.add(MembershipRole(membership_id=membership.id, role_id=role.id))

        membership_by_email[email] = membership

    # Bước 6: Tạo 9 danh tính dịch vụ trợ lý AI kèm năng lực đăng ký
    admin_membership = membership_by_email["admin@vadiras.local"]
    for role_code, display_name, capabilities in DEMO_AGENTS:
        agent = (
            await session.execute(
                sa.select(AgentIdentity).where(
                    AgentIdentity.organization_id == org.id,
                    AgentIdentity.role_code == role_code,
                )
            )
        ).scalar_one_or_none()
        if agent is None:
            agent = AgentIdentity(
                organization_id=org.id,
                role_code=role_code,
                display_name=display_name,
                status="ACTIVE",
                owner_user_id=admin_membership.user_id,
                limits_json={"max_concurrent_tasks": 4, "max_review_rounds": 2},
            )
            session.add(agent)
            await session.flush()

        for cap_code in capabilities:
            cap_exists = (
                await session.execute(
                    sa.select(AgentCapability).where(
                        AgentCapability.agent_identity_id == agent.id,
                        AgentCapability.capability_code == cap_code,
                    )
                )
            ).scalar_one_or_none()
            if cap_exists is None:
                session.add(
                    AgentCapability(
                        organization_id=org.id,
                        agent_identity_id=agent.id,
                        capability_code=cap_code,
                        is_enabled=True,
                    )
                )

    # Bước 6.5: Bảo đảm dự án cách ly nội bộ và các dự án khách hàng mẫu
    now_utc = datetime.now(timezone.utc)
    project_by_ref: dict[str, Project] = {}
    project_specs = [
        ("__INTERNAL_QUARANTINE__", "Dự án cách ly nội bộ", "__INTERNAL_QUARANTINE__", ProjectKind.INTERNAL_QUARANTINE),
        ("PRJ-ACME-01", "Dự án hỗ trợ khách hàng Acme", "CUST-ACME", ProjectKind.CUSTOMER_PROJECT),
        ("PRJ-GLOBEX-01", "Dự án dịch vụ Globex", "CUST-GLOBEX", ProjectKind.CUSTOMER_PROJECT),
    ]
    for p_code, p_name, p_ref, p_kind in project_specs:
        prj = (
            await session.execute(
                sa.select(Project).where(Project.organization_id == org.id, Project.code == p_code)
            )
        ).scalar_one_or_none()
        if prj is None:
            prj = Project(
                organization_id=org.id,
                code=p_code,
                name=p_name,
                description=f"Dự án mẫu {p_name}",
                customer_account_ref=p_ref,
                project_kind=p_kind.value,
                status=ProjectStatus.ACTIVE.value,
                created_by_user_id=admin_membership.user_id,
            )
            session.add(prj)
            await session.flush()
        project_by_ref[p_ref] = prj

    for cust_email, cust_ref in (("customer.a@acme.local", "CUST-ACME"), ("customer.b@globex.local", "CUST-GLOBEX")):
        cust_mem = membership_by_email[cust_email]
        prj = project_by_ref[cust_ref]
        pm_exists = (
            await session.execute(
                sa.select(ProjectMember).where(
                    ProjectMember.project_id == prj.id,
                    ProjectMember.user_id == cust_mem.user_id,
                )
            )
        ).scalar_one_or_none()
        if pm_exists is None:
            session.add(
                ProjectMember(
                    organization_id=org.id,
                    project_id=prj.id,
                    user_id=cust_mem.user_id,
                    role=ProjectMemberRole.CUSTOMER_MEMBER.value,
                    status=ProjectMemberStatus.ACTIVE.value,
                    joined_at=now_utc,
                    invited_by_user_id=admin_membership.user_id,
                )
            )

    # Bước 7: Tạo 5 yêu cầu mẫu phủ đủ 5 loại yêu cầu
    sample_requests = [
        (
            "seed-incident-001",
            "REQ-000001",
            "customer.a@acme.local",
            "SUPPORT",
            RequestType.INCIDENT,
            PriorityLevel.P1_CRITICAL,
            ImpactLevel.HIGH,
            "Lỗi 502 khi xuất báo cáo PDF cuối tháng",
            "Hệ thống báo cáo trả lỗi 502 từ 09:00 UTC. Liên hệ hỗ trợ qua ops@acme.local hoặc 0901234567.",
            "Đã chuyển nhóm Kỹ thuật kiểm tra nhật ký máy chủ (ghi chú nội bộ).",
            "Chúng tôi đã tiếp nhận sự cố và đang điều phối xử lý ưu tiên cao.",
        ),
        (
            "seed-change-002",
            "REQ-000002",
            "worker@vadiras.local",
            "DEVOPS",
            RequestType.CHANGE,
            PriorityLevel.P2_HIGH,
            ImpactLevel.HIGH,
            "Thay đổi giới hạn kết nối CSDL cho dịch vụ thanh toán",
            "Đề xuất tăng số kết nối tối đa ở môi trường thử nghiệm lên 200 trước đợt kiểm tải.",
            "Cần Quản lý và Bảo mật phê duyệt rõ trước khi thực thi thay đổi.",
            None,
        ),
        (
            "seed-service-003",
            "REQ-000003",
            "customer.b@globex.local",
            "SUPPORT",
            RequestType.SERVICE_REQUEST,
            PriorityLevel.P3_MEDIUM,
            ImpactLevel.LOW,
            "Cấp thêm quyền đọc bảng điều khiển phân tích cho tài khoản mới",
            "Khách hàng Globex cần mở quyền xem báo cáo định kỳ cho nhân sự phụ trách mới.",
            "Đang kiểm tra danh sách tài khoản hợp lệ thuộc CUST-GLOBEX.",
            "Yêu cầu dịch vụ của quý khách đang được bộ phận Hỗ trợ xử lý.",
        ),
        (
            "seed-onboarding-004",
            "REQ-000004",
            "customer.a@acme.local",
            "PRODUCT",
            RequestType.ONBOARDING,
            PriorityLevel.P2_HIGH,
            ImpactLevel.MEDIUM,
            "Tiếp nhận và cấu hình không gian làm việc cho khách hàng Acme",
            "Hoàn tất danh mục bàn giao kỹ thuật, kiểm tra bảo mật và hướng dẫn sử dụng ban đầu.",
            "Cần phối hợp 4 phòng ban: Hỗ trợ, Sản phẩm, Kỹ thuật và Bảo mật.",
            "Chào mừng Acme! Lộ trình tiếp nhận khách hàng mới đã được khởi tạo.",
        ),
        (
            "seed-internal-005",
            "REQ-000005",
            "employee@vadiras.local",
            "MANAGEMENT",
            RequestType.INTERNAL_TASK,
            PriorityLevel.P3_MEDIUM,
            ImpactLevel.MEDIUM,
            "Rà soát quy trình phản ứng sự cố liên phòng ban Quý 4",
            "Cần Sản phẩm, Kỹ thuật và An toàn thông tin cập nhật danh sách trực sự cố.",
            "Đầu việc nội bộ liên phòng ban, không hiển thị cho khách hàng.",
            None,
        ),
    ]

    for (
        idem_key,
        req_num,
        requester_email,
        dept_code,
        req_type,
        priority,
        impact,
        title,
        description,
        internal_note,
        customer_reply,
    ) in sample_requests:
        existing_req = (
            await session.execute(
                sa.select(Request).where(
                    Request.organization_id == org.id,
                    Request.idempotency_key == idem_key,
                )
            )
        ).scalar_one_or_none()
        if existing_req is not None:
            continue

        requester = membership_by_email[requester_email]
        sanitized_desc, pii_list = intake.redact_pii(description)
        flags = intake.detect_prompt_injection_signals(f"{title}\n{description}")
        content_hash = intake.compute_content_hash(
            organization_id=org.id,
            requester_membership_id=requester.id,
            request_type=req_type.value,
            title=title,
            description=description,
        )

        target_prj = (
            project_by_ref[requester.customer_account_ref]
            if requester.customer_account_ref and requester.customer_account_ref in project_by_ref
            else project_by_ref["__INTERNAL_QUARANTINE__"]
        )
        new_req = Request(
            organization_id=org.id,
            project_id=target_prj.id,
            request_number=req_num,
            title=title,
            description=description,
            sanitized_description=sanitized_desc,
            pii_redactions_json=pii_list,
            injection_flags_json=flags,
            request_type=req_type.value,
            source=RequestSource.API.value,
            status=RequestStatus.OPEN.value,
            priority=priority.value,
            impact=impact.value,
            urgency=impact.value,
            requester_membership_id=requester.id,
            requester_user_id=requester.user_id,
            requester_kind=requester.user_kind,
            customer_account_ref=requester.customer_account_ref,
            department_id=dept_map[dept_code].id,
            proposed_departments_json=[dept_code],
            idempotency_key=idem_key,
            content_hash=content_hash,
            metadata_json={"seeded": True},
            created_by_user_id=requester.user_id,
            updated_by_user_id=requester.user_id,
        )
        session.add(new_req)
        await session.flush()

        session.add(
            RequestParticipant(
                organization_id=org.id,
                request_id=new_req.id,
                membership_id=requester.id,
                participant_role="REQUESTER",
            )
        )
        session.add(
            RequestMessage(
                organization_id=org.id,
                request_id=new_req.id,
                author_membership_id=admin_membership.id,
                body=internal_note,
                visibility=VisibilityLevel.INTERNAL_ONLY.value,
                message_kind=MessageKind.SYSTEM_NOTE.value,
            )
        )
        if customer_reply:
            session.add(
                RequestMessage(
                    organization_id=org.id,
                    request_id=new_req.id,
                    author_membership_id=admin_membership.id,
                    body=customer_reply,
                    visibility=VisibilityLevel.CUSTOMER_VISIBLE.value,
                    message_kind=MessageKind.COMMENT.value,
                )
            )

    # Bước 8: Nạp 5 mẫu sơ đồ quy trình chuẩn ở trạng thái đã ban hành (PUBLISHED)
    now_utc = datetime.now(timezone.utc)
    if WORKFLOW_TEMPLATES_DIR.exists():
        for template_path in sorted(WORKFLOW_TEMPLATES_DIR.glob("*.json")):
            graph_data = json.loads(template_path.read_text(encoding="utf-8"))
            wf_code = str(graph_data.get("workflow_id") or template_path.stem)
            wf_name = str(graph_data.get("name") or wf_code)
            wf_req_type = str(graph_data.get("request_type") or RequestType.INCIDENT.value)
            wf_desc = str(graph_data.get("description") or f"Mẫu quy trình chuẩn {wf_name}")

            wf_def = (
                await session.execute(
                    sa.select(WorkflowDefinition).where(
                        WorkflowDefinition.organization_id == org.id,
                        WorkflowDefinition.code == wf_code,
                    )
                )
            ).scalar_one_or_none()
            if wf_def is None:
                wf_def = WorkflowDefinition(
                    organization_id=org.id,
                    code=wf_code,
                    name=wf_name,
                    description=wf_desc,
                    domain_pack="enterprise_core",
                    request_type=wf_req_type,
                    is_archived=False,
                    created_by_user_id=admin_membership.user_id,
                    updated_by_user_id=admin_membership.user_id,
                )
                session.add(wf_def)
                await session.flush()

            wf_ver = (
                await session.execute(
                    sa.select(WorkflowVersion).where(
                        WorkflowVersion.workflow_definition_id == wf_def.id,
                        WorkflowVersion.version_number == 1,
                    )
                )
            ).scalar_one_or_none()
            if wf_ver is None:
                report = validate_workflow_graph(graph_data)
                session.add(
                    WorkflowVersion(
                        organization_id=org.id,
                        workflow_definition_id=wf_def.id,
                        version_number=1,
                        status=WorkflowVersionStatus.PUBLISHED.value,
                        graph_json=graph_data,
                        content_hash=compute_graph_content_hash(graph_data),
                        validation_report_json=report.model_dump(mode="json"),
                        score_summary_json={"seeded_template": True, "source_file": template_path.name},
                        published_at=now_utc,
                        created_by_user_id=admin_membership.user_id,
                    )
                )

    # Bước 9: Nạp 12 bài tri thức (knowledge_base.json) và 15 phiếu lịch sử (historical_tickets.json)
    # vào bảng bộ nhớ ngữ nghĩa `memory_items` ở trạng thái đã xác minh và thăng hạng (`PROMOTED`)
    embedder = DeterministicEmbeddingProvider()
    kb_path = DATA_DIR / "knowledge_base.json"
    if kb_path.exists():
        kb_docs = json.loads(kb_path.read_text(encoding="utf-8"))
        for doc in kb_docs:
            ref_id = str(doc.get("doc_id") or "")
            if not ref_id:
                continue
            exists = (
                await session.execute(
                    sa.select(MemoryItem.id).where(
                        MemoryItem.organization_id == org.id,
                        MemoryItem.provenance_source == "knowledge_base.json",
                        MemoryItem.provenance_ref == ref_id,
                    )
                )
            ).scalar_one_or_none()
            if exists is not None:
                continue

            title = str(doc.get("title") or ref_id)
            content = str(doc.get("content") or "")
            dept_code = CATEGORY_TO_DEPT_CODE.get(str(doc.get("category") or ""), "SUPPORT")
            session.add(
                MemoryItem(
                    organization_id=org.id,
                    department_id=dept_map[dept_code].id,
                    memory_class=MemoryClass.KNOWLEDGE_MEMORY.value,
                    access_classification=VisibilityLevel.CUSTOMER_VISIBLE.value,
                    request_type=RequestType.INCIDENT.value,
                    title=title,
                    content=content,
                    provenance_source="knowledge_base.json",
                    provenance_ref=ref_id,
                    verification_status=MemoryVerificationStatus.VERIFIED.value,
                    review_status=MemoryReviewStatus.PROMOTED.value,
                    confidence_score=0.95,
                    valid_from=now_utc,
                    embedding_model=embedder.model_name,
                    embedding_provider=embedder.provider_name,
                    embedding_dimensions=embedder.dimensions,
                    embedding_vector=embedder.embed_text(f"{title} {content}"),
                    created_by_user_id=admin_membership.user_id,
                )
            )

    tickets_path = DATA_DIR / "historical_tickets.json"
    if tickets_path.exists():
        hist_tickets = json.loads(tickets_path.read_text(encoding="utf-8"))
        for ticket in hist_tickets:
            ref_id = str(ticket.get("ticket_id") or "")
            if not ref_id:
                continue
            exists = (
                await session.execute(
                    sa.select(MemoryItem.id).where(
                        MemoryItem.organization_id == org.id,
                        MemoryItem.provenance_source == "historical_tickets.json",
                        MemoryItem.provenance_ref == ref_id,
                    )
                )
            ).scalar_one_or_none()
            if exists is not None:
                continue

            title = str(ticket.get("title") or ref_id)
            desc = str(ticket.get("description") or "")
            resolution = str(ticket.get("resolution") or "")
            combined_content = f"Mô tả: {desc}\nCách khắc phục: {resolution}".strip()
            dept_code = CATEGORY_TO_DEPT_CODE.get(str(ticket.get("category") or ""), "ENGINEERING")
            session.add(
                MemoryItem(
                    organization_id=org.id,
                    department_id=dept_map[dept_code].id,
                    memory_class=MemoryClass.EXECUTION_MEMORY.value,
                    access_classification=VisibilityLevel.INTERNAL_ONLY.value,
                    request_type=RequestType.INCIDENT.value,
                    title=title,
                    content=combined_content,
                    provenance_source="historical_tickets.json",
                    provenance_ref=ref_id,
                    verification_status=MemoryVerificationStatus.VERIFIED.value,
                    review_status=MemoryReviewStatus.PROMOTED.value,
                    confidence_score=0.90,
                    valid_from=now_utc,
                    embedding_model=embedder.model_name,
                    embedding_provider=embedder.provider_name,
                    embedding_dimensions=embedder.dimensions,
                    embedding_vector=embedder.embed_text(f"{title} {combined_content}"),
                    created_by_user_id=admin_membership.user_id,
                )
            )

    # Bước 10: Nạp bộ chính sách cam kết thời hạn xử lý (SLA) mặc định
    for sla_code, sla_name, req_type, prio, resp_min, res_min, warn_ratio in DEMO_SLA_POLICIES:
        sla_exists = (
            await session.execute(
                sa.select(SlaPolicy.id).where(
                    SlaPolicy.organization_id == org.id,
                    SlaPolicy.code == sla_code,
                )
            )
        ).scalar_one_or_none()
        if sla_exists is None:
            session.add(
                SlaPolicy(
                    organization_id=org.id,
                    code=sla_code,
                    name=sla_name,
                    request_type=req_type,
                    priority=prio,
                    target_response_minutes=resp_min,
                    target_resolution_minutes=res_min,
                    warning_threshold_ratio=warn_ratio,
                    is_active=True,
                )
            )

    await session.commit()

    total_reqs = int(
        (
            await session.execute(
                sa.select(sa.func.count()).select_from(Request).where(Request.organization_id == org.id)
            )
        ).scalar_one()
    )
    total_wfs = int(
        (
            await session.execute(
                sa.select(sa.func.count())
                .select_from(WorkflowDefinition)
                .where(WorkflowDefinition.organization_id == org.id)
            )
        ).scalar_one()
    )
    total_mem = int(
        (
            await session.execute(
                sa.select(sa.func.count()).select_from(MemoryItem).where(MemoryItem.organization_id == org.id)
            )
        ).scalar_one()
    )
    total_sla = int(
        (
            await session.execute(
                sa.select(sa.func.count()).select_from(SlaPolicy).where(SlaPolicy.organization_id == org.id)
            )
        ).scalar_one()
    )
    return SeedSummary(
        organization_id=org.id,
        departments_count=len(dept_map),
        users_count=len(membership_by_email),
        agents_count=len(DEMO_AGENTS),
        requests_count=total_reqs,
        workflows_count=total_wfs,
        memory_items_count=total_mem,
        sla_policies_count=total_sla,
    )
