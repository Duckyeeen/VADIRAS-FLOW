"""Nạp 3 công ty demo (3 Organization) vào backend VADIRAS FLOW. Chạy lại nhiều lần an toàn.

Bám theo data/seeds/demo_seed.py: cùng model, cùng khóa tự nhiên để chống trùng.
Mỗi công ty được nạp: tổ chức, phòng ban (kèm vị trí chi tiết), vai trò + quyền, tài khoản,
9 trợ lý AI, yêu cầu mẫu, 5 mẫu quy trình đã ban hành, kho tri thức + phiếu lịch sử, chính sách SLA.

Mật khẩu mọi tài khoản = DEMO_DEV_PASSWORD (chỉ dùng demo cục bộ).
Nếu gặp IntegrityError ở mã phòng ban (ràng buộc duy nhất toàn cục), đặt biến môi trường
DEMO_PREFIX_DEPT_CODES=1 để thêm tiền tố công ty (vd SV-ENGINEERING).
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass
from datetime import datetime, timezone

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password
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

try:  # chạy dạng package: python -m scripts.seed_demo_companies
    from data.seeds.demo_seed import (
        CATEGORY_TO_DEPT_CODE,
        DATA_DIR,
        DEMO_AGENTS,
        DEMO_DEV_PASSWORD,
        DEMO_PERMISSIONS,
        DEMO_ROLES,
        DEMO_SLA_POLICIES,
        WORKFLOW_TEMPLATES_DIR,
    )
    from data.seeds.demo_companies_data import (
        COMPANIES,
        build_people,
        department_description,
        org_chart,
    )
except ImportError:  # chạy trực tiếp trong thư mục data/seeds
    from demo_seed import (  # type: ignore[no-redef]
        CATEGORY_TO_DEPT_CODE,
        DATA_DIR,
        DEMO_AGENTS,
        DEMO_DEV_PASSWORD,
        DEMO_PERMISSIONS,
        DEMO_ROLES,
        DEMO_SLA_POLICIES,
        WORKFLOW_TEMPLATES_DIR,
    )
    from demo_companies_data import (  # type: ignore[no-redef]
        COMPANIES,
        build_people,
        department_description,
        org_chart,
    )


@dataclass(frozen=True, slots=True)
class CompanySeedSummary:
    slug: str
    organization_id: str
    departments: int
    users: int
    requests: int
    workflows: int
    memory_items: int
    sla_policies: int


async def _one(session: AsyncSession, stmt):
    return (await session.execute(stmt)).scalar_one_or_none()


async def _count(session: AsyncSession, model, org_id) -> int:
    stmt = sa.select(sa.func.count()).select_from(model).where(model.organization_id == org_id)
    return int((await session.execute(stmt)).scalar_one())


async def _ensure_permissions(session: AsyncSession) -> dict[str, Permission]:
    perm_map: dict[str, Permission] = {}
    for code, desc in DEMO_PERMISSIONS:
        perm = await _one(session, sa.select(Permission).where(Permission.code == code))
        if perm is None:
            perm = Permission(code=code, description=desc)
            session.add(perm)
            await session.flush()
        perm_map[code] = perm
    return perm_map


async def _seed_company(
    session: AsyncSession,
    company: dict,
    perm_map: dict[str, Permission],
    now_utc: datetime,
) -> CompanySeedSummary:
    prefix = f"{company['key']}-" if os.getenv("DEMO_PREFIX_DEPT_CODES") == "1" else ""

    # 1) Tổ chức (kèm sơ đồ tổ chức chi tiết trong settings_json)
    org = await _one(session, sa.select(Organization).where(Organization.slug == company["slug"]))
    if org is None:
        org = Organization(
            slug=company["slug"],
            name=company["name"],
            is_active=True,
            settings_json={
                "demo_mode": True,
                "industry": company["industry"],
                "size": company["size"],
                "org_chart": org_chart(company),
            },
        )
        session.add(org)
        await session.flush()

    # 2) Phòng ban (mô tả có danh sách vị trí)
    dept_map: dict[str, Department] = {}
    for dept in company["departments"]:
        code = f"{prefix}{dept['code']}"
        row = await _one(
            session,
            sa.select(Department).where(
                Department.organization_id == org.id, Department.code == code
            ),
        )
        if row is None:
            row = Department(
                organization_id=org.id,
                code=code,
                name=dept["name"],
                description=department_description(dept),
            )
            session.add(row)
            await session.flush()
        dept_map[dept["code"]] = row

    # 3) Vai trò + gán quyền (theo tổ chức)
    role_map: dict[str, Role] = {}
    for role_code, (role_name, perm_codes) in DEMO_ROLES.items():
        role = await _one(
            session,
            sa.select(Role).where(Role.organization_id == org.id, Role.code == role_code),
        )
        if role is None:
            role = Role(organization_id=org.id, code=role_code, name=role_name)
            session.add(role)
            await session.flush()
        role_map[role_code] = role
        for p_code in perm_codes:
            perm = perm_map[p_code]
            exists = await _one(
                session,
                sa.select(RolePermission).where(
                    RolePermission.role_id == role.id,
                    RolePermission.permission_id == perm.id,
                ),
            )
            if exists is None:
                session.add(RolePermission(role_id=role.id, permission_id=perm.id))

    # 4) Tài khoản + thành viên (nhân sự nội bộ và liên hệ khách hàng)
    pw_hash = hash_password(DEMO_DEV_PASSWORD)
    people = build_people(company)
    membership_by_email: dict[str, Membership] = {}
    membership_by_name: dict[str, Membership] = {}
    for person in people:
        user = await _one(session, sa.select(User).where(User.email == person["email"]))
        if user is None:
            user = User(
                email=person["email"],
                full_name=person["full_name"],
                password_hash=pw_hash,
                is_active=True,
            )
            session.add(user)
            await session.flush()
        membership = await _one(
            session,
            sa.select(Membership).where(
                Membership.organization_id == org.id, Membership.user_id == user.id
            ),
        )
        if membership is None:
            membership = Membership(
                organization_id=org.id,
                user_id=user.id,
                department_id=dept_map[person["dept_code"]].id if person["dept_code"] else None,
                user_kind=UserKind[person["kind"]].value,
                customer_account_ref=person["customer_ref"],
                status=MembershipStatus.ACTIVE.value,
            )
            session.add(membership)
            await session.flush()
        role = role_map[person["role"]]
        has_role = await _one(
            session,
            sa.select(MembershipRole).where(
                MembershipRole.membership_id == membership.id,
                MembershipRole.role_id == role.id,
            ),
        )
        if has_role is None:
            session.add(MembershipRole(membership_id=membership.id, role_id=role.id))
        membership_by_email[person["email"]] = membership
        membership_by_name[person["full_name"]] = membership

    admin_person = next(p for p in people if p["role"] == "admin")
    admin_membership = membership_by_email[admin_person["email"]]

    # 5) 9 trợ lý AI
    for role_code, display_name, capabilities in DEMO_AGENTS:
        agent = await _one(
            session,
            sa.select(AgentIdentity).where(
                AgentIdentity.organization_id == org.id, AgentIdentity.role_code == role_code
            ),
        )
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
            cap = await _one(
                session,
                sa.select(AgentCapability).where(
                    AgentCapability.agent_identity_id == agent.id,
                    AgentCapability.capability_code == cap_code,
                ),
            )
            if cap is None:
                session.add(
                    AgentCapability(
                        organization_id=org.id,
                        agent_identity_id=agent.id,
                        capability_code=cap_code,
                        is_enabled=True,
                    )
                )

    # 6) Yêu cầu mẫu
    customers = [p for p in people if p["kind"] == "CUSTOMER_CONTACT"]
    for idx, (
        who, dept_code, req_type, priority, impact, title, description, internal_note, reply
    ) in enumerate(company["requests"], start=1):
        idem_key = f"seed-{company['key'].lower()}-{idx:03d}"
        if await _one(
            session,
            sa.select(Request).where(
                Request.organization_id == org.id, Request.idempotency_key == idem_key
            ),
        ):
            continue
        if who.startswith("customer:"):
            requester = membership_by_email[customers[int(who.split(":")[1])]["email"]]
        else:
            requester = membership_by_name[who]
        sanitized, pii_list = intake.redact_pii(description)
        flags = intake.detect_prompt_injection_signals(f"{title}\n{description}")
        content_hash = intake.compute_content_hash(
            organization_id=org.id,
            requester_membership_id=requester.id,
            request_type=RequestType[req_type].value,
            title=title,
            description=description,
        )
        request = Request(
            organization_id=org.id,
            request_number=f"REQ-{company['key']}-{idx:04d}",
            title=title,
            description=description,
            sanitized_description=sanitized,
            pii_redactions_json=pii_list,
            injection_flags_json=flags,
            request_type=RequestType[req_type].value,
            source=RequestSource.API.value,
            status=RequestStatus.OPEN.value,
            priority=PriorityLevel[priority].value,
            impact=ImpactLevel[impact].value,
            urgency=ImpactLevel[impact].value,
            requester_membership_id=requester.id,
            requester_kind=requester.user_kind,
            customer_account_ref=requester.customer_account_ref,
            department_id=dept_map[dept_code].id,
            proposed_departments_json=[f"{prefix}{dept_code}"],
            idempotency_key=idem_key,
            content_hash=content_hash,
            metadata_json={"seeded": True, "company": company["key"]},
            created_by_user_id=requester.user_id,
            updated_by_user_id=requester.user_id,
        )
        session.add(request)
        await session.flush()
        session.add(
            RequestParticipant(
                organization_id=org.id,
                request_id=request.id,
                membership_id=requester.id,
                participant_role="REQUESTER",
            )
        )
        session.add(
            RequestMessage(
                organization_id=org.id,
                request_id=request.id,
                author_membership_id=admin_membership.id,
                body=internal_note,
                visibility=VisibilityLevel.INTERNAL_ONLY.value,
                message_kind=MessageKind.SYSTEM_NOTE.value,
            )
        )
        if reply:
            session.add(
                RequestMessage(
                    organization_id=org.id,
                    request_id=request.id,
                    author_membership_id=admin_membership.id,
                    body=reply,
                    visibility=VisibilityLevel.CUSTOMER_VISIBLE.value,
                    message_kind=MessageKind.COMMENT.value,
                )
            )

    # 7) 5 mẫu quy trình đã ban hành
    if WORKFLOW_TEMPLATES_DIR.exists():
        for template_path in sorted(WORKFLOW_TEMPLATES_DIR.glob("*.json")):
            graph = json.loads(template_path.read_text(encoding="utf-8"))
            wf_code = str(graph.get("workflow_id") or template_path.stem)
            wf_name = str(graph.get("name") or wf_code)
            wf_def = await _one(
                session,
                sa.select(WorkflowDefinition).where(
                    WorkflowDefinition.organization_id == org.id,
                    WorkflowDefinition.code == wf_code,
                ),
            )
            if wf_def is None:
                wf_def = WorkflowDefinition(
                    organization_id=org.id,
                    code=wf_code,
                    name=wf_name,
                    description=str(graph.get("description") or f"Mẫu quy trình chuẩn {wf_name}"),
                    domain_pack="enterprise_core",
                    request_type=str(graph.get("request_type") or RequestType.INCIDENT.value),
                    is_archived=False,
                    created_by_user_id=admin_membership.user_id,
                    updated_by_user_id=admin_membership.user_id,
                )
                session.add(wf_def)
                await session.flush()
            version = await _one(
                session,
                sa.select(WorkflowVersion).where(
                    WorkflowVersion.workflow_definition_id == wf_def.id,
                    WorkflowVersion.version_number == 1,
                ),
            )
            if version is None:
                report = validate_workflow_graph(graph)
                session.add(
                    WorkflowVersion(
                        organization_id=org.id,
                        workflow_definition_id=wf_def.id,
                        version_number=1,
                        status=WorkflowVersionStatus.PUBLISHED.value,
                        graph_json=graph,
                        content_hash=compute_graph_content_hash(graph),
                        validation_report_json=report.model_dump(mode="json"),
                        score_summary_json={"seeded_template": True, "source_file": template_path.name},
                        published_at=now_utc,
                        created_by_user_id=admin_membership.user_id,
                    )
                )

    # 8) Kho tri thức + phiếu lịch sử vào bộ nhớ ngữ nghĩa
    embedder = DeterministicEmbeddingProvider()
    sources = (
        ("knowledge_base.json", "doc_id", MemoryClass.KNOWLEDGE_MEMORY,
         VisibilityLevel.CUSTOMER_VISIBLE, 0.95, "SUPPORT"),
        ("historical_tickets.json", "ticket_id", MemoryClass.EXECUTION_MEMORY,
         VisibilityLevel.INTERNAL_ONLY, 0.90, "ENGINEERING"),
    )
    for file_name, id_field, mem_class, access, confidence, default_dept in sources:
        path = DATA_DIR / file_name
        if not path.exists():
            continue
        for item in json.loads(path.read_text(encoding="utf-8")):
            ref_id = str(item.get(id_field) or "")
            if not ref_id:
                continue
            if await _one(
                session,
                sa.select(MemoryItem.id).where(
                    MemoryItem.organization_id == org.id,
                    MemoryItem.provenance_source == file_name,
                    MemoryItem.provenance_ref == ref_id,
                ),
            ):
                continue
            title = str(item.get("title") or ref_id)
            if file_name == "knowledge_base.json":
                content = str(item.get("content") or "")
            else:
                content = (
                    f"Mô tả: {item.get('description') or ''}\n"
                    f"Cách khắc phục: {item.get('resolution') or ''}"
                ).strip()
            dept_code = CATEGORY_TO_DEPT_CODE.get(str(item.get("category") or ""), default_dept)
            dept_row = dept_map.get(dept_code) or dept_map[default_dept]
            session.add(
                MemoryItem(
                    organization_id=org.id,
                    department_id=dept_row.id,
                    memory_class=mem_class.value,
                    access_classification=access.value,
                    request_type=RequestType.INCIDENT.value,
                    title=title,
                    content=content,
                    provenance_source=file_name,
                    provenance_ref=ref_id,
                    verification_status=MemoryVerificationStatus.VERIFIED.value,
                    review_status=MemoryReviewStatus.PROMOTED.value,
                    confidence_score=confidence,
                    valid_from=now_utc,
                    embedding_model=embedder.model_name,
                    embedding_provider=embedder.provider_name,
                    embedding_dimensions=embedder.dimensions,
                    embedding_vector=embedder.embed_text(f"{title} {content}"),
                    created_by_user_id=admin_membership.user_id,
                )
            )

    # 9) Chính sách SLA
    for sla_code, sla_name, req_type, prio, resp_min, res_min, warn in DEMO_SLA_POLICIES:
        if await _one(
            session,
            sa.select(SlaPolicy.id).where(
                SlaPolicy.organization_id == org.id, SlaPolicy.code == sla_code
            ),
        ):
            continue
        session.add(
            SlaPolicy(
                organization_id=org.id,
                code=sla_code,
                name=sla_name,
                request_type=req_type,
                priority=prio,
                target_response_minutes=resp_min,
                target_resolution_minutes=res_min,
                warning_threshold_ratio=warn,
                is_active=True,
            )
        )

    await session.flush()
    return CompanySeedSummary(
        slug=company["slug"],
        organization_id=org.id,
        departments=len(dept_map),
        users=len(membership_by_email),
        requests=await _count(session, Request, org.id),
        workflows=await _count(session, WorkflowDefinition, org.id),
        memory_items=await _count(session, MemoryItem, org.id),
        sla_policies=await _count(session, SlaPolicy, org.id),
    )


async def seed_demo_companies(session: AsyncSession) -> list[CompanySeedSummary]:
    """Nạp cả 3 công ty trong một giao dịch; lỗi giữa chừng sẽ hoàn tác toàn bộ."""
    now_utc = datetime.now(timezone.utc)
    perm_map = await _ensure_permissions(session)
    summaries = [
        await _seed_company(session, company, perm_map, now_utc) for company in COMPANIES
    ]
    await session.commit()
    return summaries
