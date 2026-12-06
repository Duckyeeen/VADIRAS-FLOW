"""Tầng xử lý nghiệp vụ cho Requests, Tasks, Workflows, Runtime, AI, Governance và Memory trong không gian Personal."""

from __future__ import annotations

from datetime import datetime, timezone
from uuid import uuid4

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import Settings
from app.core.errors import AuthorizationError, ConflictError, NotFoundError, ValidationAppError
from app.modules.ai_intelligence.models import LLMCallRecord
from app.modules.ai_intelligence.prompts.registry import PromptRegistry
from app.modules.ai_intelligence.providers.factory import build_llm_provider
from app.modules.ai_intelligence.swarm.schemas import SpecialistFinding
from app.modules.governance.models import (
    ApprovalDecision,
    ApprovalRequest,
    ApprovalRequestStatus,
)
from app.modules.identity.schemas import PaginationMeta
from app.modules.memory.embeddings import DeterministicEmbeddingProvider
from app.modules.memory.models import MemoryItem, MemoryReviewStatus, MemoryVerificationStatus
from app.modules.memory.retrieval import search_memory_items
from app.modules.observability.events import enqueue_outbox_event
from app.modules.requests import intake
from app.modules.requests.models import (
    HumanTask,
    HumanTaskStatus,
    MessageKind,
    Request,
    RequestAnalysis,
    RequestMessage,
    RequestParticipant,
    RequestStatus,
    VisibilityLevel,
)
from app.modules.runtime.contracts import ApprovalSignalPayload, WorkflowRunInput
from app.modules.runtime.state_machine import TERMINAL_RUN_STATUSES
from app.modules.runtime.temporal_client import TemporalRuntimeGateway
from app.modules.workflows.dsl.schemas import compute_graph_content_hash
from app.modules.workflows.models import (
    WorkflowDefinition,
    WorkflowNodeRun,
    WorkflowRun,
    WorkflowRunStatus,
    WorkflowVersion,
    WorkflowVersionStatus,
)
from app.modules.workflows.registry import default_node_registry
from app.modules.workflows.schemas import NodeRegistryResponse
from app.modules.workflows.scoring import score_candidate_workflows
from app.modules.workflows.validator import WorkflowValidationReport, validate_workflow_graph

from .dependencies import PersonalActor
from .schemas import (
    PersonalAnalyzeRequestOut,
    PersonalApprovalListResponse,
    PersonalApprovalOut,
    PersonalBlockTaskIn,
    PersonalCompleteTaskIn,
    PersonalCreateMemoryIn,
    PersonalCreateMessageIn,
    PersonalCreateRequestIn,
    PersonalCreateTaskIn,
    PersonalCreateWorkflowIn,
    PersonalCreateWorkflowVersionIn,
    PersonalDecideApprovalIn,
    PersonalMemoryOut,
    PersonalMemorySearchOut,
    PersonalMessageOut,
    PersonalNodeRunOut,
    PersonalProposeWorkflowIn,
    PersonalProposeWorkflowOut,
    PersonalRequestListResponse,
    PersonalRequestOut,
    PersonalStartRunIn,
    PersonalTaskListResponse,
    PersonalTaskOut,
    PersonalUpdateRequestIn,
    PersonalWorkflowListResponse,
    PersonalWorkflowOut,
    PersonalWorkflowRunListResponse,
    PersonalWorkflowRunOut,
    PersonalWorkflowVersionOut,
)
from .service import record_personal_activity

PERSONAL_ALLOWED_NODE_TYPES: frozenset[str] = frozenset(
    {
        "TRIGGER",
        "CLASSIFY",
        "AI_ANALYSIS",
        "AGENT_TASK",
        "CONDITION",
        "HUMAN_TASK",
        "APPROVAL",
        "WAIT_EVENT",
        "NOTIFICATION",
        "VERIFICATION",
        "END",
    }
)


def _to_personal_message_out(msg: RequestMessage) -> PersonalMessageOut:
    return PersonalMessageOut(
        id=msg.id,
        request_id=msg.request_id,
        author_user_id=msg.author_user_id,
        body=msg.body,
        message_kind=msg.message_kind,
        created_at=msg.created_at,
    )


def _to_personal_task_out(task: HumanTask) -> PersonalTaskOut:
    return PersonalTaskOut(
        id=task.id,
        personal_workspace_id=task.personal_workspace_id or "",
        request_id=task.request_id,
        workflow_run_id=task.workflow_run_id,
        title=task.title,
        instructions=task.instructions,
        status=task.status,
        due_at=task.due_at,
        completion_note=task.completion_note,
        evidence=dict(task.evidence_json or {}),
        blocked_reason=task.blocked_reason,
        completed_at=task.completed_at,
        created_at=task.created_at,
        updated_at=task.updated_at,
    )


def _to_personal_request_out(req: Request) -> PersonalRequestOut:
    return PersonalRequestOut(
        id=req.id,
        personal_workspace_id=req.personal_workspace_id or "",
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
        due_at=req.due_at,
        metadata=dict(req.metadata_json or {}),
        created_at=req.created_at,
        updated_at=req.updated_at,
        messages=[_to_personal_message_out(m) for m in req.messages],
        tasks=[_to_personal_task_out(t) for t in req.human_tasks],
    )


async def _load_personal_request_or_404(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    request_id: str,
) -> Request:
    stmt = (
        sa.select(Request)
        .options(selectinload(Request.messages), selectinload(Request.human_tasks))
        .execution_options(populate_existing=True)
        .where(
            Request.id == request_id,
            Request.personal_workspace_id == actor.workspace_id,
            Request.organization_id.is_(None),
        )
    )
    req = (await session.execute(stmt)).scalar_one_or_none()
    if req is None:
        raise NotFoundError("Không tìm thấy yêu cầu trong không gian Personal.", code="NOT_FOUND")
    return req


# ---------------------------------------------------------------------------
# Requests / Tasks / Messages
# ---------------------------------------------------------------------------


async def create_personal_request(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    payload: PersonalCreateRequestIn,
    idempotency_key: str | None = None,
) -> tuple[PersonalRequestOut, bool]:
    cleaned_key = idempotency_key.strip()[:128] if idempotency_key and idempotency_key.strip() else None
    if cleaned_key:
        existing = (
            await session.execute(
                sa.select(Request)
                .options(selectinload(Request.messages), selectinload(Request.human_tasks))
                .where(
                    Request.personal_workspace_id == actor.workspace_id,
                    Request.idempotency_key == cleaned_key,
                )
            )
        ).scalar_one_or_none()
        if existing is not None:
            return _to_personal_request_out(existing), False

    normalized_type = payload.request_type.strip().upper()
    sanitized_desc, pii_redactions = intake.redact_pii(payload.description)
    injection_flags = intake.detect_prompt_injection_signals(f"{payload.title}\n{payload.description}")
    content_hash = intake.compute_content_hash(
        organization_id=actor.workspace_id,
        requester_membership_id=actor.user_id,
        request_type=normalized_type,
        title=payload.title,
        description=payload.description,
    )
    count_val = int(
        (
            await session.execute(
                sa.select(sa.func.count()).select_from(Request).where(Request.personal_workspace_id == actor.workspace_id)
            )
        ).scalar_one()
    )
    request_number = f"PER-{count_val + 1:06d}"

    req = Request(
        organization_id=None,
        personal_workspace_id=actor.workspace_id,
        project_id=None,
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
        requester_membership_id=None,
        requester_user_id=actor.user_id,
        requester_kind="PERSONAL",
        customer_account_ref=None,
        department_id=None,
        proposed_departments_json=[],
        due_at=payload.due_at,
        idempotency_key=cleaned_key,
        content_hash=content_hash,
        metadata_json=payload.metadata,
        created_by_user_id=actor.user_id,
        updated_by_user_id=actor.user_id,
    )
    session.add(req)
    await session.flush()

    session.add(
        RequestParticipant(
            organization_id=None,
            personal_workspace_id=actor.workspace_id,
            request_id=req.id,
            membership_id=None,
            user_id=actor.user_id,
            participant_role="REQUESTER",
        )
    )
    await record_personal_activity(
        session,
        workspace_id=actor.workspace_id,
        user_id=actor.user_id,
        event_type="PERSONAL_REQUEST_CREATED",
        resource_type="request",
        resource_id=req.id,
        summary=f"Tạo yêu cầu cá nhân {req.request_number}: {req.title}",
    )
    await session.commit()

    created = await _load_personal_request_or_404(session, actor=actor, request_id=req.id)
    return _to_personal_request_out(created), True


async def list_personal_requests(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    page: int,
    page_size: int,
    status: str | None = None,
) -> PersonalRequestListResponse:
    filters: list[sa.ColumnElement[bool]] = [
        Request.personal_workspace_id == actor.workspace_id,
        Request.organization_id.is_(None),
    ]
    if status:
        filters.append(Request.status == status.strip().upper())

    total = int((await session.execute(sa.select(sa.func.count()).select_from(Request).where(*filters))).scalar_one())
    rows = (
        await session.execute(
            sa.select(Request)
            .options(selectinload(Request.messages), selectinload(Request.human_tasks))
            .where(*filters)
            .order_by(Request.created_at.desc(), Request.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).scalars().all()
    return PersonalRequestListResponse(
        items=[_to_personal_request_out(r) for r in rows],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


async def get_personal_request_detail(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    request_id: str,
) -> PersonalRequestOut:
    req = await _load_personal_request_or_404(session, actor=actor, request_id=request_id)
    return _to_personal_request_out(req)


async def update_personal_request(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    request_id: str,
    payload: PersonalUpdateRequestIn,
) -> PersonalRequestOut:
    req = await _load_personal_request_or_404(session, actor=actor, request_id=request_id)
    if payload.title is not None:
        req.title = payload.title
    if payload.description is not None:
        sanitized, redactions = intake.redact_pii(payload.description)
        req.description = payload.description
        req.sanitized_description = sanitized
        req.pii_redactions_json = redactions
    if payload.status is not None:
        req.status = payload.status.value
    if payload.priority is not None:
        req.priority = payload.priority.value
    if payload.due_at is not None:
        req.due_at = payload.due_at
    req.updated_by_user_id = actor.user_id
    await session.commit()
    refreshed = await _load_personal_request_or_404(session, actor=actor, request_id=req.id)
    return _to_personal_request_out(refreshed)


async def delete_personal_request(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    request_id: str,
) -> None:
    req = await _load_personal_request_or_404(session, actor=actor, request_id=request_id)
    await session.delete(req)
    await session.commit()


async def add_personal_message(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    request_id: str,
    payload: PersonalCreateMessageIn,
) -> PersonalMessageOut:
    req = await _load_personal_request_or_404(session, actor=actor, request_id=request_id)
    msg = RequestMessage(
        organization_id=None,
        personal_workspace_id=actor.workspace_id,
        request_id=req.id,
        author_membership_id=None,
        author_user_id=actor.user_id,
        body=payload.body,
        visibility=VisibilityLevel.INTERNAL_ONLY.value,
        message_kind=MessageKind.COMMENT.value,
    )
    session.add(msg)
    await session.commit()
    await session.refresh(msg)
    return _to_personal_message_out(msg)


async def create_personal_task(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    request_id: str,
    payload: PersonalCreateTaskIn,
) -> PersonalTaskOut:
    req = await _load_personal_request_or_404(session, actor=actor, request_id=request_id)
    task = HumanTask(
        organization_id=None,
        personal_workspace_id=actor.workspace_id,
        request_id=req.id,
        title=payload.title,
        instructions=payload.instructions,
        status=HumanTaskStatus.OPEN.value,
        visibility=VisibilityLevel.INTERNAL_ONLY.value,
        due_at=payload.due_at,
    )
    session.add(task)
    await session.commit()
    await session.refresh(task)
    return _to_personal_task_out(task)


async def list_personal_tasks(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    page: int,
    page_size: int,
    status: str | None = None,
    request_id: str | None = None,
) -> PersonalTaskListResponse:
    filters: list[sa.ColumnElement[bool]] = [
        HumanTask.personal_workspace_id == actor.workspace_id,
        HumanTask.organization_id.is_(None),
    ]
    if status:
        filters.append(HumanTask.status == status.strip().upper())
    if request_id:
        filters.append(HumanTask.request_id == request_id)
    total = int((await session.execute(sa.select(sa.func.count()).select_from(HumanTask).where(*filters))).scalar_one())
    rows = (
        await session.execute(
            sa.select(HumanTask)
            .where(*filters)
            .order_by(HumanTask.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).scalars().all()
    return PersonalTaskListResponse(
        items=[_to_personal_task_out(r) for r in rows],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


async def _load_personal_task_or_404(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    task_id: str,
) -> HumanTask:
    task = (
        await session.execute(
            sa.select(HumanTask).where(
                HumanTask.id == task_id,
                HumanTask.personal_workspace_id == actor.workspace_id,
                HumanTask.organization_id.is_(None),
            )
        )
    ).scalar_one_or_none()
    if task is None:
        raise NotFoundError("Không tìm thấy tác vụ cá nhân.", code="NOT_FOUND")
    return task


async def claim_personal_task(session: AsyncSession, *, actor: PersonalActor, task_id: str) -> PersonalTaskOut:
    task = await _load_personal_task_or_404(session, actor=actor, task_id=task_id)
    if task.status not in {HumanTaskStatus.OPEN.value, HumanTaskStatus.BLOCKED.value}:
        raise ConflictError(f"Không thể nhận tác vụ đang `{task.status}`.", code="INVALID_TASK_TRANSITION")
    task.status = HumanTaskStatus.CLAIMED.value
    task.blocked_reason = None
    await session.commit()
    await session.refresh(task)
    return _to_personal_task_out(task)


async def complete_personal_task(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    task_id: str,
    payload: PersonalCompleteTaskIn,
) -> PersonalTaskOut:
    task = await _load_personal_task_or_404(session, actor=actor, task_id=task_id)
    if task.status not in {HumanTaskStatus.OPEN.value, HumanTaskStatus.CLAIMED.value}:
        raise ConflictError(f"Không thể hoàn tất tác vụ đang `{task.status}`.", code="INVALID_TASK_TRANSITION")
    task.status = HumanTaskStatus.COMPLETED.value
    task.completion_note = payload.completion_note
    task.evidence_json = payload.evidence
    task.completed_at = datetime.now(timezone.utc)
    await session.commit()
    await session.refresh(task)
    return _to_personal_task_out(task)


async def block_personal_task(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    task_id: str,
    payload: PersonalBlockTaskIn,
) -> PersonalTaskOut:
    task = await _load_personal_task_or_404(session, actor=actor, task_id=task_id)
    if task.status in {HumanTaskStatus.COMPLETED.value, HumanTaskStatus.CANCELLED.value}:
        raise ConflictError(f"Không thể báo vướng tác vụ đã `{task.status}`.", code="INVALID_TASK_TRANSITION")
    task.status = HumanTaskStatus.BLOCKED.value
    task.blocked_reason = payload.blocked_reason
    await session.commit()
    await session.refresh(task)
    return _to_personal_task_out(task)


# ---------------------------------------------------------------------------
# Workflows (DSL + 7-stage validator + Personal Node Filter)
# ---------------------------------------------------------------------------


def get_personal_node_registry() -> NodeRegistryResponse:
    all_nodes = default_node_registry.export_for_frontend()
    filtered = [n for n in all_nodes if str(n.get("type", "")).upper() in PERSONAL_ALLOWED_NODE_TYPES]
    return NodeRegistryResponse(node_types=filtered)


def validate_personal_graph(graph_data: dict) -> WorkflowValidationReport:
    nodes = graph_data.get("nodes") or []
    for node in nodes:
        if isinstance(node, dict):
            ntype = str(node.get("type") or "").strip().upper()
            if ntype and ntype not in PERSONAL_ALLOWED_NODE_TYPES:
                raise AuthorizationError(
                    f"Loại bước `{ntype}` không được phép sử dụng trong không gian Personal.",
                    code="PERSONAL_NODE_FORBIDDEN",
                )
    return validate_workflow_graph(graph_data)


def _to_personal_version_out(v: WorkflowVersion) -> PersonalWorkflowVersionOut:
    return PersonalWorkflowVersionOut(
        id=v.id,
        personal_workspace_id=v.personal_workspace_id or "",
        workflow_definition_id=v.workflow_definition_id,
        version_number=v.version_number,
        status=v.status,
        graph=dict(v.graph_json or {}),
        content_hash=v.content_hash,
        validation_report=dict(v.validation_report_json or {}),
        score_summary=dict(v.score_summary_json or {}),
        published_at=v.published_at,
        created_at=v.created_at,
    )


def _to_personal_workflow_out(defn: WorkflowDefinition) -> PersonalWorkflowOut:
    return PersonalWorkflowOut(
        id=defn.id,
        personal_workspace_id=defn.personal_workspace_id or "",
        code=defn.code,
        name=defn.name,
        description=defn.description,
        request_type=defn.request_type,
        is_archived=defn.is_archived,
        created_at=defn.created_at,
        updated_at=defn.updated_at,
        versions=[_to_personal_version_out(v) for v in defn.versions],
    )


async def create_personal_workflow(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    payload: PersonalCreateWorkflowIn,
) -> PersonalWorkflowOut:
    existing = (
        await session.execute(
            sa.select(WorkflowDefinition).where(
                WorkflowDefinition.personal_workspace_id == actor.workspace_id,
                WorkflowDefinition.code == payload.code,
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError(f"Mã quy trình `{payload.code}` đã tồn tại.", code="WORKFLOW_CODE_EXISTS")

    report = validate_personal_graph(payload.graph)
    scores = score_candidate_workflows([payload.graph])
    score_dict = scores[0].model_dump() if scores else {}
    version_status = WorkflowVersionStatus.VALID.value if report.valid else WorkflowVersionStatus.INVALID.value

    defn = WorkflowDefinition(
        organization_id=None,
        personal_workspace_id=actor.workspace_id,
        code=payload.code,
        name=payload.name,
        description=payload.description,
        domain_pack="personal_core",
        request_type=payload.request_type.strip().upper(),
        created_by_user_id=actor.user_id,
        updated_by_user_id=actor.user_id,
    )
    session.add(defn)
    await session.flush()

    ver = WorkflowVersion(
        organization_id=None,
        personal_workspace_id=actor.workspace_id,
        workflow_definition_id=defn.id,
        version_number=1,
        status=version_status,
        graph_json=payload.graph,
        content_hash=compute_graph_content_hash(payload.graph),
        validation_report_json=report.model_dump(),
        score_summary_json=score_dict,
        created_by_user_id=actor.user_id,
    )
    session.add(ver)
    await record_personal_activity(
        session,
        workspace_id=actor.workspace_id,
        user_id=actor.user_id,
        event_type="PERSONAL_WORKFLOW_CREATED",
        resource_type="workflow_definition",
        resource_id=defn.id,
        summary=f"Tạo quy trình cá nhân `{defn.code}`.",
    )
    await session.commit()

    refreshed = (
        await session.execute(
            sa.select(WorkflowDefinition)
            .options(selectinload(WorkflowDefinition.versions))
            .where(WorkflowDefinition.id == defn.id, WorkflowDefinition.personal_workspace_id == actor.workspace_id)
        )
    ).scalar_one()
    return _to_personal_workflow_out(refreshed)


async def list_personal_workflows(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    page: int,
    page_size: int,
) -> PersonalWorkflowListResponse:
    filters = [
        WorkflowDefinition.personal_workspace_id == actor.workspace_id,
        WorkflowDefinition.organization_id.is_(None),
    ]
    total = int(
        (await session.execute(sa.select(sa.func.count()).select_from(WorkflowDefinition).where(*filters))).scalar_one()
    )
    rows = (
        await session.execute(
            sa.select(WorkflowDefinition)
            .options(selectinload(WorkflowDefinition.versions))
            .where(*filters)
            .order_by(WorkflowDefinition.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).scalars().all()
    return PersonalWorkflowListResponse(
        items=[_to_personal_workflow_out(r) for r in rows],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


async def create_personal_workflow_version(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    workflow_id: str,
    payload: PersonalCreateWorkflowVersionIn,
) -> PersonalWorkflowVersionOut:
    defn = (
        await session.execute(
            sa.select(WorkflowDefinition)
            .options(selectinload(WorkflowDefinition.versions))
            .where(
                WorkflowDefinition.id == workflow_id,
                WorkflowDefinition.personal_workspace_id == actor.workspace_id,
                WorkflowDefinition.organization_id.is_(None),
            )
        )
    ).scalar_one_or_none()
    if defn is None:
        raise NotFoundError("Không tìm thấy quy trình cá nhân.", code="NOT_FOUND")

    report = validate_personal_graph(payload.graph)
    scores = score_candidate_workflows([payload.graph])
    score_dict = scores[0].model_dump() if scores else {}
    next_ver_num = max((v.version_number for v in defn.versions), default=0) + 1

    ver = WorkflowVersion(
        organization_id=None,
        personal_workspace_id=actor.workspace_id,
        workflow_definition_id=defn.id,
        version_number=next_ver_num,
        status=WorkflowVersionStatus.VALID.value if report.valid else WorkflowVersionStatus.INVALID.value,
        graph_json=payload.graph,
        content_hash=compute_graph_content_hash(payload.graph),
        validation_report_json=report.model_dump(),
        score_summary_json=score_dict,
        created_by_user_id=actor.user_id,
    )
    session.add(ver)
    await session.commit()
    await session.refresh(ver)
    return _to_personal_version_out(ver)


async def publish_personal_workflow_version(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    workflow_id: str,
    version_id: str,
) -> PersonalWorkflowVersionOut:
    ver = (
        await session.execute(
            sa.select(WorkflowVersion).where(
                WorkflowVersion.id == version_id,
                WorkflowVersion.workflow_definition_id == workflow_id,
                WorkflowVersion.personal_workspace_id == actor.workspace_id,
                WorkflowVersion.organization_id.is_(None),
            )
        )
    ).scalar_one_or_none()
    if ver is None:
        raise NotFoundError("Không tìm thấy phiên bản quy trình.", code="NOT_FOUND")
    if ver.status == WorkflowVersionStatus.INVALID.value:
        raise ValidationAppError("Không thể ban hành phiên bản quy trình chưa vượt qua kiểm định 7 tầng.")

    ver.status = WorkflowVersionStatus.PUBLISHED.value
    ver.published_at = datetime.now(timezone.utc)
    await session.commit()
    await session.refresh(ver)
    return _to_personal_version_out(ver)


# ---------------------------------------------------------------------------
# Runtime & SSE
# ---------------------------------------------------------------------------


def _to_personal_run_out(
    run: WorkflowRun,
    node_runs: list[WorkflowNodeRun] | None = None,
    *,
    idempotent_replay: bool = False,
) -> PersonalWorkflowRunOut:
    return PersonalWorkflowRunOut(
        id=run.id,
        personal_workspace_id=run.personal_workspace_id or "",
        request_id=run.request_id,
        workflow_definition_id=run.workflow_definition_id,
        workflow_version_id=run.workflow_version_id,
        workflow_content_hash=run.workflow_content_hash,
        temporal_workflow_id=run.temporal_workflow_id,
        temporal_run_id=run.temporal_run_id,
        status=run.status,
        idempotency_key=run.idempotency_key,
        started_by_user_id=run.started_by_user_id,
        started_at=run.started_at,
        finished_at=run.finished_at,
        result_summary=dict(run.result_summary_json or {}),
        created_at=run.created_at,
        idempotent_replay=idempotent_replay,
        node_runs=[
            PersonalNodeRunOut(
                id=nr.id,
                node_id=nr.node_id,
                node_type=nr.node_type,
                status=nr.status,
                attempt=nr.attempt,
                input_summary=dict(nr.input_summary_json or {}),
                output_summary=dict(nr.output_summary_json or {}),
                error_class=nr.error_class,
                error_message=nr.error_message,
                started_at=nr.started_at,
                finished_at=nr.finished_at,
            )
            for nr in (node_runs or [])
        ],
    )


async def start_personal_workflow_run(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    payload: PersonalStartRunIn,
    gateway: TemporalRuntimeGateway,
    header_idempotency_key: str | None = None,
) -> PersonalWorkflowRunOut:
    idem_key = (header_idempotency_key or payload.idempotency_key or "").strip() or None
    if idem_key:
        existing = (
            await session.execute(
                sa.select(WorkflowRun).where(
                    WorkflowRun.personal_workspace_id == actor.workspace_id,
                    WorkflowRun.idempotency_key == idem_key,
                )
            )
        ).scalar_one_or_none()
        if existing is not None:
            nrs = (
                await session.execute(
                    sa.select(WorkflowNodeRun).where(
                        WorkflowNodeRun.personal_workspace_id == actor.workspace_id,
                        WorkflowNodeRun.workflow_run_id == existing.id,
                    )
                )
            ).scalars().all()
            return _to_personal_run_out(existing, list(nrs), idempotent_replay=True)

    req = await _load_personal_request_or_404(session, actor=actor, request_id=payload.request_id)
    ver = (
        await session.execute(
            sa.select(WorkflowVersion).where(
                WorkflowVersion.id == payload.workflow_version_id,
                WorkflowVersion.personal_workspace_id == actor.workspace_id,
                WorkflowVersion.organization_id.is_(None),
            )
        )
    ).scalar_one_or_none()
    if ver is None:
        raise NotFoundError("Không tìm thấy phiên bản quy trình cá nhân.", code="NOT_FOUND")
    if ver.status != WorkflowVersionStatus.PUBLISHED.value:
        raise ConflictError("Phiên bản quy trình chưa được ban hành (`PUBLISHED`).", code="WORKFLOW_NOT_PUBLISHED")

    validate_personal_graph(ver.graph_json)

    run_id = str(uuid4())
    temporal_wf_id = f"wf-run-{run_id}"
    run = WorkflowRun(
        id=run_id,
        organization_id=None,
        personal_workspace_id=actor.workspace_id,
        request_id=req.id,
        workflow_definition_id=ver.workflow_definition_id,
        workflow_version_id=ver.id,
        workflow_content_hash=ver.content_hash,
        temporal_workflow_id=temporal_wf_id,
        status=WorkflowRunStatus.QUEUED.value,
        idempotency_key=idem_key,
        started_by_user_id=actor.user_id,
    )
    session.add(run)
    await session.flush()

    await enqueue_outbox_event(
        session,
        organization_id=None,
        personal_workspace_id=actor.workspace_id,
        event_type="WORKFLOW_STARTED",
        aggregate_type="workflow_run",
        aggregate_id=run.id,
        actor_type="USER",
        actor_id=actor.user_id,
        request_id=req.id,
        workflow_run_id=run.id,
        access_classification="PERSONAL_PRIVATE",
        payload={"workflow_version_id": ver.id, "personal_workspace_id": actor.workspace_id},
    )
    await record_personal_activity(
        session,
        workspace_id=actor.workspace_id,
        user_id=actor.user_id,
        event_type="PERSONAL_WORKFLOW_RUN_STARTED",
        resource_type="workflow_run",
        resource_id=run.id,
        summary=f"Khởi chạy lượt thực thi quy trình cho yêu cầu {req.request_number}.",
    )

    wf_input = WorkflowRunInput(
        organization_id=None,
        personal_workspace_id=actor.workspace_id,
        scope_type="PERSONAL",
        workflow_run_id=run.id,
        request_id=req.id,
        workflow_version_id=ver.id,
        workflow_content_hash=ver.content_hash,
        graph_json=dict(ver.graph_json or {}),
        trigger_input=dict(payload.trigger_input or {}),
        started_by_user_id=actor.user_id,
        started_by_membership_id=None,
    )
    temporal_run_id = await gateway.start_workflow(wf_input)
    run.temporal_run_id = temporal_run_id
    await session.commit()
    await session.refresh(run)
    return _to_personal_run_out(run, [])


async def list_personal_workflow_runs(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    page: int,
    page_size: int,
) -> PersonalWorkflowRunListResponse:
    filters = [
        WorkflowRun.personal_workspace_id == actor.workspace_id,
        WorkflowRun.organization_id.is_(None),
    ]
    total = int((await session.execute(sa.select(sa.func.count()).select_from(WorkflowRun).where(*filters))).scalar_one())
    rows = (
        await session.execute(
            sa.select(WorkflowRun)
            .where(*filters)
            .order_by(WorkflowRun.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).scalars().all()
    return PersonalWorkflowRunListResponse(
        items=[_to_personal_run_out(r) for r in rows],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


async def _load_personal_run_or_404(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    run_id: str,
) -> WorkflowRun:
    run = (
        await session.execute(
            sa.select(WorkflowRun).where(
                WorkflowRun.id == run_id,
                WorkflowRun.personal_workspace_id == actor.workspace_id,
                WorkflowRun.organization_id.is_(None),
            )
        )
    ).scalar_one_or_none()
    if run is None:
        raise NotFoundError("Không tìm thấy lượt chạy quy trình.", code="NOT_FOUND")
    return run


async def get_personal_workflow_run(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    run_id: str,
) -> PersonalWorkflowRunOut:
    run = await _load_personal_run_or_404(session, actor=actor, run_id=run_id)
    nrs = (
        await session.execute(
            sa.select(WorkflowNodeRun)
            .where(
                WorkflowNodeRun.personal_workspace_id == actor.workspace_id,
                WorkflowNodeRun.workflow_run_id == run.id,
            )
            .order_by(WorkflowNodeRun.created_at.asc())
        )
    ).scalars().all()
    return _to_personal_run_out(run, list(nrs))


async def control_personal_workflow_run(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    run_id: str,
    action: str,
    reason: str,
    gateway: TemporalRuntimeGateway,
) -> PersonalWorkflowRunOut:
    run = await _load_personal_run_or_404(session, actor=actor, run_id=run_id)
    if run.status in TERMINAL_RUN_STATUSES:
        raise ConflictError(f"Không thể `{action}` lượt chạy đã kết thúc (`{run.status}`).", code="INVALID_RUN_STATE")

    if action == "pause":
        await gateway.signal_pause(run.temporal_workflow_id, reason)
        run.status = WorkflowRunStatus.PAUSED.value
    elif action == "resume":
        await gateway.signal_resume(run.temporal_workflow_id, reason)
        run.status = WorkflowRunStatus.RUNNING.value
    elif action == "cancel":
        await gateway.signal_cancel(run.temporal_workflow_id, reason)
        run.status = WorkflowRunStatus.CANCELLED.value
        run.finished_at = datetime.now(timezone.utc)
    else:
        raise ValidationAppError("Hành động điều khiển không hợp lệ.")

    await session.commit()
    return await get_personal_workflow_run(session, actor=actor, run_id=run.id)


# ---------------------------------------------------------------------------
# AI / Governance / Memory
# ---------------------------------------------------------------------------


async def analyze_personal_request(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    request_id: str,
    settings: Settings,
) -> PersonalAnalyzeRequestOut:
    """Phân tích yêu cầu Personal qua `LLMProvider` dùng chung (chỉ truyền `sanitized_description`)."""
    req = await _load_personal_request_or_404(session, actor=actor, request_id=request_id)
    provider = build_llm_provider(settings)
    prompts = PromptRegistry()
    spec = prompts.get_prompt("request_analyst")

    safe_title, _ = intake.redact_pii(req.title)
    llm_res = await provider.generate_structured(
        role_code="request_analyst",
        system_prompt=spec.system_prompt,
        user_context={
            "request_id": req.id,
            "request_number": req.request_number,
            "title": safe_title,
            "sanitized_description": req.sanitized_description,
            "request_type": req.request_type,
        },
        output_model=SpecialistFinding,
        max_repair_attempts=settings.llm_max_repair_attempts,
    )
    finding = llm_res.parsed

    max_ver = int(
        (
            await session.execute(
                sa.select(sa.func.coalesce(sa.func.max(RequestAnalysis.version_number), 0)).where(
                    RequestAnalysis.request_id == req.id
                )
            )
        ).scalar_one()
    )
    job_id = f"per-job-{uuid4().hex[:12]}"
    analysis = RequestAnalysis(
        organization_id=None,
        personal_workspace_id=actor.workspace_id,
        request_id=req.id,
        version_number=max_ver + 1,
        analysis_job_id=job_id,
        provider=provider.provider_name,
        model=provider.model_name,
        prompt_version=spec.version,
        status="COMPLETED",
        structured_output_json=finding.model_dump(),
        decision_summary=finding.decision_summary,
        assumptions_json=finding.assumptions,
        evidence_refs_json=finding.evidence_refs,
        confidence_score=finding.confidence,
    )
    session.add(analysis)
    session.add(
        LLMCallRecord(
            organization_id=None,
            personal_workspace_id=actor.workspace_id,
            request_id=req.id,
            analysis_job_id=job_id,
            provider=provider.provider_name,
            model=provider.model_name,
            purpose="personal_request_analysis",
            prompt_version=spec.version,
            status="SUCCEEDED",
            repair_attempts=llm_res.repair_attempts,
            latency_ms=llm_res.latency_ms,
            prompt_tokens=llm_res.usage.prompt_tokens,
            completion_tokens=llm_res.usage.completion_tokens,
            cost_usd=llm_res.usage.cost_usd,
            cost_source=llm_res.usage.cost_source,
        )
    )
    await record_personal_activity(
        session,
        workspace_id=actor.workspace_id,
        user_id=actor.user_id,
        event_type="PERSONAL_AI_ANALYZED",
        resource_type="request_analysis",
        resource_id=req.id,
        summary=f"Phân tích AI cho yêu cầu cá nhân {req.request_number}.",
    )
    await session.commit()
    await session.refresh(analysis)
    return PersonalAnalyzeRequestOut(
        analysis_id=analysis.id,
        request_id=req.id,
        personal_workspace_id=actor.workspace_id,
        version_number=analysis.version_number,
        provider=analysis.provider,
        model=analysis.model,
        status=analysis.status,
        decision_summary=analysis.decision_summary,
        structured_output=dict(analysis.structured_output_json or {}),
        confidence_score=analysis.confidence_score,
        created_at=analysis.created_at,
    )


async def propose_personal_workflow(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    payload: PersonalProposeWorkflowIn,
) -> PersonalProposeWorkflowOut:
    """Đề xuất sơ đồ quy trình an toàn cho Personal (đã qua kiểm định 7 tầng, không dùng connector tổ chức)."""
    req = await _load_personal_request_or_404(session, actor=actor, request_id=payload.request_id)
    proposed_graph = {
        "workflow_id": f"personal-{req.id[:8]}",
        "version": 1,
        "name": f"Personal Flow - {req.request_number}",
        "domain_pack": "personal_core",
        "request_type": req.request_type or "PERSONAL_TASK",
        "nodes": [
            {"id": "n1", "type": "TRIGGER", "name": "Bắt đầu", "config": {"source": "manual"}},
            {"id": "n2", "type": "AI_ANALYSIS", "name": "Phân tích nội dung", "config": {"roles": ["request_analyst"]}},
            {
                "id": "n3",
                "type": "HUMAN_TASK",
                "name": "Xác nhận việc cá nhân",
                "config": {"department_code": "personal", "title": req.title},
            },
            {
                "id": "n4",
                "type": "VERIFICATION",
                "name": "Kiểm chứng hoàn tất",
                "config": {
                    "evaluator_type": "DETERMINISTIC_FIRST",
                    "require_read_back": True,
                    "postconditions": ["personal_task_completed"],
                    "evidence_sources": ["personal_task_record"],
                },
            },
            {"id": "n5", "type": "END", "name": "Hoàn tất", "config": {"expected_outcome": "VERIFIED"}},
        ],
        "edges": [
            {"id": "e1", "source": "n1", "target": "n2"},
            {"id": "e2", "source": "n2", "target": "n3"},
            {"id": "e3", "source": "n3", "target": "n4"},
            {"id": "e4", "source": "n4", "target": "n5"},
        ],
    }
    report = validate_personal_graph(proposed_graph)
    return PersonalProposeWorkflowOut(
        request_id=req.id,
        proposed_graph=proposed_graph,
        validation_report=report.model_dump(),
    )


async def list_personal_approvals(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    page: int,
    page_size: int,
    status: str | None = None,
) -> PersonalApprovalListResponse:
    filters: list[sa.ColumnElement[bool]] = [
        ApprovalRequest.personal_workspace_id == actor.workspace_id,
        ApprovalRequest.organization_id.is_(None),
    ]
    if status:
        filters.append(ApprovalRequest.status == status.strip().upper())

    total = int(
        (await session.execute(sa.select(sa.func.count()).select_from(ApprovalRequest).where(*filters))).scalar_one()
    )
    rows = (
        await session.execute(
            sa.select(ApprovalRequest)
            .where(*filters)
            .order_by(ApprovalRequest.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).scalars().all()
    return PersonalApprovalListResponse(
        items=[
            PersonalApprovalOut(
                id=r.id,
                personal_workspace_id=r.personal_workspace_id or "",
                request_id=r.request_id,
                workflow_run_id=r.workflow_run_id,
                node_id=r.node_id,
                action=r.action,
                resource_scope=r.resource_scope,
                parameter_hash=r.parameter_hash,
                risk_level=r.risk_level,
                status=r.status,
                expires_at=r.expires_at,
                created_at=r.created_at,
            )
            for r in rows
        ],
        pagination=PaginationMeta(page=page, page_size=page_size, total=total),
    )


async def decide_personal_approval(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    approval_id: str,
    payload: PersonalDecideApprovalIn,
    gateway: TemporalRuntimeGateway,
) -> PersonalApprovalOut:
    app_req = (
        await session.execute(
            sa.select(ApprovalRequest).where(
                ApprovalRequest.id == approval_id,
                ApprovalRequest.personal_workspace_id == actor.workspace_id,
                ApprovalRequest.organization_id.is_(None),
            )
        )
    ).scalar_one_or_none()
    if app_req is None:
        raise NotFoundError("Không tìm thấy yêu cầu xác nhận.", code="NOT_FOUND")
    if app_req.status != ApprovalRequestStatus.PENDING.value:
        raise ConflictError(f"Yêu cầu xác nhận đã ở trạng thái `{app_req.status}`.", code="APPROVAL_ALREADY_DECIDED")
    if payload.expected_parameter_hash and payload.expected_parameter_hash != app_req.parameter_hash:
        raise ConflictError("Tham số hành động đã thay đổi so với lúc yêu cầu xác nhận.", code="PARAMETER_HASH_MISMATCH")

    now = datetime.now(timezone.utc)
    app_req.status = (
        ApprovalRequestStatus.APPROVED.value
        if payload.decision == "APPROVED"
        else ApprovalRequestStatus.REJECTED.value
    )
    session.add(
        ApprovalDecision(
            organization_id=None,
            personal_workspace_id=actor.workspace_id,
            approval_request_id=app_req.id,
            approver_membership_id=None,
            approver_user_id=actor.user_id,
            decision=payload.decision,
            rationale=payload.rationale,
            authority_verified=True,
            decided_at=now,
        )
    )
    if app_req.workflow_run_id:
        run = (
            await session.execute(
                sa.select(WorkflowRun).where(
                    WorkflowRun.id == app_req.workflow_run_id,
                    WorkflowRun.personal_workspace_id == actor.workspace_id,
                )
            )
        ).scalar_one_or_none()
        if run is not None:
            await gateway.signal_approval(
                run.temporal_workflow_id,
                ApprovalSignalPayload(
                    approval_id=app_req.id,
                    node_id=app_req.node_id,
                    decision=payload.decision,
                    decided_by=actor.user_id,
                    rationale=payload.rationale,
                ),
            )

    await session.commit()
    await session.refresh(app_req)
    return PersonalApprovalOut(
        id=app_req.id,
        personal_workspace_id=app_req.personal_workspace_id or "",
        request_id=app_req.request_id,
        workflow_run_id=app_req.workflow_run_id,
        node_id=app_req.node_id,
        action=app_req.action,
        resource_scope=app_req.resource_scope,
        parameter_hash=app_req.parameter_hash,
        risk_level=app_req.risk_level,
        status=app_req.status,
        expires_at=app_req.expires_at,
        created_at=app_req.created_at,
    )


async def create_personal_memory_item(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    payload: PersonalCreateMemoryIn,
) -> PersonalMemoryOut:
    embedder = DeterministicEmbeddingProvider()
    vec = embedder.embed_text(f"{payload.title}\n{payload.content}")
    item = MemoryItem(
        organization_id=None,
        personal_workspace_id=actor.workspace_id,
        department_id=None,
        memory_class=payload.memory_class.strip().upper(),
        access_classification="PERSONAL_PRIVATE",
        request_type=payload.request_type.strip().upper() if payload.request_type else None,
        title=payload.title,
        content=payload.content,
        provenance_source="personal_user",
        verification_status=MemoryVerificationStatus.HUMAN_APPROVED.value,
        review_status=MemoryReviewStatus.PROMOTED.value,
        confidence_score=1.0,
        valid_from=datetime.now(timezone.utc),
        embedding_vector=vec,
        created_by_user_id=actor.user_id,
    )
    session.add(item)
    await session.commit()
    await session.refresh(item)
    return PersonalMemoryOut(
        id=item.id,
        personal_workspace_id=item.personal_workspace_id or "",
        memory_class=item.memory_class,
        title=item.title,
        content=item.content,
        confidence_score=item.confidence_score,
        created_at=item.created_at,
    )


async def search_personal_memory(
    session: AsyncSession,
    *,
    actor: PersonalActor,
    query: str,
    top_k: int = 5,
) -> PersonalMemorySearchOut:
    hits = await search_memory_items(
        session,
        personal_workspace_id=actor.workspace_id,
        query=query,
        customer_only=False,
        top_k=top_k,
    )
    return PersonalMemorySearchOut(
        query=query,
        items=[
            PersonalMemoryOut(
                id=h.item.id,
                personal_workspace_id=h.item.personal_workspace_id or "",
                memory_class=h.item.memory_class,
                title=h.item.title,
                content=h.item.content,
                confidence_score=h.item.confidence_score,
                created_at=h.item.created_at,
            )
            for h in hits
        ],
    )
